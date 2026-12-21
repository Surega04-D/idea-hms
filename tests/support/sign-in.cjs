const { expect } = require("@playwright/test");

// Respect the real login rate limit when several acceptance cases share one proxy.
async function submitSignIn(page, expectedStatus = 200) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const reply = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/login" &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const response = await reply;
    if (response.status() !== 429) {
      expect(response.status()).toBe(expectedStatus);
      return response;
    }
    if (attempt === 3)
      throw new Error(
        "Local login rate limit did not clear after three backoffs.",
      );
    await new Promise((resolve) => setTimeout(resolve, 11000));
  }
}
module.exports = { submitSignIn };
