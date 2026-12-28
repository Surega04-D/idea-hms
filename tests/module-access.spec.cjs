const { submitSignIn } = require("./support/sign-in.cjs");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `access-${Date.now()}`;
const password = crypto.randomBytes(20).toString("base64") + "!9a";
const fixtures = [],
  contexts = [];
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
function sql(statement) {
  return execFileSync(
    "docker",
    [
      "compose",
      ...(process.env.IDEA_TEST_PROJECT
        ? ["-p", process.env.IDEA_TEST_PROJECT]
        : []),
      "exec",
      "-T",
      "db",
      "psql",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "idea_hms",
      "-d",
      "idea_hms",
      "-Atc",
      statement,
    ],
    { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
}
async function client(username) {
  const context = await request.newContext({ baseURL });
  contexts.push(context);
  const session = await (await context.get("/session")).json();
  let login = await context.post("/login", {
    data: { username, password },
    headers: { "X-CSRF-Token": session.csrf },
  });
  for (let attempt = 0; login.status() === 429 && attempt < 3; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 11000));
    login = await context.post("/login", {
      data: { username, password },
      headers: { "X-CSRF-Token": session.csrf },
    });
  }
  const body = await login.json();
  expect(body.ok, JSON.stringify(body)).toBe(true);
  return {
    context,
    csrf: body.csrf,
    async action(action, payload, requestKey = crypto.randomUUID()) {
      return (
        await context.post("/action", {
          data: { action, payload, requestKey },
          headers: { "X-CSRF-Token": body.csrf },
        })
      ).json();
    },
    async state() {
      return (await context.get("/state")).json();
    },
  };
}
async function tenant(suffix) {
  const context = await request.newContext({ baseURL });
  contexts.push(context);
  const session = await (await context.get("/session")).json();
  const workspaceCode = `${prefix}-${suffix}`,
    email = `${workspaceCode}@example.com`;
  const result = await (
    await postWithRateLimit(context, "/signup", {
      data: {
        payload: {
          clinicName: `QA access clinic ${suffix}`,
          workspaceCode,
          ownerName: "QA permissions owner",
          email,
          phone: "0000000000",
          password,
          confirmPassword: password,
        },
        requestKey: crypto.randomUUID(),
      },
      headers: { "X-CSRF-Token": session.csrf },
    })
  ).json();
  expect(result.ok, JSON.stringify(result)).toBe(true);
  const [org, ownerId] = sql(
    `SELECT organization_party_id || '|' || owner_user_id FROM tenant WHERE tenant_id=${quote(result.tenantId)}`,
  ).split("|");
  fixtures.push({ org, tenantId: result.tenantId });
  return { org, ownerId, email, api: await client(email) };
}
function ok(result) {
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return result;
}
function denied(result) {
  expect(result.ok, JSON.stringify(result)).toBe(false);
  return result;
}
async function signIn(page, username) {
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
}
test.afterAll(async () => {
  for (const context of contexts) await context.dispose();
  for (const fixture of fixtures) {
    const users = sql(
      `SELECT user_id FROM membership WHERE organization_party_id=${quote(fixture.org)}`,
    )
      .split("\n")
      .filter(Boolean);
    for (const table of [
      "bill_care_record",
      "visit_amendment",
      "allocation",
      "refund",
      "receipt",
      "invoice_line",
      "invoice",
      "visit",
      "appointment",
      "doctor_schedule",
      "patient",
      "request_key",
      "audit_event",
      "membership",
      "clinic_role",
    ])
      sql(
        `DELETE FROM ${table} WHERE organization_party_id=${quote(fixture.org)}`,
      );
    sql(
      `DELETE FROM tenant WHERE tenant_id=${quote(fixture.tenantId)}; DELETE FROM clinic WHERE organization_party_id=${quote(fixture.org)}`,
    );
    for (const id of users)
      sql(
        `DELETE FROM user_login_history WHERE user_id=${quote(id)}; DELETE FROM user_password_history WHERE user_id=${quote(id)}; DELETE FROM user_account WHERE user_id=${quote(id)}`,
      );
  }
});
test("owner assigns View and Manage modules; reads, writes, live revocation and tenant isolation enforce the grants", async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const a = await tenant("a"),
    b = await tenant("b");
  const patient = ok(
    await a.api.action("patient.save", {
      name: "QA access patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  );
  const doctor = ok(
    await a.api.action("staff.create", {
      displayName: "QA default doctor",
      username: `${prefix}-doctor`,
      password,
      role: "DOCTOR",
    }),
  );
  const doctorApi = await client(`${prefix}-doctor`);
  const doctorState = await doctorApi.state();
  expect(doctorState.user.permissions).toContain("clinical.manage");
  expect(doctorState.user.permissions).not.toContain("billing.view");
  expect(doctorState.invoices).toEqual([]);
  const bill = ok(
    await a.api.action("invoice.create", {
      patientId: patient.id,
      lines: [
        { description: "Fictional root canal", quantity: 1, unitPrice: 1000 },
      ],
    }),
  );
  ok(await a.api.action("invoice.issue", { invoiceId: bill.id }));
  ok(
    await a.api.action("receipt.create", {
      patientId: patient.id,
      invoiceId: bill.id,
      amount: 400,
      method: "Cash",
    }),
  );
  // Seed a real consultation through the clinic's appointment APIs.
  const now = new Date(Date.now() + 12 * 60000);
  now.setUTCMinutes(Math.ceil(now.getUTCMinutes() / 10) * 10, 0, 0);
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(now)
    .replace(" ", "T");
  const weekday =
    new Date(`${local.slice(0, 10)}T12:00:00+05:30`).getUTCDay() || 7;
  ok(
    await a.api.action("schedule.save", {
      doctorUserId: doctor.id,
      weekday,
      opensAt: "00:00",
      closesAt: "23:59",
      slotMinutes: 10,
    }),
  );
  const appointment = ok(
    await a.api.action("appointment.book", {
      patientId: patient.id,
      doctorUserId: doctor.id,
      startsAt: local,
    }),
  );
  const visit = ok(
    await a.api.action("visit.start", { appointmentId: appointment.id }),
  );
  ok(
    await a.api.action("visit.save", {
      visitId: visit.id,
      revision: 1,
      complaints: "Fictional complaint",
      diagnosis: "Fictional diagnosis",
      complete: true,
    }),
  );
  await signIn(page, a.email);
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Clinic settings", exact: true })
    .click();
  await expect(page.getByText("Full access", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add staff", exact: true }).click();
  await page.getByLabel("Full name", { exact: true }).fill("QA limited staff");
  await page.getByLabel("Username", { exact: true }).fill(`${prefix}-staff`);
  await page.getByLabel("Role", { exact: true }).selectOption("RECEPTION");
  await page.getByLabel("Initial password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Clear all", exact: true }).click();
  await page
    .getByRole("checkbox", { name: "Billing & dues: View", exact: true })
    .check();
  await expect(
    page.getByRole("checkbox", { name: "Patients: View", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Billing & dues: Manage", exact: true }),
  ).not.toBeChecked();
  await page.screenshot({
    path: "output/qa/module-permissions-create.png",
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Create staff account", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const staff = (await a.api.state()).members.find(
    (m) => m.displayName === "QA limited staff",
  );
  expect(staff.permissions.sort()).toEqual(["billing.view", "patients.view"]);
  const staffApi = await client(`${prefix}-staff`);
  const limited = await staffApi.state();
  expect(limited.invoices).toHaveLength(1);
  expect(Number(limited.balances[patient.id].due)).toBe(600);
  expect(limited.visits).toEqual([]);
  expect(limited.amendments).toEqual([]);
  expect(limited.appointments).toEqual([]);
  expect(limited.schedules).toEqual([]);
  expect(limited.audit).toBeUndefined();
  expect(limited.roles).toEqual([]);
  expect(limited.members.every((m) => !Object.hasOwn(m, "permissions"))).toBe(
    true,
  );
  denied(
    await staffApi.action("patient.save", {
      patientId: patient.id,
      name: "Forbidden",
    }),
  );
  denied(
    await staffApi.action("receipt.create", {
      patientId: patient.id,
      amount: 1,
      method: "Cash",
    }),
  );
  denied(
    await staffApi.action("staff.update", {
      userId: staff.userId,
      displayName: "Escalation",
      role: "OWNER",
      permissions: ["settings.manage"],
    }),
  );
  denied(await staffApi.action("clinic.save", { name: "Forbidden" }));
  denied(
    await b.api.action("staff.update", {
      userId: staff.userId,
      displayName: "Foreign",
      role: "RECEPTION",
      permissions: [],
    }),
  );
  denied(
    await a.api.action("staff.update", {
      userId: a.ownerId,
      displayName: "Owner",
      role: "RECEPTION",
      permissions: [],
    }),
  );
  denied(
    await a.api.action("staff.update", {
      userId: staff.userId,
      displayName: "Bad grant",
      role: "RECEPTION",
      permissions: ["unknown.manage"],
    }),
  );
  denied(
    await a.api.action("staff.update", {
      userId: staff.userId,
      displayName: "Bad grant",
      role: "RECEPTION",
      permissions: "billing.manage",
    }),
  );
  const staffContext = await browser.newContext();
  const staffPage = await staffContext.newPage();
  try {
    await signIn(staffPage, `${prefix}-staff`);
    await expect(
      staffPage.getByRole("heading", { name: "Patients", exact: true }),
    ).toBeVisible();
    for (const name of [
      "Overview",
      "Appointments",
      "Clinical history",
      "Clinic settings",
      "Treatments",
      "Medicines",
    ])
      await expect(
        staffPage.getByRole("link", { name, exact: true }),
      ).toHaveCount(0);
    await expect(
      staffPage.getByRole("button", { name: "Register patient", exact: true }),
    ).toHaveCount(0);
    await expect(
      staffPage.getByRole("columnheader", {
        name: "Last appointment",
        exact: true,
      }),
    ).toHaveCount(0);
    await staffPage.goto(`/#/patients/${patient.id}/profile`);
    await expect(
      staffPage.getByRole("heading", { name: "Next appointment", exact: true }),
    ).toHaveCount(0);
    await staffPage.getByRole("link", { name: "Billing", exact: true }).click();
    await expect(
      staffPage.getByRole("button", { name: "Create bill", exact: true }),
    ).toHaveCount(0);
    await expect(
      staffPage.getByRole("button", { name: "Collect payment", exact: true }),
    ).toHaveCount(0);
    await staffPage.goto("/#/history");
    await expect(
      staffPage.getByRole("heading", { name: "Module access restricted" }),
    ).toBeVisible();
    await staffPage.goto(`/#/patients/${patient.id}/history`);
    await expect(
      staffPage.getByRole("heading", { name: "Module access restricted" }),
    ).toBeVisible();
    await page
      .locator(".quick-action")
      .filter({ hasText: "QA limited staff" })
      .getByRole("button", { name: "Edit access", exact: true })
      .click();
    await expect(
      page.getByRole("checkbox", { name: "Billing & dues: View", exact: true }),
    ).toBeChecked();
    await page.getByRole("button", { name: "Clear all", exact: true }).click();
    for (const name of [
      "Patients: Manage",
      "Appointments: Manage",
      "Clinical history: Manage",
    ])
      await page.getByRole("checkbox", { name, exact: true }).check();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: "output/qa/module-permissions-mobile.png",
      animations: "disabled",
    });
    await page
      .getByRole("button", { name: "Save access", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeHidden();
    // Existing API/browser sessions receive the new grants without signing in again.
    const updated = await staffApi.state();
    expect(updated.invoices).toEqual([]);
    expect(updated.receipts).toEqual([]);
    expect(updated.balances).toEqual({});
    expect(updated.visits).toHaveLength(1);
    expect(updated.appointments).toHaveLength(1);
    ok(
      await staffApi.action("visit.amend", {
        visitId: visit.id,
        note: "Fictional note entered on the dentist's instruction.",
      }),
    );
    ok(
      await staffApi.action("patient.save", {
        patientId: patient.id,
        name: "QA access patient",
        phone: "0000000000",
        birthDate: "1990-01-15",
        sex: "Unknown",
      }),
    );
    denied(await staffApi.action("invoice.issue", { invoiceId: bill.id }));
    await staffPage.reload();
    await expect(
      staffPage.getByRole("heading", {
        name: "QA access patient",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      staffPage.getByRole("link", { name: "Billing", exact: true }),
    ).toHaveCount(0);
    // Permission revocation also applies to replayed requests.
    const key = crypto.randomUUID();
    const payload = {
      patientId: patient.id,
      name: "QA access patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    };
    ok(await staffApi.action("patient.save", payload, key));
    ok(
      await a.api.action("staff.update", {
        userId: staff.userId,
        displayName: "QA limited staff",
        role: "RECEPTION",
        permissions: [],
      }),
    );
    denied(await staffApi.action("patient.save", payload, key));
    const empty = await staffApi.state();
    for (const type of [
      "patients",
      "members",
      "appointments",
      "visits",
      "amendments",
      "schedules",
      "charges",
      "services",
      "medicines",
      "invoices",
      "lines",
      "receipts",
      "refunds",
    ])
      expect(empty[type], type).toEqual([]);
    await staffPage.goto("/");
    await expect(
      staffPage.getByRole("heading", { name: "No modules assigned" }),
    ).toBeVisible();
    const ownerState = await a.api.state();
    expect(ownerState.user.permissions).toContain("settings.manage");
    expect(ownerState.user.permissions).toContain("billing.manage");
    expect(ownerState.invoices).toHaveLength(1);
    expect(ownerState.visits).toHaveLength(1);
    expect((await b.api.state()).patients).toEqual([]);
  } finally {
    await staffContext.close();
  }
  expect(errors).toEqual([]);
});

test("the owner creates a role; staff follow it, and only owners can manage roles", async ({ page }) => {
  test.setTimeout(150000);
  const a = await tenant("roles"),
    b = await tenant("roles2"),
    act = async (name, payload) => ok(await a.api.action(name, payload));
  const role = { name: "Accountant", baseRole: "RECEPTION", permissions: ["billing.view"] };
  for (const bad of [{ name: "" }, { name: "Doctor" }, { name: "x".repeat(61) }, { baseRole: "OWNER" }, { permissions: ["settings.manage"] }, { permissions: undefined }])
    denied(await a.api.action("role.save", { ...role, ...bad }));

  await signIn(page, a.email);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await page.goto("/#/settings");
  await expect(page.getByText("Recent activity")).toHaveCount(0);
  const card = page.locator("section.card", { has: page.getByRole("heading", { name: "Roles", exact: true }) }),
    drawer = page.getByRole("dialog");
  await card.getByRole("button", { name: "Create role", exact: true }).click();
  await drawer.getByLabel("Role name", { exact: true }).fill("Nurse");
  await drawer.getByRole("button", { name: "Clear all", exact: true }).click();
  await drawer.getByRole("checkbox", { name: "Clinical history: View", exact: true }).check();
  await page.screenshot({ path: "output/qa/role-form.png", animations: "disabled" });
  await drawer.getByRole("button", { name: "Create role", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(card).toContainText("Nurse");
  const nurse = (await a.api.state()).roles[0];
  expect(nurse.permissions.sort()).toEqual(["clinical.view", "patients.view"]);
  denied(await a.api.action("role.save", { ...role, name: " nurse " }));

  await page.getByRole("button", { name: "Add staff", exact: true }).click();
  await drawer.getByLabel("Full name", { exact: true }).fill("QA nurse");
  await drawer.getByLabel("Username", { exact: true }).fill(`${prefix}-nurse`);
  await drawer.getByLabel("Role", { exact: true }).selectOption({ label: "Nurse" });
  await drawer.getByLabel("Initial password", { exact: true }).fill(password);
  // The role decides the permissions, so they are shown but locked.
  await expect(drawer.getByRole("checkbox", { name: "Clinical history: View", exact: true })).toBeChecked();
  await expect(drawer.getByRole("checkbox", { name: "Billing & dues: Manage", exact: true })).toBeDisabled();
  await drawer.getByRole("button", { name: "Create staff account", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page.locator(".quick-action", { hasText: "QA nurse" })).toContainText("Nurse");
  for (const [name, width] of [["desktop", 1280], ["tablet", 820], ["phone", 360]]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `output/qa/settings-${name}.png`, fullPage: true, animations: "disabled" });
  }

  const nurseApi = await client(`${prefix}-nurse`);
  let mine = await nurseApi.state();
  expect(mine.user).toMatchObject({ role: "RECEPTION", roleName: "Nurse" });
  expect(mine.user.permissions.sort()).toEqual(["clinical.view", "patients.view"]);
  expect(mine.roles).toEqual([]);
  denied(await nurseApi.action("patient.save", { name: "Forbidden", phone: "9876543218" }));
  denied(await nurseApi.action("role.save", { ...role, permissions: ["billing.manage"] }));
  denied(await nurseApi.action("role.remove", { clinicRoleId: nurse.clinicRoleId }));
  // Extra permissions sent beside a role are ignored.
  const userId = mine.user.userId;
  await act("staff.update", { userId, displayName: "QA nurse", clinicRoleId: nurse.clinicRoleId, role: "DOCTOR", permissions: ["billing.manage"] });
  mine = await nurseApi.state();
  expect(mine.user.role).toBe("RECEPTION");
  expect(mine.user.permissions).not.toContain("billing.manage");
  // Another clinic can neither see, use, change nor remove the role.
  expect((await b.api.state()).roles).toEqual([]);
  denied(await b.api.action("role.save", { ...role, clinicRoleId: nurse.clinicRoleId }));
  denied(await b.api.action("role.remove", { clinicRoleId: nurse.clinicRoleId }));
  denied(await b.api.action("staff.create", { username: `${prefix}-cross`, displayName: "QA cross", password, clinicRoleId: nurse.clinicRoleId }));

  // Editing the role reaches signed-in staff at once.
  await act("role.save", { clinicRoleId: nurse.clinicRoleId, name: "Senior nurse", baseRole: "RECEPTION", permissions: ["patients.manage"] });
  mine = await nurseApi.state();
  expect(mine.user.roleName).toBe("Senior nurse");
  expect(mine.user.permissions.sort()).toEqual(["patients.manage", "patients.view"]);
  denied(await a.api.action("role.save", { clinicRoleId: nurse.clinicRoleId, name: "Senior nurse", baseRole: "DOCTOR", permissions: [] }));
  denied(await a.api.action("role.remove", { clinicRoleId: nurse.clinicRoleId }));
  await act("staff.update", { userId, displayName: "QA nurse", role: "RECEPTION", permissions: ["billing.view"] });
  mine = await nurseApi.state();
  expect(mine.user.roleName ?? null).toBeNull();
  await act("role.remove", { clinicRoleId: nurse.clinicRoleId });
  expect((await a.api.state()).roles).toEqual([]);
  // A doctor-type role can be booked like a doctor.
  const dentist = await act("role.save", { name: "Dentist", baseRole: "DOCTOR", permissions: ["clinical.manage"] });
  await act("staff.update", { userId, displayName: "QA dentist", clinicRoleId: dentist.id });
  await act("schedule.save", { doctorUserId: userId, weekday: 1, slotMinutes: 15, opensAt: "09:00", closesAt: "12:00" });
});
