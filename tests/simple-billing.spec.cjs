const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const { submitSignIn } = require("./support/sign-in.cjs");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `simple-${Date.now()}`;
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
    get: (path) => context.get(path),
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
      "clinic_letterhead",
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
test("one full-page bill save issues the invoice and payment; Billing has only Invoices and Accounts", async ({
  page,
  browser,
}) => {
  test.setTimeout(240000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const a = await tenant("a"),
    b = await tenant("b");
  const p = ok(
    await a.api.action("patient.save", {
      name: "QA simple bill patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  );
  const service = ok(
    await a.api.action("service.save", {
      name: "QA root canal",
      unit: "tooth",
      unitPrice: 20000,
    }),
  );
  ok(
    await a.api.action("receipt.create", {
      patientId: p.id,
      amount: 2000,
      method: "Cash",
    }),
  );
  ok(
    await a.api.action("charge.create", {
      patientId: p.id,
      lines: [
        { description: "QA existing charge", unitPrice: 500, quantity: 1 },
      ],
    }),
  );
  for (const payload of [
    {
      patientId: p.id,
      lines: [{ description: "QA invalid", unitPrice: 100, quantity: 1 }],
      paymentAmount: -1,
    },
    {
      patientId: p.id,
      lines: [{ description: "QA invalid", unitPrice: 100, quantity: 1 }],
      paymentAmount: 1,
      paymentMethod: "Invalid",
    },
    {
      patientId: p.id,
      lines: [{ description: "QA invalid", unitPrice: 100, quantity: 1 }],
      useAdvance: "yes",
    },
  ])
    denied(await a.api.action("invoice.checkout", payload));
  denied(
    await b.api.action("invoice.checkout", {
      patientId: p.id,
      lines: [{ description: "Foreign", unitPrice: 1, quantity: 1 }],
      paymentAmount: 1,
      paymentMethod: "Cash",
    }),
  );
  expect((await a.api.state()).invoices).toHaveLength(0);
  expect((await a.api.state()).receipts).toHaveLength(1);
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(a.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Invoices", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".billing-subnav a")).toHaveText([
    "Invoices",
    "Accounts",
  ]);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(
    nav.getByRole("link", { name: "Payments", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Hide menu", exact: true }).click();
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".sidebar")).toHaveAttribute("aria-hidden", "true");
  await expect(
    page.getByRole("button", { name: "Show menu", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect
    .poll(() =>
      page.locator(".app-shell").evaluate((el) => el.getBoundingClientRect().x),
    )
    .toBe(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Show menu", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "output/qa/menu-hidden.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Show menu", exact: true }).click();
  await expect(page.locator(".sidebar")).toBeVisible();
  await page.getByRole("button", { name: "Create bill", exact: true }).click();
  await expect(page).toHaveURL(/\/billing\/invoices\/new$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#bill-form")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Patient", exact: true })
    .selectOption(p.id);
  await page
    .getByRole("combobox", { name: "Treatment / medicine", exact: true })
    .selectOption(service.id);
  await page
    .getByLabel("Amount received now (₹)", { exact: true })
    .fill("10000");
  await expect(page.locator("#draft-total")).toHaveText("₹20,000.00");
  await expect(page.locator("#bill-advance")).toHaveText("₹2,000.00");
  await expect(page.locator("#bill-due")).toHaveText("₹8,000.00");
  // Refreshing data while the full-page form is open must preserve reviewed values.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.getByLabel("Amount received now (₹)", { exact: true }),
  ).toHaveValue("10000");
  await expect(page.locator("#bill-due")).toHaveText("₹8,000.00");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "output/qa/create-bill-full-page.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/qa/create-bill-full-page-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(
    page.locator(".invoice-detail-page .bill-preview"),
  ).toContainText("Due: ₹8,000.00");
  let state = await a.api.state();
  const invoice = state.invoices.find((i) => Number(i.total) === 20000);
  expect(invoice.status).toBe("Issued");
  expect(Number(invoice.paid)).toBe(12000);
  expect(Number(invoice.due)).toBe(8000);
  expect(state.receipts).toHaveLength(2);
  expect(Number(state.balances[p.id].advance)).toBe(0);
  expect(Number(state.balances[p.id].billable)).toBe(500);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".bill-preview")).toBeVisible();
  await page.pdf({
    path: "output/qa/simple-bill.pdf",
    format: "A4",
    printBackground: true,
  });
  await page.emulateMedia({ media: "screen" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("link", { name: "Open account", exact: true }).click();
  await page.getByRole("button", { name: "Create bill", exact: true }).click();
  await expect(page.locator("#bill-lines .item")).toHaveCount(0);
  await expect(page.locator("#draft-total")).toHaveText("₹500.00");
  await page.getByLabel("Amount received now (₹)", { exact: true }).fill("500");
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(
    page.locator(".invoice-detail-page .bill-preview"),
  ).toContainText("₹500.00");
  state = await a.api.state();
  expect(state.invoices.find((i) => Number(i.total) === 500).status).toBe(
    "Issued",
  );
  expect(Number(state.invoices.find((i) => Number(i.total) === 500).due)).toBe(
    0,
  );
  expect(Number(state.balances[p.id].billable)).toBe(0);
  await page
    .locator(".page-head")
    .getByRole("link", { name: "Back to invoices", exact: true })
    .click();
  await page.getByRole("button", { name: "Create bill", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Patient", exact: true })
    .selectOption(p.id);
  await page
    .getByRole("combobox", { name: "Treatment / medicine", exact: true })
    .selectOption("custom");
  await page
    .getByRole("textbox", { name: "Item description", exact: true })
    .fill("QA unpaid bill");
  await page
    .getByRole("spinbutton", { name: "Unit price", exact: true })
    .fill("100");
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(
    page.locator(".invoice-detail-page .bill-preview"),
  ).toContainText("Due: ₹100.00");
  const unpaid = (await a.api.state()).invoices.find(
    (i) => Number(i.total) === 100,
  );
  expect(unpaid.status).toBe("Issued");
  expect(Number(unpaid.paid)).toBe(0);
  // Billing managers can choose a visit rate without rewriting the treatment master.
  await page
    .locator(".page-head")
    .getByRole("link", { name: "Back to invoices", exact: true })
    .click();
  await page.getByRole("button", { name: "Create bill", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Patient", exact: true })
    .selectOption(p.id);
  await page
    .getByRole("combobox", { name: "Treatment / medicine", exact: true })
    .selectOption(service.id);
  await expect(
    page.getByRole("spinbutton", { name: "Unit price", exact: true }),
  ).toBeEditable();
  await page
    .getByRole("spinbutton", { name: "Unit price", exact: true })
    .fill("15000");
  await page
    .getByLabel("Amount received now (₹)", { exact: true })
    .fill("10000");
  await expect(page.locator("#draft-total")).toHaveText("₹15,000.00");
  await expect(page.locator("#bill-due")).toHaveText("₹5,000.00");
  await page.screenshot({
    path: "output/qa/edit-bill-rate.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(
    page.locator(".invoice-detail-page .bill-preview"),
  ).toContainText("Due: ₹5,000.00");
  state = await a.api.state();
  const override = state.invoices.find((i) => Number(i.total) === 15000);
  const overriddenLine = state.lines.find(
    (line) => line.invoiceId === override.invoiceId,
  );
  expect(Number(overriddenLine.unitPrice)).toBe(15000);
  expect(Number(overriddenLine.catalogueUnitPrice)).toBe(20000);
  expect(
    Number(
      state.services.find((item) => item.serviceId === service.id).unitPrice,
    ),
  ).toBe(20000);
  for (const unitPrice of [-1, "invalid", "1.001", 100000000])
    denied(
      await a.api.action("invoice.checkout", {
        patientId: p.id,
        lines: [
          {
            serviceId: service.id,
            catalogueUnitPrice: 20000,
            unitPrice,
            quantity: 1,
          },
        ],
      }),
    );
  denied(
    await a.api.action("invoice.checkout", {
      patientId: p.id,
      lines: [
        {
          serviceId: service.id,
          catalogueUnitPrice: 19000,
          unitPrice: 15000,
          quantity: 1,
        },
      ],
    }),
  );
  // Replayed checkout produces one invoice and one receipt, including on concurrent attempts.
  const key = crypto.randomUUID(),
    payload = {
      patientId: p.id,
      lines: [
        { description: "QA retry-safe bill", unitPrice: 1000, quantity: 1 },
      ],
      paymentAmount: 250,
      paymentMethod: "UPI",
      useAdvance: false,
    };
  const responses = await Promise.all([
    a.api.action("invoice.checkout", payload, key),
    a.api.action("invoice.checkout", payload, key),
  ]);
  responses.forEach(ok);
  expect(responses[0].id).toBe(responses[1].id);
  state = await a.api.state();
  expect(
    state.invoices.filter((i) => i.invoiceId === responses[0].id),
  ).toHaveLength(1);
  expect(
    Number(state.invoices.find((i) => i.invoiceId === responses[0].id).due),
  ).toBe(750);
  expect(state.receipts.filter((r) => Number(r.amount) === 250)).toHaveLength(
    1,
  );
  const surplus = ok(
    await a.api.action("invoice.checkout", {
      patientId: p.id,
      lines: [{ description: "QA overpayment", unitPrice: 100, quantity: 1 }],
      paymentAmount: 150,
      paymentMethod: "Cash",
      useAdvance: false,
    }),
  );
  state = await a.api.state();
  expect(
    Number(state.invoices.find((i) => i.invoiceId === surplus.id).due),
  ).toBe(0);
  expect(Number(state.balances[p.id].advance)).toBe(50);
  ok(
    await a.api.action("staff.create", {
      username: `${prefix}-reader`,
      password,
      displayName: "QA bill reader",
      role: "RECEPTION",
      permissions: ["billing.view"],
    }),
  );
  const reader = await client(`${prefix}-reader`);
  denied(await reader.action("invoice.checkout", payload));
  denied(
    await reader.action("invoice.checkout", {
      patientId: p.id,
      lines: [
        {
          serviceId: service.id,
          catalogueUnitPrice: 20000,
          unitPrice: 15000,
          quantity: 1,
        },
      ],
    }),
  );
  const context = await browser.newContext();
  try {
    const view = await context.newPage();
    await view.goto("/");
    await view.getByLabel("Username", { exact: true }).fill(`${prefix}-reader`);
    await view.getByLabel("Password", { exact: true }).fill(password);
    await submitSignIn(view);
    await expect(
      view.getByRole("heading", { name: "Patients", exact: true }),
    ).toBeVisible();
    await view.goto("/#/billing/invoices/new");
    await expect(
      view.getByRole("heading", {
        name: "Billing access restricted",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      view.getByRole("button", { name: "Save bill", exact: true }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
  expect(errors).toEqual([]);
});

test("bills and receipts print the clinic first, with a choice of A4 template", async ({ page }) => {
  test.setTimeout(120000);
  const clinic = await tenant("print"),
    act = async (name, payload) => ok(await clinic.api.action(name, payload));
  await act("clinic.save", { name: "QA Print Clinic", phone: "9876543210", address: "12 Test Street", pincode: "600001", gstNumber: "33ABCDE1234F1Z5" });
  const p = await act("patient.save", { name: "QA print patient", phone: "9876543211", birthDate: "1990-01-01", sex: "Male" });
  const line = (n) => ({ description: `QA care ${n}`, quantity: 1, unitPrice: 500 });
  const short = await act("invoice.checkout", { patientId: p.id, lines: [line(1), line(2)], paymentAmount: 200, paymentMethod: "Cash" });
  const long = await act("invoice.checkout", { patientId: p.id, lines: Array.from({ length: 30 }, (_, n) => line(n + 1)) });
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(clinic.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await page.goto(`${baseURL}/#/billing/invoices/${short.id}`);
  const sheet = page.locator(".bill-preview"),
    choice = page.getByLabel("Print template", { exact: true });
  const pdf = async (name) => {
    const file = await page.pdf({ path: `output/qa/print-${name}.pdf`, preferCSSPageSize: true, printBackground: true });
    return (file.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length;
  };
  await expect(sheet.locator(".print-head")).toContainText("QA Print Clinic");
  await expect(sheet.locator(".print-head")).not.toContainText("Idea HMS");
  await expect(sheet.locator(".wordmark")).toHaveCount(0);
  await expect(sheet.locator(".bill-footer")).toHaveText("Idea HMS by Ideastone Technologies");
  for (const template of ["classic", "centred", "compact", "letterhead"]) {
    await choice.selectOption(template);
    await expect(sheet).toHaveAttribute("data-template", template);
    await expect(sheet).toContainText("GSTIN: 33ABCDE1234F1Z5");
    expect(await pdf(template)).toBe(1);
  }
  await expect(sheet.locator(".bill-clinic-details")).toBeHidden();
  // The printed page title names the bill, then the screen title comes back.
  const before = await page.title();
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  expect(await page.title()).toMatch(/ · QA Print Clinic$/);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  expect(await page.title()).toBe(before);
  // A choice made on one bill does not change the clinic default.
  await page.reload();
  await expect(choice).toHaveValue("classic");
  await page.goto(`${baseURL}/#/billing/invoices/${long.id}`);
  await expect(sheet).toContainText("QA care 30");
  expect(await pdf("long-classic")).toBe(2);
  await choice.selectOption("compact");
  // The largest bill the server accepts still fits one page.
  expect(await pdf("long-compact")).toBe(1);
  await page.goto(`${baseURL}/#/billing/accounts/${p.id}/payments`);
  await page.locator('[data-action="receipt-view"],[data-action="receipt"]').first().click();
  await expect(page.locator(".drawer .bill-footer")).toBeVisible();
  await expect(choice).toHaveValue("compact");
  expect(await pdf("receipt")).toBe(1);
});

test("choosing the same treatment again raises its quantity instead of adding a second line", async ({ page }) => {
  const clinic = await tenant("same"),
    act = async (name, payload) => ok(await clinic.api.action(name, payload));
  const p = await act("patient.save", { name: "QA same item", phone: "9876543212", birthDate: "1990-01-01", sex: "Male" });
  await act("clinic.save", { name: "QA same item clinic", pharmacyEnabled: "Y" });
  const tablet = await act("medicine.save", { name: "QA same tablet", unitPrice: 10, openingStock: 50, batchNumber: "QA-SAME", expiryDate: "2099-12-31" });
  const canal = await act("service.save", { name: "QA same root canal", unit: "procedure", unitPrice: 15000 });
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(clinic.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await page.goto("/#/billing/invoices/new");
  await page.getByRole("combobox", { name: "Patient", exact: true }).selectOption(p.id);
  const items = page.getByRole("combobox", { name: "Treatment / medicine", exact: true }),
    quantity = page.getByLabel("Quantity", { exact: true }),
    rate = page.getByLabel("Unit price", { exact: true }),
    add = page.getByRole("button", { name: "Add item", exact: true });
  await items.selectOption(canal.id);
  await add.click();
  await items.nth(1).selectOption(canal.id);
  await expect(items).toHaveCount(1);
  await expect(quantity).toHaveValue("2");
  await expect(page.locator("#toast")).toContainText("already on this bill");
  await expect(page.locator("#draft-total")).toHaveText("₹30,000.00");
  // A different rate for the same treatment is a deliberate second line.
  await rate.fill("12000");
  await add.click();
  await items.nth(1).selectOption(canal.id);
  await expect(items).toHaveCount(2);
  await expect(page.locator("#draft-total")).toHaveText("₹39,000.00");
  // The same medicine may be sold twice with different directions.
  await add.click();
  await items.nth(2).selectOption(tablet.id);
  await add.click();
  await items.nth(3).selectOption(tablet.id);
  await expect(items).toHaveCount(4);
  await expect(page.locator(".bill-rx-row")).toHaveCount(2);
  // "Other item" is typed in the same row, where the list was.
  await add.click();
  const listBox = await items.nth(4).boundingBox();
  await items.nth(4).selectOption("custom");
  const name = page.getByRole("textbox", { name: "Item description", exact: true });
  await expect(name).toHaveCount(1);
  await expect(name).toBeFocused();
  const nameBox = await name.boundingBox(),
    rateBox = await rate.nth(4).boundingBox();
  expect(Math.abs(nameBox.x - listBox.x)).toBeLessThan(2);
  expect(Math.abs(nameBox.y - rateBox.y)).toBeLessThan(2);
  await expect(page.getByRole("textbox", { name: "Unit", exact: true })).toHaveCount(0);
  await name.fill("QA typed consultation");
  await rate.nth(4).fill("500");
  await page.screenshot({ path: "output/qa/other-item.png" });
  await page.setViewportSize({ width: 360, height: 760 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await name.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "output/qa/other-item-phone.png", animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator("#draft-total")).toHaveText("₹39,520.00");
  await page.getByRole("button", { name: "Save bill", exact: true }).click();
  await expect(page.locator(".invoice-detail-page .print-total")).toContainText("₹39,520.00");
  const lines = (await clinic.api.state()).lines.map((l) => [Number(l.quantity), Number(l.unitPrice)]);
  expect(lines).toHaveLength(5);
  expect(lines).toEqual(expect.arrayContaining([[2, 12000], [1, 15000], [1, 10], [1, 500]]));
});

test("the owner's bill print design applies to every bill, for every member", async ({ page, browser }) => {
  test.setTimeout(120000);
  const clinic = await tenant("design"),
    act = async (name, payload) => ok(await clinic.api.action(name, payload));
  const design = { paper: "a4", template: "centred", color: "#7a1f3d", footer: "Get well soon.\nOpen 9 to 6" };
  const png = `data:image/png;base64,${fs.readFileSync("tests/fixtures/clinical-valid.png").toString("base64")}`;
  // Only owners may change it, and only with values that print.
  await act("staff.create", { username: `${prefix}-desk`, displayName: "QA desk", role: "RECEPTION", password });
  const desk = await client(`${prefix}-desk`);
  denied(await desk.action("clinic.print.save", design));
  for (const bad of [
    { template: "poster" },
    { paper: "a3" },
    { paper: "80mm" },
    { paper: "a4", template: "roll" },
    { letterheadHeader: "https://example.com/head.png" },
    { letterheadFooter: `data:image/png;base64,${"A".repeat(400000)}` },
    { color: "red" },
    { color: "#ffff99" },
    { footer: "x".repeat(301) },
    { logo: "https://example.com/logo.png" },
    { logo: "data:image/svg+xml;base64,PHN2Zy8+" },
    { logo: `data:image/png;base64,${Buffer.from("not an image").toString("base64")}` },
    { logo: png.replace("image/png", "image/jpeg") },
    { logo: `data:image/png;base64,${"A".repeat(80000)}` },
  ])
    denied(await clinic.api.action("clinic.print.save", { ...design, ...bad }));
  expect((await clinic.api.state()).clinic.billTemplate ?? null).toBeNull();

  const p = await act("patient.save", { name: "QA design patient", phone: "9876543213", birthDate: "1990-01-01", sex: "Male" });
  const bill = await act("invoice.checkout", { patientId: p.id, lines: [{ description: "QA design care", quantity: 1, unitPrice: 500 }], paymentAmount: 500, paymentMethod: "Cash" });
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(clinic.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await page.goto("/#/settings");
  const card = page.locator("section.card", { has: page.getByRole("heading", { name: "Bill print design", exact: true }) });
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  const drawer = page.getByRole("dialog"),
    preview = drawer.locator(".bill-preview");
  // A file that is not an image is refused before anything is saved.
  await drawer.locator('[data-image="logo"] input').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(drawer.getByRole("alert")).toContainText("could not be read");
  await drawer.locator('[data-image="logo"] input').setInputFiles("tests/fixtures/clinical-large.png");
  await expect(preview.locator(".bill-logo")).toBeVisible();
  await drawer.getByLabel("Default template", { exact: true }).selectOption("centred");
  await drawer.getByLabel("Colour", { exact: true }).fill(design.color);
  await drawer.getByLabel("Message at the end of the bill · optional", { exact: true }).fill(design.footer);
  await expect(preview).toHaveAttribute("data-template", "centred");
  await expect(preview).toContainText("Get well soon.");
  await expect(preview.locator(".bill-clinic h2")).toHaveCSS("color", "rgb(122, 31, 61)");
  await page.screenshot({ path: "output/qa/design-form.png", animations: "disabled" });
  // On a phone the logo sits above the clinic name instead of squeezing it.
  await page.setViewportSize({ width: 360, height: 760 });
  expect(await drawer.locator(".drawer-body").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const logoBox = await preview.locator(".bill-logo").boundingBox(),
    nameBox = await preview.locator(".bill-clinic h2").boundingBox();
  expect(nameBox.y).toBeGreaterThanOrEqual(logoBox.y + logoBox.height);
  await preview.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "output/qa/design-phone.png", animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 860 });
  await drawer.getByRole("button", { name: "Save print design", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(card.locator(".bill-logo")).toBeVisible();
  await page.screenshot({ path: "output/qa/design-card.png", animations: "disabled" });
  let saved = (await clinic.api.state()).clinic;
  expect(saved).toMatchObject({ billTemplate: "centred", billColor: design.color, billFooter: design.footer });
  expect(saved.billLogo.length).toBeLessThanOrEqual(80000);
  // Other edits leave the design alone, and a design saved without a logo field keeps the logo.
  await act("clinic.save", { name: "QA design clinic renamed" });
  await act("clinic.print.save", design);
  expect((await clinic.api.state()).clinic.billLogo).toBe(saved.billLogo);

  const context = await browser.newContext();
  try {
    const view = await context.newPage();
    await view.goto("/");
    await view.getByLabel("Username", { exact: true }).fill(`${prefix}-desk`);
    await view.getByLabel("Password", { exact: true }).fill(password);
    await submitSignIn(view);
    await expect(view.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
    await view.goto(`/#/billing/invoices/${bill.id}`);
    const sheet = view.locator(".bill-preview");
    await expect(view.getByLabel("Print template", { exact: true })).toHaveValue("centred");
    await expect(sheet.locator(".bill-logo")).toBeVisible();
    await expect(sheet.locator(".bill-message")).toHaveText(design.footer);
    await expect(sheet.locator(".bill-clinic h2")).toHaveCSS("color", "rgb(122, 31, 61)");
    for (const template of ["classic", "centred", "compact", "letterhead"]) {
      await view.getByLabel("Print template", { exact: true }).selectOption(template);
      const file = await view.pdf({ path: `output/qa/design-${template}.pdf`, preferCSSPageSize: true, printBackground: true });
      expect((file.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length).toBe(1);
    }
    await expect(sheet.locator(".bill-logo")).toBeHidden();
    await view.goto("/#/settings");
    await expect(view.getByRole("heading", { name: "Bill print design", exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  await drawer.getByRole("button", { name: "Remove logo", exact: true }).click();
  await drawer.getByRole("button", { name: "Save print design", exact: true }).click();
  await expect(card).toContainText("No logo added");
  expect((await clinic.api.state()).clinic.billLogo ?? null).toBeNull();
});

test("letterhead images and every paper size print at their own size", async ({ page }) => {
  test.setTimeout(150000);
  const clinic = await tenant("paper"),
    other = await tenant("paper2"),
    act = async (name, payload) => ok(await clinic.api.action(name, payload));
  await act("clinic.save", { name: "QA Paper Clinic", phone: "9876543210", address: "12 Test Street", pincode: "600001", gstNumber: "33ABCDE1234F1Z5" });
  const p = await act("patient.save", { name: "QA paper patient", phone: "9876543215", birthDate: "1990-01-01", sex: "Male" });
  const line = (n) => ({ description: `QA root canal treatment ${n}`, quantity: 2, unitPrice: 1500 });
  const short = await act("invoice.checkout", { patientId: p.id, lines: [line(1), line(2)], paymentAmount: 200, paymentMethod: "Cash" });
  const long = await act("invoice.checkout", { patientId: p.id, lines: Array.from({ length: 30 }, (_, n) => line(n + 1)) });
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(clinic.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  const picture = async (width, height, text) =>
    Buffer.from(
      await page.evaluate(
        ([width, height, text]) => {
          const canvas = Object.assign(document.createElement("canvas"), { width, height }),
            paint = canvas.getContext("2d");
          paint.fillStyle = "#dbeafe";
          paint.fillRect(0, 0, width, height);
          paint.fillStyle = "#1e3a8a";
          paint.font = `bold ${height / 3}px sans-serif`;
          paint.fillText(text, 60, height / 1.7);
          return canvas.toDataURL("image/png").split(",")[1];
        },
        [width, height, text],
      ),
      "base64",
    );
  const head = await picture(2400, 500, "QA LETTERHEAD"),
    foot = await picture(2400, 200, "QA letterhead footer");
  await page.goto("/#/settings");
  const card = page.locator("section.card", { has: page.getByRole("heading", { name: "Bill print design", exact: true }) });
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  const drawer = page.getByRole("dialog"),
    preview = drawer.locator(".bill-preview");
  // Letterhead uploads appear only for the letterhead template.
  await expect(drawer.getByLabel("Letterhead header image", { exact: true })).toBeHidden();
  await drawer.getByLabel("Default template", { exact: true }).selectOption("letterhead");
  await expect(drawer.getByLabel("Clinic logo · optional", { exact: true })).toBeHidden();
  await drawer.getByLabel("Letterhead header image", { exact: true }).setInputFiles({ name: "head.png", mimeType: "image/png", buffer: head });
  await drawer.getByLabel("Letterhead footer image · optional", { exact: true }).setInputFiles({ name: "foot.png", mimeType: "image/png", buffer: foot });
  await expect(preview.locator(".letterhead-image")).toHaveCount(2);
  await page.screenshot({ path: "output/qa/paper-form.png", animations: "disabled" });
  await drawer.getByRole("button", { name: "Save print design", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  await expect(card).toContainText("Own letterhead");
  // Saving other settings does not pick a colour for the owner.
  await expect(card).toContainText("Standard");
  expect((await clinic.api.state()).clinic.billColor ?? null).toBeNull();
  // The workspace carries only a version; each clinic can load only its own image.
  const saved = (await clinic.api.state()).clinic;
  expect(saved.letterheadHeader).toMatch(/^[0-9a-f-]{36}$/);
  const load = (path) => page.evaluate(async (path) => { const r = await fetch(path); return [r.status, r.headers.get("content-type")]; }, path);
  expect(await load("/letterhead?part=header")).toEqual([200, "image/png"]);
  expect((await load("/letterhead?part=other"))[0]).toBe(404);
  expect((await other.api.get("/letterhead?part=header")).status()).toBe(404);

  const sheet = page.locator(".bill-preview"),
    size = page.getByLabel("Paper size", { exact: true }),
    template = page.getByLabel("Print template", { exact: true });
  const print = async (name) => {
    const file = (await page.pdf({ path: `output/qa/paper-${name}.pdf`, preferCSSPageSize: true, printBackground: true })).toString("latin1");
    const box = file.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/);
    return { pages: (file.match(/\/Type\s*\/Page\b/g) || []).length, width: Math.round((box[1] * 25.4) / 72), height: Math.round((box[2] * 25.4) / 72) };
  };
  const loaded = () => expect.poll(() => sheet.locator(".letterhead-image").evaluateAll((all) => all.every((i) => i.complete && i.naturalWidth > 0))).toBe(true);
  await page.goto(`/#/billing/invoices/${short.id}`);
  await expect(size).toHaveValue("a4");
  await expect(template).toHaveValue("letterhead");
  await loaded();
  await expect(sheet.locator(".letterhead-image").first()).toBeVisible();
  await expect(sheet.locator(".bill-clinic-details")).toBeHidden();
  expect(await print("a4-letterhead")).toEqual({ pages: 1, width: 210, height: 297 });
  await size.selectOption("a5");
  await expect(template).toHaveValue("letterhead");
  for (const name of ["letterhead", "classic", "centred", "compact"]) {
    await template.selectOption(name);
    expect(await print(`a5-${name}`)).toEqual({ pages: 1, width: 148, height: 210 });
  }
  for (const [paper, width] of [["80mm", 80], ["58mm", 58]]) {
    await size.selectOption(paper);
    await expect(template.locator("option")).toHaveText(["Standard", "Text only, no logo"]);
    await expect(template).toHaveValue("roll");
    await expect(sheet.locator(".letterhead-image").first()).toBeHidden();
    await expect(sheet.locator(".roll-only").first()).toBeVisible();
    expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const roll = await print(`roll-${paper}`);
    expect(roll).toMatchObject({ pages: 1, width });
  }
  // Going back from a roll returns to the clinic's own template, not to Classic.
  await size.selectOption("a4");
  await expect(template).toHaveValue("letterhead");
  await size.selectOption("58mm");
  // However long the bill is, a roll prints it as one piece.
  await page.goto(`/#/billing/invoices/${long.id}`);
  await expect(sheet).toContainText("treatment 30");
  await expect(size).toHaveValue("58mm");
  const roll = await print("roll-long");
  expect(roll).toMatchObject({ pages: 1, width: 58 });
  expect(roll.height).toBeGreaterThan(297);
  await page.goto(`/#/billing/accounts/${p.id}/payments`);
  await page.locator('[data-action="receipt-view"],[data-action="receipt"]').first().click();
  await expect(sheet.first()).toBeVisible();
  expect(await print("roll-receipt")).toMatchObject({ pages: 1, width: 58 });
});
