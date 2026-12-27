import { loginWithEmail, signupWithEmail, loginWithGoogle, resetPassword, friendlyAuthError } from "../auth.js";
import { icons, escapeHtml, toast } from "../utils/dom.js";

export function renderAuthView(container) {
  let mode = "login"; // login | signup | reset

  const render = () => {
    const title = mode === "signup" ? "Create your account" : mode === "reset" ? "Reset password" : "Welcome back";
    const subtitle =
      mode === "signup"
        ? "Start reading books and watching courses for free."
        : mode === "reset"
        ? "We'll send a password reset link to your email."
        : "Sign in to continue your books and video courses.";

    container.innerHTML = `
      <div class="auth-page">
        <aside class="auth-showcase">
          <div>
            <div class="brand" style="color:var(--text);padding:0;">
              <img class="brand-logo" src="/assets/pratham-palep-logo.jpg" alt="">
              <span style="font-size:1.2rem;">Pratham Palep eLibrary</span>
            </div>
            <div style="margin-top:48px;">
              <h1>Read deeply.<br>Learn visually.<br>At your own pace.</h1>
              <p style="margin-top:16px;">Your unified library for curated books, interactive chapter reading, and structured video courses with progress tracking and personal study notes.</p>
            </div>
            <div class="auth-features">
              <div class="auth-feature">
                <div style="flex-shrink:0;margin-top:2px;">${icons.book}</div>
                <div><strong>Interactive Book Reader</strong><span>Light, Sepia & Dark reading modes, adjustable typography, bookmarks, and PDF support.</span></div>
              </div>
              <div class="auth-feature">
                <div style="flex-shrink:0;margin-top:2px;">${icons.video}</div>
                <div><strong>Structured Video Courses</strong><span>Organized modules, lesson completion tracking, downloadable resources, and personal notes.</span></div>
              </div>
              <div class="auth-feature">
                <div style="flex-shrink:0;margin-top:2px;">${icons.bookmark}</div>
                <div><strong>Synced Across Devices</strong><span>Pick up right where you left off from any browser using your free account.</span></div>
              </div>
            </div>
          </div>
          <div style="font-size:0.8rem;opacity:0.7;">Powered by Cloudflare &amp; Firebase</div>
        </aside>

        <main class="auth-panel">
          <div class="auth-card">
            <div class="brand" style="padding:0;margin-bottom:4px;">
              <img class="brand-logo" src="/assets/pratham-palep-logo.jpg" alt="">
              <span>Pratham Palep eLibrary</span>
            </div>
            <h2>${escapeHtml(title)}</h2>
            <p class="auth-sub">${escapeHtml(subtitle)}</p>

            <form id="auth-form" style="display:flex;flex-direction:column;gap:12px;">
              ${mode === "signup" ? `
                <div class="field">
                  <label for="auth-name">Full Name</label>
                  <input id="auth-name" class="input" type="text" placeholder="Your name" required autocomplete="name">
                </div>
              ` : ""}
              <div class="field">
                <label for="auth-email">Email Address</label>
                <input id="auth-email" class="input" type="email" placeholder="you@example.com" required autocomplete="email">
              </div>
              ${mode !== "reset" ? `
                <div class="field">
                  <label for="auth-password">Password</label>
                  <input id="auth-password" class="input" type="password" placeholder="${mode === "signup" ? "At least 6 characters" : "Enter password"}" required minlength="6" autocomplete="${mode === "signup" ? "new-password" : "current-password"}">
                </div>
              ` : ""}
              <div id="auth-error" style="font-size:0.84rem;color:var(--danger);min-height:18px;"></div>
              <button id="auth-submit" type="submit" class="btn btn-primary btn-lg btn-block">
                ${mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
              </button>
            </form>

            ${mode !== "reset" ? `
              <div class="divider">or</div>
              <button id="auth-google" type="button" class="btn btn-secondary btn-lg btn-block">
                ${icons.google}
                <span>Continue with Google</span>
              </button>
            ` : ""}

            <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.84rem;color:var(--text-subtle);flex-wrap:wrap;gap:8px;">
              ${mode === "login" ? `
                <a href="#" id="switch-signup">Create an account</a>
                <a href="#" id="switch-reset">Forgot password?</a>
              ` : mode === "signup" ? `
                <span>Already have an account? <a href="#" id="switch-login">Sign in</a></span>
              ` : `
                <a href="#" id="switch-login">← Back to sign in</a>
              `}
            </div>
          </div>
        </main>
      </div>
    `;

    const errEl = container.querySelector("#auth-error");
    const submitBtn = container.querySelector("#auth-submit");
    const form = container.querySelector("#auth-form");

    const switchSignup = container.querySelector("#switch-signup");
    const switchLogin = container.querySelector("#switch-login");
    const switchReset = container.querySelector("#switch-reset");
    if (switchSignup) switchSignup.onclick = (e) => { e.preventDefault(); mode = "signup"; render(); };
    if (switchLogin) switchLogin.onclick = (e) => { e.preventDefault(); mode = "login"; render(); };
    if (switchReset) switchReset.onclick = (e) => { e.preventDefault(); mode = "reset"; render(); };

    const googleBtn = container.querySelector("#auth-google");
    if (googleBtn) {
      googleBtn.onclick = async () => {
        errEl.textContent = "";
        googleBtn.disabled = true;
        try {
          await loginWithGoogle();
        } catch (err) {
          errEl.textContent = friendlyAuthError(err);
          googleBtn.disabled = false;
        }
      };
    }

    form.onsubmit = async (e) => {
      e.preventDefault();
      errEl.textContent = "";
      submitBtn.disabled = true;
      const email = container.querySelector("#auth-email").value;
      const password = container.querySelector("#auth-password")?.value || "";
      const name = container.querySelector("#auth-name")?.value || "";
      try {
        if (mode === "login") {
          await loginWithEmail(email, password);
        } else if (mode === "signup") {
          await signupWithEmail(name, email, password);
          toast("Account created! A verification email has been sent.", "success", 5000);
        } else {
          await resetPassword(email);
          toast("Password reset link sent. Check your inbox.", "success", 5000);
          mode = "login";
          render();
          return;
        }
      } catch (err) {
        errEl.textContent = friendlyAuthError(err);
        submitBtn.disabled = false;
      }
    };
  };

  render();
}
