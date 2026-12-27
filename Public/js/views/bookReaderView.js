import {
  state,
  getBook,
  listChapters,
  getProgress,
  saveProgress,
  getNote,
  saveNote,
  listMyBookmarks,
  toggleBookmark
} from "../store.js";
import { escapeHtml, safeUrl, formatDuration, toast, icons } from "../utils/dom.js";
import { renderMarkdown } from "../utils/markdown.js";
import { buildPdfEmbedUrl } from "../utils/media.js";

const READER_PREFS_KEY = "pratham_palep_reader_prefs";
function loadPrefs() {
  try {
    return {
      theme: "light",
      font: "serif",
      size: 18,
      ...JSON.parse(localStorage.getItem(READER_PREFS_KEY) || "{}")
    };
  } catch {
    return { theme: "light", font: "serif", size: 18 };
  }
}
function savePrefs(p) {
  try { localStorage.setItem(READER_PREFS_KEY, JSON.stringify(p)); } catch {}
}

export async function renderBookReaderView(container, bookId, params) {
  container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:260px;"><div class="spinner"></div></div></div>`;

  let book, chapters = [], progress = null, bookmarks = [];
  try {
    [book, chapters, progress, bookmarks] = await Promise.all([
      getBook(bookId),
      listChapters(bookId),
      getProgress(`book_${bookId}`),
      listMyBookmarks()
    ]);
  } catch (err) {
    container.innerHTML = `<div class="page-container"><div class="banner banner-danger">${escapeHtml(err.message)}</div></div>`;
    return;
  }

  if (!book) {
    container.innerHTML = `
      <div class="page-container">
        <div class="empty-state">
          <h3>Book not found</h3>
          <p>This book may have been removed or is not yet published.</p>
          <a href="#/books" class="btn btn-primary btn-sm">Back to Library</a>
        </div>
      </div>
    `;
    return;
  }

  /* ---------- PDF Mode ---------- */
  if (book.format === "pdf") {
    const embedUrl = buildPdfEmbedUrl(book.pdfUrl);
    const directUrl = safeUrl(book.pdfUrl);
    const noteId = `note_book_${bookId}_pdf`;
    const [noteDoc] = await Promise.all([getNote(noteId).catch(() => null)]);
    const isBm = bookmarks.some((b) => b.id === `book_${bookId}_pdf`);

    container.innerHTML = `
      <div class="page-container">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <a href="#/books" class="btn btn-ghost btn-sm">${icons.arrowLeft} Back to Books</a>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-bm-pdf" class="btn btn-secondary btn-sm">${icons.bookmark} ${isBm ? "Bookmarked" : "Bookmark"}</button>
            ${directUrl ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(directUrl)}" target="_blank" rel="noopener noreferrer">↗ Open PDF</a>` : ""}
            <button id="btn-mark-read" class="btn btn-primary btn-sm">${icons.check} ${(progress?.percentComplete || 0) >= 100 ? "Finished" : "Mark as Read"}</button>
            ${state.isAdmin ? `<a href="#/admin/books/${escapeHtml(bookId)}" class="btn btn-secondary btn-sm">Edit Book</a>` : ""}
          </div>
        </div>

        <div>
          <span class="badge badge-accent">${escapeHtml(book.category || "Book")}</span>
          <h2 style="margin:6px 0 4px;font-family:var(--font-serif);font-size:1.75rem;">${escapeHtml(book.title)}</h2>
          <p style="margin:0;color:var(--text-subtle);">${book.author ? `By ${escapeHtml(book.author)}` : ""}</p>
        </div>

        ${embedUrl ? `<iframe class="pdf-frame" src="${escapeHtml(embedUrl)}" title="${escapeHtml(book.title)}"></iframe>` : `
          <div class="empty-state"><h3>PDF URL not set yet</h3><p>The admin hasn't attached a PDF link to this book.</p></div>
        `}

        <div class="notes-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>Reading Notes</strong>
            <button id="btn-save-pdf-note" class="btn btn-primary btn-sm">Save Note</button>
          </div>
          <textarea id="pdf-note" class="textarea" placeholder="Capture thoughts, quotes, or page references…">${escapeHtml(noteDoc?.text || "")}</textarea>
        </div>
      </div>
    `;

    container.querySelector("#btn-bm-pdf").onclick = async () => {
      const added = await toggleBookmark({
        bookmarkId: `book_${bookId}_pdf`,
        itemType: "book",
        itemId: bookId,
        refId: "pdf",
        title: book.title,
        subtitle: book.author || "PDF Book"
      });
      toast(added ? "Book bookmarked." : "Bookmark removed.", "info");
      renderBookReaderView(container, bookId, params);
    };

    container.querySelector("#btn-mark-read").onclick = async () => {
      const nextPct = (progress?.percentComplete || 0) >= 100 ? 50 : 100;
      await saveProgress(`book_${bookId}`, { type: "book", itemId: bookId, percentComplete: nextPct, lastChapterId: "pdf" });
      toast(nextPct === 100 ? "Marked as finished!" : "Marked as in progress.", "success");
      renderBookReaderView(container, bookId, params);
    };

    container.querySelector("#btn-save-pdf-note").onclick = async () => {
      await saveNote(noteId, {
        itemType: "book",
        itemId: bookId,
        refId: "pdf",
        title: book.title,
        text: container.querySelector("#pdf-note").value
      });
      toast("Note saved.", "success");
    };
    return;
  }

  /* ---------- Interactive Chapter Reader Mode ---------- */
  const prefs = loadPrefs();
  const requestedChapter = params?.get("chapter");
  let activeChapter =
    chapters.find((c) => c.id === requestedChapter) ||
    chapters.find((c) => c.id === progress?.lastChapterId) ||
    chapters[0] ||
    null;

  const isBm = () =>
    activeChapter && bookmarks.some((b) => b.id === `book_${bookId}_${activeChapter.id}`);

  const updateChapterProgress = async (ch) => {
    if (!ch || !chapters.length) return;
    const idx = chapters.findIndex((c) => c.id === ch.id);
    const pct = Math.max(progress?.percentComplete || 0, Math.round(((idx + 1) / chapters.length) * 100));
    progress = { ...(progress || {}), lastChapterId: ch.id, percentComplete: pct };
    await saveProgress(`book_${bookId}`, {
      type: "book",
      itemId: bookId,
      lastChapterId: ch.id,
      percentComplete: pct
    }).catch(() => {});
  };

  const render = async () => {
    const idx = activeChapter ? chapters.findIndex((c) => c.id === activeChapter.id) : -1;
    const prevCh = idx > 0 ? chapters[idx - 1] : null;
    const nextCh = idx >= 0 && idx < chapters.length - 1 ? chapters[idx + 1] : null;
    const noteId = activeChapter ? `note_book_${bookId}_${activeChapter.id}` : null;
    const noteDoc = noteId ? await getNote(noteId).catch(() => null) : null;

    container.innerHTML = `
      <div class="page-container">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <a href="#/books" class="btn btn-ghost btn-sm">${icons.arrowLeft} Back to Books</a>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="badge badge-accent">${escapeHtml(book.category || "Book")}</span>
            <span class="badge">${chapters.length} chapters</span>
            ${state.isAdmin ? `<a href="#/admin/books/${escapeHtml(bookId)}" class="btn btn-secondary btn-sm">Edit Book</a>` : ""}
          </div>
        </div>

        <div class="reader-shell" data-reader-theme="${escapeHtml(prefs.theme)}">
          <aside class="reader-toc">
            <div style="padding:0 6px 10px;border-bottom:1px solid var(--r-border);margin-bottom:4px;">
              <div style="font-family:var(--font-serif);font-size:1.05rem;font-weight:600;line-height:1.3;">${escapeHtml(book.title)}</div>
              ${book.author ? `<div style="font-size:0.78rem;color:var(--r-muted);margin-top:2px;">${escapeHtml(book.author)}</div>` : ""}
            </div>
            ${chapters.map((ch, i) => `
              <button class="toc-item ${activeChapter?.id === ch.id ? "active" : ""}" data-ch-id="${escapeHtml(ch.id)}">
                <span style="opacity:0.6;font-size:0.78rem;margin-top:1px;">${i + 1}.</span>
                <span style="flex:1;">${escapeHtml(ch.title)}</span>
              </button>
            `).join("")}
            ${!chapters.length ? `<div style="padding:10px;font-size:0.84rem;color:var(--r-muted);">No chapters yet.</div>` : ""}
          </aside>

          <div class="reader-main">
            <div class="reader-toolbar">
              <div style="font-size:0.82rem;color:var(--r-muted);">
                ${activeChapter ? `Chapter ${idx + 1} of ${chapters.length} · ${formatDuration(activeChapter.readingTimeMin)}` : escapeHtml(book.title)}
              </div>
              <div class="reader-controls">
                <button class="reader-chip" data-size="-1" title="Decrease font size">A-</button>
                <button class="reader-chip" data-size="1" title="Increase font size">A+</button>
                <button class="reader-chip ${prefs.font === "serif" ? "active" : ""}" data-font="serif">Serif</button>
                <button class="reader-chip ${prefs.font === "sans" ? "active" : ""}" data-font="sans">Sans</button>
                <button class="reader-chip ${prefs.theme === "light" ? "active" : ""}" data-rtheme="light">Light</button>
                <button class="reader-chip ${prefs.theme === "sepia" ? "active" : ""}" data-rtheme="sepia">Sepia</button>
                <button class="reader-chip ${prefs.theme === "dark" ? "active" : ""}" data-rtheme="dark">Dark</button>
                ${activeChapter ? `<button id="btn-ch-bm" class="reader-chip ${isBm() ? "active" : ""}">${isBm() ? "Bookmarked" : "Bookmark"}</button>` : ""}
              </div>
            </div>

            <div class="reader-article-wrap">
              ${activeChapter ? `
                <article class="reader-article font-${escapeHtml(prefs.font)}" style="font-size:${Number(prefs.size)}px;">
                  <h1>${escapeHtml(activeChapter.title)}</h1>
                  ${renderMarkdown(activeChapter.contentMarkdown)}
                </article>
              ` : `
                <div class="empty-state"><h3>No chapters added yet</h3><p>Check back soon or add chapters from Admin Studio.</p></div>
              `}
            </div>

            ${activeChapter ? `
              <div class="reader-nav-footer">
                <button id="ch-prev" class="btn btn-secondary btn-sm" ${prevCh ? "" : "disabled"}>${icons.arrowLeft} Previous Chapter</button>
                <span style="font-size:0.8rem;color:var(--r-muted);">${Math.round(((idx + 1) / chapters.length) * 100)}% through book</span>
                <button id="ch-next" class="btn btn-primary btn-sm" ${nextCh ? "" : "disabled"}>Next Chapter ${icons.arrowRight}</button>
              </div>
            ` : ""}
          </div>
        </div>

        ${activeChapter ? `
          <div class="notes-panel">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>Chapter Notes</strong>
              <button id="btn-save-ch-note" class="btn btn-primary btn-sm">Save Note</button>
            </div>
            <textarea id="ch-note" class="textarea" placeholder="Highlight thoughts or summary notes for this chapter…">${escapeHtml(noteDoc?.text || "")}</textarea>
          </div>
        ` : ""}
      </div>
    `;

    container.querySelectorAll("[data-ch-id]").forEach((btn) => {
      btn.onclick = () => {
        const next = chapters.find((c) => c.id === btn.dataset.chId);
        if (next) {
          activeChapter = next;
          updateChapterProgress(next);
          render();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      };
    });

    container.querySelectorAll("[data-size]").forEach((btn) => {
      btn.onclick = () => {
        prefs.size = Math.min(26, Math.max(14, Number(prefs.size) + Number(btn.dataset.size) * 2));
        savePrefs(prefs);
        const art = container.querySelector(".reader-article");
        if (art) art.style.fontSize = `${prefs.size}px`;
      };
    });
    container.querySelectorAll("[data-font]").forEach((btn) => {
      btn.onclick = () => { prefs.font = btn.dataset.font; savePrefs(prefs); render(); };
    });
    container.querySelectorAll("[data-rtheme]").forEach((btn) => {
      btn.onclick = () => { prefs.theme = btn.dataset.rtheme; savePrefs(prefs); render(); };
    });

    const prevBtn = container.querySelector("#ch-prev");
    if (prevBtn && prevCh) prevBtn.onclick = () => { activeChapter = prevCh; updateChapterProgress(prevCh); render(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    const nextBtn = container.querySelector("#ch-next");
    if (nextBtn && nextCh) nextBtn.onclick = () => { activeChapter = nextCh; updateChapterProgress(nextCh); render(); window.scrollTo({ top: 0, behavior: "smooth" }); };

    const bmBtn = container.querySelector("#btn-ch-bm");
    if (bmBtn && activeChapter) {
      bmBtn.onclick = async () => {
        const added = await toggleBookmark({
          bookmarkId: `book_${bookId}_${activeChapter.id}`,
          itemType: "book",
          itemId: bookId,
          refId: activeChapter.id,
          title: activeChapter.title,
          subtitle: book.title
        });
        bookmarks = await listMyBookmarks(true);
        toast(added ? "Chapter bookmarked." : "Bookmark removed.", "info");
        render();
      };
    }

    const noteBtn = container.querySelector("#btn-save-ch-note");
    if (noteBtn && activeChapter) {
      noteBtn.onclick = async () => {
        await saveNote(noteId, {
          itemType: "book",
          itemId: bookId,
          refId: activeChapter.id,
          title: `${book.title} — ${activeChapter.title}`,
          text: container.querySelector("#ch-note").value
        });
        toast("Note saved.", "success");
      };
    }
  };

  if (activeChapter) updateChapterProgress(activeChapter);
  await render();
}
