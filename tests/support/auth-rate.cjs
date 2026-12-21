// Exercise the real proxy limits without treating a temporary 429 as JSON or
// changing production settings. Retry only requests refused by the proxy.
async function postWithRateLimit(context, path, options) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await context.post(path, options);
    if (response.status() !== 429) return response;
    if (attempt === 3)
      throw new Error(`Local ${path} rate limit did not clear after three backoffs.`);
    await new Promise(resolve => setTimeout(resolve, path === "/signup" ? 21000 : 11000));
  }
}

async function submitSignup(page) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const pending = page.waitForResponse(response =>
      new URL(response.url()).pathname === "/signup" && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Create clinic account", exact: true }).click();
    const response = await pending;
    if (response.status() !== 429) return response;
    if (attempt === 3)
      throw new Error("Local signup rate limit did not clear after three backoffs.");
    await new Promise(resolve => setTimeout(resolve, 21000));
  }
}

module.exports = { postWithRateLimit, submitSignup };
