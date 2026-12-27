import { state, listCourses, listMyProgress } from "../store.js";
import { escapeHtml, safeUrl, formatDuration, icons } from "../utils/dom.js";

export async function renderCoursesView(container) {
  container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:240px;"><div class="spinner"></div></div></div>`;

  let courses = [], progressList = [];
  try {
    [courses, progressList] = await Promise.all([
      listCourses({ includeDrafts: false }),
      listMyProgress()
    ]);
  } catch (err) {
    container.innerHTML = `<div class="page-container"><div class="banner banner-danger">${escapeHtml(state.dbError || err.message)}</div></div>`;
    return;
  }

  const progressMap = new Map(progressList.map((p) => [p.id, p]));
  const categories = [...new Set(courses.map((c) => c.category).filter(Boolean))].sort();

  let searchTerm = "";
  let selectedCat = "";
  let selectedLevel = "";

  const renderList = () => {
    const filtered = courses.filter((c) => {
      const q = searchTerm.toLowerCase();
      const matchQ = !q || (c.title || "").toLowerCase().includes(q) || (c.description || "").toLowerCase().includes(q) || (c.instructor || "").toLowerCase().includes(q);
      const matchC = !selectedCat || c.category === selectedCat;
      const matchL = !selectedLevel || c.level === selectedLevel;
      return matchQ && matchC && matchL;
    });

    const grid = container.querySelector("#courses-grid");
    if (!filtered.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <h3>No matching courses found</h3>
          <p>${courses.length ? "Try clearing your search or filters." : state.isAdmin ? "Create your first course in Admin Studio." : "Courses will appear here once published."}</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map((c) => {
      const pct = progressMap.get(`course_${c.id}`)?.percentComplete || 0;
      const thumb = safeUrl(c.thumbnailUrl);
      return `
        <a class="media-card" href="#/course/${escapeHtml(c.id)}">
          <div class="media-thumb">
            ${thumb ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(c.title)}" loading="lazy">` : icons.video}
            <span class="media-thumb-badge badge badge-overlay">${escapeHtml(c.level || "Beginner")}</span>
          </div>
          <div class="media-content">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span class="badge badge-accent">${escapeHtml(c.category || "General")}</span>
              ${c.isFeatured ? `<span class="badge badge-warning">Featured</span>` : ""}
            </div>
            <h3 class="media-title">${escapeHtml(c.title)}</h3>
            <p class="media-desc">${escapeHtml(c.description || "")}</p>
            ${pct > 0 ? `
              <div style="display:flex;flex-direction:column;gap:4px;">
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                <span style="font-size:0.74rem;color:var(--accent-text);font-weight:600;">${pct}% complete</span>
              </div>
            ` : ""}
            <div class="media-meta">
              <span>${escapeHtml(c.instructor || "Instructor")} · ${Number(c.lessonCount) || 0} lessons</span>
              <span>${formatDuration(c.totalDurationMin)}</span>
            </div>
          </div>
        </a>
      `;
    }).join("");
  };

  container.innerHTML = `
    <div class="page-container">
      <div class="section-header">
        <div>
          <h2>Video Courses</h2>
          <p>Browse ${courses.length} published ${courses.length === 1 ? "course" : "courses"}.</p>
        </div>
        ${state.isAdmin ? `<a href="#/admin" class="btn btn-primary btn-sm">${icons.plus} Manage Courses</a>` : ""}
      </div>

      <div class="filter-bar">
        <input id="course-search" class="input search-input" type="search" placeholder="Search courses, topics, or instructors…">
        <select id="course-cat" class="select">
          <option value="">All Categories</option>
          ${categories.map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join("")}
        </select>
        <select id="course-level" class="select">
          <option value="">All Levels</option>
          <option value="Beginner">Beginner</option>
          <option value="Intermediate">Intermediate</option>
          <option value="Advanced">Advanced</option>
        </select>
      </div>

      <div id="courses-grid" class="grid-cards"></div>
    </div>
  `;

  container.querySelector("#course-search").oninput = (e) => { searchTerm = e.target.value; renderList(); };
  container.querySelector("#course-cat").onchange = (e) => { selectedCat = e.target.value; renderList(); };
  container.querySelector("#course-level").onchange = (e) => { selectedLevel = e.target.value; renderList(); };
  renderList();
}
