import {
  state,
  listCourses,
  getCourse,
  saveCourse,
  deleteCourse,
  listLessons,
  saveLesson,
  deleteLesson,
  listBooks,
  getBook,
  saveBook,
  deleteBook,
  listChapters,
  saveChapter,
  deleteChapter,
  listAnnouncements,
  saveAnnouncement,
  deleteAnnouncement,
  listUsers,
  updateUserAccess
} from "../store.js";
import { SUPER_ADMIN_EMAIL } from "../firebase.js";
import { escapeHtml, formatDate, formatDuration, openModal, confirmDialog, toast, icons } from "../utils/dom.js";
import { detectVideoProvider, buildVideoEmbedHtml } from "../utils/media.js";
import { renderMarkdown } from "../utils/markdown.js";
import { uploadAdminMedia } from "../storage.js";
import { navigate } from "../router.js";

function bindMediaUpload(el, { input, fileInput, kind, label, appendResource = false }) {
  const target = el.querySelector(input);
  const picker = el.querySelector(fileInput);
  const button = el.querySelector(`[data-upload-for="${fileInput.slice(1)}"]`);
  const status = el.querySelector(`[data-upload-status="${fileInput.slice(1)}"]`);
  button.onclick = () => picker.click();
  picker.onchange = async () => {
    const file = picker.files?.[0];
    if (!file) return;
    button.disabled = true;
    status.textContent = "Uploading…";
    try {
      const url = await uploadAdminMedia(file, kind);
      if (appendResource) {
        const resources = el.querySelector(input);
        resources.value = `${resources.value.trim()}${resources.value.trim() ? "\n" : ""}${label} | ${url}`;
      } else target.value = url;
      status.textContent = "Upload complete.";
    } catch (error) {
      status.textContent = error.message;
      toast(`Upload failed: ${error.message}`, "error");
    } finally {
      button.disabled = false;
      picker.value = "";
    }
  };
}

function denyView(container) {
  container.innerHTML = `
    <div class="page-container">
      <div class="empty-state">
        <h3>Admin Access Required</h3>
        <p>Only verified administrators (including <strong>${escapeHtml(SUPER_ADMIN_EMAIL)}</strong>) can access the Admin Studio. If you signed in with Email/Password, verify your email first.</p>
        <a href="#/home" class="btn btn-primary btn-sm">Return Home</a>
      </div>
    </div>
  `;
}

