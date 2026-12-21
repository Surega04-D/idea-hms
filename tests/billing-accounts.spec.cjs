const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { submitSignIn } = require("./support/sign-in.cjs");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `accounts-${Date.now()}`;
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
test("Billing accounts keep charges, invoice dues, partial payments and advances separate", async ({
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
      name: "QA account patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  );
  const other = ok(
    await a.api.action("patient.save", {
      name: "QA second patient",
      phone: "0000000000",
      birthDate: "1990-01-15",
      sex: "Unknown",
    }),
  );
  const foreignPatient = ok(
    await b.api.action("patient.save", {
      name: "QA foreign patient",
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
  const old = ok(
    await a.api.action("invoice.create", {
      patientId: p.id,
      lines: [
        { description: "QA previous treatment", unitPrice: 1000, quantity: 1 },
      ],
    }),
  );
  ok(await a.api.action("invoice.issue", { invoiceId: old.id }));
  ok(
    await a.api.action("receipt.create", {
      patientId: p.id,
      invoiceId: old.id,
      amount: 1000,
      method: "Cash",
    }),
  );
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(a.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await page.getByRole("link", { name: "Billing", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Invoices", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Accounts", exact: true })
    .click();
  for (const name of ["Invoices", "Accounts"])
    await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  const row = page.locator(`[data-account-id="${p.id}"]`);
  await expect(row).toContainText("QA previous treatment");
  await expect(row).toContainText("₹1,000.00");
  await page
    .getByRole("searchbox", { name: "Search accounts", exact: true })
    .fill("no matching account");
  await expect(
    page.getByRole("heading", { name: "No accounts found", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search accounts", exact: true })
    .fill("");
  await page
    .getByRole("combobox", { name: "Account filter", exact: true })
    .selectOption("due");
  await expect(
    page.getByRole("heading", { name: "No accounts found", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Account filter", exact: true })
    .selectOption("all");
  await row.getByRole("link", { name: "Open account", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "QA account patient · Account",
      exact: true,
    }),
  ).toBeVisible();
  ok(
    await a.api.action("charge.create", {
      patientId: p.id,
      lines: [{ serviceId: service.id, quantity: 1 }],
    }),
  );
  await page.reload();
  let state = await a.api.state();
  const charge = state.charges[0];
  expect(Number(state.balances[p.id].billable)).toBe(20000);
  expect(Number(state.balances[p.id].due)).toBe(0);
  // Saved account charges retain the agreed price, even if the catalogue changes before invoicing.
  ok(
    await a.api.action("service.save", {
      serviceId: service.id,
      name: "QA root canal new rate",
      unit: "session",
      unitPrice: 21000,
    }),
  );
  const extra = ok(
    await a.api.action("charge.create", {
      patientId: p.id,
      lines: [
        {
          description: "QA follow-up charge",
          unit: "visit",
          unitPrice: 500,
          quantity: 1,
        },
      ],
    }),
  );
  denied(
    await a.api.action("invoice.create", {
      patientId: p.id,
      chargeIds: [charge.chargeId, charge.chargeId],
    }),
  );
  denied(
    await a.api.action("invoice.create", {
      patientId: other.id,
      chargeIds: [charge.chargeId],
    }),
  );
  denied(
    await b.api.action("invoice.create", {
      patientId: foreignPatient.id,
      chargeIds: [charge.chargeId],
    }),
  );
  denied(
    await b.api.action("charge.cancel", {
      chargeId: charge.chargeId,
      reason: "Foreign charge",
    }),
  );
  denied(
    await a.api.action("charge.create", {
      patientId: foreignPatient.id,
      lines: [{ description: "Foreign", quantity: 1, unitPrice: 1 }],
    }),
  );
  denied(
    await a.api.action("invoice.create", {
      patientId: p.id,
      chargeIds: [charge.chargeId],
      lines: [{ description: "Tampered", quantity: 1, unitPrice: -1 }],
    }),
  );
  await page.reload();
  await page.getByRole("button", { name: "Create bill", exact: true }).click();
  await page.getByRole("checkbox").filter({ hasNot: page.locator("never") }); // Selection is based on the charge label below.
  await page
    .locator(".charge-picker label")
    .filter({ hasText: "QA follow-up charge" })
    .getByRole("checkbox")
    .uncheck();
  await expect(page.locator("#draft-total")).toHaveText("₹20,000.00");
  await page
    .getByRole("button", { name: "Save draft bill", exact: true })
    .click();
  await expect(page.locator(".bill-preview")).toContainText("QA root canal");
  await expect(page.locator(".bill-preview")).toContainText("₹20,000.00");
  state = await a.api.state();
  const invoice = state.invoices.find((i) => Number(i.total) === 20000);
  expect(Number(state.balances[p.id].billable)).toBe(500);
  expect(Number(state.balances[p.id].draft)).toBe(20000);
  expect(Number(state.balances[p.id].due)).toBe(0);
  expect(state.lines.find((l) => l.invoiceId === invoice.invoiceId).unit).toBe(
    "tooth",
  );
  denied(
    await a.api.action("invoice.create", {
      patientId: p.id,
      chargeIds: [charge.chargeId],
    }),
  );
  denied(
    await a.api.action("charge.cancel", {
      chargeId: charge.chargeId,
      reason: "Invoiced",
    }),
  );
  await page.getByRole("button", { name: "Issue bill", exact: true }).click();
  await page
    .getByRole("button", { name: "Collect payment", exact: true })
    .click();
  await page.getByLabel("Amount received (₹)", { exact: true }).fill("10000");
  await page
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await expect(page.locator(".bill-preview")).toContainText("₹10,000.00");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/billing/accounts/${p.id}/payments$`),
  );
  state = await a.api.state();
  expect(Number(state.balances[p.id].billed)).toBe(21000);
  expect(Number(state.balances[p.id].paid)).toBe(11000);
  expect(Number(state.balances[p.id].due)).toBe(10000);
  expect(
    Number(state.invoices.find((i) => i.invoiceId === invoice.invoiceId).due),
  ).toBe(10000);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Accounts", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Account filter", exact: true })
    .selectOption("due");
  await expect(page.locator("#account-results tbody tr")).toHaveCount(1);
  await expect(row.getByRole("cell").nth(2)).toHaveText("₹21,000.00");
  await expect(row.getByRole("cell").nth(3)).toHaveText("₹11,000.00");
  await expect(row.getByRole("cell").nth(4)).toHaveText("₹10,000.00");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator("#toast")).not.toHaveClass(/show/);
  await page.screenshot({
    path: "output/qa/billing-accounts-list.png",
    animations: "disabled",
    fullPage: true,
  });
  await row.getByRole("link", { name: "Open account", exact: true }).click();

  await expect(
    page.getByText("QA previous treatment", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const typography = await page.evaluate(() => {
    const read = (selector) => {
      const css = getComputedStyle(document.querySelector(selector));
      return {
        family: css.fontFamily,
        size: css.fontSize,
        weight: css.fontWeight,
        lineHeight: css.lineHeight,
        numeric: css.fontVariantNumeric,
      };
    };
    return {
      loaded: document.fonts.check('500 14px "IBM Plex Sans"'),
      heading: read(".content h1"),
      section: read(".card-head h2"),
      table: read(".table-wrap table"),
      amount: read(".stat .value"),
      button: read(".page-head .btn"),
      navigation: read(".nav-link"),
      subnavigation: read(".billing-subnav .nav-link"),
      header: read("th"),
    };
  });
  require("node:fs").writeFileSync(
    "output/qa/billing-typography.json",
    JSON.stringify(typography, null, 2),
  );
  expect(typography.loaded).toBe(true);
  await page.screenshot({
    path: "output/qa/billing-account-desktop.png",
    animations: "disabled",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/qa/billing-account-mobile.png",
    animations: "disabled",
  });
  await page.setViewportSize({ width: 320, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/qa/billing-account-small-mobile.png",
    animations: "disabled",
    fullPage: true,
  });
  await page.setViewportSize({ width: 720, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole("button", { name: "Record advance", exact: true })
    .click();
  await page.getByLabel("Amount received (₹)", { exact: true }).fill("2000");
  await page
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await expect(page.locator(".bill-preview")).toContainText("₹2,000.00");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  state = await a.api.state();
  expect(Number(state.balances[p.id].advance)).toBe(2000);
  expect(Number(state.balances[p.id].due)).toBe(10000);

  await expect(
    page.getByRole("heading", { name: "Payments & receipts", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator("section.card")
      .filter({
        has: page.getByRole("heading", {
          name: "Payments & receipts",
          exact: true,
        }),
      })
      .getByRole("cell", { name: "₹10,000.00", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Invoices", exact: true }).click();
  await page
    .getByRole("button", { name: "Unpaid / part-paid", exact: true })
    .click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  // Existing allocation logic applies account advances explicitly, without collecting twice.
  ok(
    await a.api.action("advance.apply", {
      invoiceId: invoice.invoiceId,
      amount: 2000,
    }),
  );
  expect(Number((await a.api.state()).balances[p.id].due)).toBe(8000);
  expect(Number((await a.api.state()).balances[p.id].advance)).toBe(0);
  // Cancelling preserves invoice/receipts and makes just its charges billable again.
  ok(
    await a.api.action("invoice.cancel", {
      invoiceId: invoice.invoiceId,
      reason: "QA cancellation and reissue",
    }),
  );
  state = await a.api.state();
  expect(
    state.invoices.find((i) => i.invoiceId === invoice.invoiceId).status,
  ).toBe("Cancelled");
  expect(state.receipts).toHaveLength(3);
  expect(state.charges.find((c) => c.chargeId === charge.chargeId).status).toBe(
    "Billable",
  );
  expect(Number(state.balances[p.id].billable)).toBe(20500);
  expect(Number(state.balances[p.id].due)).toBe(0);
  expect(Number(state.balances[p.id].advance)).toBe(12000);
  // Idempotent replays do not add another charge or reserve it twice.
  const key = crypto.randomUUID(),
    payload = {
      patientId: p.id,
      lines: [
        {
          description: "QA replay charge",
          unit: "item",
          unitPrice: 100,
          quantity: 1,
        },
      ],
    };
  const replay = ok(await a.api.action("charge.create", payload, key));
  expect(ok(await a.api.action("charge.create", payload, key)).replayed).toBe(
    true,
  );
  expect(
    (await a.api.state()).charges.filter((c) => c.chargeId === replay.id),
  ).toHaveLength(1);
  const attempts = await Promise.all([
    a.api.action("invoice.create", {
      patientId: p.id,
      chargeIds: [charge.chargeId],
    }),
    a.api.action("invoice.create", {
      patientId: p.id,
      chargeIds: [charge.chargeId],
    }),
  ]);
  expect(attempts.filter((r) => r.ok)).toHaveLength(1);
  expect(attempts.filter((r) => !r.ok)).toHaveLength(1);
  ok(
    await a.api.action("charge.cancel", {
      chargeId: extra.id,
      reason: "QA unused follow-up",
    }),
  );
  expect(
    (await a.api.state()).charges.find((c) => c.chargeId === extra.id).status,
  ).toBe("Cancelled");
  // Billing View can inspect accounts without being able to alter charges or invoices.
  ok(
    await a.api.action("staff.create", {
      username: `${prefix}-reader`,
      password,
      displayName: "QA account reader",
      role: "RECEPTION",
      permissions: ["billing.view"],
    }),
  );
  const reader = await client(`${prefix}-reader`);
  expect((await reader.state()).charges.length).toBeGreaterThan(0);
  denied(await reader.action("charge.create", payload));
  denied(
    await reader.action("charge.cancel", {
      chargeId: replay.id,
      reason: "Forbidden",
    }),
  );
  denied(
    await reader.action("invoice.create", {
      patientId: p.id,
      chargeIds: [replay.id],
    }),
  );
  const context = await browser.newContext();
  try {
    const view = await context.newPage();
    await view.goto(`/#/billing/accounts/${p.id}`);
    await view.getByLabel("Username", { exact: true }).fill(`${prefix}-reader`);
    await view.getByLabel("Password", { exact: true }).fill(password);
    await submitSignIn(view);
    await expect(
      view.getByRole("heading", { name: "Patients", exact: true }),
    ).toBeVisible();
    await view.goto(`/#/billing/accounts/${p.id}`);
    await expect(
      view.getByRole("heading", {
        name: "QA account patient · Account",
        exact: true,
      }),
    ).toBeVisible();
    for (const name of ["Add charges", "Create bill", "Record advance"])
      await expect(view.getByRole("button", { name, exact: true })).toHaveCount(
        0,
      );
  } finally {
    await context.close();
  }
  expect(errors).toEqual([]);
});
