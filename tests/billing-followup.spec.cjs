const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { submitSignIn } = require("./support/sign-in.cjs");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `followup-${Date.now()}`;
const password = crypto.randomBytes(20).toString("base64") + "!9a";
const fixtures = [],
  contexts = [];
const q = (value) => `'${String(value).replaceAll("'", "''")}'`;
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
const ok = (result) => {
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return result;
};
const denied = (result) => {
  expect(result.ok, JSON.stringify(result)).toBe(false);
  return result;
};
async function client(username) {
  const context = await request.newContext({ baseURL });
  contexts.push(context);
  const session = await (await context.get("/session")).json();
  let login;
  for (let attempt = 0; attempt < 4; attempt++) {
    login = await context.post("/login", {
      data: { username, password },
      headers: { "X-CSRF-Token": session.csrf },
    });
    if (login.status() !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 11000));
  }
  const auth = ok(await login.json());
  return {
    async state() {
      return (await context.get("/state")).json();
    },
    async action(action, payload, requestKey = crypto.randomUUID()) {
      return (
        await context.post("/action", {
          data: { action, payload, requestKey },
          headers: { "X-CSRF-Token": auth.csrf },
        })
      ).json();
    },
  };
}
async function tenant(suffix) {
  const context = await request.newContext({ baseURL });
  contexts.push(context);
  const session = await (await context.get("/session")).json();
  const workspaceCode = `${prefix}-${suffix}`,
    email = `${workspaceCode}@example.com`;
  const signup = ok(
    await (
      await postWithRateLimit(context, "/signup", {
        data: {
          payload: {
            clinicName: `QA catalogue clinic ${suffix}`,
            workspaceCode,
            ownerName: "QA catalogue owner",
            email,
            phone: "0000000000",
            password,
            confirmPassword: password,
          },
          requestKey: crypto.randomUUID(),
        },
        headers: { "X-CSRF-Token": session.csrf },
      })
    ).json(),
  );
  const org = sql(
    `SELECT organization_party_id FROM tenant WHERE tenant_id=${q(signup.tenantId)}`,
  );
  fixtures.push({ org, tenantId: signup.tenantId });
  return { email, api: await client(email) };
}
test.afterAll(async () => {
  for (const context of contexts) await context.dispose();
  for (const fixture of fixtures) {
    const users = sql(
      `SELECT user_id FROM membership WHERE organization_party_id=${q(fixture.org)}`,
    )
      .split("\n")
      .filter(Boolean);
    for (const table of [
      "visit_amendment",
      "allocation",
      "refund",
      "receipt",
      "charge_item",
      "invoice_line",
      "invoice",
      "service_definition",
      "visit",
      "appointment",
      "doctor_schedule",
      "patient",
      "request_key",
      "audit_event",
      "membership",
    ])
      sql(`DELETE FROM ${table} WHERE organization_party_id=${q(fixture.org)}`);
    sql(
      `DELETE FROM tenant WHERE tenant_id=${q(fixture.tenantId)}; DELETE FROM clinic WHERE organization_party_id=${q(fixture.org)}`,
    );
    for (const id of users)
      sql(
        `DELETE FROM user_login_history WHERE user_id=${q(id)}; DELETE FROM user_password_history WHERE user_id=${q(id)}; DELETE FROM user_account WHERE user_id=${q(id)}`,
      );
  }
});
test("billing can note, book or reuse the next appointment atomically", async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const a = await tenant("a"),
    b = await tenant("b");
  const p = ok(
    await a.api.action("patient.save", {
      name: "QA follow-up patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  ).id;
  const p2 = ok(
    await a.api.action("patient.save", {
      name: "QA second patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  ).id;
  const doctor = ok(
    await a.api.action("staff.create", {
      username: prefix + "doctor",
      password,
      displayName: "QA dentist",
      role: "DOCTOR",
    }),
  ).id;
  const tomorrow = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + 86400000));
  const weekday = new Date(tomorrow + "T12:00:00+05:30").getUTCDay() || 7;
  ok(
    await a.api.action("schedule.save", {
      doctorUserId: doctor,
      weekday,
      opensAt: "09:00",
      closesAt: "17:00",
      slotMinutes: 30,
    }),
  );
  const bill = {
    patientId: p,
    lines: [{ description: "QA root canal", unitPrice: 10000, quantity: 1 }],
    payments: [{ amount: 4000, method: "Cash" }],
  };
  const note = ok(
    await a.api.action("invoice.checkout", {
      ...bill,
      nextAppointment: { date: tomorrow, reason: "Review as advised" },
    }),
  );
  let state = await a.api.state();
  expect(state.appointments).toHaveLength(0);
  expect(
    JSON.parse(
      state.invoices.find((i) => i.invoiceId === note.id).nextAppointmentJson,
    ).booked,
  ).toBe(false);
  const booked = {
    ...bill,
    nextAppointment: {
      date: tomorrow,
      doctorUserId: doctor,
      time: "10:00",
      reason: "Crown review",
    },
  };
  const key = crypto.randomUUID(),
    booking = ok(await a.api.action("invoice.checkout", booked, key));
  expect(ok(await a.api.action("invoice.checkout", booked, key)).id).toBe(
    booking.id,
  );
  state = await a.api.state();
  expect(state.appointments).toHaveLength(1);
  const appt = state.appointments[0];
  expect(
    state.invoices.find((i) => i.invoiceId === booking.id).nextAppointmentId,
  ).toBe(appt.appointmentId);
  denied(
    await a.api.action("appointment.book", {
      patientId: p,
      doctorUserId: doctor,
      startsAt: tomorrow + "T10:00",
      appointmentId: appt.appointmentId,
    }),
  );
  const before = [
    state.invoices.length,
    state.receipts.length,
    state.appointments.length,
  ];
  denied(await a.api.action("invoice.checkout", booked));
  denied(
    await a.api.action("invoice.checkout", {
      ...bill,
      patientId: p2,
      nextAppointment: { appointmentId: appt.appointmentId },
    }),
  );
  denied(
    await a.api.action("invoice.checkout", {
      ...bill,
      nextAppointment: { date: "2000-01-01" },
    }),
  );
  denied(await b.api.action("invoice.checkout", booked));
  state = await a.api.state();
  expect([
    state.invoices.length,
    state.receipts.length,
    state.appointments.length,
  ]).toEqual(before);
  ok(
    await a.api.action("invoice.checkout", {
      ...bill,
      nextAppointment: { appointmentId: appt.appointmentId },
    }),
  );
  expect((await a.api.state()).appointments).toHaveLength(1);
  const draft = ok(
    await a.api.action("invoice.create", {
      ...booked,
      nextAppointment: { ...booked.nextAppointment, time: "11:00" },
    }),
  );
  state = await a.api.state();
  expect(state.appointments).toHaveLength(2);
  expect(state.receipts).toHaveLength(3);
  ok(await a.api.action("invoice.issue", { invoiceId: draft.id }));
  state = await a.api.state();
  expect(state.appointments).toHaveLength(2);
  expect(state.receipts).toHaveLength(4);
  ok(
    await a.api.action("staff.create", {
      username: prefix + "billing",
      password,
      displayName: "QA billing staff",
      role: "RECEPTION",
      permissions: ["patients.view", "billing.view", "billing.manage"],
    }),
  );
  const staff = await client(prefix + "billing");
  ok(
    await staff.action("invoice.checkout", {
      ...bill,
      nextAppointment: { date: tomorrow },
    }),
  );
  denied(
    await staff.action("invoice.checkout", {
      ...booked,
      nextAppointment: { ...booked.nextAppointment, time: "12:00" },
    }),
  );
  denied(
    await staff.action("invoice.checkout", {
      ...bill,
      nextAppointment: { appointmentId: appt.appointmentId },
    }),
  );
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(a.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.goto("/#/billing/invoices/new");
  await page
    .getByRole("combobox", { name: "Patient", exact: true })
    .selectOption(p);
  await page
    .getByLabel("Treatment / medicine", { exact: true })
    .selectOption("custom");
  await page
    .getByLabel("Item description", { exact: true })
    .fill("QA follow-up treatment");
  await page.getByLabel("Unit price", { exact: true }).fill("1000");
  await page.getByLabel("Amount received now (₹)", { exact: true }).fill("500");
  await page.getByLabel("Add next appointment", { exact: true }).check();
  await page
    .getByLabel("Next appointment date", { exact: true })
    .fill(tomorrow);
  await page
    .getByLabel("Next appointment doctor", { exact: true })
    .selectOption(doctor);
  await expect(
    page
      .getByLabel("Next appointment time", { exact: true })
      .locator('option[value="10:00"]'),
  ).toHaveCount(0);
  await page
    .getByLabel("Next appointment time", { exact: true })
    .selectOption("12:00");
  await page
    .getByLabel("Next appointment note · optional", { exact: true })
    .fill("Review after treatment");
  await expect(page.getByLabel("Unit price", { exact: true })).toHaveValue(
    "1000",
  );
  await expect(
    page.getByLabel("Amount received now (₹)", { exact: true }),
  ).toHaveValue("500");
  await page.setViewportSize({ width: 1440, height: 1100 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const sidebar = document
          .querySelector(".sidebar")
          .getBoundingClientRect();
        const shell = document
          .querySelector(".app-shell")
          .getBoundingClientRect();
        return sidebar.right <= shell.left;
      }),
    )
    .toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    animations: "disabled",
    path: "output/qa/billing-next-appointment-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    animations: "disabled",
    path: "output/qa/billing-next-appointment-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(page.locator(".bill-preview")).toBeVisible();
  await expect(page.locator(".next-appointment-summary")).toContainText(
    "Review after treatment",
  );
  await expect(page.locator(".next-appointment-summary")).toContainText(
    "Booked",
  );
  state = await a.api.state();
  expect(state.appointments).toHaveLength(3);
  await page.pdf({
    path: "output/qa/billing-next-appointment.pdf",
    format: "A4",
    printBackground: true,
  });
  await page.getByRole("link", { name: "Open account", exact: true }).click();
  await expect(page.locator(".next-appointment-summary")).toBeVisible();
  // Existing booking selection and date-only notes are usable from the same form.
  await page.getByRole("button", { name: "Create bill", exact: true }).click();
  await page
    .getByLabel("Treatment / medicine", { exact: true })
    .selectOption("custom");
  await page
    .getByLabel("Item description", { exact: true })
    .fill("QA booked follow-up reuse");
  await page.getByLabel("Unit price", { exact: true }).fill("100");
  await page.getByLabel("Add next appointment", { exact: true }).check();
  await page
    .getByLabel("Existing appointment", { exact: true })
    .selectOption(appt.appointmentId);
  await expect(
    page.getByLabel("Next appointment date", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(page.locator(".bill-preview")).toBeVisible();
  expect((await a.api.state()).appointments).toHaveLength(3);
  await page.getByRole("link", { name: "Open account", exact: true }).click();
  await page.getByRole("button", { name: "Create bill", exact: true }).click();
  await page
    .getByLabel("Treatment / medicine", { exact: true })
    .selectOption("custom");
  await page
    .getByLabel("Item description", { exact: true })
    .fill("QA date-only follow-up");
  await page.getByLabel("Unit price", { exact: true }).fill("100");
  await page.getByLabel("Add next appointment", { exact: true }).check();
  await page
    .getByLabel("Next appointment date", { exact: true })
    .fill(tomorrow);
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(page.locator(".bill-preview")).toBeVisible();
  await expect(page.locator(".next-appointment-summary")).toContainText(
    "Date noted; time not booked.",
  );
  expect((await a.api.state()).appointments).toHaveLength(3);
  expect(errors).toEqual([]);
});

test("a date-only follow-up saved with a bill appears in Appointments", async ({
  page,
}) => {
  test.setTimeout(180000);
  const a = await tenant("note"),
    b = await tenant("other");
  const p = ok(
    await a.api.action("patient.save", {
      name: "QA date-only appointment patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  ).id;
  const other = ok(
    await b.api.action("patient.save", {
      name: "QA other clinic patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  ).id;
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + 86400000));
  const doctor = ok(
    await a.api.action("staff.create", {
      username: prefix + "schedulerdoctor",
      password,
      displayName: "QA follow-up dentist",
      role: "DOCTOR",
    }),
  ).id;
  ok(
    await a.api.action("schedule.save", {
      doctorUserId: doctor,
      weekday: new Date(date + "T12:00:00+05:30").getUTCDay() || 7,
      opensAt: "09:00",
      closesAt: "17:00",
      slotMinutes: 30,
    }),
  );
  const payload = {
    patientId: p,
    lines: [{ description: "QA treatment", quantity: 1, unitPrice: 100 }],
    nextAppointment: { date, reason: "QA follow-up note" },
  };
  const bill = ok(await a.api.action("invoice.checkout", payload));
  const duplicate = ok(await a.api.action("invoice.checkout", payload));
  let state = await a.api.state();
  expect(state.followUps).toHaveLength(1);
  expect(state.appointments).toHaveLength(0);
  ok(
    await a.api.action("staff.create", {
      username: prefix + "scheduler",
      password,
      displayName: "QA appointment staff",
      role: "RECEPTION",
      permissions: [
        "patients.view",
        "appointments.view",
        "appointments.manage",
      ],
    }),
  );
  const staff = await client(prefix + "scheduler");
  const staffState = await staff.state();
  expect(staffState.invoices).toEqual([]);
  expect(staffState.receipts).toEqual([]);
  expect(staffState.balances).toEqual({});
  expect(staffState.followUps).toHaveLength(1);
  expect(Object.keys(staffState.followUps[0]).sort()).toEqual([
    "date",
    "doctorUserId",
    "followUpId",
    "patientId",
    "reason",
    "status",
  ]);
  const followUpId = state.followUps[0].followUpId;
  denied(
    await b.api.action("appointment.book", {
      patientId: other,
      doctorUserId: doctor,
      startsAt: date + "T10:00",
      followUpId,
    }),
  );
  expect((await b.api.state()).followUps).toEqual([]);
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(a.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.goto("/#/billing/invoices/" + bill.id);
  const back = page
    .locator(".page-head")
    .getByRole("link", { name: "Back to invoices", exact: true });
  await expect(back).toBeVisible();
  await page.screenshot({
    path: "output/qa/invoice-back-control.png",
    fullPage: true,
    animations: "disabled",
  });
  await back.click();
  await expect(page).toHaveURL(/#\/billing\/invoices$/);
  const billing = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Billing", exact: true });
  await billing.click();
  await expect(billing).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("group", { name: "Billing sections", includeHidden: true }),
  ).toBeHidden();
  await expect(page).toHaveURL(/#\/billing\/invoices$/);
  await billing.click();
  await expect(billing).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("group", { name: "Billing sections" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Appointments", exact: true }).click();
  await page.getByLabel("Date", { exact: true }).fill(date);
  const row = page
    .getByRole("row")
    .filter({ hasText: "QA date-only appointment patient" });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Time not set");
  await expect(row).toHaveCount(1);
  await page.screenshot({
    path: "output/qa/date-only-followup-appointments.png",
    fullPage: true,
    animations: "disabled",
  });
  await row.getByRole("button", { name: "Set time", exact: true }).click();
  await expect(
    page.getByLabel("Appointment date", { exact: true }),
  ).toHaveValue(date);
  await expect(
    page.getByLabel("Reason for appointment · optional"),
  ).toHaveValue("QA follow-up note");
  await page
    .getByRole("dialog")
    .getByLabel("Doctor", { exact: true })
    .selectOption(doctor);
  await page.locator("#booking-slot").selectOption("10:00");
  await page
    .getByRole("button", { name: "Confirm appointment", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row).toContainText("Booked");
  await expect(row).not.toContainText("Time not set");
  state = await a.api.state();
  expect(state.appointments).toHaveLength(1);
  expect(state.followUps).toHaveLength(0);
  expect(
    state.invoices.find((i) => i.invoiceId === bill.id).nextAppointmentId,
  ).toBe(state.appointments[0].appointmentId);
  expect(
    state.invoices.find((i) => i.invoiceId === duplicate.id).nextAppointmentId,
  ).toBe(state.appointments[0].appointmentId);
  expect(state.invoices.map((i) => Number(i.total))).toEqual([100, 100]);
  expect(state.receipts).toHaveLength(0);
  denied(
    await staff.action("appointment.book", {
      patientId: p,
      doctorUserId: doctor,
      startsAt: date + "T11:00",
      followUpId,
    }),
  );
  // Appointment managers can set a date note's time without gaining billing rights.
  const secondPatient = ok(
    await a.api.action("patient.save", {
      name: "QA appointment-only follow-up",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  ).id;
  const secondBill = ok(
    await a.api.action("invoice.checkout", {
      ...payload,
      patientId: secondPatient,
    }),
  );
  const requestKey = crypto.randomUUID(),
    booking = {
      patientId: secondPatient,
      doctorUserId: doctor,
      startsAt: date + "T11:00",
      followUpId: secondBill.id,
    };
  const scheduled = ok(
    await staff.action("appointment.book", booking, requestKey),
  );
  expect(
    ok(await staff.action("appointment.book", booking, requestKey)).id,
  ).toBe(scheduled.id);
  expect((await staff.state()).followUps).toHaveLength(0);
  expect((await a.api.state()).appointments).toHaveLength(2);
});
