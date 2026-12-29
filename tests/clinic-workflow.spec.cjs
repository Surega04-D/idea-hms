const { submitSignIn } = require("./support/sign-in.cjs");
const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const crypto = require("node:crypto");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const env = Object.fromEntries(
  fs
    .readFileSync(".env", "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const ownerPassword =
  process.env.IDEA_TEST_OWNER_PASSWORD || env.IDEA_ADMIN_PASSWORD;
const prefix = `qa_${Date.now()}`;
const org = crypto.randomUUID();
const password = crypto.randomBytes(21).toString("base64") + "!9a";
const userIds = [];
const composeProject = process.env.IDEA_TEST_PROJECT
  ? ["-p", process.env.IDEA_TEST_PROJECT]
  : [];
let administrator, adminId, doctorId, receptionId, testPatientId, appointmentId;
const quote = (v) => `'${String(v).replaceAll("'", "''")}'`;
function sql(statement) {
  return execFileSync(
    "docker",
    [
      "compose",
      ...composeProject,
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
async function client(username, pass) {
  const context = await request.newContext({ baseURL });
  const session = await (await context.get("/session")).json();
  let response = await context.post("/login", {
    data: { username, password: pass },
    headers: { "X-CSRF-Token": session.csrf },
  });
  for (let attempt = 0; response.status() === 429 && attempt < 3; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 11000));
    response = await context.post("/login", {
      data: { username, password: pass },
      headers: { "X-CSRF-Token": session.csrf },
    });
  }
  const result = await response.json();
  expect(result.ok, JSON.stringify(result)).toBe(true);
  if (username === "owner") {
    const selected = await context.post("/workspace", {
      data: { mode: "clinic" },
      headers: { "X-CSRF-Token": result.csrf },
    });
    expect((await selected.json()).ok).toBe(true);
  }
  return {
    context,
    csrf: result.csrf,
    async action(action, payload, key = crypto.randomUUID()) {
      const response = await context.post("/action", {
        data: { action, payload, requestKey: key },
        headers: { "X-CSRF-Token": result.csrf },
      });
      const body = await response.json();
      return { ...body, httpStatus: response.status() };
    },
    async state() {
      const r = await context.get("/state");
      return r.json();
    },
  };
}
function ok(value) {
  expect(value.ok, JSON.stringify(value)).toBe(true);
  return value;
}
function no(value) {
  expect(value.ok, JSON.stringify(value)).toBe(false);
  return value;
}
test.beforeAll(async () => {
  const owner = await client("owner", ownerPassword);
  const created = ok(
    await owner.action("staff.create", {
      username: prefix + "_admin",
      password,
      displayName: "QA clinic owner",
      role: "DOCTOR",
    }),
  );
  adminId = created.id;
  userIds.push(adminId);
  // A captured throwaway clinic prevents tests from changing the real local workspace.
  sql(
    `INSERT INTO clinic (organization_party_id,name,next_patient,next_invoice,next_receipt,owner_user_id,last_updated_stamp) VALUES (${quote(org)},'QA test clinic',1,1,1,${quote(adminId)},CURRENT_TIMESTAMP); UPDATE membership SET organization_party_id=${quote(org)},role='OWNER' WHERE user_id=${quote(adminId)} AND organization_party_id='IDEA';`,
  );
  administrator = await client(prefix + "_admin", password);
  doctorId = ok(
    await administrator.action("staff.create", {
      username: prefix + "_doctor",
      password,
      displayName: "QA doctor",
      role: "DOCTOR",
    }),
  ).id;
  userIds.push(doctorId);
  receptionId = ok(
    await administrator.action("staff.create", {
      username: prefix + "_reception",
      password,
      displayName: "QA reception",
      role: "RECEPTION",
    }),
  ).id;
  userIds.push(receptionId);
  await owner.context.dispose();
});
test.afterAll(async () => {
  if (administrator) await administrator.context.dispose();
  // Exact generated clinic/user IDs only; no real clinic records are removed.
  for (const table of [
    "queue_entry",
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
  ])
    sql(`DELETE FROM ${table} WHERE organization_party_id=${quote(org)}`);
  sql(`DELETE FROM clinic WHERE organization_party_id=${quote(org)}`);
  for (const id of userIds) {
    sql(
      `DELETE FROM request_key WHERE target_id=${quote(id)}; DELETE FROM audit_event WHERE target_id=${quote(id)}; DELETE FROM user_login_history WHERE user_id=${quote(id)}; DELETE FROM user_password_history WHERE user_id=${quote(id)}; DELETE FROM user_account WHERE user_id=${quote(id)};`,
    );
  }
});
test("patient → appointment → clinical history → credit bill → receipt, with role and isolation checks", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      !m.text().includes("400 (Bad Request)") &&
      !m.text().includes("429 (Too Many Requests)")
    )
      errors.push(m.text());
  });
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(prefix + "_admin");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await page
    .getByRole("button", { name: "Register patient", exact: true })
    .first()
    .click();
  await page
    .getByLabel("Full name", { exact: true })
    .fill("QA patient — fictional");
  await page.getByLabel("Age (years)").fill("36");
  await page.getByLabel("Sex", { exact: true }).selectOption("Female");
  await page.getByLabel("Phone number", { exact: true }).fill("0000000000");
  await page
    .getByLabel("Address · optional")
    .fill("Fictional verification record");
  await page.getByRole("button", { name: "Save patient", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "QA patient — fictional" }),
  ).toBeVisible();
  let current = await administrator.state();
  const p = current.patients.find((p) => p.name === "QA patient — fictional");
  expect(p).toBeTruthy();
  testPatientId = p.patientId;
  expect(p.mrn).toBe("IH-00001");
  // Availability and double-booking protection, using this clinic's timezone.
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  // Reproduce the audit's late-night condition without changing the server clock.
  await page.clock.setFixedTime(new Date(`${today}T23:59:30+05:30`));
  const futureDay = new Date(`${today}T12:00:00+05:30`);
  futureDay.setUTCDate(futureDay.getUTCDate() + 2);
  const bookingDate = futureDay.toISOString().slice(0, 10);
  const weekday = futureDay.getUTCDay() || 7;
  ok(
    await administrator.action("schedule.save", {
      doctorUserId: doctorId,
      weekday,
      opensAt: "00:00",
      closesAt: "23:59",
      slotMinutes: 15,
    }),
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Book appointment", exact: true })
    .first()
    .click();
  await page.getByLabel("Doctor", { exact: true }).selectOption(doctorId);
  await page.getByLabel("Appointment date", { exact: true }).fill(bookingDate);
  await expect(page.locator("#booking-slot")).not.toHaveValue("");
  const slot = await page.locator("#booking-slot").inputValue();
  await page
    .getByLabel("Reason for appointment · optional")
    .fill("Fictional consultation");
  await page
    .getByRole("button", { name: "Confirm appointment", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Appointments", exact: true }),
  ).toBeVisible();
  current = await administrator.state();
  const a = current.appointments.find((a) => a.patientId === testPatientId);
  expect(a).toBeTruthy();
  appointmentId = a.appointmentId;
  const booking = {
    patientId: testPatientId,
    doctorUserId: doctorId,
    startsAt: `${bookingDate}T${slot}`,
    reason: "Duplicate check",
  };
  no(await administrator.action("appointment.book", booking));
  // Booking stays independent of remaining hours today. Move only this captured
  // fixture to the real clinic day before exercising the consultation lifecycle.
  sql(`UPDATE appointment SET starts_at=CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata', ends_at=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata') + INTERVAL '15 minutes' WHERE appointment_id=${quote(appointmentId)} AND organization_party_id=${quote(org)}`);
  await page.clock.setFixedTime(Date.now());
  await page.reload();
  await page.getByRole("button", { name: "Check in", exact: true }).click();
  await expect(page.locator("tbody")).toContainText("Checked in");
  // A doctor creates clinical history, reception receives no clinical payload.
  const doctor = await client(prefix + "_doctor", password);
  const reception = await client(prefix + "_reception", password);
  const visit = ok(await doctor.action("visit.start", { appointmentId }));
  ok(
    await doctor.action("visit.save", {
      visitId: visit.id,
      revision: 1,
      complaints: "Fictional presenting complaint",
      diagnosis: "Fictional verification diagnosis",
      allergies: "No allergy data entered",
      prescription: "Verification only — no medicine prescribed",
      plan: "Fictional follow-up plan",
      complete: true,
    }),
  );
  no(
    await doctor.action("visit.save", {
      visitId: visit.id,
      diagnosis: "Overwrite completed record",
      complete: true,
    }),
  );
  ok(
    await doctor.action("visit.amend", {
      visitId: visit.id,
      note: "Fictional amendment for verification.",
    }),
  );
  no(
    await reception.action("visit.save", {
      visitId: visit.id,
      complaints: "Forbidden edit",
    }),
  );
  const receptionState = await reception.state();
  expect(receptionState.visits).toEqual([]);
  expect(receptionState.amendments).toEqual([]);
  expect((await doctor.state()).invoices).toEqual([]);
  no(
    await doctor.action("invoice.create", {
      patientId: testPatientId,
      lines: [{ description: "Test", quantity: 1, unitPrice: 1 }],
    }),
  );
  // Server calculates totals. Drafts are excluded from dues.
  const bill = ok(
    await reception.action("invoice.create", {
      patientId: testPatientId,
      lines: [
        {
          description: "Fictional test item",
          quantity: "1",
          unitPrice: "1000.00",
        },
      ],
    }),
  );
  current = await administrator.state();
  expect(Number(current.balances[testPatientId].due)).toBe(0);
  no(
    await reception.action("receipt.create", {
      patientId: testPatientId,
      invoiceId: bill.id,
      amount: "600",
      method: "Cash",
    }),
  );
  ok(await reception.action("invoice.issue", { invoiceId: bill.id }));
  const receiptKey = crypto.randomUUID();
  const payment = {
    patientId: testPatientId,
    invoiceId: bill.id,
    amount: "600",
    method: "Cash",
    reference: "Fictional verification",
  };
  const concurrent = await Promise.all([
    reception.action("receipt.create", payment, receiptKey),
    reception.action("receipt.create", payment, receiptKey),
  ]);
  const receipt = ok(concurrent[0]);
  expect(ok(concurrent[1]).id).toBe(receipt.id);
  expect(
    ok(await reception.action("receipt.create", payment, receiptKey)).id,
  ).toBe(receipt.id);
  no(
    await reception.action(
      "receipt.create",
      { ...payment, amount: "700" },
      receiptKey,
    ),
  );
  current = await administrator.state();
  expect(Number(current.balances[testPatientId].due)).toBe(400);
  expect(current.receipts.length).toBe(1);
  no(await reception.action("receipt.create", { ...payment, amount: "-1" }));
  no(await reception.action("receipt.create", { ...payment, amount: "0.001" }));
  ok(await reception.action("receipt.create", { ...payment, amount: "500" }));
  current = await administrator.state();
  expect(Number(current.balances[testPatientId].due)).toBe(0);
  expect(Number(current.balances[testPatientId].advance)).toBe(100);
  const second = ok(
    await reception.action("invoice.create", {
      patientId: testPatientId,
      lines: [
        { description: "Fictional test item 2", quantity: 1, unitPrice: 200 },
      ],
    }),
  );
  ok(await reception.action("invoice.issue", { invoiceId: second.id }));
  ok(
    await reception.action("advance.apply", {
      invoiceId: second.id,
      amount: 100,
    }),
  );
  no(
    await reception.action("advance.apply", {
      invoiceId: second.id,
      amount: 1,
    }),
  );
  current = await administrator.state();
  expect(Number(current.balances[testPatientId].due)).toBe(100);
  expect(Number(current.balances[testPatientId].advance)).toBe(0);
  no(
    await reception.action("invoice.cancel", {
      invoiceId: second.id,
      reason: "Not permitted for reception",
    }),
  );
  ok(
    await administrator.action("invoice.cancel", {
      invoiceId: second.id,
      reason: "Fictional cancellation verification",
    }),
  );
  no(
    await administrator.action("refund.create", {
      patientId: testPatientId,
      amount: 101,
      reason: "Too large",
    }),
  );
  ok(
    await administrator.action("refund.create", {
      patientId: testPatientId,
      amount: 100,
      reason: "Fictional refund verification",
    }),
  );
  current = await administrator.state();
  expect(Number(current.balances[testPatientId].advance)).toBe(0);
  expect(Number(current.balances[testPatientId].due)).toBe(0);
  // Clinic ownership comes from server membership. Foreign IDs and spoofed orgs fail closed.
  const realOwner = await client("owner", ownerPassword);
  expect(
    (await realOwner.state()).patients.some(
      (p) => p.patientId === testPatientId,
    ),
  ).toBe(false);
  for (const [action, payload] of [
    [
      "patient.save",
      {
        patientId: testPatientId,
        name: "Forbidden",
        phone: "0000000000",
        birthDate: "1990-01-15",
        sex: "Female",
        organizationPartyId: org,
      },
    ],
    ["appointment.status", { appointmentId, status: "Cancelled" }],
    ["visit.save", { visitId: visit.id, diagnosis: "Forbidden" }],
    ["invoice.issue", { invoiceId: bill.id }],
    ["receipt.create", { patientId: testPatientId, amount: 1, method: "Cash" }],
    ["staff.disable", { userId: doctorId }],
  ])
    expect(no(await realOwner.action(action, payload)).error).toContain(
      "Record not found",
    );
  expect(
    (await administrator.state()).patients.find(
      (p) => p.patientId === testPatientId,
    ).name,
  ).toBe("QA patient — fictional");
  await realOwner.context.dispose();
  const noCsrf = await administrator.context.post("/action", {
    data: {
      action: "clinic.save",
      payload: { name: "CSRF should fail" },
      requestKey: crypto.randomUUID(),
    },
  });
  expect([401, 403]).toContain(noCsrf.status());
  expect((await administrator.state()).clinic.name).toBe("QA test clinic");
  const details = { name: "QA test clinic", phone: "", address: "" };
  expect(
    no(
      await administrator.action("clinic.save", {
        ...details,
        pincode: "12ab",
      }),
    ).error,
  ).toContain("6-digit pincode");
  expect(
    no(
      await administrator.action("clinic.save", {
        ...details,
        clinicType: "Hotel",
      }),
    ).error,
  ).toContain("clinic type");
  expect(
    no(
      await administrator.action("clinic.save", {
        ...details,
        gstNumber: "33ABC",
      }),
    ).error,
  ).toContain("GST number");
  ok(
    await administrator.action("clinic.save", {
      ...details,
      pincode: "638301",
      clinicType: "Clinic",
      description: "QA description",
      gstNumber: "33abcde1234f1z5",
    }),
  );
  expect((await administrator.state()).clinic).toMatchObject({
    pincode: "638301",
    clinicType: "Clinic",
    description: "QA description",
    gstNumber: "33ABCDE1234F1Z5",
  });
  const unauth = await request.newContext({ baseURL });
  expect((await unauth.get("/state")).status()).toBe(401);
  await unauth.dispose();
  for (const blocked of ["/rest", "/rpc", "/groovysh", "/elastic", "/apps"])
    expect((await administrator.context.get(blocked)).status()).toBe(404);
  // Patient history and bill are visible in the real UI; print content uses patient identity.
  await page.goto(`/#/patients/${testPatientId}/history`);
  await page.reload();
  await expect(
    page.getByRole("definition").filter({
      hasText: "Diagnosis: Fictional verification diagnosis",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Fictional amendment for verification.", { exact: false }),
  ).toBeVisible();
  await page.screenshot({
    path: "output/qa/clinical-history.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Bills & balance" }).click();
  await page.getByRole("button", { name: "INV-00001", exact: true }).click();
  await expect(page.locator(".bill-preview")).toContainText(
    "QA patient — fictional",
  );
  await expect(page.locator(".bill-preview")).toContainText("₹1,000.00");
  await page.screenshot({ path: "output/qa/bill.png", fullPage: true });
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".bill-preview")).toBeVisible();
  await page.pdf({
    path: "output/qa/test-invoice.pdf",
    format: "A4",
    printBackground: true,
  });
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Toggle navigation", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Toggle navigation", exact: true })
    .click();
  await expect(page.locator(".sidebar")).toHaveClass(/open/);
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.goto(`/#/patients/${testPatientId}/billing`);
  await expect(page.locator("h1")).toHaveText("QA patient — fictional");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/qa/mobile-patient.png",
    fullPage: true,
    animations: "disabled",
  });
  // Membership revocation applies to an already authenticated session.
  ok(await administrator.action("staff.disable", { userId: receptionId }));
  expect((await reception.state()).ok).toBe(false);
  no(
    await reception.action("patient.save", {
      name: "Forbidden",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Female",
    }),
  );
  // Staff passwords have no strength rule; clinic owners keep the 14-character rule.
  expect(
    no(
      await administrator.action("password.change", {
        oldPassword: password,
        newPassword: "short1!",
        confirmPassword: "short1!",
      }),
    ).error,
  ).toContain("14 characters");
  const newPassword = "pw";
  ok(
    await doctor.action("password.change", {
      oldPassword: password,
      newPassword,
      confirmPassword: newPassword,
    }),
  );
  const changedDoctor = await client(prefix + "_doctor", newPassword);
  expect((await changedDoctor.state()).user.role).toBe("DOCTOR");
  await changedDoctor.context.dispose();
  await doctor.context.dispose();
  await reception.context.dispose();
  expect(errors.filter((e) => !e.includes("403 (Forbidden)"))).toEqual([]);
});
