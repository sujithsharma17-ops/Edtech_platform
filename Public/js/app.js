import { auth, onAuthStateChanged, SUPER_ADMIN_EMAIL } from "./firebase.js";
import { logout, resendVerification } from "./auth.js";
import { state, syncUserProfile } from "./store.js";
import { parseHash, onRouteChange, navigate } from "./router.js";
import { escapeHtml, initials, safeUrl, toast, icons } from "./utils/dom.js";
import { renderAuthView } from "./views/authView.js";
import { renderDashboardView } from "./views/dashboardView.js";
import { renderCoursesView } from "./views/coursesView.js";
import { renderCoursePlayerView } from "./views/coursePlayerView.js";
import { renderBooksView } from "./views/booksView.js";
import { renderBookReaderView } from "./views/bookReaderView.js";
import { renderLibraryView } from "./views/libraryView.js";
import { renderAdminView, renderAdminCourseDetail, renderAdminBookDetail } from "./views/adminView.js";

const THEME_KEY = "pratham_palep_theme";
const appRoot = document.getElementById("app");

function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", next);
  try { localStorage.setItem(THEME_KEY, next); } catch {}
  return next;
}

let currentTheme = applyTheme(
  (() => {
    try { return localStorage.getItem(THEME_KEY); } catch { return null; }
  })() || (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light")
);

function routeTitle(route) {
  const first = route.segments[0] || "home";
  if (first === "courses") return "Video Courses";
  if (first === "course") return "Course Player";
  if (first === "books") return "Book Library";
  if (first === "book") return "Book Reader";
  if (first === "library") return "My Library";
  if (first === "admin") return "Admin Studio";
  return "Dashboard";
}

function renderShell(route) {
  const user = state.user;
  const displayName = state.profile?.displayName || user.displayName || user.email?.split("@")[0] || "Learner";
  const photo = safeUrl(user.photoURL);
  const roleLabel = state.isSuperAdmin ? "Super Admin" : state.isAdmin ? "Admin" : "Learner";
  const active = route.segments[0] || "home";
  const navActive = (key) => (active === key || (key === "courses" && active === "course") || (key === "books" && active === "book") ? "active" : "");

  appRoot.innerHTML = `
    <div class="shell" id="app-shell">
      <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
      <aside class="sidebar">
        <a href="#/home" class="brand">
          <img class="brand-logo" src="/assets/pratham-palep-logo.jpg" alt="">
          <span>Pratham Palep eLibrary</span>
        </a>

        <nav class="nav-section" aria-label="Primary">
          <div class="nav-label">Learn</div>
          <a class="nav-link ${navActive("home")}" href="#/home">${icons.home}<span>Dashboard</span></a>
          <a class="nav-link ${navActive("courses")}" href="#/courses">${icons.video}<span>Courses</span></a>
          <a class="nav-link ${navActive("books")}" href="#/books">${icons.book}<span>Books</span></a>
          <a class="nav-link ${navActive("library")}" href="#/library">${icons.bookmark}<span>My Library</span></a>
          ${state.isAdmin ? `
            <div class="nav-label" style="margin-top:8px;">Manage</div>
            <a class="nav-link ${navActive("admin")}" href="#/admin">${icons.shield}<span>Admin Studio</span></a>
          ` : ""}
        </nav>

        <div class="sidebar-footer">
          <div class="user-pill">
            <div class="avatar">${photo ? `<img src="${escapeHtml(photo)}" alt="">` : escapeHtml(initials(displayName, user.email))}</div>
            <div class="user-meta">
              <div class="user-name">${escapeHtml(displayName)}</div>
              <div class="user-role">${escapeHtml(roleLabel)}</div>
            </div>
          </div>
          <button id="btn-signout" class="btn btn-ghost btn-sm" style="justify-content:flex-start;">
            ${icons.logout}<span>Sign out</span>
          </button>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <button id="mobile-menu-btn" class="btn btn-ghost btn-icon mobile-menu-btn" aria-label="Open menu">${icons.menu}</button>
            <div class="topbar-title">${escapeHtml(routeTitle(route))}</div>
          </div>
          <div class="topbar-actions">
            ${state.isAdmin ? `<a href="#/admin" class="btn btn-secondary btn-sm">${icons.shield} Admin</a>` : ""}
            <button id="theme-toggle" class="btn btn-ghost btn-icon" aria-label="Toggle theme" title="Toggle light/dark theme">
              ${currentTheme === "dark" ? icons.sun : icons.moon}
            </button>
          </div>
        </header>

        <div id="global-banners" style="padding:14px 24px 0;max-width:1240px;width:100%;margin:0 auto;display:flex;flex-direction:column;gap:10px;"></div>
        <main id="view-root"></main>
      </div>
    </div>
  `;

  const shell = document.getElementById("app-shell");
  document.getElementById("mobile-menu-btn").onclick = () => shell.classList.toggle("sidebar-open");
  document.getElementById("sidebar-backdrop").onclick = () => shell.classList.remove("sidebar-open");
  document.querySelectorAll(".nav-link").forEach((a) => {
    a.addEventListener("click", () => shell.classList.remove("sidebar-open"));
  });

  document.getElementById("theme-toggle").onclick = (e) => {
    currentTheme = applyTheme(currentTheme === "dark" ? "light" : "dark");
    e.currentTarget.innerHTML = currentTheme === "dark" ? icons.sun : icons.moon;
  };

  document.getElementById("btn-signout").onclick = async () => {
    await logout();
    navigate("/home");
  };

  const banners = document.getElementById("global-banners");
  const bannerHtml = [];

  if (state.isSuspended) {
    bannerHtml.push(`
      <div class="banner banner-danger">
        <div><strong>Account Suspended</strong><div style="margin-top:2px;color:var(--text-muted);">Your account cannot save progress or notes right now. Contact the administrator.</div></div>
      </div>
    `);
  }
  if (!user.emailVerified && user.email) {
    const isUnverifiedAdmin = user.email.toLowerCase() === SUPER_ADMIN_EMAIL;
    bannerHtml.push(`
      <div class="banner banner-warning">
        <div>
          <strong>Verify your email address</strong>
          <div style="margin-top:2px;color:var(--text-muted);">
            ${isUnverifiedAdmin
              ? "Admin permissions require a verified email. Click the link sent to your inbox (or sign in with Google)."
              : "Check your inbox to verify your email address for full account security."}
          </div>
        </div>
        <button id="btn-resend-verify" class="btn btn-secondary btn-sm">Resend Email</button>
      </div>
    `);
  }
  if (!bannerHtml.length) {
    banners.style.display = "none";
  } else {
    banners.innerHTML = bannerHtml.join("");
    const resendBtn = document.getElementById("btn-resend-verify");
    if (resendBtn) {
      resendBtn.onclick = async () => {
        try {
          await resendVerification();
          toast("Verification email sent! Check your inbox.", "success");
        } catch (err) {
          toast("Could not send email: " + err.message, "error");
        }
      };
    }
  }
}

async function renderCurrentRoute(route) {
  if (!state.user) {
    renderAuthView(appRoot);
    return;
  }

  renderShell(route);
  const viewRoot = document.getElementById("view-root");
  const [first, second, third] = route.segments;

  switch (first) {
    case "courses":
      return renderCoursesView(viewRoot);
    case "course":
      return second ? renderCoursePlayerView(viewRoot, second, route.params) : renderCoursesView(viewRoot);
    case "books":
      return renderBooksView(viewRoot);
    case "book":
      return second ? renderBookReaderView(viewRoot, second, route.params) : renderBooksView(viewRoot);
    case "library":
      return renderLibraryView(viewRoot);
    case "admin":
      if (second === "courses" && third) return renderAdminCourseDetail(viewRoot, third);
      if (second === "books" && third) return renderAdminBookDetail(viewRoot, third);
      return renderAdminView(viewRoot);
    default:
      return renderDashboardView(viewRoot);
  }
}

let routerBound = false;
onAuthStateChanged(auth, async (user) => {
  await syncUserProfile(user);
  if (!routerBound) {
    routerBound = true;
    onRouteChange((route) => { renderCurrentRoute(route); });
  } else {
    renderCurrentRoute(parseHash());
  }
});
