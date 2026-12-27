import { state, listBooks, listMyProgress } from "../store.js";
import { escapeHtml, safeUrl, formatDuration, icons } from "../utils/dom.js";

export async function renderBooksView(container) {
  container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:240px;"><div class="spinner"></div></div></div>`;

  let books = [], progressList = [];
  try {
    [books, progressList] = await Promise.all([
      listBooks({ includeDrafts: false }),
      listMyProgress()
    ]);
  } catch (err) {
    container.innerHTML = `<div class="page-container"><div class="banner banner-danger">${escapeHtml(state.dbError || err.message)}</div></div>`;
    return;
  }

  const progressMap = new Map(progressList.map((p) => [p.id, p]));
  const categories = [...new Set(books.map((b) => b.category).filter(Boolean))].sort();

  let searchTerm = "";
  let selectedCat = "";
  let selectedFmt = "";

  const renderList = () => {
    const filtered = books.filter((b) => {
      const q = searchTerm.toLowerCase();
      const matchQ = !q || (b.title || "").toLowerCase().includes(q) || (b.author || "").toLowerCase().includes(q) || (b.description || "").toLowerCase().includes(q);
      const matchC = !selectedCat || b.category === selectedCat;
      const matchF = !selectedFmt || b.format === selectedFmt;
      return matchQ && matchC && matchF;
    });

    const grid = container.querySelector("#books-grid");
    if (!filtered.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <h3>No matching books found</h3>
          <p>${books.length ? "Try clearing your search or filters." : state.isAdmin ? "Add your first book in Admin Studio." : "Books will appear here once published."}</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map((b) => {
      const pct = progressMap.get(`book_${b.id}`)?.percentComplete || 0;
      const cover = safeUrl(b.coverUrl);
      return `
        <a class="media-card" href="#/book/${escapeHtml(b.id)}">
          <div class="media-thumb book-thumb">
            ${cover ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(b.title)}" loading="lazy">` : icons.book}
            <span class="media-thumb-badge badge badge-overlay">${b.format === "pdf" ? "PDF Book" : "Chapters"}</span>
          </div>
          <div class="media-content">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span class="badge badge-accent">${escapeHtml(b.category || "General")}</span>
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
    }).join("");
  };

  container.innerHTML = `
    <div class="page-container">
      <div class="section-header">
        <div>
          <h2>Book Library</h2>
          <p>Read ${books.length} curated ${books.length === 1 ? "book" : "books"} distraction-free.</p>
        </div>
        ${state.isAdmin ? `<a href="#/admin" class="btn btn-primary btn-sm">${icons.plus} Manage Books</a>` : ""}
      </div>

      <div class="filter-bar">
        <input id="book-search" class="input search-input" type="search" placeholder="Search books by title, author, or topic…">
        <select id="book-cat" class="select">
          <option value="">All Categories</option>
          ${categories.map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join("")}
        </select>
        <select id="book-fmt" class="select">
          <option value="">All Formats</option>
          <option value="chapters">Interactive Chapters</option>
          <option value="pdf">PDF Edition</option>
        </select>
      </div>

      <div id="books-grid" class="grid-cards"></div>
    </div>
  `;

  container.querySelector("#book-search").oninput = (e) => { searchTerm = e.target.value; renderList(); };
  container.querySelector("#book-cat").onchange = (e) => { selectedCat = e.target.value; renderList(); };
  container.querySelector("#book-fmt").onchange = (e) => { selectedFmt = e.target.value; renderList(); };
  renderList();
}
