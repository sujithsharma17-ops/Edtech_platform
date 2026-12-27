import { state, listCourses, listBooks, listAnnouncements, listMyProgress } from "../store.js";
import { escapeHtml, safeUrl, formatDuration, icons } from "../utils/dom.js";

function renderCourseCard(c, progress) {
  const pct = progress?.percentComplete || 0;
  const thumb = safeUrl(c.thumbnailUrl);
  return `
    <a class="media-card" href="#/course/${escapeHtml(c.id)}">
      <div class="media-thumb">
        ${thumb ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(c.title)}" loading="lazy">` : icons.video}
        <span class="media-thumb-badge badge badge-overlay">${escapeHtml(c.level || "Beginner")}</span>
      </div>
      <div class="media-content">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <span class="badge badge-accent">${escapeHtml(c.category || "Course")}</span>
          ${c.isFeatured ? `<span class="badge badge-warning">Featured</span>` : ""}
        </div>
        <h3 class="media-title">${escapeHtml(c.title)}</h3>
        <p class="media-desc">${escapeHtml(c.description || "Structured video course.")}</p>
        ${pct > 0 ? `
          <div style="display:flex;flex-direction:column;gap:4px;">
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <span style="font-size:0.74rem;color:var(--accent-text);font-weight:600;">${pct}% complete</span>
          </div>
        ` : ""}
        <div class="media-meta">
          <span>${Number(c.lessonCount) || 0} lessons</span>
          <span>${formatDuration(c.totalDurationMin)}</span>
        </div>
      </div>
    </a>
  `;
}

function renderBookCard(b, progress) {
  const pct = progress?.percentComplete || 0;
  const cover = safeUrl(b.coverUrl);
  return `
    <a class="media-card" href="#/book/${escapeHtml(b.id)}">
      <div class="media-thumb book-thumb">
        ${cover ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(b.title)}" loading="lazy">` : icons.book}
        <span class="media-thumb-badge badge badge-overlay">${b.format === "pdf" ? "PDF Book" : "Chapters"}</span>
      </div>
      <div class="media-content">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <span class="badge badge-accent">${escapeHtml(b.category || "Book")}</span>
          ${b.isFeatured ? `<span class="badge badge-warning">Featured</span>` : ""}
        </div>
        <h3 class="media-title">${escapeHtml(b.title)}</h3>
        <p class="media-desc">${escapeHtml(b.author ? `By ${b.author}` : b.description || "")}</p>
        ${pct > 0 ? `
          <div style="display:flex;flex-direction:column;gap:4px;">
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            <span style="font-size:0.74rem;color:var(--accent-text);font-weight:600;">${pct}% read</span>
          </div>
        ` : ""}
        <div class="media-meta">
          <span>${b.format === "pdf" ? "PDF Edition" : `${Number(b.chapterCount) || 0} chapters`}</span>
          <span>${formatDuration(b.estimatedReadMin)}</span>
        </div>
      </div>
    </a>
  `;
}

export async function renderDashboardView(container) {
  const name = state.profile?.displayName || state.user?.displayName || state.user?.email?.split("@")[0] || "Learner";
  container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:240px;"><div class="spinner"></div></div></div>`;

  let courses = [], books = [], announcements = [], progressList = [];
  try {
    [courses, books, announcements, progressList] = await Promise.all([
      listCourses({ includeDrafts: false }),
      listBooks({ includeDrafts: false }),
      listAnnouncements({ activeOnly: true }),
      listMyProgress()
    ]);
  } catch (err) {
    container.innerHTML = `
      <div class="page-container">
        <div class="banner banner-danger">
          <div>
            <strong>Unable to load content from Firestore</strong>
            <div style="margin-top:4px;color:var(--text-muted);">${escapeHtml(state.dbError || err.message)}</div>
          </div>
        </div>
      </div>
    `;
    return;
  }

  const progressMap = new Map(progressList.map((p) => [p.id, p]));
  const inProgress = progressList.filter((p) => (p.percentComplete || 0) > 0 && (p.percentComplete || 0) < 100);
  const completedCount = progressList.filter((p) => (p.percentComplete || 0) >= 100).length;

  const featuredCourses = courses.filter((c) => c.isFeatured);
  const displayCourses = (featuredCourses.length ? featuredCourses : courses).slice(0, 4);
  const featuredBooks = books.filter((b) => b.isFeatured);
  const displayBooks = (featuredBooks.length ? featuredBooks : books).slice(0, 4);

  const resumeItems = inProgress
    .map((p) => {
      if (p.type === "course") {
        const c = courses.find((x) => x.id === p.itemId);
        return c ? { type: "course", item: c, progress: p, href: `#/course/${c.id}` } : null;
      }
      const b = books.find((x) => x.id === p.itemId);
      return b ? { type: "book", item: b, progress: p, href: `#/book/${b.id}` } : null;
    })
    .filter(Boolean)
    .slice(0, 4);

  container.innerHTML = `
    <div class="page-container">
      <section class="hero-banner">
        <div>
          <h1>Welcome back, ${escapeHtml(name)}</h1>
          <p>Continue reading your books, resume video lessons, or explore new topics in your library.</p>
        </div>
        <div class="hero-actions">
          <a class="btn btn-light" href="#/courses">${icons.video} Browse Courses</a>
          <a class="btn btn-outline-light" href="#/books">${icons.book} Browse Books</a>
          ${state.isAdmin ? `<a class="btn btn-outline-light" href="#/admin">${icons.shield} Admin Studio</a>` : ""}
        </div>
      </section>

      ${announcements.map((a) => `
        <div class="banner banner-info">
          <div>
            <strong>${escapeHtml(a.title)}</strong>
            ${a.body ? `<div style="margin-top:2px;color:var(--text-muted);">${escapeHtml(a.body)}</div>` : ""}
          </div>
          <span class="badge badge-accent">Announcement</span>
        </div>
      `).join("")}

      <section class="grid-stats">
        <div class="stat-card">
          <span class="stat-label">Available Courses</span>
          <span class="stat-value">${courses.length}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Available Books</span>
          <span class="stat-value">${books.length}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">In Progress</span>
          <span class="stat-value">${inProgress.length}</span>
        </div>
        <div class="stat-card">
          <span class="stat-label">Completed</span>
          <span class="stat-value">${completedCount}</span>
        </div>
      </section>

      ${resumeItems.length ? `
        <section style="display:flex;flex-direction:column;gap:14px;">
          <div class="section-header">
            <div><h2>Continue Learning</h2><p>Pick up right where you left off.</p></div>
            <a href="#/library" class="btn btn-ghost btn-sm">View My Library →</a>
          </div>
          <div class="grid-cards">
            ${resumeItems.map((r) =>
              r.type === "course" ? renderCourseCard(r.item, r.progress) : renderBookCard(r.item, r.progress)
            ).join("")}
          </div>
        </section>
      ` : ""}

      <section style="display:flex;flex-direction:column;gap:14px;">
        <div class="section-header">
          <div><h2>Featured Video Courses</h2><p>Learn step-by-step through organized video lessons.</p></div>
          <a href="#/courses" class="btn btn-ghost btn-sm">All Courses →</a>
        </div>
        ${displayCourses.length ? `
          <div class="grid-cards">
            ${displayCourses.map((c) => renderCourseCard(c, progressMap.get(`course_${c.id}`))).join("")}
          </div>
        ` : `
          <div class="empty-state">
            <h3>No courses published yet</h3>
            <p>${state.isAdmin ? "Head to Admin Studio to create and publish your first video course." : "Check back soon — new courses are being prepared."}</p>
            ${state.isAdmin ? `<a href="#/admin" class="btn btn-primary btn-sm">Open Admin Studio</a>` : ""}
          </div>
        `}
      </section>

      <section style="display:flex;flex-direction:column;gap:14px;">
        <div class="section-header">
          <div><h2>Featured Books</h2><p>Read chapter-by-chapter or open full PDF editions.</p></div>
          <a href="#/books" class="btn btn-ghost btn-sm">All Books →</a>
        </div>
        ${displayBooks.length ? `
          <div class="grid-cards">
            ${displayBooks.map((b) => renderBookCard(b, progressMap.get(`book_${b.id}`))).join("")}
          </div>
        ` : `
          <div class="empty-state">
            <h3>No books published yet</h3>
            <p>${state.isAdmin ? "Head to Admin Studio to add a chapter-based or PDF book." : "Check back soon — new books are being added to the library."}</p>
            ${state.isAdmin ? `<a href="#/admin" class="btn btn-primary btn-sm">Open Admin Studio</a>` : ""}
          </div>
        `}
      </section>
    </div>
  `;
}
