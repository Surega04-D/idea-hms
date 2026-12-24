const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { submitSignIn } = require("./support/sign-in.cjs");
const { postWithRateLimit, submitSignup } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const environment = Object.fromEntries(
  fs
    .readFileSync(".env", "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.includes("="))
    .map((line) => [
      line.slice(0, line.indexOf("=")),
      line.slice(line.indexOf("=") + 1),
    ]),
);
const ownerPassword =
  process.env.IDEA_TEST_OWNER_PASSWORD || environment.IDEA_ADMIN_PASSWORD;
const prefix = `hms-${Date.now()}`;
const password = crypto.randomBytes(20).toString("base64") + "!9a";
const fixtures = [];
const contexts = [];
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
async function context() {
  const client = await request.newContext({ baseURL });
  contexts.push(client);
  return client;
}
async function signIn(client, username, secret = password) {
  const session = await (await client.get("/session")).json();
  const result = await postWithRateLimit(client, "/login", {
    data: { username, password: secret },
    headers: { "X-CSRF-Token": session.csrf },
  });
  expect(result.status()).toBe(200);
  const body = await result.json();
  expect(body.ok).toBe(true);
  return body.csrf;
}
async function action(client, csrf, type, payload) {
  const result = await client.post("/action", {
    data: { action: type, payload, requestKey: crypto.randomUUID() },
    headers: { "X-CSRF-Token": csrf },
  });
  return result.json();
}
function captureFixture(code) {
  const row = sql(
    `SELECT organization_party_id || '|' || owner_user_id FROM tenant WHERE workspace_code=${q(code)}`,
  );
  expect(row).toBeTruthy();
  const [org, user] = row.split("|");
  fixtures.push({ org, user, code });
  return { org, user };
}
test.afterAll(async () => {
  for (const client of contexts) await client.dispose();
  for (const fixture of fixtures) {
    for (const table of [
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
      sql(`DELETE FROM ${table} WHERE organization_party_id=${q(fixture.org)}`);
    sql(
      `DELETE FROM request_key WHERE target_id IN (SELECT tenant_id FROM tenant WHERE organization_party_id=${q(fixture.org)}); DELETE FROM audit_event WHERE target_id IN (SELECT tenant_id FROM tenant WHERE organization_party_id=${q(fixture.org)}); DELETE FROM tenant WHERE organization_party_id=${q(fixture.org)}; DELETE FROM clinic WHERE organization_party_id=${q(fixture.org)}; DELETE FROM user_login_history WHERE user_id=${q(fixture.user)}; DELETE FROM user_password_history WHERE user_id=${q(fixture.user)}; DELETE FROM user_account WHERE user_id=${q(fixture.user)};`,
    );
  }
});
test("renews session tokens for signup, failed sign-in and sign-out", async ({ page, context }) => {
  const code = prefix + "-session";
  const email = code + "@example.com";
  await page.goto("/");
  await page.getByRole("link", { name: "Create account", exact: true }).click();
  await page.getByLabel("Clinic name", { exact: true }).fill("QA session recovery clinic");
  await page.getByLabel("Workspace ID", { exact: true }).fill(code);
  await page.getByLabel("Clinic phone", { exact: true }).fill("0000000000");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Create your owner account" })).toBeVisible();
  await page.getByLabel("Your full name", { exact: true }).fill("QA session recovery owner");
  await page.getByLabel("Owner email", { exact: true }).fill(email);
  await page.getByLabel("Create password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);

  // The form stays open while its server session expires.
  await context.clearCookies();
  const response = await submitSignup(page);
  if (response.ok() && (await response.json()).ok) captureFixture(code);
  expect(response.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Your clinic is ready" })).toBeVisible();
  await page.getByRole("link", { name: "Sign in to your clinic" }).click();

  // Moqui also renews the session token when a password is rejected.
  await page.getByLabel("Password", { exact: true }).fill(password + "wrong");
  await submitSignIn(page, 401);
  await expect(page.locator("#auth-error")).toContainText("Sign-in failed.");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await expect(page.locator(".clinic-switcher")).toContainText("QA session recovery clinic");

  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await context.clearCookies();
  await page.getByLabel("Username", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  const state = await (await context.request.get("/state")).json();
  expect(state.mode).toBe("clinic");
  expect(state.user.role).toBe("OWNER");
  // Renewing tokens must not permit a POST with an invalid token.
  const invalid = await postWithRateLimit(context.request, "/signup", {
    data: { payload: {}, requestKey: crypto.randomUUID() },
    headers: { "X-CSRF-Token": "expired-token" },
  });
  expect(invalid.status()).toBe(401);
});
test("shows an ended session message once, on the sign-in page", async ({ page, context }) => {
  await page.goto(baseURL);
  await page.getByLabel("Username", { exact: true }).fill("owner");
  await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
  await submitSignIn(page);
  await expect(page.locator(".sidebar")).toBeVisible();
  await context.clearCookies();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("#auth-error")).toHaveText("Please sign in.");
  await page.waitForTimeout(300);
  // Check once: a retrying assertion would outlast the four-second pop-up.
  expect(await page.locator("#toast").getAttribute("class")).not.toBe("show");
});

test("tenant self-registration, isolation, SaaS access controls and persistent sidebar", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("429 (Too Many Requests)")) errors.push(message.text());
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Welcome back", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page
      .locator(".auth-brand .brand-name")
      .evaluate((el) => getComputedStyle(el).fontFamily),
  ).toContain("IBM Plex Sans");
  await page.mouse.move(190, 270);
  await expect(page.locator("idea-auth-field")).toHaveAttribute(
    "data-motion",
    "cross",
  );
  expect(
    await page.locator(".auth-canvas").evaluate((canvas) => {
      const pixels = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((value, index) => index % 4 === 3 && value > 0);
    }),
  ).toBe(true);
  await page.screenshot({ path: "output/qa/sign-in-v02.png", fullPage: true });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("idea-auth-field")).toHaveAttribute(
    "data-motion",
    "static",
  );
  expect(
    await page.locator(".auth-canvas").evaluate((canvas) => {
      const pixels = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height).data;
      return pixels.some((value, index) => index % 4 === 3 && value > 0);
    }),
  ).toBe(false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByRole("link", { name: "Create account", exact: true }).click();
  await page
    .getByLabel("Clinic name", { exact: true })
    .fill("QA tenant clinic A");
  await page.getByLabel("Workspace ID", { exact: true }).fill(prefix + "-a");
  await expect(page.locator("#workspace-feedback")).toContainText(
    "is available",
  );
  await page.getByLabel("Clinic phone", { exact: true }).fill("0000000000");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Create your owner account" }),
  ).toBeVisible();
  await page
    .getByLabel("Your full name", { exact: true })
    .fill("QA clinic owner A");
  const emailA = prefix + "-a@example.com";
  await page.getByLabel("Owner email", { exact: true }).fill(emailA);
  await page.getByLabel("Create password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.screenshot({
    path: "output/qa/create-account-v02.png",
    fullPage: true,
  });
  const signupA = await submitSignup(page);
  expect(signupA.status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "Your clinic is ready" }),
  ).toBeVisible();
  captureFixture(prefix + "-a");
  await page.getByRole("link", { name: "Sign in to your clinic" }).click();
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue(
    emailA,
  );
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".clinic-switcher")).toContainText(
    "QA tenant clinic A",
  );
  const expandedX = await page
    .locator(".app-shell")
    .evaluate((el) => el.getBoundingClientRect().x);
  await page.getByRole("button", { name: "Hide menu", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Show menu", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect
    .poll(() =>
      page.locator(".app-shell").evaluate((el) => el.getBoundingClientRect().x),
    )
    .toBeLessThan(expandedX - 100);
  await page.getByRole("button", { name: "Show menu", exact: true }).click();
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Patients", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hide menu", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Show menu", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "output/qa/collapsed-sidebar-v02.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Show menu", exact: true }).click();
  await expect
    .poll(() =>
      page.locator(".app-shell").evaluate((el) => el.getBoundingClientRect().x),
    )
    .toBe(expandedX);
  const brand = await page.locator(".sidebar .brand").boundingBox(),
    word = await page.locator(".sidebar .wordmark").boundingBox();
  expect(word.x + word.width).toBeLessThanOrEqual(brand.x + brand.width);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Toggle navigation", exact: true })
    .click();
  await expect(page.locator(".sidebar")).toHaveClass(/open/);
  await page
    .getByRole("button", { name: "Close navigation", exact: true })
    .last()
    .click();
  await expect(page.locator(".sidebar")).not.toHaveClass(/open/);
  await page
    .getByRole("button", { name: "Toggle navigation", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".sidebar")).not.toHaveClass(/open/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/qa/mobile-sidebar-v02.png",
    fullPage: true,
    animations: "disabled",
  });
  // Public signup creates a second independently scoped tenant and owner.
  const publicClient = await context();
  const publicSession = await (await publicClient.get("/session")).json();
  const emailB = prefix + "-b@example.com";
  const payload = {
    clinicName: "QA tenant clinic B",
    workspaceCode: prefix + "-b",
    ownerName: "QA clinic owner B",
    email: emailB,
    phone: "0000000000",
    password,
    confirmPassword: password,
    role: "PLATFORM_ADMIN",
    organizationPartyId: fixtures[0].org,
  };
  const key = crypto.randomUUID();
  const signup = await postWithRateLimit(publicClient, "/signup", {
    data: { payload, requestKey: key },
    headers: { "X-CSRF-Token": publicSession.csrf },
  });
  expect(signup.status()).toBe(200);
  const signupResult = await signup.json();
  expect(signupResult.ok, JSON.stringify(signupResult)).toBe(true);
  captureFixture(prefix + "-b");
  const replay = await postWithRateLimit(publicClient, "/signup", {
    data: { payload, requestKey: key },
    headers: { "X-CSRF-Token": publicSession.csrf },
  });
  expect((await replay.json()).tenantId).toBe(signupResult.tenantId);
  const taken = await publicClient.get(
    "/check-workspace?code=" + prefix + "-b",
  );
  expect((await taken.json()).available).toBe(false);
  const invalid = await publicClient.get("/check-workspace?code=admin");
  expect((await invalid.json()).valid).toBe(false);
  const noCsrf = await postWithRateLimit(publicClient, "/signup", {
    data: { payload, requestKey: crypto.randomUUID() },
  });
  expect([401, 403]).toContain(noCsrf.status());
  const a = await context(),
    b = await context();
  const tokenA = await signIn(a, emailA),
    tokenB = await signIn(b, emailB);
  const stateB = await (await b.get("/state")).json();
  expect(stateB.user.role).toBe("OWNER");
  expect(stateB.mode).toBe("clinic");
  expect(stateB.user.isPlatformAdmin).toBe(false);
  const patientA = await action(a, tokenA, "patient.save", {
    name: "QA isolated patient",
    birthDate: "1990-01-15",
    sex: "Unknown",
    phone: "0000000000",
  });
  expect(patientA.ok).toBe(true);
  expect((await (await b.get("/state")).json()).patients).toEqual([]);
  expect(
    (
      await action(b, tokenB, "patient.save", {
        patientId: patientA.id,
        name: "Forbidden",
        birthDate: "1990-01-15",
        sex: "Unknown",
        phone: "0000000000",
      })
    ).ok,
  ).toBe(false);
  const denied = await b.post("/workspace", {
    data: { mode: "platform" },
    headers: { "X-CSRF-Token": tokenB },
  });
  expect(denied.status()).toBe(403);
  expect(
    (
      await action(b, tokenB, "tenant.status", {
        tenantId: signupResult.tenantId,
        status: "Suspended",
        reason: "Forbidden",
      })
    ).ok,
  ).toBe(false);
  // The SaaS administrator receives tenant metadata, without clinical records.
  const admin = await context();
  const adminToken = await signIn(admin, "owner", ownerPassword);
  const adminState = await (await admin.get("/state")).json();
  expect(adminState.mode).toBe("platform");
  expect(adminState.patients).toEqual([]);
  expect(
    adminState.tenants.some((t) => t.tenantId === signupResult.tenantId),
  ).toBe(true);
  expect(
    (
      await action(admin, adminToken, "tenant.status", {
        tenantId: signupResult.tenantId,
        status: "Suspended",
        reason: "QA suspension verification",
      })
    ).ok,
  ).toBe(true);
  expect((await b.get("/state")).status()).toBe(403);
  const blockedSession = await b.get("/session");
  expect(blockedSession.status()).toBe(200);
  expect((await blockedSession.json()).signedIn).toBe(false);
  expect(
    (
      await action(b, tokenB, "patient.save", {
        name: "Forbidden",
        birthDate: "1990-01-15",
        sex: "Unknown",
        phone: "0000000000",
      })
    ).ok,
  ).toBe(false);
  expect(
    (
      await action(admin, adminToken, "tenant.status", {
        tenantId: signupResult.tenantId,
        status: "Active",
      })
    ).ok,
  ).toBe(true);
  expect((await b.get("/state")).status()).toBe(200);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByLabel("Username", { exact: true }).fill("owner");
  await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
  await submitSignIn(page);
  await expect(
    page.getByRole("heading", { name: "Clinics", exact: true }),
  ).toBeVisible();
  await expect(page.locator("tbody")).toContainText(prefix + "-b");
  await page.screenshot({
    path: "output/qa/saas-clinics-v02.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