function openCourseModal(course, onSaved) {
  const isEdit = Boolean(course?.id);
  openModal({
    title: isEdit ? "Edit Course" : "Create New Course",
    size: "lg",
    bodyHtml: `
      <form id="course-form" class="form-grid">
        <div class="field full">
          <label for="c-title">Course Title *</label>
          <input id="c-title" class="input" required maxlength="140" value="${escapeHtml(course?.title || "")}" placeholder="e.g., Full-Stack Web Development">
        </div>
        <div class="field full">
          <label for="c-desc">Description</label>
          <textarea id="c-desc" class="textarea" maxlength="2000" placeholder="What will learners gain from this course?">${escapeHtml(course?.description || "")}</textarea>
        </div>
        <div class="field">
          <label for="c-cat">Category</label>
          <input id="c-cat" class="input" maxlength="60" value="${escapeHtml(course?.category || "General")}" placeholder="Programming, Science, Design…">
        </div>
        <div class="field">
          <label for="c-level">Level</label>
          <select id="c-level" class="select">
            ${["Beginner", "Intermediate", "Advanced"].map((lvl) => `<option value="${lvl}" ${(course?.level || "Beginner") === lvl ? "selected" : ""}>${lvl}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="c-inst">Instructor</label>
          <input id="c-inst" class="input" maxlength="80" value="${escapeHtml(course?.instructor || state.profile?.displayName || "Admin")}">
        </div>
        <div class="field">
          <label for="c-status">Visibility Status</label>
          <select id="c-status" class="select">
            <option value="draft" ${(course?.status || "draft") === "draft" ? "selected" : ""}>Draft (Admin only)</option>
            <option value="published" ${course?.status === "published" ? "selected" : ""}>Published (Visible to learners)</option>
          </select>
        </div>
        <div class="field full">
          <label for="c-thumb">Thumbnail Image URL (optional)</label>
          <input id="c-thumb" class="input" type="url" value="${escapeHtml(course?.thumbnailUrl || "")}" placeholder="https://...">
          <div style="display:flex;align-items:center;gap:10px;margin-top:8px;">
            <input id="c-thumb-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
            <button type="button" class="btn btn-secondary btn-sm" data-upload-for="c-thumb-file">Upload image</button>
            <span data-upload-status="c-thumb-file" class="field-hint">JPG, PNG or WebP · up to 10 MB</span>
          </div>
        </div>
        <div class="field full" style="flex-direction:row;align-items:center;gap:8px;">
          <input id="c-feat" type="checkbox" ${course?.isFeatured ? "checked" : ""}>
          <label for="c-feat" style="margin:0;cursor:pointer;">Feature this course on the learner dashboard</label>
        </div>
      </form>
    `,
    footerHtml: `
      <button class="btn btn-secondary" data-close-modal>Cancel</button>
      <button class="btn btn-primary" id="save-course-btn">${isEdit ? "Save Changes" : "Create Course"}</button>
    `,
    onMount: (el, close) => {
      bindMediaUpload(el, { input: "#c-thumb", fileInput: "#c-thumb-file", kind: "courseThumbnail" });
      el.querySelector("#save-course-btn").onclick = async () => {
        const title = el.querySelector("#c-title").value.trim();
        if (!title) { toast("Course title is required.", "warning"); return; }
        const btn = el.querySelector("#save-course-btn");
        btn.disabled = true;
        try {
          const id = await saveCourse(course?.id, {
            title,
            description: el.querySelector("#c-desc").value,
            category: el.querySelector("#c-cat").value,
            level: el.querySelector("#c-level").value,
            instructor: el.querySelector("#c-inst").value,
            status: el.querySelector("#c-status").value,
            thumbnailUrl: el.querySelector("#c-thumb").value,
            isFeatured: el.querySelector("#c-feat").checked
          });
          toast(isEdit ? "Course updated." : "Course created!", "success");
          close();
          onSaved(id);
        } catch (err) {
          toast("Save failed: " + err.message, "error");
          btn.disabled = false;
        }
      };
    }
  });
}

function openLessonModal(courseId, lesson, nextOrder, onSaved) {
  const isEdit = Boolean(lesson?.id);
  const resText = Array.isArray(lesson?.resources)
    ? lesson.resources.map((r) => `${r.label} | ${r.url}`).join("\n")
    : "";

  openModal({
    title: isEdit ? "Edit Lesson" : "Add Video Lesson",
    size: "lg",
    bodyHtml: `
      <form id="lesson-form" class="form-grid">
        <div class="field full">
          <label for="l-title">Lesson Title *</label>
          <input id="l-title" class="input" required maxlength="140" value="${escapeHtml(lesson?.title || "")}" placeholder="e.g., Introduction to Async JavaScript">
        </div>
        <div class="field">
          <label for="l-module">Module / Section</label>
          <input id="l-module" class="input" maxlength="80" value="${escapeHtml(lesson?.moduleName || "Module 1")}">
        </div>
        <div class="field">
          <label for="l-order">Order</label>
          <input id="l-order" class="input" type="number" min="1" value="${Number(lesson?.order) || nextOrder || 1}">
        </div>
        <div class="field">
          <label for="l-provider">Video Provider</label>
          <select id="l-provider" class="select">
            <option value="youtube" ${(lesson?.videoProvider || "youtube") === "youtube" ? "selected" : ""}>YouTube (Public / Unlisted)</option>
            <option value="vimeo" ${lesson?.videoProvider === "vimeo" ? "selected" : ""}>Vimeo</option>
            <option value="drive" ${lesson?.videoProvider === "drive" ? "selected" : ""}>Google Drive</option>
            <option value="mp4" ${lesson?.videoProvider === "mp4" ? "selected" : ""}>Direct MP4 / WebM URL</option>
          </select>
        </div>
        <div class="field">
          <label for="l-dur">Duration (minutes)</label>
          <input id="l-dur" class="input" type="number" min="0" value="${Number(lesson?.durationMin) || 0}">
        </div>
        <div class="field full">
          <label for="l-url">Video URL *</label>
          <input id="l-url" class="input" type="url" value="${escapeHtml(lesson?.videoUrl || "")}" placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/...">
          <span class="field-hint">Tip: Unlisted YouTube videos keep streaming 100% free with zero bandwidth cost.</span>
        </div>
        <div class="field full">
          <label>Live Video Preview</label>
          <div id="l-preview" class="video-stage">${buildVideoEmbedHtml(lesson?.videoUrl || "", lesson?.videoProvider || "youtube")}</div>
        </div>
        <div class="field full">
          <label for="l-summary">Lesson Summary</label>
          <textarea id="l-summary" class="textarea" maxlength="3000" placeholder="Key concepts covered in this lesson…">${escapeHtml(lesson?.summary || "")}</textarea>
        </div>
        <div class="field full">
          <label for="l-resources">Resources (optional, one per line: <code>Label | https://...</code>)</label>
          <textarea id="l-resources" class="textarea" style="min-height:76px;" placeholder="Slides PDF | https://example.com/slides.pdf">${escapeHtml(resText)}</textarea>
          <div style="display:flex;align-items:center;gap:10px;margin-top:8px;">
            <input id="l-resource-file" type="file" accept="application/pdf" hidden>
            <button type="button" class="btn btn-secondary btn-sm" data-upload-for="l-resource-file">Upload PDF resource</button>
            <span data-upload-status="l-resource-file" class="field-hint">PDF · up to 50 MB</span>
          </div>
        </div>
      </form>
    `,
    footerHtml: `
      <button class="btn btn-secondary" data-close-modal>Cancel</button>
      <button class="btn btn-primary" id="save-lesson-btn">${isEdit ? "Save Lesson" : "Add Lesson"}</button>
    `,
    onMount: (el, close) => {
      bindMediaUpload(el, { input: "#l-resources", fileInput: "#l-resource-file", kind: "lessonResource", label: "Lesson resource", appendResource: true });
      const urlInput = el.querySelector("#l-url");
      const provSelect = el.querySelector("#l-provider");
      const preview = el.querySelector("#l-preview");
      const refreshPreview = () => {
        const auto = detectVideoProvider(urlInput.value);
        if (urlInput.value.trim()) provSelect.value = auto;
        preview.innerHTML = buildVideoEmbedHtml(urlInput.value, provSelect.value);
      };
      urlInput.addEventListener("change", refreshPreview);
      provSelect.addEventListener("change", () => {
        preview.innerHTML = buildVideoEmbedHtml(urlInput.value, provSelect.value);
      });

      el.querySelector("#save-lesson-btn").onclick = async () => {
        const title = el.querySelector("#l-title").value.trim();
        const videoUrl = urlInput.value.trim();
        if (!title || !videoUrl) { toast("Title and Video URL are required.", "warning"); return; }
        const resources = el.querySelector("#l-resources").value
          .split("\n")
          .map((line) => line.split("|").map((p) => p.trim()))
          .filter((parts) => parts.length >= 2 && parts[0] && parts[1])
          .map(([label, url]) => ({ label, url }));

        const btn = el.querySelector("#save-lesson-btn");
        btn.disabled = true;
        try {
          await saveLesson(courseId, lesson?.id, {
            title,
            moduleName: el.querySelector("#l-module").value,
            order: el.querySelector("#l-order").value,
            videoProvider: provSelect.value,
            videoUrl,
            durationMin: el.querySelector("#l-dur").value,
            summary: el.querySelector("#l-summary").value,
            resources
          });
          toast(isEdit ? "Lesson updated." : "Lesson added!", "success");
          close();
          onSaved();
        } catch (err) {
          toast("Save failed: " + err.message, "error");
          btn.disabled = false;
        }
      };
    }
  });
}

function openBookModal(book, onSaved) {
  const isEdit = Boolean(book?.id);
  openModal({
    title: isEdit ? "Edit Book" : "Create New Book",
    size: "lg",
    bodyHtml: `
      <form id="book-form" class="form-grid">
        <div class="field full">
          <label for="b-title">Book Title *</label>
          <input id="b-title" class="input" required maxlength="140" value="${escapeHtml(book?.title || "")}" placeholder="e.g., Modern Computer Science Fundamentals">
        </div>
        <div class="field">
          <label for="b-author">Author</label>
          <input id="b-author" class="input" maxlength="100" value="${escapeHtml(book?.author || "")}">
        </div>
        <div class="field">
          <label for="b-cat">Category</label>
          <input id="b-cat" class="input" maxlength="60" value="${escapeHtml(book?.category || "General")}">
        </div>
        <div class="field">
          <label for="b-format">Book Format</label>
          <select id="b-format" class="select">
            <option value="chapters" ${(book?.format || "chapters") === "chapters" ? "selected" : ""}>Interactive Markdown Chapters (Stored in Firestore)</option>
            <option value="pdf" ${book?.format === "pdf" ? "selected" : ""}>PDF Edition (External PDF / Google Drive URL)</option>
          </select>
        </div>
        <div class="field">
          <label for="b-status">Visibility Status</label>
          <select id="b-status" class="select">
            <option value="draft" ${(book?.status || "draft") === "draft" ? "selected" : ""}>Draft (Admin only)</option>
            <option value="published" ${book?.status === "published" ? "selected" : ""}>Published (Visible to learners)</option>
          </select>
        </div>
        <div class="field full" id="pdf-url-wrap" ${book?.format === "pdf" ? "" : "hidden"}>
          <label for="b-pdf">PDF URL (HTTPS or Google Drive share link)</label>
          <input id="b-pdf" class="input" type="url" value="${escapeHtml(book?.pdfUrl || "")}" placeholder="https://drive.google.com/file/d/.../view">
          <div style="display:flex;align-items:center;gap:10px;margin-top:8px;">
            <input id="b-pdf-file" type="file" accept="application/pdf" hidden>
            <button type="button" class="btn btn-secondary btn-sm" data-upload-for="b-pdf-file">Upload PDF</button>
            <span data-upload-status="b-pdf-file" class="field-hint">PDF · up to 50 MB</span>
          </div>
        </div>
        <div class="field full">
          <label for="b-desc">Description</label>
          <textarea id="b-desc" class="textarea" maxlength="2000">${escapeHtml(book?.description || "")}</textarea>
        </div>
        <div class="field">
          <label for="b-cover">Cover Image URL (optional)</label>
          <input id="b-cover" class="input" type="url" value="${escapeHtml(book?.coverUrl || "")}" placeholder="https://...">
          <div style="display:flex;align-items:center;gap:10px;margin-top:8px;">
            <input id="b-cover-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
            <button type="button" class="btn btn-secondary btn-sm" data-upload-for="b-cover-file">Upload cover</button>
            <span data-upload-status="b-cover-file" class="field-hint">JPG, PNG or WebP · up to 10 MB</span>
          </div>
        </div>
        <div class="field">
          <label for="b-readmin">Estimated Reading Time (minutes)</label>
          <input id="b-readmin" class="input" type="number" min="0" value="${Number(book?.estimatedReadMin) || 0}">
        </div>
        <div class="field full" style="flex-direction:row;align-items:center;gap:8px;">
          <input id="b-feat" type="checkbox" ${book?.isFeatured ? "checked" : ""}>
          <label for="b-feat" style="margin:0;cursor:pointer;">Feature this book on the learner dashboard</label>
        </div>
      </form>
    `,
    footerHtml: `
      <button class="btn btn-secondary" data-close-modal>Cancel</button>
      <button class="btn btn-primary" id="save-book-btn">${isEdit ? "Save Changes" : "Create Book"}</button>
    `,
    onMount: (el, close) => {
      bindMediaUpload(el, { input: "#b-pdf", fileInput: "#b-pdf-file", kind: "bookPdf" });
      bindMediaUpload(el, { input: "#b-cover", fileInput: "#b-cover-file", kind: "bookCover" });
      const fmtSel = el.querySelector("#b-format");
      const pdfWrap = el.querySelector("#pdf-url-wrap");
      fmtSel.onchange = () => { pdfWrap.hidden = fmtSel.value !== "pdf"; };

      el.querySelector("#save-book-btn").onclick = async () => {
        const title = el.querySelector("#b-title").value.trim();
        if (!title) { toast("Book title is required.", "warning"); return; }
        const btn = el.querySelector("#save-book-btn");
        btn.disabled = true;
        try {
          const id = await saveBook(book?.id, {
            title,
            author: el.querySelector("#b-author").value,
            category: el.querySelector("#b-cat").value,
            format: fmtSel.value,
            status: el.querySelector("#b-status").value,
            pdfUrl: el.querySelector("#b-pdf").value,
            description: el.querySelector("#b-desc").value,
            coverUrl: el.querySelector("#b-cover").value,
            estimatedReadMin: el.querySelector("#b-readmin").value,
            isFeatured: el.querySelector("#b-feat").checked
          });
          toast(isEdit ? "Book updated." : "Book created!", "success");
          close();
          onSaved(id);
        } catch (err) {
          toast("Save failed: " + err.message, "error");
          btn.disabled = false;
        }
      };
    }
  });
}

function openChapterModal(bookId, chapter, nextOrder, onSaved) {
  const isEdit = Boolean(chapter?.id);
  openModal({
    title: isEdit ? "Edit Chapter" : "Add Chapter",
    size: "lg",
    bodyHtml: `
      <div class="form-grid">
        <div class="field">
          <label for="ch-title">Chapter Title *</label>
          <input id="ch-title" class="input" maxlength="160" value="${escapeHtml(chapter?.title || "")}" placeholder="e.g., Chapter 1: Foundations">
        </div>
        <div class="field">
          <label for="ch-order">Order</label>
          <input id="ch-order" class="input" type="number" min="1" value="${Number(chapter?.order) || nextOrder || 1}">
        </div>
      </div>
      <div class="md-editor-split">
        <div class="field">
          <label for="ch-md">Content (Markdown supported)</label>
          <textarea id="ch-md" class="textarea" style="min-height:300px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:0.84rem;" placeholder="# Heading&#10;&#10;Write your chapter text with **bold**, *italic*, lists, > quotes, and \`code\`.">${escapeHtml(chapter?.contentMarkdown || "")}</textarea>
        </div>
        <div class="field">
          <label>Live Preview</label>
          <div id="ch-preview" class="md-preview">${renderMarkdown(chapter?.contentMarkdown || "")}</div>
        </div>
      </div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" data-close-modal>Cancel</button>
      <button class="btn btn-primary" id="save-ch-btn">${isEdit ? "Save Chapter" : "Add Chapter"}</button>
    `,
    onMount: (el, close) => {
      const mdEl = el.querySelector("#ch-md");
      const previewEl = el.querySelector("#ch-preview");
      mdEl.addEventListener("input", () => { previewEl.innerHTML = renderMarkdown(mdEl.value); });

      el.querySelector("#save-ch-btn").onclick = async () => {
        const title = el.querySelector("#ch-title").value.trim();
        if (!title) { toast("Chapter title is required.", "warning"); return; }
        const btn = el.querySelector("#save-ch-btn");
        btn.disabled = true;
        try {
          await saveChapter(bookId, chapter?.id, {
            title,
            order: el.querySelector("#ch-order").value,
            contentMarkdown: mdEl.value
          });
          toast(isEdit ? "Chapter updated." : "Chapter added!", "success");
          close();
          onSaved();
        } catch (err) {
          toast("Save failed: " + err.message, "error");
          btn.disabled = false;
        }
      };
    }
  });
}

function openAnnouncementModal(ann, onSaved) {
  const isEdit = Boolean(ann?.id);
  openModal({
    title: isEdit ? "Edit Announcement" : "New Announcement",
    size: "sm",
    bodyHtml: `
      <div class="field">
        <label for="a-title">Title *</label>
        <input id="a-title" class="input" maxlength="120" value="${escapeHtml(ann?.title || "")}" placeholder="e.g., New Python Course Live!">
      </div>
      <div class="field">
        <label for="a-body">Message</label>
        <textarea id="a-body" class="textarea" maxlength="600">${escapeHtml(ann?.body || "")}</textarea>
      </div>
      <div class="field" style="flex-direction:row;align-items:center;gap:8px;">
        <input id="a-active" type="checkbox" ${(ann?.active ?? true) ? "checked" : ""}>
        <label for="a-active" style="margin:0;cursor:pointer;">Show on learner dashboard</label>
      </div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" data-close-modal>Cancel</button>
      <button class="btn btn-primary" id="save-ann-btn">${isEdit ? "Save" : "Post"}</button>
    `,
    onMount: (el, close) => {
      el.querySelector("#save-ann-btn").onclick = async () => {
        const title = el.querySelector("#a-title").value.trim();
        if (!title) { toast("Title is required.", "warning"); return; }
        await saveAnnouncement(ann?.id, {
          title,
          body: el.querySelector("#a-body").value,
          active: el.querySelector("#a-active").checked
        });
        toast(isEdit ? "Announcement updated." : "Announcement posted!", "success");
        close();
        onSaved();
      };
    }
  });
}

export async function renderAdminCourseDetail(container, courseId) {
  if (!state.isAdmin) return denyView(container);
  container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:240px;"><div class="spinner"></div></div></div>`;

  const [course, lessons] = await Promise.all([getCourse(courseId), listLessons(courseId)]);
  if (!course) {
    container.innerHTML = `<div class="page-container"><div class="empty-state"><h3>Course not found</h3><a href="#/admin" class="btn btn-primary btn-sm">Back to Admin Studio</a></div></div>`;
    return;
  }
  const canManageCourse = state.isSuperAdmin || course.createdByUid === state.user?.uid;

  container.innerHTML = `
    <div class="page-container">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <a href="#/admin" class="btn btn-ghost btn-sm">${icons.arrowLeft} Back to Admin Studio</a>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <a href="#/course/${escapeHtml(courseId)}" class="btn btn-secondary btn-sm">Preview as Learner</a>
          ${canManageCourse ? `<button id="edit-course-meta" class="btn btn-secondary btn-sm">Edit Details</button>
          <button id="add-lesson-btn" class="btn btn-primary btn-sm">${icons.plus} Add Video Lesson</button>` : ""}
        </div>
      </div>

      <div class="card">
        <div class="card-body">
          <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <span class="badge ${course.status === "published" ? "badge-success" : "badge-warning"}">${escapeHtml(course.status)}</span>
            <span class="badge badge-accent">${escapeHtml(course.category || "General")}</span>
            <span class="badge">${escapeHtml(course.level || "Beginner")}</span>
          </div>
          <h2 style="margin:0 0 6px;">${escapeHtml(course.title)}</h2>
          <p style="margin:0;color:var(--text-muted);">${escapeHtml(course.description || "No description yet.")}</p>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <strong>Video Lessons (${lessons.length})</strong>
          <span style="font-size:0.8rem;color:var(--text-subtle);">Total duration: ${formatDuration(course.totalDurationMin)}</span>
        </div>
        ${lessons.length ? `
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>#</th><th>Title</th><th>Module</th><th>Provider</th><th>Duration</th><th></th></tr></thead>
              <tbody>
                ${lessons.map((l) => `
                  <tr>
                    <td>${Number(l.order) || 1}</td>
                    <td><strong>${escapeHtml(l.title)}</strong></td>
                    <td>${escapeHtml(l.moduleName || "Module 1")}</td>
                    <td><span class="badge">${escapeHtml(l.videoProvider || "youtube")}</span></td>
                    <td>${formatDuration(l.durationMin)}</td>
                    <td class="row-actions">${canManageCourse ? `
                      <button class="btn btn-secondary btn-sm" data-edit-l="${escapeHtml(l.id)}">Edit</button>
                      <button class="btn btn-danger-soft btn-sm" data-del-l="${escapeHtml(l.id)}">Delete</button>` : ""}
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="card-body"><p style="margin:0;color:var(--text-subtle);">No video lessons yet. Click <strong>Add Video Lesson</strong> to add your first YouTube, Vimeo, Drive, or MP4 lesson.</p></div>`}
      </div>
    </div>
  `;

  if (canManageCourse) {
    container.querySelector("#edit-course-meta").onclick = () =>
      openCourseModal(course, () => renderAdminCourseDetail(container, courseId));
    container.querySelector("#add-lesson-btn").onclick = () =>
      openLessonModal(courseId, null, lessons.length + 1, () => renderAdminCourseDetail(container, courseId));
  }
  container.querySelectorAll("[data-edit-l]").forEach((btn) => {
    btn.onclick = () => {
      const lesson = lessons.find((x) => x.id === btn.dataset.editL);
      openLessonModal(courseId, lesson, lessons.length + 1, () => renderAdminCourseDetail(container, courseId));
    };
  });
  container.querySelectorAll("[data-del-l]").forEach((btn) => {
    btn.onclick = async () => {
      const ok = await confirmDialog({ title: "Delete Lesson", message: "Remove this video lesson permanently?" });
      if (ok) {
        await deleteLesson(courseId, btn.dataset.delL);
        toast("Lesson deleted.", "info");
        renderAdminCourseDetail(container, courseId);
      }
    };
  });
}

export async function renderAdminBookDetail(container, bookId) {
  if (!state.isAdmin) return denyView(container);
  container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:240px;"><div class="spinner"></div></div></div>`;

  const [book, chapters] = await Promise.all([getBook(bookId), listChapters(bookId)]);
  if (!book) {
    container.innerHTML = `<div class="page-container"><div class="empty-state"><h3>Book not found</h3><a href="#/admin" class="btn btn-primary btn-sm">Back to Admin Studio</a></div></div>`;
    return;
  }
  const canManageBook = state.isSuperAdmin || book.createdByUid === state.user?.uid;

  container.innerHTML = `
    <div class="page-container">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <a href="#/admin" class="btn btn-ghost btn-sm">${icons.arrowLeft} Back to Admin Studio</a>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <a href="#/book/${escapeHtml(bookId)}" class="btn btn-secondary btn-sm">Preview as Learner</a>
          ${canManageBook ? `<button id="edit-book-meta" class="btn btn-secondary btn-sm">Edit Details</button>
          ${book.format !== "pdf" ? `<button id="add-ch-btn" class="btn btn-primary btn-sm">${icons.plus} Add Chapter</button>` : ""}` : ""}
        </div>
      </div>

      <div class="card">
        <div class="card-body">
          <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
            <span class="badge ${book.status === "published" ? "badge-success" : "badge-warning"}">${escapeHtml(book.status)}</span>
            <span class="badge badge-accent">${book.format === "pdf" ? "PDF Edition" : "Markdown Chapters"}</span>
            <span class="badge">${escapeHtml(book.category || "General")}</span>
          </div>
          <h2 style="margin:0 0 4px;">${escapeHtml(book.title)}</h2>
          <p style="margin:0;color:var(--text-subtle);">${book.author ? `By ${escapeHtml(book.author)} · ` : ""}${escapeHtml(book.description || "")}</p>
        </div>
      </div>

      ${book.format === "pdf" ? `
        <div class="banner banner-info">
          <div>
            <strong>PDF Book Mode</strong>
            <div style="margin-top:2px;color:var(--text-muted);">PDF URL: ${book.pdfUrl ? escapeHtml(book.pdfUrl) : "Not set yet — click Edit Details to attach a PDF URL."}</div>
          </div>
        </div>
      ` : `
        <div class="card">
          <div class="card-header">
            <strong>Chapters (${chapters.length})</strong>
            <span style="font-size:0.8rem;color:var(--text-subtle);">Est. read: ${formatDuration(book.estimatedReadMin)}</span>
          </div>
          ${chapters.length ? `
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>#</th><th>Chapter Title</th><th>Est. Read</th><th>Updated</th><th></th></tr></thead>
                <tbody>
                  ${chapters.map((ch) => `
                    <tr>
                      <td>${Number(ch.order) || 1}</td>
                      <td><strong>${escapeHtml(ch.title)}</strong></td>
                      <td>${formatDuration(ch.readingTimeMin)}</td>
                      <td>${formatDate(ch.updatedAt)}</td>
                      <td class="row-actions">
                        ${canManageBook ? `<button class="btn btn-secondary btn-sm" data-edit-ch="${escapeHtml(ch.id)}">Edit</button>
                        <button class="btn btn-danger-soft btn-sm" data-del-ch="${escapeHtml(ch.id)}">Delete</button>` : ""}
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          ` : `<div class="card-body"><p style="margin:0;color:var(--text-subtle);">No chapters yet. Click <strong>Add Chapter</strong> to write your first chapter in Markdown.</p></div>`}
        </div>
      `}
    </div>
  `;

  const editBookButton = container.querySelector("#edit-book-meta");
  if (editBookButton) editBookButton.onclick = () =>
    openBookModal(book, () => renderAdminBookDetail(container, bookId));
  const addChBtn = container.querySelector("#add-ch-btn");
  if (addChBtn) {
    addChBtn.onclick = () => openChapterModal(bookId, null, chapters.length + 1, () => renderAdminBookDetail(container, bookId));
  }
  container.querySelectorAll("[data-edit-ch]").forEach((btn) => {
    btn.onclick = () => {
      const ch = chapters.find((x) => x.id === btn.dataset.editCh);
      openChapterModal(bookId, ch, chapters.length + 1, () => renderAdminBookDetail(container, bookId));
    };
  });
  container.querySelectorAll("[data-del-ch]").forEach((btn) => {
    btn.onclick = async () => {
      const ok = await confirmDialog({ title: "Delete Chapter", message: "Delete this chapter permanently?" });
      if (ok) {
        await deleteChapter(bookId, btn.dataset.delCh);
        toast("Chapter deleted.", "info");
        renderAdminBookDetail(container, bookId);
      }
    };
  });
}

export async function renderAdminView(container) {
  if (!state.isAdmin) return denyView(container);

  let activeTab = "courses";
  let courses = [], books = [], users = [], announcements = [];

  const loadAll = async () => {
    container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:240px;"><div class="spinner"></div></div></div>`;
    try {
      [courses, books, announcements, users] = await Promise.all([
        listCourses({ includeDrafts: true, force: true }),
        listBooks({ includeDrafts: true, force: true }),
        listAnnouncements({ activeOnly: false, force: true }),
        listUsers().catch(() => [])
      ]);
      render();
    } catch (err) {
      container.innerHTML = `
        <div class="page-container">
          <div class="banner banner-danger">
            <div>
              <strong>Admin Studio could not load Firestore data</strong>
              <div style="margin-top:4px;color:var(--text-muted);">${escapeHtml(state.dbError || err.message)}</div>
            </div>
          </div>
        </div>
      `;
    }
  };

  const render = () => {
    const pubCourses = courses.filter((c) => c.status === "published").length;
    const pubBooks = books.filter((b) => b.status === "published").length;

    container.innerHTML = `
      <div class="page-container">
        <div class="section-header">
          <div>
            <h2>Admin Studio</h2>
            <p>Manage video courses, books, learners, and platform announcements.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="new-course-btn" class="btn btn-primary btn-sm">${icons.plus} New Course</button>
            <button id="new-book-btn" class="btn btn-secondary btn-sm">${icons.plus} New Book</button>
            <button id="new-ann-btn" class="btn btn-secondary btn-sm">${icons.plus} Announcement</button>
          </div>
        </div>

        <section class="grid-stats">
          <div class="stat-card"><span class="stat-label">Courses (Published / Total)</span><span class="stat-value">${pubCourses} / ${courses.length}</span></div>
          <div class="stat-card"><span class="stat-label">Books (Published / Total)</span><span class="stat-value">${pubBooks} / ${books.length}</span></div>
          <div class="stat-card"><span class="stat-label">Registered Learners</span><span class="stat-value">${users.length}</span></div>
          <div class="stat-card"><span class="stat-label">Active Announcements</span><span class="stat-value">${announcements.filter((a) => a.active).length}</span></div>
        </section>

        <div class="tabs">
          <button class="tab-btn ${activeTab === "courses" ? "active" : ""}" data-tab="courses">Courses (${courses.length})</button>
          <button class="tab-btn ${activeTab === "books" ? "active" : ""}" data-tab="books">Books (${books.length})</button>
          <button class="tab-btn ${activeTab === "users" ? "active" : ""}" data-tab="users">Users (${users.length})</button>
          <button class="tab-btn ${activeTab === "announcements" ? "active" : ""}" data-tab="announcements">Announcements (${announcements.length})</button>
        </div>

        ${activeTab === "courses" ? `
          <div class="card">
            ${courses.length ? `
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>Course</th><th>Category</th><th>Lessons</th><th>Status</th><th>Updated</th><th></th></tr></thead>
                  <tbody>
                    ${courses.map((c) => {
                      const canManageCourse = state.isSuperAdmin || c.createdByUid === state.user?.uid;
                      return `
                      <tr>
                        <td>
                          <strong>${escapeHtml(c.title)}</strong>
                          <div style="font-size:0.76rem;color:var(--text-subtle);">${escapeHtml(c.instructor || "")}</div>
                        </td>
                        <td>${escapeHtml(c.category || "General")}</td>
                        <td>${Number(c.lessonCount) || 0}</td>
                        <td><span class="badge ${c.status === "published" ? "badge-success" : "badge-warning"}">${escapeHtml(c.status)}</span></td>
                        <td>${formatDate(c.updatedAt)}</td>
                        <td class="row-actions">
                          <a href="#/admin/courses/${escapeHtml(c.id)}" class="btn btn-primary btn-sm">Lessons</a>
                          ${canManageCourse ? `<button class="btn btn-secondary btn-sm" data-edit-c="${escapeHtml(c.id)}">Edit</button>
                          <button class="btn btn-danger-soft btn-sm" data-del-c="${escapeHtml(c.id)}">Delete</button>` : ""}
                        </td>
                      </tr>
                    `;
                    }).join("")}
                  </tbody>
                </table>
              </div>
            ` : `<div class="card-body"><p style="margin:0;color:var(--text-subtle);">No courses yet. Click <strong>New Course</strong> to get started.</p></div>`}
          </div>
        ` : activeTab === "books" ? `
          <div class="card">
            ${books.length ? `
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>Book</th><th>Format</th><th>Content</th><th>Status</th><th>Updated</th><th></th></tr></thead>
                  <tbody>
                    ${books.map((b) => {
                      const canManageBook = state.isSuperAdmin || b.createdByUid === state.user?.uid;
                      return `
                      <tr>
                        <td>
                          <strong>${escapeHtml(b.title)}</strong>
                          <div style="font-size:0.76rem;color:var(--text-subtle);">${escapeHtml(b.author || "")}</div>
                        </td>
                        <td><span class="badge badge-accent">${b.format === "pdf" ? "PDF" : "Chapters"}</span></td>
                        <td>${b.format === "pdf" ? (b.pdfUrl ? "Linked" : "Missing URL") : `${Number(b.chapterCount) || 0} chapters`}</td>
                        <td><span class="badge ${b.status === "published" ? "badge-success" : "badge-warning"}">${escapeHtml(b.status)}</span></td>
                        <td>${formatDate(b.updatedAt)}</td>
                        <td class="row-actions">
                          <a href="#/admin/books/${escapeHtml(b.id)}" class="btn btn-primary btn-sm">${b.format === "pdf" ? "Manage" : "Chapters"}</a>
                          ${canManageBook ? `<button class="btn btn-secondary btn-sm" data-edit-b="${escapeHtml(b.id)}">Edit</button>
                          <button class="btn btn-danger-soft btn-sm" data-del-b="${escapeHtml(b.id)}">Delete</button>` : ""}
                        </td>
                      </tr>
                    `;
                    }).join("")}
                  </tbody>
                </table>
              </div>
            ` : `<div class="card-body"><p style="margin:0;color:var(--text-subtle);">No books yet. Click <strong>New Book</strong> to add a chapter book or PDF.</p></div>`}
          </div>
        ` : activeTab === "users" ? `
          <div class="card">
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Last Sign-In</th><th></th></tr></thead>
                <tbody>
                  ${users.map((u) => {
                    const isRoot = (u.email || "").toLowerCase() === SUPER_ADMIN_EMAIL;
                    return `
                      <tr>
                        <td>
                          <strong>${escapeHtml(u.displayName || "Learner")}</strong>
                          <div style="font-size:0.76rem;color:var(--text-subtle);">${escapeHtml(u.email || "")}</div>
                        </td>
                        <td><span class="badge ${u.role === "admin" || isRoot ? "badge-accent" : ""}">${isRoot ? "Super Admin" : escapeHtml(u.role || "user")}</span></td>
                        <td><span class="badge ${u.status === "suspended" ? "badge-danger" : "badge-success"}">${escapeHtml(u.status || "active")}</span></td>
                        <td>${formatDate(u.lastLoginAt)}</td>
                        <td class="row-actions">
                          ${isRoot ? `<span style="font-size:0.78rem;color:var(--text-subtle);">Protected</span>` : `
                            <button class="btn btn-secondary btn-sm" data-toggle-role="${escapeHtml(u.id)}" data-role="${u.role === "admin" ? "user" : "admin"}">
                              ${u.role === "admin" ? "Make Learner" : "Make Admin"}
                            </button>
                            <button class="btn ${u.status === "suspended" ? "btn-secondary" : "btn-danger-soft"} btn-sm" data-toggle-status="${escapeHtml(u.id)}" data-status="${u.status === "suspended" ? "active" : "suspended"}">
                              ${u.status === "suspended" ? "Reactivate" : "Suspend"}
                            </button>
                          `}
                        </td>
                      </tr>
                    `;
                  }).join("")}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <div class="card">
            ${announcements.length ? `
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>Announcement</th><th>Status</th><th>Created</th><th></th></tr></thead>
                  <tbody>
                    ${announcements.map((a) => `
                      <tr>
                        <td>
                          <strong>${escapeHtml(a.title)}</strong>
                          <div style="font-size:0.78rem;color:var(--text-subtle);">${escapeHtml(a.body || "")}</div>
                        </td>
                        <td><span class="badge ${a.active ? "badge-success" : "badge-warning"}">${a.active ? "Active" : "Hidden"}</span></td>
                        <td>${formatDate(a.createdAt)}</td>
                        <td class="row-actions">
                          <button class="btn btn-secondary btn-sm" data-edit-a="${escapeHtml(a.id)}">Edit</button>
                          <button class="btn btn-danger-soft btn-sm" data-del-a="${escapeHtml(a.id)}">Delete</button>
                        </td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            ` : `<div class="card-body"><p style="margin:0;color:var(--text-subtle);">No announcements yet.</p></div>`}
          </div>
        `}
      </div>
    `;

    container.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => { activeTab = btn.dataset.tab; render(); };
    });

    container.querySelector("#new-course-btn").onclick = () =>
      openCourseModal(null, (id) => navigate(`/admin/courses/${id}`));
    container.querySelector("#new-book-btn").onclick = () =>
      openBookModal(null, (id) => navigate(`/admin/books/${id}`));
    container.querySelector("#new-ann-btn").onclick = () =>
      openAnnouncementModal(null, loadAll);

    container.querySelectorAll("[data-edit-c]").forEach((btn) => {
      btn.onclick = () => openCourseModal(courses.find((c) => c.id === btn.dataset.editC), loadAll);
    });
    container.querySelectorAll("[data-del-c]").forEach((btn) => {
      btn.onclick = async () => {
        const ok = await confirmDialog({ title: "Delete Course", message: "Delete this course and all its lessons permanently?" });
        if (ok) { await deleteCourse(btn.dataset.delC); toast("Course deleted.", "info"); loadAll(); }
      };
    });

    container.querySelectorAll("[data-edit-b]").forEach((btn) => {
      btn.onclick = () => openBookModal(books.find((b) => b.id === btn.dataset.editB), loadAll);
    });
    container.querySelectorAll("[data-del-b]").forEach((btn) => {
      btn.onclick = async () => {
        const ok = await confirmDialog({ title: "Delete Book", message: "Delete this book and all its chapters permanently?" });
        if (ok) { await deleteBook(btn.dataset.delB); toast("Book deleted.", "info"); loadAll(); }
      };
    });

    container.querySelectorAll("[data-toggle-role]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await updateUserAccess(btn.dataset.toggleRole, { role: btn.dataset.role });
          toast("User role updated.", "success");
          loadAll();
        } catch (err) {
          toast("Failed: " + err.message, "error");
        }
      };
    });
    container.querySelectorAll("[data-toggle-status]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          await updateUserAccess(btn.dataset.toggleStatus, { status: btn.dataset.status });
          toast("User status updated.", "success");
          loadAll();
        } catch (err) {
          toast("Failed: " + err.message, "error");
        }
      };
    });

    container.querySelectorAll("[data-edit-a]").forEach((btn) => {
      btn.onclick = () => openAnnouncementModal(announcements.find((a) => a.id === btn.dataset.editA), loadAll);
    });
    container.querySelectorAll("[data-del-a]").forEach((btn) => {
      btn.onclick = async () => {
        const ok = await confirmDialog({ title: "Delete Announcement", message: "Delete this announcement?" });
        if (ok) { await deleteAnnouncement(btn.dataset.delA); toast("Announcement deleted.", "info"); loadAll(); }
      };
    });
  };

  await loadAll();
}
