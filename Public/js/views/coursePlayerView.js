import {
  state,
  getCourse,
  listLessons,
  getProgress,
  saveProgress,
  getNote,
  saveNote,
  listMyBookmarks,
  toggleBookmark
} from "../store.js";
import { escapeHtml, safeUrl, formatDuration, toast, icons } from "../utils/dom.js";
import { buildVideoEmbedHtml } from "../utils/media.js";

export async function renderCoursePlayerView(container, courseId, params) {
  container.innerHTML = `<div class="page-container"><div class="boot-screen" style="min-height:260px;"><div class="spinner"></div></div></div>`;

  let course, lessons = [], progress = null, bookmarks = [];
  try {
    [course, lessons, progress, bookmarks] = await Promise.all([
      getCourse(courseId),
      listLessons(courseId),
      getProgress(`course_${courseId}`),
      listMyBookmarks()
    ]);
  } catch (err) {
    container.innerHTML = `<div class="page-container"><div class="banner banner-danger">${escapeHtml(err.message)}</div></div>`;
    return;
  }

  if (!course) {
    container.innerHTML = `
      <div class="page-container">
        <div class="empty-state">
          <h3>Course not found</h3>
          <p>This course may have been removed or is not yet published.</p>
          <a href="#/courses" class="btn btn-primary btn-sm">Back to Courses</a>
        </div>
      </div>
    `;
    return;
  }

  const completedSet = new Set(progress?.completedLessonIds || []);
  const requestedLesson = params?.get("lesson");
  let activeLesson =
    lessons.find((l) => l.id === requestedLesson) ||
    lessons.find((l) => l.id === progress?.lastLessonId) ||
    lessons[0] ||
    null;

  const isBookmarked = () =>
    activeLesson && bookmarks.some((b) => b.id === `course_${courseId}_${activeLesson.id}`);

  const persistProgress = async (nextLessonId = activeLesson?.id) => {
    if (!lessons.length) return;
    const completedLessonIds = [...completedSet];
    const percentComplete = Math.round((completedLessonIds.length / lessons.length) * 100);
    await saveProgress(`course_${courseId}`, {
      type: "course",
      itemId: courseId,
      completedLessonIds,
      lastLessonId: nextLessonId || "",
      percentComplete
    });
  };

  const render = async () => {
    const completedCount = completedSet.size;
    const pct = lessons.length ? Math.round((completedCount / lessons.length) * 100) : 0;
    const activeIdx = activeLesson ? lessons.findIndex((l) => l.id === activeLesson.id) : -1;
    const prevLesson = activeIdx > 0 ? lessons[activeIdx - 1] : null;
    const nextLesson = activeIdx >= 0 && activeIdx < lessons.length - 1 ? lessons[activeIdx + 1] : null;

    // Group by module
    const grouped = new Map();
    for (const l of lessons) {
      const m = l.moduleName || "Lessons";
      if (!grouped.has(m)) grouped.set(m, []);
      grouped.get(m).push(l);
    }

    const noteId = activeLesson ? `note_course_${courseId}_${activeLesson.id}` : null;
    const noteDoc = noteId ? await getNote(noteId).catch(() => null) : null;

    container.innerHTML = `
      <div class="page-container">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <a href="#/courses" class="btn btn-ghost btn-sm">${icons.arrowLeft} Back to Courses</a>
          <div style="display:flex;gap:8px;align-items:center;">
            <span class="badge badge-accent">${escapeHtml(course.category || "Course")}</span>
            <span class="badge">${escapeHtml(course.level || "Beginner")}</span>
            ${state.isAdmin ? `<a href="#/admin/courses/${escapeHtml(courseId)}" class="btn btn-secondary btn-sm">Edit Course</a>` : ""}
          </div>
        </div>

        <div class="player-layout">
          <div style="display:flex;flex-direction:column;gap:18px;min-width:0;">
            <div class="video-stage">
              ${activeLesson ? buildVideoEmbedHtml(activeLesson.videoUrl, activeLesson.videoProvider) : `<div class="video-placeholder"><p>No lessons have been added to this course yet.</p></div>`}
            </div>

            ${activeLesson ? `
              <div class="card">
                <div class="card-body" style="display:flex;flex-direction:column;gap:14px;">
                  <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;">
                    <div>
                      <div style="font-size:0.78rem;font-weight:600;color:var(--accent-text);margin-bottom:4px;">${escapeHtml(activeLesson.moduleName || "Module")} · Lesson ${activeIdx + 1} of ${lessons.length}</div>
                      <h2 style="margin:0;font-size:1.35rem;letter-spacing:-0.02em;">${escapeHtml(activeLesson.title)}</h2>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <button id="btn-bookmark" class="btn btn-secondary btn-sm">${icons.bookmark} ${isBookmarked() ? "Bookmarked" : "Bookmark"}</button>
                      <button id="btn-toggle-complete" class="btn ${completedSet.has(activeLesson.id) ? "btn-secondary" : "btn-primary"} btn-sm">
                        ${icons.check} ${completedSet.has(activeLesson.id) ? "Completed" : "Mark Complete"}
                      </button>
                    </div>
                  </div>

                  ${activeLesson.summary ? `<p style="margin:0;color:var(--text-muted);line-height:1.65;">${escapeHtml(activeLesson.summary)}</p>` : ""}

                  ${Array.isArray(activeLesson.resources) && activeLesson.resources.length ? `
                    <div>
                      <strong style="font-size:0.84rem;display:block;margin-bottom:8px;">Resources</strong>
                      <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        ${activeLesson.resources.map((r) => {
                          const href = safeUrl(r.url);
                          return href ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">↗ ${escapeHtml(r.label)}</a>` : "";
                        }).join("")}
                      </div>
                    </div>
                  ` : ""}

                  <div style="display:flex;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid var(--border);flex-wrap:wrap;">
                    <button id="btn-prev" class="btn btn-secondary btn-sm" ${prevLesson ? "" : "disabled"}>${icons.arrowLeft} Previous</button>
                    <button id="btn-next" class="btn btn-primary btn-sm" ${nextLesson ? "" : "disabled"}>Next Lesson ${icons.arrowRight}</button>
                  </div>
                </div>
              </div>

              <div class="notes-panel">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                  <strong>Personal Lesson Notes</strong>
                  <button id="btn-save-note" class="btn btn-primary btn-sm">Save Note</button>
                </div>
                <textarea id="lesson-note" class="textarea" placeholder="Write key takeaways, timestamps, or questions…">${escapeHtml(noteDoc?.text || "")}</textarea>
              </div>
            ` : ""}

            <div class="card">
              <div class="card-body">
                <h3 style="margin:0 0 6px;">About ${escapeHtml(course.title)}</h3>
                <p style="margin:0;color:var(--text-muted);line-height:1.65;">${escapeHtml(course.description || "")}</p>
                <div style="margin-top:12px;font-size:0.83rem;color:var(--text-subtle);">
                  Instructor: <strong>${escapeHtml(course.instructor || "Instructor")}</strong> · ${lessons.length} lessons · ${formatDuration(course.totalDurationMin)}
                </div>
              </div>
            </div>
          </div>

          <aside class="curriculum-panel">
            <div class="card-header" style="flex-direction:column;align-items:stretch;gap:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:0.95rem;">Course Content</strong>
                <span style="font-size:0.78rem;color:var(--text-subtle);">${completedCount}/${lessons.length} (${pct}%)</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>
            <div class="curriculum-list">
              ${[...grouped.entries()].map(([moduleName, modLessons]) => `
                <div class="module-heading">${escapeHtml(moduleName)}</div>
                ${modLessons.map((l) => `
                  <button class="lesson-row ${activeLesson?.id === l.id ? "active" : ""} ${completedSet.has(l.id) ? "done" : ""}" data-lesson-id="${escapeHtml(l.id)}">
                    <span class="lesson-check">${completedSet.has(l.id) ? "✓" : ""}</span>
                    <span class="lesson-info">
                      <span class="lesson-title">${escapeHtml(l.title)}</span>
                      <span class="lesson-dur" style="display:block;">${formatDuration(l.durationMin)}</span>
                    </span>
                  </button>
                `).join("")}
              `).join("")}
            </div>
          </aside>
        </div>
      </div>
    `;

    container.querySelectorAll("[data-lesson-id]").forEach((btn) => {
      btn.onclick = () => {
        const next = lessons.find((l) => l.id === btn.dataset.lessonId);
        if (next) {
          activeLesson = next;
          persistProgress(next.id).catch(() => {});
          render();
        }
      };
    });

    const prevBtn = container.querySelector("#btn-prev");
    if (prevBtn && prevLesson) prevBtn.onclick = () => { activeLesson = prevLesson; persistProgress(prevLesson.id).catch(() => {}); render(); };

    const nextBtn = container.querySelector("#btn-next");
    if (nextBtn && nextLesson) nextBtn.onclick = () => { activeLesson = nextLesson; persistProgress(nextLesson.id).catch(() => {}); render(); };

    const toggleBtn = container.querySelector("#btn-toggle-complete");
    if (toggleBtn && activeLesson) {
      toggleBtn.onclick = async () => {
        if (completedSet.has(activeLesson.id)) completedSet.delete(activeLesson.id);
        else completedSet.add(activeLesson.id);
        await persistProgress(activeLesson.id);
        toast(completedSet.has(activeLesson.id) ? "Lesson marked complete!" : "Lesson marked incomplete.", "success");
        render();
      };
    }

    const bmBtn = container.querySelector("#btn-bookmark");
    if (bmBtn && activeLesson) {
      bmBtn.onclick = async () => {
        const added = await toggleBookmark({
          bookmarkId: `course_${courseId}_${activeLesson.id}`,
          itemType: "course",
          itemId: courseId,
          refId: activeLesson.id,
          title: activeLesson.title,
          subtitle: course.title
        });
        bookmarks = await listMyBookmarks(true);
        toast(added ? "Lesson bookmarked." : "Bookmark removed.", "info");
        render();
      };
    }

    const saveNoteBtn = container.querySelector("#btn-save-note");
    if (saveNoteBtn && activeLesson) {
      saveNoteBtn.onclick = async () => {
        saveNoteBtn.disabled = true;
        try {
          await saveNote(noteId, {
            itemType: "course",
            itemId: courseId,
            refId: activeLesson.id,
            title: `${course.title} — ${activeLesson.title}`,
            text: container.querySelector("#lesson-note").value
          });
          toast("Note saved.", "success");
        } catch (err) {
          toast("Could not save note: " + err.message, "error");
        } finally {
          saveNoteBtn.disabled = false;
        }
      };
    }
  };

  if (activeLesson) persistProgress(activeLesson.id).catch(() => {});
  await render();
}
