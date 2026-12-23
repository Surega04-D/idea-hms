const { test, expect, request } = require("@playwright/test");
const { execFileSync } = require("node:child_process");
const crypto = require("node:crypto");
const { postWithRateLimit } = require("./support/auth-rate.cjs");
const { submitSignIn } = require("./support/sign-in.cjs");
const baseURL = process.env.IDEA_TEST_URL || "http://localhost:4180";
const prefix = `speech-${Date.now()}`;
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
  const login = await postWithRateLimit(context, "/login", {
    data: { username, password: secret },
    headers: { "X-CSRF-Token": session.csrf },
  });
  const auth = ok(await login.json());
  return {
    context,
    csrf:auth.csrf,
    async state() {
      return (await context.get("/state")).json();
    },
    async action(action, payload, requestKey = crypto.randomUUID()) {
      return (
        await context.post("/action", {
          data: { action, payload, requestKey },
          timeout: 60000,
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
            clinicName: `QA speech clinic ${suffix}`,
            workspaceCode,
            ownerName: "QA speech owner",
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
      "clinical_attachment_data",
      "clinical_attachment",
      "visit_bill_request",
      "medicine_stock_movement",
      "medicine_batch",
      "queue_entry",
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
      if(sql(`SELECT to_regclass(${q(table)})`)) sql(`DELETE FROM ${table} WHERE organization_party_id=${q(fixture.org)}`);
    sql(
      `DELETE FROM tenant WHERE tenant_id=${q(fixture.tenantId)}; DELETE FROM clinic WHERE organization_party_id=${q(fixture.org)}`,
    );
    for (const id of users)
      sql(
        `DELETE FROM user_login_history WHERE user_id=${q(id)}; DELETE FROM user_password_history WHERE user_id=${q(id)}; DELETE FROM user_account WHERE user_id=${q(id)}`,
      );
  }
});

// Optional: IDEA_TEST_SPEECH_WAV=/path/clip.wav (says "fever") runs real speech through the speech container.
const realClip = process.env.IDEA_TEST_SPEECH_WAV;
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      ...(realClip ? [`--use-file-for-fake-audio-capture=${realClip}%noloop`] : []),
    ],
  },
});
test.setTimeout(180000);
let clinic;
test.beforeAll(async () => {
  clinic = await tenant("a");
  ok(await clinic.api.action("patient.save", { name: "QA speech patient", phone: "0000000000", birthDate: "1990-01-01", sex: "Unknown" }));
});
const speak = (api, payload, headers = { "X-CSRF-Token": api.csrf }) =>
  api.context.post("/speech", { data: { payload }, headers, timeout: 180000 });

test("speech is limited to signed-in clinicians and rejects bad audio", async () => {
  const anonymous = await request.newContext({ baseURL });
  contexts.push(anonymous);
  const { csrf } = await (await anonymous.get("/session")).json();
  expect((await anonymous.post("/speech", { data: { payload: {} }, headers: { "X-CSRF-Token": csrf } })).status()).toBe(401);
  expect([401, 403]).toContain((await speak(clinic.api, {}, {})).status());

  const username = `${prefix}-reception`;
  ok(await clinic.api.action("staff.create", { username, password, displayName: "QA reception", role: "RECEPTION" }));
  const reception = await client(username);
  expect((await reception.state()).speechEnabled).toBe(false);
  expect(denied(await (await speak(reception, { audioBase64: "AAAA" })).json()).error).toContain("Clinical Manage");

  test.skip(!(await clinic.api.state()).speechEnabled, "The speech container is not enabled here.");
  expect(denied(await (await speak(clinic.api, { audioBase64: "AAAA", language: "xx" })).json()).error).toContain("Choose Auto");
  expect(denied(await (await speak(clinic.api, { audioBase64: "!!" })).json()).error).toContain("could not be read");
  expect(denied(await (await speak(clinic.api, { audioBase64: "AAAA" })).json()).error).toContain("could not be used");
});

test("dictated words are added to care notes and never to medicines", async ({ page }) => {
  await page.route("**/state*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), speechEnabled: true } });
  });
  let sent, release;
  const held = new Promise((resolve) => (release = resolve));
  if (!realClip)
    await page.route("**/speech", async (route) => {
      sent = route.request().postDataJSON().payload;
      await held;
      await route.fulfill({ json: { ok: true, text: "fever for three days" } });
    });
  await page.goto("/");
  await page.getByLabel("Username", { exact: true }).fill(clinic.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submitSignIn(page);
  await expect(page.locator(".sidebar")).toBeVisible();
  await page.goto("/#/billing/invoices/new");
  await page.locator('[data-section="note"] > summary').click();
  const note = page.getByLabel("Care notes", { exact: true }).first();
  await note.fill("Seen today.");
  const row = page.locator(".speech-row").first();
  await expect(page.locator(".speech-row")).toHaveCount(await page.locator("[name=careWorkDone]").count());
  await row.getByRole("combobox").selectOption("en");
  const button = row.getByRole("button");
  await button.click();
  await expect(button).toHaveText("Stop");
  await page.waitForTimeout(realClip ? 17000 : 1500);
  await button.click();
  await expect(row.getByRole("status")).toContainText("Turning speech into text");
  if (!realClip) {
    // Saving waits, so dictated words are not lost.
    await page.locator("#bill-form").evaluate((form) => form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true })));
    await expect(row.getByRole("status")).toContainText("wait for the text");
    release();
  }
  await expect(row.getByRole("status")).toContainText("Check names and numbers", { timeout: 120000 });
  await expect(note).toHaveValue(realClip ? /^Seen today\. .*fever/i : "Seen today. fever for three days");
  if (realClip) console.log(await note.inputValue());
  else {
    const wav = Buffer.from(sent.audioBase64, "base64");
    expect(sent.language).toBe("en");
    expect(wav.toString("latin1", 0, 4) + wav.readUInt32LE(24) + "/" + wav.readUInt16LE(22)).toBe("RIFF16000/1");
    expect(wav.length).toBeGreaterThan(32000);
  }
  expect((await clinic.api.state()).invoices).toHaveLength(0);
});

test("words appear at pauses while the clinician is still speaking", async ({ page }) => {
  // Chrome's test microphone never pauses, so simulate four seconds of speech and then a one second pause.
  await page.addInitScript(() => {
    AnalyserNode.prototype.getFloatTimeDomainData = (wave) => wave.fill(performance.now() % 5000 < 4000 ? 0.2 : 0.001);
  });
  const languages = [];
  await page.context().addCookies((await clinic.api.context.storageState()).cookies);
  await page.route("**/state*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), speechEnabled: true } });
  });
  await page.route("**/speech", async (route) => {
    languages.push(route.request().postDataJSON().payload.language);
    await route.fulfill({ json: { ok: true, text: `part${languages.length}`, language: "ta" } });
  });
  await page.goto("/#/billing/invoices/new");
  await page.locator('[data-section="note"] > summary').click();
  const note = page.getByLabel("Care notes", { exact: true }).first();
  const button = page.locator(".speech-row").first().getByRole("button");
  await button.click();
  await expect(note).toHaveValue(/^part1 part2/);
  await expect(button).toHaveText("Stop");
  await button.click();
  await expect(button).toHaveText("Speak");
  // Auto finds the language in the first part only.
  expect(languages.slice(0, 2)).toEqual(["", "ta"]);
  expect(await note.inputValue()).toBe(languages.map((_, i) => `part${i + 1}`).join(" "));
});
