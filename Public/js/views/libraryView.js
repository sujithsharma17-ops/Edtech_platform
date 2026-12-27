import { listCourses, listBooks, listMyProgress, listMyBookmarks, listMyNotes, deleteBookmark } from "../store.js";
import { escapeHtml, formatDate, toast } from "../utils/dom.js";

export async function renderLibraryView(container) {
  container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:240px;"><div class="spinner"></div></div></div>`;

  let courses = [], books = [], progress = [], bookmarks = [], notes = [];
  try {
    [courses, books, progress, bookmarks, notes] = await Promise.all([
      listCourses({ includeDrafts: false }),
      listBooks({ includeDrafts: false }),
      listMyProgress(true),
      listMyBookmarks(true),
      listMyNotes(true)
    ]);
  } catch (err) {
    container.innerHTML = `<div class="page-container"><div class="banner banner-danger">${escapeHtml(err.message)}</div></div>`;
    return;
  }

  let activeTab = "progress";

  const render = () => {
    const progressRows = progress
      .map((p) => {
        if (p.type === "course") {
          const item = courses.find((c) => c.id === p.itemId);
          return item ? { ...p, title: item.title, href: `#/course/${item.id}`, label: "Course" } : null;
        }
        const item = books.find((b) => b.id === p.itemId);
        return item ? { ...p, title: item.title, href: `#/book/${item.id}`, label: "Book" } : null;
      })
      .filter(Boolean);

    container.innerHTML = `
      <div class="page-container">
        <div class="section-header">
          <div>
            <h2>My Library</h2>
            <p>Your progress, saved bookmarks, and personal study notes.</p>
          </div>
        </div>

        <div class="tabs">
          <button class="tab-btn ${activeTab === "progress" ? "active" : ""}" data-tab="progress">Progress (${progressRows.length})</button>
          <button class="tab-btn ${activeTab === "bookmarks" ? "active" : ""}" data-tab="bookmarks">Bookmarks (${bookmarks.length})</button>
          <button class="tab-btn ${activeTab === "notes" ? "active" : ""}" data-tab="notes">Study Notes (${notes.length})</button>
        </div>

        ${activeTab === "progress" ? `
          ${progressRows.length ? `
            <div class="card">
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>Item</th><th>Type</th><th>Progress</th><th>Last Updated</th><th></th></tr></thead>
                  <tbody>
                    ${progressRows.map((r) => `
                      <tr>
                        <td><strong>${escapeHtml(r.title)}</strong></td>
                        <td><span class="badge badge-accent">${r.label}</span></td>
                        <td style="min-width:160px;">
                          <div style="display:flex;align-items:center;gap:8px;">
                            <div class="progress-track" style="flex:1;"><div class="progress-fill" style="width:${r.percentComplete || 0}%"></div></div>
                            <span style="font-size:0.78rem;font-weight:600;">${r.percentComplete || 0}%</span>
                          </div>
                        </td>
                        <td>${formatDate(r.updatedAt)}</td>
                        <td><a href="${escapeHtml(r.href)}" class="btn btn-primary btn-sm">Resume</a></td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            </div>
          ` : `<div class="empty-state"><h3>No activity yet</h3><p>Open any book or video course to start tracking your progress.</p><a href="#/courses" class="btn btn-primary btn-sm">Explore Courses</a></div>`}
        ` : activeTab === "bookmarks" ? `
          ${bookmarks.length ? `
            <div class="card">
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>Bookmark</th><th>Type</th><th>Saved</th><th></th></tr></thead>
                  <tbody>
                    ${bookmarks.map((b) => {
                      const href = b.itemType === "course"
                        ? `#/course/${b.itemId}${b.refId ? `?lesson=${encodeURIComponent(b.refId)}` : ""}`
                        : `#/book/${b.itemId}${b.refId && b.refId !== "pdf" ? `?chapter=${encodeURIComponent(b.refId)}` : ""}`;
                      return `
                        <tr>
                          <td>
                            <strong>${escapeHtml(b.title)}</strong>
                            ${b.subtitle ? `<div style="font-size:0.78rem;color:var(--text-subtle);">${escapeHtml(b.subtitle)}</div>` : ""}
                          </td>
                          <td><span class="badge badge-accent">${b.itemType === "course" ? "Lesson" : "Book"}</span></td>
                          <td>${formatDate(b.createdAt)}</td>
                          <td class="row-actions">
                            <a href="${escapeHtml(href)}" class="btn btn-secondary btn-sm">Open</a>
                            <button class="btn btn-danger-soft btn-sm" data-del-bm="${escapeHtml(b.id)}">Remove</button>
                          </td>
                        </tr>
                      `;
                    }).join("")}
                  </tbody>
                </table>
              </div>
            </div>
          ` : `<div class="empty-state"><h3>No bookmarks saved</h3><p>Click "Bookmark" while reading a book chapter or watching a lesson.</p></div>`}
        ` : `
          ${notes.length ? `
            <div class="grid-cards">
              ${notes.map((n) => {
                const href = n.itemType === "course"
                  ? `#/course/${n.itemId}${n.refId ? `?lesson=${encodeURIComponent(n.refId)}` : ""}`
                  : `#/book/${n.itemId}${n.refId && n.refId !== "pdf" ? `?chapter=${encodeURIComponent(n.refId)}` : ""}`;
                return `
                  <div class="card">
                    <div class="card-body" style="display:flex;flex-direction:column;gap:8px;">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <span class="badge badge-accent">${n.itemType === "course" ? "Lesson Note" : "Book Note"}</span>
                        <span style="font-size:0.74rem;color:var(--text-subtle);">${formatDate(n.updatedAt)}</span>
                      </div>
                      <strong style="font-size:0.95rem;">${escapeHtml(n.title || "Note")}</strong>
                      <p style="margin:0;font-size:0.86rem;color:var(--text-muted);white-space:pre-wrap;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(n.text || "")}</p>
                      <a href="${escapeHtml(href)}" class="btn btn-secondary btn-sm" style="align-self:flex-start;margin-top:4px;">Open in context</a>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          ` : `<div class="empty-state"><h3>No study notes yet</h3><p>Save notes inside any course lesson or book chapter.</p></div>`}
        `}
      </div>
    `;

    container.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => { activeTab = btn.dataset.tab; render(); };
    });
    container.querySelectorAll("[data-del-bm]").forEach((btn) => {
      btn.onclick = async () => {
        await deleteBookmark(btn.dataset.delBm);
        bookmarks = bookmarks.filter((b) => b.id !== btn.dataset.delBm);
        toast("Bookmark removed.", "info");
        render();
      };
    });
  };

  render();
}
