const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { submitSignIn } = require("./support/sign-in.cjs");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `catalogue-${Date.now()}`;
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
      "bill_care_record",
      "medicine_stock_movement",
      "medicine_batch",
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
test("saved services supply fixed invoice prices, remain clinic scoped and preserve historic bills", async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const a = await tenant("a"),
    b = await tenant("b");
  ok(await a.api.action("clinic.save",{name:"QA catalogue clinic",pharmacyEnabled:"Y"}));
  ok(await b.api.action("clinic.save",{name:"QA other pharmacy",pharmacyEnabled:"Y"}));
  expect((await a.api.state()).services).toEqual([]);
  const patient = ok(
    await a.api.action("patient.save", {
      name: "QA fictional patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  );
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(a.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await page
    .getByRole("link", { name: "Clinic settings", exact: true })
    .click();
  await expect(page.locator("#services-prices")).toHaveCount(0);
  await expect(page.locator("#medicines-prices")).toHaveCount(0);
  await page.getByRole("link", { name: "Treatments", exact: true }).click();
  const card = page.locator("#services-prices");
  await expect(
    card.getByRole("heading", { name: "Treatment list" }),
  ).toBeVisible();
  await card
    .getByRole("button", { name: "Add treatment", exact: true })
    .click();
  await page
    .getByLabel("Treatment name", { exact: true })
    .fill("Root canal treatment");
  await page
    .getByLabel("Description · optional", { exact: true })
    .fill("Fictional test service only");
  const unitPicker = page.getByRole("combobox", { name: "Unit", exact: true });
  await expect(unitPicker).toHaveValue("procedure");
  for (const name of [
    "Tooth",
    "Sitting",
    "Session",
    "Visit",
    "Procedure",
    "Pieces (pcs)",
  ]) {
    await expect(
      unitPicker.getByRole("option", { name, exact: true }),
    ).toHaveCount(1);
  }
  await unitPicker.selectOption("pcs");
  await unitPicker.selectOption("tooth");
  await page.getByLabel("Rate per unit (₹)", { exact: true }).fill("10000");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add treatment", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(card).toContainText("₹10,000.00");
  const service = (await a.api.state()).services[0];
  const foreign = ok(
    await b.api.action("service.save", {
      name: "Root canal treatment",
      unitPrice: 20000,
    }),
  );
  denied(
    await b.api.action("service.save", {
      serviceId: service.serviceId,
      name: "Foreign edit",
      unitPrice: 1,
    }),
  );
  denied(
    await b.api.action("service.status", {
      serviceId: service.serviceId,
      active: "N",
    }),
  );
  denied(
    await a.api.action("service.save", {
      name: "  ROOT   CANAL TREATMENT  ",
      unitPrice: 1,
    }),
  );
  for (const unitPrice of [-1, "0.001", "invalid", 100000000])
    denied(
      await a.api.action("service.save", { name: "Invalid price", unitPrice }),
    );
  denied(await a.api.action("service.save", { name: "", unitPrice: 100 }));
  // Billing staff can use the catalogue but cannot change the owner's rates.
  ok(
    await a.api.action("staff.create", {
      username: `${prefix}-cashier`,
      password,
      displayName: "QA cashier",
      role: "RECEPTION",
    }),
  );
  const cashier = await client(`${prefix}-cashier`);
  expect((await cashier.state()).services).toHaveLength(1);
  denied(
    await cashier.action("service.save", { name: "Forbidden", unitPrice: 1 }),
  );
  denied(
    await cashier.action("service.status", {
      serviceId: service.serviceId,
      active: "N",
    }),
  );
  denied(
    await cashier.action("invoice.create", {
      patientId: patient.id,
      lines: [{ serviceId: foreign.id, quantity: 1 }],
    }),
  );
  denied(
    await cashier.action("invoice.create", {
      patientId: patient.id,
      lines: [{ serviceId: service.serviceId, quantity: 1, unitPrice: 1 }],
    }),
  );
  // Service selection auto-fills immutable rate/name; quantities and manual items still work.
  await page.goto(`/#/patients/${patient.id}/billing`);
  await page
    .getByRole("button", { name: "Create bill", exact: true })
    .first()
    .click();
  await page
    .getByRole("combobox", { name: "Treatment / medicine", exact: true })
    .selectOption(service.serviceId);
  await expect(
    page.getByLabel("Item description", { exact: true }),
  ).toHaveValue("Root canal treatment");
  await expect(
    page.getByLabel("Item description", { exact: true }),
  ).toHaveAttribute("readonly", "");
  await expect(
    page.getByRole("spinbutton", { name: "Unit price", exact: true }),
  ).toHaveValue("10000");
  await expect(
    page.getByRole("spinbutton", { name: "Unit price", exact: true }),
  ).toBeEditable();
  await expect(
    page.getByLabel("Unit", { exact: true }),
  ).toHaveValue("tooth");
  await expect(
    page.getByLabel("Unit", { exact: true }),
  ).toHaveAttribute("readonly", "");
  await page
    .getByRole("spinbutton", { name: "Quantity", exact: true })
    .fill("2");
  await expect(page.locator("#draft-total")).toHaveText("₹20,000.00");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Treatment / medicine", exact: true })
    .nth(1)
    .selectOption("custom");
  await page
    .getByLabel("Item description", { exact: true })
    .nth(1)
    .fill("Fictional one-off charge");
  await page
    .getByRole("spinbutton", { name: "Unit price", exact: true })
    .nth(1)
    .fill("500");
  await expect(page.locator("#draft-total")).toHaveText("₹20,500.00");
  await page.screenshot({
    path: "output/qa/service-invoice-desktop.png",
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/qa/service-invoice-mobile.png",
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Save draft bill", exact: true })
    .click();
  await expect(page.locator(".bill-preview")).toContainText("₹20,500.00");
  let state = await a.api.state();
  const bill = state.invoices.find(
    (invoice) => Number(invoice.total) === 20500,
  );
  const snapshot = state.lines.find(
    (line) =>
      line.invoiceId === bill.invoiceId && line.serviceId === service.serviceId,
  );
  expect(snapshot.description).toBe("Root canal treatment");
  expect(snapshot.unit).toBe("tooth");
  expect(Number(snapshot.unitPrice)).toBe(10000);
  // Future prices do not change an existing draft, issued invoice, or partial balance.
  ok(
    await a.api.action("service.save", {
      serviceId: service.serviceId,
      name: "Root canal treatment updated",
      unit: "session",
      unitPrice: 12000,
    }),
  );
  denied(
    await cashier.action("invoice.create", {
      patientId: patient.id,
      lines: [{ serviceId: service.serviceId, quantity: 1, unitPrice: 10000 }],
    }),
  );
  state = await a.api.state();
  expect(
    Number(
      state.invoices.find((invoice) => invoice.invoiceId === bill.invoiceId)
        .total,
    ),
  ).toBe(20500);
  ok(await cashier.action("invoice.issue", { invoiceId: bill.invoiceId }));
  ok(
    await cashier.action("receipt.create", {
      patientId: patient.id,
      invoiceId: bill.invoiceId,
      amount: 10000,
      method: "Cash",
    }),
  );
  expect(Number((await a.api.state()).balances[patient.id].due)).toBe(10500);
  const fresh = ok(
    await cashier.action("invoice.create", {
      patientId: patient.id,
      lines: [
        {
          serviceId: service.serviceId,
          quantity: 1,
          description: "Client name ignored",
        },
      ],
    }),
  );
  state = await a.api.state();
  expect(
    Number(
      state.invoices.find((invoice) => invoice.invoiceId === fresh.id).total,
    ),
  ).toBe(12000);
  expect(
    state.lines.find((line) => line.invoiceId === fresh.id).description,
  ).toBe("Root canal treatment updated");
  expect(state.lines.find((line) => line.invoiceId === fresh.id).unit).toBe(
    "session",
  );
  // Archival hides a service from staff/new invoices, retaining it for owner/history/reactivation.
  ok(
    await a.api.action("service.status", {
      serviceId: service.serviceId,
      active: "N",
    }),
  );
  ok(
    await a.api.action("service.save", {
      serviceId: service.serviceId,
      name: "Root canal treatment updated",
      unit: "custom unit",
      unitPrice: 12000,
    }),
  );
  expect(
    (await a.api.state()).services.find(
      (item) => item.serviceId === service.serviceId,
    ).active,
  ).toBe("N");
  expect((await cashier.state()).services).toEqual([]);
  denied(
    await cashier.action("invoice.create", {
      patientId: patient.id,
      lines: [{ serviceId: service.serviceId, quantity: 1 }],
    }),
  );
  await page
    .locator(".page-head")
    .getByRole("link", { name: "Back to invoices", exact: true })
    .click();
  await page.reload();
  await page
    .getByRole("button", { name: "Create bill", exact: true })
    .first()
    .click();
  await expect(
    page
      .getByRole("combobox", { name: "Treatment / medicine", exact: true })
      .locator("option"),
  ).toHaveCount(2);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/#/treatments");
  const archivedRow = page
    .locator("#services-prices tr")
    .filter({ hasText: "Root canal treatment updated" });
  await archivedRow
    .getByRole("button", { name: "Reactivate", exact: true })
    .click();
  await expect(archivedRow).toContainText("Active");
  await archivedRow.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Unit", exact: true }),
  ).toHaveValue("custom unit");
  await expect(
    page.getByLabel("Rate per unit (₹)", { exact: true }),
  ).toHaveValue("12000");
  await page.getByLabel("Rate per unit (₹)", { exact: true }).fill("13000");
  await page
    .getByRole("button", { name: "Save treatment", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(archivedRow).toContainText("₹13,000.00");
  state = await a.api.state();
  expect(
    Number(
      state.invoices.find((invoice) => invoice.invoiceId === bill.invoiceId)
        .total,
    ),
  ).toBe(20500);
  expect(
    state.lines.find((line) => line.invoiceLineId === snapshot.invoiceLineId)
      .description,
  ).toBe("Root canal treatment");
  expect(
    state.lines.find((line) => line.invoiceLineId === snapshot.invoiceLineId)
      .unit,
  ).toBe("tooth");
  expect(Number(state.balances[patient.id].due)).toBe(10500);
  // Non-billing accounts do not receive prices; read-only billing cannot create invoices.
  ok(
    await a.api.action("staff.create", {
      username: `${prefix}-doctor`,
      password,
      displayName: "QA doctor",
      role: "DOCTOR",
    }),
  );
  const doctor = await client(`${prefix}-doctor`);
  expect((await doctor.state()).services).toEqual([]);
  denied(
    await doctor.action("service.save", { name: "Forbidden", unitPrice: 1 }),
  );
  ok(
    await a.api.action("staff.create", {
      username: `${prefix}-reader`,
      password,
      displayName: "QA reader",
      role: "RECEPTION",
      permissions: ["billing.view"],
    }),
  );
  const reader = await client(`${prefix}-reader`);
  expect((await reader.state()).services).toHaveLength(1);
  denied(
    await reader.action("invoice.create", {
      patientId: patient.id,
      lines: [{ serviceId: service.serviceId, quantity: 1 }],
    }),
  );
  // Preview sums the same individually rounded line amounts as the backend.
  await page.goto(`/#/patients/${patient.id}/billing`);
  await page
    .getByRole("button", { name: "Create bill", exact: true })
    .first()
    .click();
  for (let index = 0; index < 2; index++) {
    if (index) await page.getByRole("button", { name: "Add item", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Treatment / medicine", exact: true })
      .last()
      .selectOption("custom");
    await page
      .getByRole("textbox", { name: "Item description", exact: true })
      .nth(index)
      .fill("Fictional fractional item");
    await page
      .getByRole("spinbutton", { name: "Quantity", exact: true })
      .nth(index)
      .fill("0.67");
    await page
      .getByRole("spinbutton", { name: "Unit price", exact: true })
      .nth(index)
      .fill("1.50");
  }
  await expect(page.locator("#draft-total")).toHaveText("₹2.02");
  await page
    .getByRole("button", { name: "Save draft bill", exact: true })
    .click();
  await expect(page.locator(".bill-preview")).toContainText("₹2.02");
  await page
    .locator(".page-head")
    .getByRole("link", { name: "Back to invoices", exact: true })
    .click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("link", { name: "Medicines", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Medicines", exact: true }),
  ).toBeVisible();
  await expect(page.locator("#services-prices")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Add first medicine", exact: true })
    .click();
  await page
    .getByLabel("Medicine name", { exact: true })
    .fill("QA fictional medicine");
  await page
    .getByLabel("Strength / details · optional", { exact: true })
    .fill("Catalogue testing only");
  await expect(
    page.getByRole("combobox", { name: "Unit", exact: true }),
  ).toHaveValue("tablet");
  for (const name of [
    "Tablet",
    "Capsule",
    "Strip",
    "Bottle",
    "Millilitre (ml)",
  ]) {
    await expect(
      page
        .getByRole("combobox", { name: "Unit", exact: true })
        .getByRole("option", { name, exact: true }),
    ).toHaveCount(1);
  }
  await page.getByLabel("Rate per unit (₹)", { exact: true }).fill("30");
  await page.getByLabel("Opening stock", { exact: true }).fill("20");
  await page.getByLabel("Batch number", { exact: true }).fill("QA-CATALOGUE");
  await page.getByLabel("Expiry date", { exact: true }).fill(new Date(Date.now()+120*86400000).toISOString().slice(0,10));
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add medicine", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator("#medicines-prices")).toContainText("₹30.00");
  state = await a.api.state();
  const medicine = state.medicines[0];
  expect(medicine.catalogueType).toBe("medicine");
  expect(
    state.services.some((item) => item.serviceId === medicine.serviceId),
  ).toBe(false);
  await page.screenshot({
    path: "output/qa/medicines-desktop.png",
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/qa/medicines-mobile.png",
    animations: "disabled",
  });
  // Both catalogues enforce tenant, type and separate module grants.
  denied(
    await b.api.action("medicine.save", {
      serviceId: medicine.serviceId,
      name: "Foreign medicine",
      unitPrice: 1,
    }),
  );
  denied(
    await b.api.action("medicine.status", {
      serviceId: medicine.serviceId,
      active: "N",
    }),
  );
  denied(
    await a.api.action("service.save", {
      serviceId: medicine.serviceId,
      name: "Wrong catalogue",
      unitPrice: 1,
    }),
  );
  denied(
    await a.api.action("medicine.status", {
      serviceId: service.serviceId,
      active: "N",
    }),
  );
  denied(
    await cashier.action("medicine.save", {
      name: "Forbidden medicine",
      unitPrice: 1,
    }),
  );
  denied(
    await cashier.action("medicine.status", {
      serviceId: medicine.serviceId,
      active: "N",
    }),
  );
  expect((await cashier.state()).medicines).toHaveLength(1);
  // Use a saved medicine on a bill and preserve its original unit and rate.
  await page.goto(`/#/patients/${patient.id}/billing`);
  await page
    .getByRole("button", { name: "Create bill", exact: true })
    .first()
    .click();
  await page
    .getByRole("combobox", { name: "Treatment / medicine", exact: true })
    .selectOption(medicine.serviceId);
  await expect(
    page.getByLabel("Unit", { exact: true }),
  ).toHaveValue("tablet");
  await expect(
    page.getByRole("spinbutton", { name: "Unit price", exact: true }),
  ).toHaveValue("30");
  await page
    .getByRole("spinbutton", { name: "Quantity", exact: true })
    .fill("3");
  await expect(page.locator("#draft-total")).toHaveText("₹90.00");
  await page
    .getByRole("button", { name: "Save draft bill", exact: true })
    .click();
  await expect(page.locator(".bill-preview")).toContainText("₹90.00");
  state = await a.api.state();
  const medicineBill = state.invoices.find(
    (invoice) => Number(invoice.total) === 90,
  );
  const medicineLine = state.lines.find(
    (line) => line.invoiceId === medicineBill.invoiceId,
  );
  expect(medicineLine.catalogueType).toBe("medicine");
  expect(medicineLine.unit).toBe("tablet");
  ok(
    await cashier.action("invoice.issue", {
      invoiceId: medicineBill.invoiceId,
    }),
  );
  ok(
    await cashier.action("receipt.create", {
      patientId: patient.id,
      invoiceId: medicineBill.invoiceId,
      amount: 40,
      method: "Cash",
    }),
  );
  denied(await a.api.action("medicine.save", {
    serviceId: medicine.serviceId, name: "QA fictional medicine updated", unit: "strip", unitPrice: 40,
  }));
  ok(
    await a.api.action("medicine.save", {
      serviceId: medicine.serviceId,
      name: "QA fictional medicine updated",
      unit: "tablet",
      unitPrice: 40,
    }),
  );
  ok(
    await a.api.action("medicine.status", {
      serviceId: medicine.serviceId,
      active: "N",
    }),
  );
  state = await a.api.state();
  expect(
    state.lines.find(
      (line) => line.invoiceLineId === medicineLine.invoiceLineId,
    ).description,
  ).toBe("QA fictional medicine");
  expect(
    Number(
      state.lines.find(
        (line) => line.invoiceLineId === medicineLine.invoiceLineId,
      ).unitPrice,
    ),
  ).toBe(30);
  expect(
    Number(
      state.invoices.find(
        (invoice) => invoice.invoiceId === medicineBill.invoiceId,
      ).due,
    ),
  ).toBe(50);
  expect(Number(state.balances[patient.id].due)).toBe(10550);
  expect((await cashier.state()).medicines).toEqual([]);
  denied(
    await cashier.action("invoice.create", {
      patientId: patient.id,
      lines: [{ serviceId: medicine.serviceId, quantity: 1 }],
    }),
  );
  // Catalogue-only delegates do not receive any patient, clinical or billing data.
  const readerId = state.members.find(
    (member) => member.displayName === "QA reader",
  ).userId;
  ok(
    await a.api.action("staff.update", {
      userId: readerId,
      displayName: "QA reader",
      role: "RECEPTION",
      permissions: ["treatments.manage"],
    }),
  );
  let delegated = await reader.state();
  expect(delegated.user.permissions.sort()).toEqual([
    "treatments.manage",
    "treatments.view",
  ]);
  expect(delegated.services).toHaveLength(1);
  expect(delegated.medicines).toEqual([]);
  for (const key of [
    "patients",
    "members",
    "appointments",
    "visits",
    "invoices",
    "lines",
    "receipts",
  ])
    expect(delegated[key]).toEqual([]);
  ok(
    await reader.action("service.save", {
      name: "QA delegated treatment",
      unit: "visit",
      unitPrice: 100,
    }),
  );
  denied(
    await reader.action("medicine.save", {
      name: "Forbidden medicine",
      unitPrice: 1,
    }),
  );
  ok(
    await a.api.action("staff.update", {
      userId: readerId,
      displayName: "QA reader",
      role: "RECEPTION",
      permissions: ["medicines.manage"],
    }),
  );
  delegated = await reader.state();
  expect(delegated.services).toEqual([]);
  expect(delegated.medicines).toHaveLength(1);
  expect(delegated.patients).toEqual([]);
  ok(
    await reader.action("medicine.status", {
      serviceId: medicine.serviceId,
      active: "Y",
    }),
  );
  denied(
    await reader.action("service.status", {
      serviceId: service.serviceId,
      active: "N",
    }),
  );
  denied(
    await reader.action("invoice.create", {
      patientId: patient.id,
      lines: [{ serviceId: medicine.serviceId, quantity: 1 }],
    }),
  );
  await page
    .locator(".page-head")
    .getByRole("link", { name: "Back to invoices", exact: true })
    .click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/#/settings");
  await page.reload();
  await page
    .locator(".quick-action")
    .filter({ hasText: "QA reader" })
    .getByRole("button", { name: "Edit access", exact: true })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Treatments: Manage", exact: true }),
  ).not.toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Medicines: Manage", exact: true }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  expect(errors).toEqual([]);
});
