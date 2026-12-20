import "./auth-motion.js?v=0.2.0-r1";

export function createAuthViews({
  api,
  onSignedIn,
  brand,
  icon,
  field,
  escape: esc,
}) {
  const app = () => document.querySelector("#app");
  const query = (selector) => app().querySelector(selector);
  let draft = {};
  let step = 1;
  let signupKey = crypto.randomUUID();
  let loginPrefill = "";
  function frame(content, signup = false) {
    document.documentElement.classList.remove("sidebar-collapsed");
    document.body.classList.add("auth-page");
    document.body.classList.remove("mobile-navigation-open");
    app().innerHTML = `<main class="login-shell auth-shell"><div class="auth-surface">
      <idea-auth-field></idea-auth-field>
      <section class="login-art">
        <a class="auth-brand" href="#/sign-in" aria-label="idea HMS sign in">${brand()}<p class="powered">IDEASTONE TECHNOLOGIES</p></a>
        <div class="auth-story"><div class="eyebrow">A LITTLE SIMPLER. A LOT MORE CONNECTED.</div>
          <h1>Every patient.<br>Every visit.<br>One clear view.</h1>
          <p>A considered workspace for your clinic.<br>Appointments, care history and billing, together.</p>
          <div class="auth-illustration" aria-hidden="true"><idea-diamond class="auth-hero-mark"></idea-diamond><p class="auth-illustration-caption"><strong>Care, connected.</strong><br>Built around<br>your clinic.</p></div>
        </div><footer>Your clinic. Your team. Your own workspace.<br>idea HMS by Ideastone Technologies.</footer>
      </section>
      <section class="login-panel"><div class="auth-card ${signup ? "signup-card" : ""}"><div class="mini-brand">${brand()}</div>${content}</div></section>
    </div></main>`;
  }
  const errorBox = () =>
    '<div id="auth-error" role="alert" aria-live="polite"></div>';
  const showError = (message) => {
    query("#auth-error").innerHTML =
      `<div class="form-error">${esc(message)}</div>`;
  };
  function signIn(error = "", email = loginPrefill) {
    document.title = "Sign in · idea HMS";
    frame(`<form class="login-form" id="login-form"><div class="auth-kicker">${icon("shield", 12)} YOUR SECURE WORKSPACE</div>
      <h2>Welcome back</h2><p class="auth-description">Sign in to your clinic or SaaS admin workspace.</p>${errorBox()}
      <div class="form-stack">${field("Username", "username", email, "text", 'required autocomplete="username" placeholder="Owner email or staff username" maxlength="200"')}
      ${field("Password", "password", "", "password", 'required autocomplete="current-password" placeholder="Enter your password" maxlength="200"')}
      <button class="btn primary" type="submit">Sign in ${icon("arrow", 16)}</button></div>
      <div class="auth-switch">New to idea HMS?<a href="#/create-account">Create account</a></div>
      <p class="auth-security-note">${icon("shield", 12)} Each clinic has its own private workspace.</p></form>`);
    if (error) showError(error);
    query("#login-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget,
        button = form.querySelector('[type="submit"]');
      button.disabled = true;
      button.innerHTML =
        '<idea-loader aria-hidden="true"></idea-loader> Signing in…';
      try {
        await api("login", Object.fromEntries(new FormData(form)));
        await onSignedIn();
      } catch (error) {
        if (query("#auth-error")) showError(error.message);
        if (button.isConnected) {
          button.disabled = false;
          button.innerHTML = `Sign in ${icon("arrow", 16)}`;
        }
      }
    });
  }
  function signUp() {
    document.title = "Create a clinic account · idea HMS";
    if (step === 2) return ownerStep();
    clinicStep();
  }
  const stepper = (current) =>
    `<div class="auth-stepper" aria-label="Step ${current} of 2"><span class="${current === 1 ? "current" : ""}"><b>1</b> Your clinic</span><i></i><span class="${current === 2 ? "current" : ""}"><b>2</b> Owner account</span></div>`;
  function clinicStep() {
    step = 1;
    frame(
      `<form class="login-form" id="clinic-signup">${stepper(1)}<h2>Create your clinic</h2><p class="auth-description">Set up an independent workspace for your clinic and team.</p>${errorBox()}
      <div class="form-stack">${field("Clinic name", "clinicName", draft.clinicName, "text", 'required maxlength="200" autocomplete="organization" placeholder="Your clinic name"')}
      <div>${field("Workspace ID", "workspaceCode", draft.workspaceCode, "text", 'required minlength="3" maxlength="30" autocomplete="off" placeholder="e.g. riverside-clinic" aria-describedby="workspace-feedback"')}<p id="workspace-feedback" class="workspace-feedback" aria-live="polite">A unique ID for your clinic. Use lowercase letters, numbers or hyphens.</p></div>
      ${field("Clinic phone", "phone", draft.phone, "tel", 'required maxlength="30" autocomplete="tel" placeholder="Clinic contact number"')}
      <button class="btn primary" type="submit">Continue ${icon("arrow", 16)}</button></div>
      <div class="auth-switch">Already have an account?<a href="#/sign-in">Sign in</a></div></form>`,
      true,
    );
    const code = query('[name="workspaceCode"]'),
      feedback = query("#workspace-feedback");
    let timer;
    const availability = async (value) => {
      const result = await api(
        `check-workspace?code=${encodeURIComponent(value)}`,
      );
      if (code.isConnected && code.value.trim() === value) {
        feedback.textContent = result.available
          ? `${value} is available.`
          : result.reason;
        feedback.className = `workspace-feedback ${result.available ? "good" : "bad"}`;
      }
      return result;
    };
    code.addEventListener("input", () => {
      code.value = code.value.toLowerCase().replace(/\s+/g, "-");
      clearTimeout(timer);
      const value = code.value.trim();
      if (!value) {
        feedback.textContent = "Choose a unique workspace ID.";
        feedback.className = "workspace-feedback";
        return;
      }
      feedback.textContent = "Checking availability…";
      feedback.className = "workspace-feedback";
      timer = setTimeout(() => {
        if (code.isConnected)
          availability(value).catch(() => {
            if (feedback.isConnected)
              feedback.textContent =
                "Availability will be checked when you continue.";
          });
      }, 450);
    });
    query("#clinic-signup").addEventListener("submit", async (event) => {
      event.preventDefault();
      clearTimeout(timer);
      const button = event.currentTarget.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const values = Object.fromEntries(new FormData(event.currentTarget));
        const result = await availability(values.workspaceCode.trim());
        if (!result.available) throw new Error(result.reason);
        draft = { ...draft, ...values, workspaceCode: result.canonical };
        ownerStep();
      } catch (error) {
        showError(error.message);
        button.disabled = false;
      }
    });
  }
  function ownerStep() {
    step = 2;
    frame(
      `<form class="login-form" id="owner-signup">${stepper(2)}<button type="button" class="text-btn auth-back" id="signup-back">${icon("back", 13)} Clinic details</button>
      <h2>Create your owner account</h2><p class="auth-description">You'll manage your clinic, staff and their access.</p>${errorBox()}
      <div class="signup-review">${icon("clinic", 20)}<div><strong>${esc(draft.clinicName)}</strong>Workspace ID: ${esc(draft.workspaceCode)}</div></div>
      <div class="form-stack">${field("Your full name", "ownerName", draft.ownerName, "text", 'required maxlength="200" autocomplete="name"')}
      ${field("Owner email", "email", draft.email, "email", 'required maxlength="200" autocomplete="email" placeholder="you@yourclinic.com"')}
      ${field("Create password", "password", "", "password", 'required minlength="14" maxlength="200" autocomplete="new-password" aria-describedby="signup-password-help"')}
      <p class="field-help" id="signup-password-help">At least 14 characters, including a number and a symbol.</p>
      ${field("Confirm password", "confirmPassword", "", "password", 'required minlength="14" maxlength="200" autocomplete="new-password"')}
      <button class="btn primary" type="submit">Create clinic account ${icon("arrow", 16)}</button></div>
      <div class="auth-switch">Already have an account?<a href="#/sign-in">Sign in</a></div></form>`,
      true,
    );
    query("#signup-back").addEventListener("click", () => {
      const values = Object.fromEntries(new FormData(query("#owner-signup")));
      draft = { ...draft, ownerName: values.ownerName, email: values.email };
      clinicStep();
    });
    query("#owner-signup").addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget,
        button = form.querySelector('[type="submit"]');
      const values = Object.fromEntries(new FormData(form));
      if (values.password !== values.confirmPassword) {
        showError("The password confirmation does not match.");
        return;
      }
      if (
        !/[0-9]/.test(values.password) ||
        !/[^a-zA-Z0-9]/.test(values.password)
      ) {
        showError("Include a number and a symbol in your password.");
        return;
      }
      button.disabled = true;
      button.innerHTML =
        '<idea-loader aria-hidden="true"></idea-loader> Creating your clinic…';
      try {
        const result = await api("signup", {
          payload: { ...draft, ...values },
          requestKey: signupKey,
        });
        loginPrefill = result.email;
        frame(
          `<div class="signup-success-icon">${icon("check", 28)}</div><h2>Your clinic is ready</h2><p class="auth-description">Your owner account and private clinic workspace have been created.</p>
          <dl class="signup-summary"><div><dt>Clinic</dt><dd>${esc(draft.clinicName)}</dd></div><div><dt>Workspace ID</dt><dd><code>${esc(result.workspaceCode)}</code></dd></div><div><dt>Sign-in email</dt><dd>${esc(result.email)}</dd></div></dl>
          <a class="btn primary" href="#/sign-in">Sign in to your clinic ${icon("arrow", 16)}</a><p class="auth-security-note">Next: add staff and set your appointment hours.</p>`,
          true,
        );
        draft = {};
        step = 1;
        signupKey = crypto.randomUUID();
      } catch (error) {
        showError(error.message);
        button.disabled = false;
        button.innerHTML = `Create clinic account ${icon("arrow", 16)}`;
      }
    });
  }
  return { signIn, signUp };
}
