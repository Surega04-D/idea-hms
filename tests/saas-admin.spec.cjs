const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const crypto = require("node:crypto");
const { submitSignIn } = require("./support/sign-in.cjs");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const ownerPassword =
  process.env.IDEA_TEST_OWNER_PASSWORD ||
  fs.readFileSync(".env", "utf8").match(/^IDEA_ADMIN_PASSWORD=(.*?)\r?$/m)[1];
const code = `hms-${Date.now()}-sa`;
const email = `${code}@example.com`;
let password;
const q = (value) => `'${String(value).replaceAll("'", "''")}'`;
const sql = (statement) =>
  execFileSync(
    "docker",
    ["compose", ...(process.env.IDEA_TEST_PROJECT ? ["-p", process.env.IDEA_TEST_PROJECT] : []), "exec", "-T", "db", "psql", "-v", "ON_ERROR_STOP=1", "-U", "idea_hms", "-d", "idea_hms", "-Atc", statement],
    { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();
const clients = [];
async function signIn(username, secret, status = 200) {
  const client = await request.newContext({ baseURL });
  clients.push(client);
  const session = await (await client.get("/session")).json();
  const result = await postWithRateLimit(client, "/login", {
    data: { username, password: secret },
    headers: { "X-CSRF-Token": session.csrf },
  });
  expect(result.status()).toBe(status);
  const csrf = (await result.json()).csrf;
  return {
    client,
    state: async () => (await client.get("/state")).json(),
    act: async (action, payload, requestKey = crypto.randomUUID()) =>
      (await client.post("/action", { data: { action, payload, requestKey }, headers: { "X-CSRF-Token": csrf } })).json(),
  };
}
test.afterAll(async () => {
  for (const client of clients) await client.dispose();
  const row = sql(`SELECT organization_party_id || '|' || tenant_id FROM tenant WHERE workspace_code=${q(code)}`);
  if (!row) return;
  const [org, tenant] = row.split("|");
  const users = sql(`SELECT user_id FROM membership WHERE organization_party_id=${q(org)}`).split("\n").filter(Boolean).map(q).join(",");
  sql(
    `DELETE FROM request_key WHERE organization_party_id=${q(org)} OR target_id=${q(tenant)} OR target_id IN (${users});
     DELETE FROM audit_event WHERE organization_party_id=${q(org)} OR target_id=${q(tenant)} OR target_id IN (${users});
     DELETE FROM tenant_renewal WHERE tenant_id=${q(tenant)};
     DELETE FROM patient WHERE organization_party_id=${q(org)};
     DELETE FROM membership WHERE organization_party_id=${q(org)};
     DELETE FROM tenant WHERE tenant_id=${q(tenant)};
     DELETE FROM clinic WHERE organization_party_id=${q(org)};
     DELETE FROM user_password_history WHERE user_id IN (${users});
     DELETE FROM user_login_history WHERE user_id IN (${users});
     DELETE FROM user_account WHERE user_id IN (${users});`,
  );
});

test("SaaS administrator manages a clinic, its logins, limit and yearly renewal", async ({ page, context }) => {
  test.setTimeout(240000);
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const drawer = page.getByRole("dialog");

  // Create the clinic from the admin screen.
  await page.goto(baseURL);
  await page.getByLabel("Username", { exact: true }).fill("owner");
  await page.getByLabel("Password", { exact: true }).fill(ownerPassword);
  await submitSignIn(page);
  await expect(page.getByRole("heading", { name: "Clinics", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add clinic", exact: true }).first().click();
  await drawer.getByLabel("Clinic or hospital name").fill("QA SaaS hospital");
  await drawer.getByLabel("Type", { exact: true }).selectOption("Private Hospital");
  await drawer.getByLabel("Phone number").fill("0000000000");
  await drawer.getByLabel("Owner name").fill("QA SaaS owner");
  await drawer.getByLabel("Owner email (used to sign in)").fill(email);
  const suggested = await drawer.getByLabel("Owner password").inputValue();
  expect(suggested).toMatch(/^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/);
  await drawer.getByRole("button", { name: "New password", exact: true }).click();
  password = await drawer.getByLabel("Owner password").inputValue();
  expect(password).not.toBe(suggested);
  await drawer.getByLabel("Login limit · empty for no limit").fill("2");
  await drawer.getByText("More details · optional").click();
  await expect(drawer.getByLabel("Workspace ID · made from the name")).toHaveAttribute("placeholder", "qa-saas-hospital");
  await drawer.getByLabel("Workspace ID · made from the name").fill(code);
  await drawer.getByLabel("Private notes · only you see these").fill("QA private note");
  await page.screenshot({ path: "output/qa/saas-add-clinic.png" });
  await drawer.getByRole("button", { name: "Create clinic", exact: true }).click();
  await expect(drawer.getByRole("heading", { name: "Clinic created" })).toBeVisible();
  expect(await drawer.getByLabel("Sign-in details").inputValue()).toBe(`QA SaaS hospital\nAddress: ${baseURL}\nUsername: ${email}\nPassword: ${password}`);
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  await drawer.getByRole("button", { name: "Copy details" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(password);
  await page.screenshot({ path: "output/qa/saas-details.png" });
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("link", { name: "QA SaaS hospital", exact: true }).click();
  await expect(page.getByRole("heading", { name: "QA SaaS hospital", exact: true })).toBeVisible();

  const admin = await signIn("owner", ownerPassword);
  const find = async () => (await admin.state()).tenants.find((t) => t.workspaceCode === code);
  let tenant = await find();
  const today = (await admin.state()).today;
  expect(tenant).toMatchObject({ clinicType: "Private Hospital", loginLimit: 2, staffCount: 1, adminNotes: "QA private note" });
  expect(Number(tenant.renewalDate.slice(0, 4))).toBe(Number(today.slice(0, 4)) + 1);
  expect(tenant.lastActiveAt).toBeFalsy();
  const id = tenant.tenantId;

  // The clinic's own service enforces the limit, and never sees the admin's notes.
  const owner = await signIn(email, password);
  const ownerView = JSON.stringify(await owner.state());
  expect(ownerView).not.toContain("QA private note");
  expect(ownerView).not.toContain("renewalDate");
  const staff = { displayName: "QA desk", role: "RECEPTION", password: "desk-pass", confirmPassword: "desk-pass" };
  const first = await owner.act("staff.create", { ...staff, username: `${code}-one` });
  expect(first.ok).toBe(true);
  const blocked = await owner.act("staff.create", { ...staff, username: `${code}-two` });
  expect(blocked.ok).toBe(false);
  expect(blocked.error).toContain("limit of 2 logins");
  expect((await owner.act("patient.save", { name: "QA Hidden Patient", birthDate: "1990-01-15", sex: "Unknown", phone: "9000000001" })).ok).toBe(true);

  // An edit form opened earlier must not undo what the clinic changes meanwhile.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  expect((await owner.act("clinic.save", { name: "QA SaaS hospital", phone: "", address: "QA corrected address", pharmacyEnabled: "N" })).ok).toBe(true);
  await drawer.getByLabel("Private notes · only you see these").fill("QA edited note");
  await drawer.getByRole("button", { name: "Save clinic", exact: true }).click();
  await expect(drawer).toHaveCount(0);
  expect(await find()).toMatchObject({ address: "QA corrected address", adminNotes: "QA edited note", loginLimit: 2 });

  // Counts reach the administrator; the records behind them do not.
  const adminText = JSON.stringify(await admin.state());
  expect(adminText).not.toContain("QA Hidden Patient");
  tenant = await find();
  expect(tenant).toMatchObject({ staffCount: 2, patientCount: 1, invoiceCount: 0 });
  const desk = tenant.logins.find((l) => l.role === "RECEPTION");
  const boss = tenant.logins.find((l) => l.role === "OWNER");
  expect(boss.lastActiveAt).toBeTruthy();
  expect(desk.lastActiveAt).toBeFalsy();

  // Clinic owners cannot reach any administrator action.
  for (const [action, payload] of [
    ["tenant.create", {}],
    ["tenant.update", { tenantId: id, clinicName: "Taken", loginLimit: "" }],
    ["tenant.renew", { tenantId: id, paidOn: today, renewedUntil: "2090-01-01", amount: "0" }],
    ["login.status", { tenantId: id, userId: desk.userId, active: "N" }],
    ["login.password", { tenantId: id, userId: desk.userId, newPassword: "x", confirmPassword: "x" }],
  ])
    expect((await owner.act(action, payload)).ok, action).toBe(false);

  // Disable, limit check on enable, and enable.
  const deskSession = await signIn(`${code}-one`, "desk-pass");
  expect((await admin.act("login.status", { tenantId: id, userId: boss.userId, active: "N" })).ok).toBe(false);
  expect((await admin.act("login.status", { tenantId: id, userId: desk.userId, active: "N" })).ok).toBe(true);
  expect((await deskSession.client.get("/state")).status()).toBe(403);
  const details = { tenantId: id, clinicName: "QA SaaS hospital", clinicType: "Private Hospital", phone: "0000000000", renewalDate: tenant.renewalDate };
  expect((await admin.act("tenant.update", { ...details, loginLimit: "1" })).ok).toBe(true);
  expect((await admin.act("login.status", { tenantId: id, userId: desk.userId, active: "Y" })).error).toContain("login limit");
  expect((await admin.act("tenant.update", { ...details, loginLimit: "-1" })).ok).toBe(false);
  expect((await admin.act("tenant.update", { ...details, loginLimit: "" })).ok).toBe(true);
  expect((await admin.act("login.status", { tenantId: id, userId: desk.userId, active: "Y" })).ok).toBe(true);

  // A login of another clinic, or the administrator's own, cannot be changed through this clinic.
  const adminUser = (await admin.state()).user.userId;
  expect((await admin.act("login.password", { tenantId: id, userId: adminUser, newPassword: password, confirmPassword: password })).ok).toBe(false);

  // Password reset ends the old session and the old password.
  const next = crypto.randomBytes(20).toString("base64") + "!9b";
  expect((await admin.act("login.password", { tenantId: id, userId: boss.userId, newPassword: "short", confirmPassword: "short" })).ok).toBe(false);
  expect((await admin.act("login.password", { tenantId: id, userId: boss.userId, newPassword: next, confirmPassword: next }, "qa-reset-" + code)).ok).toBe(true);
  expect((await admin.act("login.password", { tenantId: id, userId: boss.userId, newPassword: password, confirmPassword: password }, "qa-reset-" + code)).ok).toBe(false);
  expect((await owner.client.get("/state")).status()).not.toBe(200);
  await signIn(email, password, 401);
  const again = await signIn(email, next);
  expect((await again.client.get("/state")).status()).toBe(200);
  // The person can still choose their own password without being signed out.
  const own = crypto.randomBytes(20).toString("base64") + "!9c";
  expect((await again.act("password.change", { oldPassword: next, newPassword: own, confirmPassword: own })).ok).toBe(true);
  expect((await again.client.get("/state")).status()).toBe(200);

  // Renewal: a due date shows as a reminder and never blocks the clinic.
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  expect((await admin.act("tenant.update", { ...details, loginLimit: "5", renewalDate: yesterday })).ok).toBe(true);
  expect((await find()).daysToRenewal).toBe(-1);
  expect((await again.client.get("/state")).status()).toBe(200);
  await page.goto(`${baseURL}/#/tenants`);
  await page.reload();
  await page.getByRole("button", { name: /^Needs attention/ }).click();
  const due = page.locator("#tenant-results tr", { hasText: "QA SaaS hospital" });
  await expect(due).toContainText("Overdue by 1 day");
  await page.screenshot({ path: "output/qa/saas-attention.png" });
  await due.getByRole("button", { name: "Record renewal" }).click();
  await drawer.getByLabel("Amount received").fill("12000.50");
  await drawer.getByLabel("Reference · optional").fill("QA-REF");
  await drawer.getByRole("button", { name: "Record renewal", exact: true }).click();
  await expect(due).toHaveCount(0);
  tenant = await find();
  expect(tenant.daysToRenewal).toBeGreaterThan(300);
  expect(tenant.renewals).toHaveLength(1);
  expect(tenant.renewals[0]).toMatchObject({ method: "UPI", reference: "QA-REF", previousDate: yesterday });
  expect(Number(tenant.renewals[0].amount)).toBe(12000.5);
  expect((await admin.act("tenant.renew", { tenantId: id, paidOn: today, renewedUntil: today, amount: "1" })).ok).toBe(false);
  const until = `${Number(tenant.renewalDate.slice(0, 4)) + 1}${tenant.renewalDate.slice(4)}`;
  const key = crypto.randomUUID(), renewal = { tenantId: id, paidOn: today, renewedUntil: until, amount: "500", method: "Cash" };
  expect((await admin.act("tenant.renew", renewal, key)).ok).toBe(true);
  expect((await admin.act("tenant.renew", renewal, key)).replayed).toBe(true);
  expect((await find()).renewals).toHaveLength(2);

  // List, filters, download and clinic page.
  await page.getByRole("button", { name: /^All/ }).click();
  await page.getByLabel("Search clinics").fill(code);
  await expect(page.locator("#tenant-results tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: /^Suspended/ }).click();
  await expect(page.locator("#tenant-results tbody tr")).toHaveCount(0);
  await page.getByRole("button", { name: /^All/ }).click();
  expect(await page.locator("#tenant-results .table-wrap").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: "output/qa/saas-clinics.png" });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download list" }).click()]);
  const csv = fs.readFileSync(await download.path(), "utf8");
  expect(csv).toContain("QA SaaS hospital");
  expect(csv).not.toContain("QA Hidden Patient");
  await page.getByRole("link", { name: "Manage", exact: true }).click();
  await expect(page.locator("#tenant-logins")).toContainText(`${code}-one`);
  // One-field changes from the clinic page keep everything else.
  await page.getByRole("button", { name: "Change limit" }).click();
  await drawer.getByLabel("Most active logins · empty for no limit").fill("7");
  await drawer.getByRole("button", { name: "Save limit" }).click();
  await expect(drawer).toHaveCount(0);
  await page.getByRole("button", { name: "Change date" }).click();
  await drawer.getByLabel("Renewal date").fill("2090-05-01");
  await drawer.getByRole("button", { name: "Save date" }).click();
  await expect(page.locator("#tenant-renewal")).toContainText("1 May 2090");
  expect(await find()).toMatchObject({ loginLimit: 7, renewalDate: "2090-05-01", name: "QA SaaS hospital" });
  await page.locator("#tenant-logins tr", { hasText: `${code}-one` }).getByRole("button", { name: "Reset password" }).click();
  const deskPassword = await drawer.getByLabel("New password", { exact: true }).inputValue();
  await drawer.getByRole("button", { name: "Reset password", exact: true }).click();
  await expect(drawer.getByLabel("Sign-in details")).toHaveValue(new RegExp(deskPassword));
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await signIn(`${code}-one`, deskPassword);
  await page.getByText("History of your changes").click();
  await expect(page.getByText("Password reset · QA desk")).toBeVisible();
  await page.screenshot({ path: "output/qa/saas-history.png" });
  await page.getByText("History of your changes").click();
  await page.evaluate(() => scrollTo(0, 0));
  // The page sits beside the sidebar, and every action is reachable without sideways scrolling.
  const sidebar = await page.locator(".sidebar").boundingBox();
  expect((await page.locator("h1").boundingBox()).x).toBeGreaterThanOrEqual(sidebar.x + sidebar.width);
  await page.screenshot({ path: "output/qa/saas-clinic.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await expect(page.getByRole("button", { name: "Disable", exact: true })).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: "output/qa/saas-clinic-phone.png" });
  await page.goto(`${baseURL}/#/tenants`);
  await expect(page.locator("#tenant-results")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // Row buttons stay on screen on a phone.
  await expect(page.getByRole("link", { name: "Manage", exact: true })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: "output/qa/saas-clinics-phone.png", fullPage: true });
  expect(errors).toEqual([]);
});
