const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `audit-${Date.now()}`;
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
async function client(username, secret = password) {
  const context = await request.newContext({ baseURL });
  contexts.push(context);
  const session = await (await context.get("/session")).json();
  let login;
  for (let attempt = 0; attempt < 4; attempt++) {
    login = await context.post("/login", {
      data: { username, password: secret },
      headers: { "X-CSRF-Token": session.csrf },
    });
    if (login.status() !== 429) break;
    await new Promise((resolve) => setTimeout(resolve, 11000));
  }
  const auth = ok(await login.json());
  return {
    context,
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
async function tenant(suffix, secret = password) {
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
            password: secret,
            confirmPassword: secret,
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
  return { email, org, api: await client(email, secret) };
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

let clinic, ownerId, doctorId, bookingDate, weekday;
const clinicDate = (value = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(value);
async function newPatient(label) {
  return ok(await clinic.api.action("patient.save", {
    name: label, phone: "0000000000", birthDate: "1990-01-15", sex: "Unknown",
  })).id;
}
async function openAsOwner(page, route) {
  const storage = await clinic.api.context.storageState();
  await page.context().addCookies(storage.cookies);
  await page.goto(`${baseURL}/#/${route}`);
  await expect(page.locator(".content")).toBeVisible();
}
test.beforeAll(async () => {
  clinic = await tenant("primary");
  ownerId = (await clinic.api.state()).user.userId;
  doctorId = ok(await clinic.api.action("staff.create", {
    username: prefix + "-doctor", password, displayName: "QA active dentist", role: "DOCTOR",
  })).id;
  const future = new Date(clinicDate() + "T12:00:00+05:30");
  future.setUTCDate(future.getUTCDate() + 2);
  bookingDate = clinicDate(future);
  weekday = future.getUTCDay() || 7;
  for (const userId of [ownerId, doctorId])
    ok(await clinic.api.action("schedule.save", {
      doctorUserId: userId, weekday, opensAt: "09:00", closesAt: "18:00", slotMinutes: 15,
    }));
});

test("disabled doctors retain clinical authorship without regaining access or booking eligibility", async ({ page }) => {
  const name = "QA historical dentist";
  const username = prefix + "-historical";
  const historicalId = ok(await clinic.api.action("staff.create", {
    username, password, displayName: name, role: "DOCTOR",
  })).id;
  const p = await newPatient("QA historical patient");
  ok(await clinic.api.action("schedule.save", {
    doctorUserId: historicalId, weekday, opensAt: "09:00", closesAt: "18:00", slotMinutes: 15,
  }));
  const appointmentId = ok(await clinic.api.action("appointment.book", {
    patientId: p, doctorUserId: historicalId, startsAt: bookingDate + "T10:00",
  })).id;
  // Only this captured fixture changes date. Consultation rules use the real server day.
  sql(`UPDATE appointment SET starts_at=CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata', ends_at=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata') + INTERVAL '15 minutes' WHERE appointment_id=${q(appointmentId)} AND organization_party_id=${q(clinic.org)}`);
  const visitId = ok(await clinic.api.action("visit.start", { appointmentId })).id;
  ok(await clinic.api.action("visit.save", {
    visitId, revision: 1, complaints: "Fictional test complaint", diagnosis: "Fictional test diagnosis", complete: true,
  }));
  const doctor = await client(username);
  ok(await doctor.action("visit.amend", { visitId, note: "Fictional historical amendment" }));
  await openAsOwner(page, `patients/${p}/history`);
  await expect(page.locator(".visit-head")).toContainText(name);
  ok(await clinic.api.action("staff.disable", { userId: historicalId }));
  await page.reload();
  await expect(page.locator(".visit-head")).toContainText(name);
  await expect(page.locator(".amendment")).toContainText(name);
  await page.screenshot({ path: "output/qa/audit-historical-name-fixed.png", fullPage: true, animations: "disabled" });
  const state = await clinic.api.state();
  expect(state.members.some(m => m.userId === historicalId)).toBe(false);
  expect(state.memberNames[historicalId]).toBe(name);
  expect(state.visits.find(v => v.visitId === visitId).doctorUserId).toBe(historicalId);
  denied(await doctor.state());
  denied(await clinic.api.action("appointment.book", {
    patientId: p, doctorUserId: historicalId, startsAt: bookingDate + "T11:00",
  }));
  await page.getByRole("button", { name: "Book appointment", exact: true }).first().click();
  await expect(page.locator("#booking-doctor")).not.toContainText(name);
});

async function expectRejectedLogin(username, secret) {
  const context = await request.newContext({ baseURL });
  contexts.push(context);
  const session = await (await context.get("/session")).json();
  const response = await postWithRateLimit(context, "/login", {
    data: { username, password: secret },
    headers: { "X-CSRF-Token": session.csrf },
  });
  expect(response.status()).toBe(401);
}

test("staff creation keeps the first saved password and reports retries accurately", async () => {
  test.setTimeout(120000);
  const secret = " " + password + " ";
  const username = prefix + "-spaces";
  const requestKey = crypto.randomUUID();
  const payload = {
    username, password: secret, displayName: "QA password spaces", role: "RECEPTION",
  };
  const created = ok(await clinic.api.action("staff.create", payload, requestKey));
  for (const submittedPassword of [password, secret]) {
    const retry = denied(await clinic.api.action("staff.create", {
      ...payload, password: submittedPassword,
    }, requestKey));
    expect(retry.error).toContain("already saved with the password entered the first time");
  }
  const state = ok(await clinic.api.state());
  const matches = state.members.filter((member) => member.displayName === payload.displayName);
  expect(matches.map((member) => member.userId)).toEqual([created.id]);
  const staff = await client(username, secret);
  ok(await staff.state());
  // The altered, trimmed value must not become another valid password.
  await expectRejectedLogin(username, password);
});

test("owner password changes report retries accurately and accept a fresh password change", async () => {
  test.setTimeout(180000);
  const initial = " " + password + " ";
  const other = await tenant("password", initial);
  const foreignState = await other.api.state();
  expect(foreignState.memberNames[ownerId]).toBeUndefined();
  expect((await clinic.api.state()).memberNames[foreignState.user.userId]).toBeUndefined();
  const next = " " + crypto.randomBytes(20).toString("base64") + "!9a ";
  const requestKey = crypto.randomUUID();
  const change = { oldPassword: initial, newPassword: next, confirmPassword: next };
  ok(await other.api.action("password.change", change, requestKey));
  const final = crypto.randomBytes(20).toString("base64") + "!9a";
  const signedIn = await client(other.email, next);
  for (const submittedPassword of [final, next]) {
    const retry = denied(await signedIn.action("password.change", {
      ...change, newPassword: submittedPassword, confirmPassword: submittedPassword,
    }, requestKey));
    expect(retry.error).toContain("already saved with the password entered the first time");
  }
  await expectRejectedLogin(other.email, final);
  const stillValid = await client(other.email, next);
  ok(await stillValid.state());
  ok(await stillValid.action("password.change", {
    oldPassword: next, newPassword: final, confirmPassword: final,
  }));
  ok(await (await client(other.email, final)).state());
});

test("booking and rescheduling reject seconds and subsecond times outside the slot grid", async () => {
  const p = await newPatient("QA slot boundary patient");
  const before = (await clinic.api.state()).appointments.length;
  for (const time of ["11:00:30", "11:00:00.001", "11:01:00"])
    denied(await clinic.api.action("appointment.book", {
      patientId: p, doctorUserId: doctorId, startsAt: bookingDate + "T" + time,
    }));
  expect((await clinic.api.state()).appointments).toHaveLength(before);
  const id = ok(await clinic.api.action("appointment.book", {
    patientId: p, doctorUserId: doctorId, startsAt: bookingDate + "T11:00:00",
  })).id;
  for (const time of ["11:15:30", "11:15:00.001"])
    denied(await clinic.api.action("appointment.reschedule", {
      appointmentId: id, patientId: p, doctorUserId: doctorId, startsAt: bookingDate + "T" + time,
    }));
  const stored = (await clinic.api.state()).appointments.find(a => a.appointmentId === id);
  expect(new Date(stored.startsAt).getUTCSeconds()).toBe(0);
  expect(new Date(stored.startsAt).getUTCMilliseconds()).toBe(0);
});

test("booking recalculates patient conflicts and preserves the appointment's own slot on reschedule", async ({ page }) => {
  const busy = await newPatient("QA busy patient"), free = await newPatient("QA free patient");
  const appointmentId = ok(await clinic.api.action("appointment.book", {
    patientId: busy, doctorUserId: ownerId, startsAt: bookingDate + "T13:00",
  })).id;
  await openAsOwner(page, `patients/${busy}/appointments`);
  await page.getByRole("button", { name: "Book appointment", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Doctor", { exact: true }).selectOption(doctorId);
  await dialog.getByLabel("Appointment date", { exact: true }).fill(bookingDate);
  await dialog.getByLabel("Appointment date", { exact: true }).dispatchEvent("change");
  await expect(page.locator('#booking-slot option[value="13:00"]')).toHaveCount(0);
  await dialog.getByLabel("Patient", { exact: true }).selectOption(free);
  await expect(page.locator('#booking-slot option[value="13:00"]')).toHaveCount(1);
  await dialog.getByLabel("Patient", { exact: true }).selectOption(busy);
  await expect(page.locator('#booking-slot option[value="13:00"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.locator(`[data-action="reschedule"][data-id="${appointmentId}"]`).click();
  await expect(page.locator('#booking-slot option[value="13:00"]')).toHaveCount(1);
});

test("an appointment cannot wrap past midnight to bypass the closing time", async () => {
  const p = await newPatient("QA closing time patient");
  ok(await clinic.api.action("schedule.save", {
    doctorUserId: ownerId, weekday, opensAt: "09:00", closesAt: "23:59", slotMinutes: 15,
  }));
  const before = (await clinic.api.state()).appointments.length;
  denied(await clinic.api.action("appointment.book", {
    patientId: p, doctorUserId: ownerId, startsAt: bookingDate + "T23:45",
  }));
  expect((await clinic.api.state()).appointments).toHaveLength(before);
  const appointmentId = ok(await clinic.api.action("appointment.book", {
    patientId: p, doctorUserId: ownerId, startsAt: bookingDate + "T23:30",
  })).id;
  denied(await clinic.api.action("appointment.reschedule", {
    appointmentId, patientId: p, doctorUserId: ownerId, startsAt: bookingDate + "T23:45",
  }));
});
