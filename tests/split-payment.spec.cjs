const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { submitSignIn } = require("./support/sign-in.cjs");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `split-${Date.now()}`;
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
test("draft saves split methods without collecting; accounts combine bills, items and grouped receipts", async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const a = await tenant("a"),
    b = await tenant("b");
  const p = ok(
    await a.api.action("patient.save", {
      name: "QA split patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  );
  const service = ok(
    await a.api.action("service.save", {
      name: "QA treatment",
      unit: "procedure",
      unitPrice: 15000,
    }),
  );
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(a.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await page.getByRole("button", { name: "Create bill", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Patient", exact: true })
    .selectOption(p.id);
  await page
    .getByRole("combobox", { name: "Treatment / medicine", exact: true })
    .selectOption(service.id);
  await page
    .getByRole("spinbutton", { name: "Unit price", exact: true })
    .fill("12000");
  await page
    .getByLabel("Amount received now (₹)", { exact: true })
    .fill("5000");
  await page
    .getByRole("button", { name: "Split payment", exact: true })
    .click();
  const methods = page.locator(".payment-entry");
  await methods.nth(1).locator("[data-payment-amount]").fill("3000");
  await methods.nth(1).locator("[data-payment-method]").selectOption("UPI");
  await methods.nth(1).locator("[data-payment-reference]").fill("QA-UPI-001");
  await expect(page.locator("#bill-payment")).toHaveText("₹8,000.00");
  await expect(page.locator("#bill-due")).toHaveText("₹4,000.00");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "output/qa/split-bill-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Save draft bill", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Payments to record when issued",
      exact: true,
    }),
  ).toBeVisible();
  let state = await a.api.state();
  const invoice = state.invoices[0];
  expect(invoice.status).toBe("Draft");
  expect(state.receipts).toEqual([]);
  expect(Number(state.balances[p.id].due)).toBe(0);
  expect(
    JSON.parse(invoice.draftPaymentsJson).map((row) => row.method),
  ).toEqual(["Cash", "UPI"]);
  expect(Number(state.services[0].unitPrice)).toBe(15000);
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Payments to record when issued",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Issue bill", exact: true }).click();
  await expect(page.locator(".bill-preview")).toContainText("Due: ₹4,000.00");
  state = await a.api.state();
  expect(state.receipts).toHaveLength(2);
  expect(new Set(state.receipts.map((r) => r.paymentGroupId)).size).toBe(1);
  expect(Number(state.invoices[0].paid)).toBe(8000);
  expect(state.invoices[0].draftPaymentsJson).toBeFalsy();
  await page
    .getByRole("button", { name: "Collect payment", exact: true })
    .click();
  await page.getByLabel("Amount received (₹)", { exact: true }).fill("1000");
  await page
    .getByRole("button", { name: "Split payment", exact: true })
    .click();
  await page
    .locator(".payment-entry")
    .nth(1)
    .locator("[data-payment-amount]")
    .fill("3000");
  await page
    .locator(".payment-entry")
    .nth(1)
    .locator("[data-payment-method]")
    .selectOption("Card");
  await expect(page.locator("#payment-total")).toHaveText("₹4,000.00");
  await page
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await expect(page.locator(".bill-preview")).toContainText("Cash");
  await expect(page.locator(".bill-preview")).toContainText("Card");
  await expect(page.locator(".print-total")).toContainText("₹4,000.00");
  await page.screenshot({
    path: "output/qa/split-receipt.png",
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Patient bills", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Payments & receipts", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Charges", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add charges", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: "Cash + UPI", exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "Cash + Card", exact: true }),
  ).toBeVisible();
  state = await a.api.state();
  expect(Number(state.balances[p.id].due)).toBe(0);
  expect(state.receipts).toHaveLength(4);
  for (const payments of [
    [
      { amount: 1, method: "Cash" },
      { amount: 2, method: "Invalid" },
    ],
    [{ amount: -1, method: "Cash" }],
    [{ amount: "1.001", method: "UPI" }],
    Array.from({ length: 11 }, () => ({ amount: 1, method: "Cash" })),
  ])
    denied(
      await a.api.action("receipt.create", {
        patientId: p.id,
        invoiceId: invoice.invoiceId,
        payments,
      }),
    );
  denied(
    await b.api.action("receipt.create", {
      patientId: p.id,
      payments: [{ amount: 1, method: "Cash" }],
    }),
  );
  expect((await a.api.state()).receipts).toHaveLength(4);
  const key = crypto.randomUUID(),
    payload = {
      patientId: p.id,
      lines: [
        {
          serviceId: service.id,
          catalogueUnitPrice: 15000,
          unitPrice: 10000,
          quantity: 1,
        },
      ],
      payments: [
        { amount: 2000, method: "Cash" },
        { amount: 3000, method: "UPI" },
      ],
      useAdvance: false,
    };
  const results = await Promise.all([
    a.api.action("invoice.checkout", payload, key),
    a.api.action("invoice.checkout", payload, key),
  ]);
  results.forEach(ok);
  expect(results[0].id).toBe(results[1].id);
  state = await a.api.state();
  expect(state.receipts).toHaveLength(6);
  expect(
    Number(state.invoices.find((i) => i.invoiceId === results[0].id).due),
  ).toBe(5000);
  ok(
    await a.api.action("receipt.create", {
      patientId: p.id,
      payments: [
        { amount: 100, method: "Cash" },
        { amount: 200, method: "UPI" },
      ],
    }),
  );
  expect(Number((await a.api.state()).balances[p.id].advance)).toBe(300);
  await page.reload();
  await expect(page.locator("#toast")).not.toHaveClass(/show/);
  await page.screenshot({
    path: "output/qa/account-unified-desktop.png",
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
    path: "output/qa/account-unified-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  expect(errors).toEqual([]);
});
