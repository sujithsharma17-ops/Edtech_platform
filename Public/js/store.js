import {
  db,
  SUPER_ADMIN_EMAIL,
  setUserAccessRemote,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  writeBatch
} from "./firebase.js";

export const state = {
  user: null,
  profile: null,
  isAdmin: false,
  isSuperAdmin: false,
  isSuspended: false,
  dbError: null,
  cache: {
    courses: null,
    books: null,
    announcements: null,
    progress: null,
    bookmarks: null,
    notes: null
  }
};

export function clearCache() {
  state.cache = {
    courses: null,
    books: null,
    announcements: null,
    progress: null,
    bookmarks: null,
    notes: null
  };
}

export function isVerifiedSuperAdmin(user) {
  if (!user || !user.email) return false;
  return user.emailVerified === true && user.email.toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function describeFirestoreError(err) {
  const code = err?.code || "";
  if (code === "permission-denied") {
    return "Firestore permissions blocked this action. Make sure firestore.rules is deployed for project edtechplatform-d4093.";
  }
  if (code === "failed-precondition" || /database.*not.*found/i.test(err?.message || "")) {
    return "Firestore database or index is not initialized yet in Firebase Console (edtechplatform-d4093).";
  }
  if (code === "unavailable") {
    return "Unable to reach Firestore right now. Check your connection and try again.";
  }
  return err?.message || "Database error occurred.";
}

function captureError(err) {
  state.dbError = describeFirestoreError(err);
  throw err;
}

export async function syncUserProfile(user) {
  state.user = user;
  state.isSuperAdmin = isVerifiedSuperAdmin(user);
  state.isAdmin = state.isSuperAdmin;
  state.isSuspended = false;
  state.dbError = null;
  clearCache();

  if (!user) {
    state.profile = null;
    return null;
  }

  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const role = state.isSuperAdmin ? "admin" : "user";
      const payload = {
        uid: user.uid,
        email: user.email || "",
        displayName: user.displayName || (user.email ? user.email.split("@")[0] : "Learner"),
        photoURL: user.photoURL || "",
        role,
        status: "active",
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp()
      };
      await setDoc(ref, payload);
      state.profile = { ...payload, createdAt: new Date(), lastLoginAt: new Date() };
    } else {
      const data = snap.data();
      const updates = {
        lastLoginAt: serverTimestamp(),
        displayName: user.displayName || data.displayName || "",
        photoURL: user.photoURL || data.photoURL || ""
      };
      if (state.isSuperAdmin && data.role !== "admin") {
        updates.role = "admin";
      }
      await updateDoc(ref, updates).catch(() => {});
      state.profile = { ...data, ...updates, id: snap.id };
      state.isAdmin = state.isSuperAdmin || data.role === "admin";
      state.isSuspended = data.status === "suspended" && !state.isSuperAdmin;
    }
  } catch (err) {
    state.dbError = describeFirestoreError(err);
    state.profile = {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || user.email || "Learner",
      role: state.isSuperAdmin ? "admin" : "user",
      status: "active"
    };
  }
  return state.profile;
}

/* ---------- Courses ---------- */
export async function listCourses({ includeDrafts = false, force = false } = {}) {
  const cacheKey = includeDrafts ? "all" : "pub";
  if (!force && state.cache.courses?.[cacheKey]) return state.cache.courses[cacheKey];
  try {
    const col = collection(db, "courses");
    const q = includeDrafts
      ? query(col, orderBy("updatedAt", "desc"))
      : query(col, where("status", "==", "published"), orderBy("updatedAt", "desc"));
    let snap;
    try {
      snap = await getDocs(q);
    } catch {
      // Fallback if composite index hasn't finished building yet
      const fallbackQ = includeDrafts ? col : query(col, where("status", "==", "published"));
      snap = await getDocs(fallbackQ);
    }
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    items.sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
    state.cache.courses = { ...(state.cache.courses || {}), [cacheKey]: items };
    return items;
  } catch (err) {
    captureError(err);
  }
}

export async function getCourse(courseId) {
  const snap = await getDoc(doc(db, "courses", courseId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveCourse(courseId, data) {
  const payload = {
    title: String(data.title || "").trim(),
    description: String(data.description || "").trim(),
    category: String(data.category || "General").trim(),
    level: data.level || "Beginner",
    instructor: String(data.instructor || "Admin").trim(),
    thumbnailUrl: String(data.thumbnailUrl || "").trim(),
    status: data.status === "published" ? "published" : "draft",
    isFeatured: Boolean(data.isFeatured),
    updatedAt: serverTimestamp()
  };
  if (courseId) {
    await updateDoc(doc(db, "courses", courseId), payload);
    state.cache.courses = null;
    return courseId;
  }
  const ref = await addDoc(collection(db, "courses"), {
    ...payload,
    createdByUid: state.user.uid,
    lessonCount: 0,
    totalDurationMin: 0,
    createdAt: serverTimestamp()
  });
  state.cache.courses = null;
  return ref.id;
}

export async function deleteCourse(courseId) {
  const lessons = await listLessons(courseId);
  const batch = writeBatch(db);
  for (const lesson of lessons) {
    batch.delete(doc(db, "courses", courseId, "lessons", lesson.id));
  }
  batch.delete(doc(db, "courses", courseId));
  await batch.commit();
  state.cache.courses = null;
}

export async function listLessons(courseId) {
  const col = collection(db, "courses", courseId, "lessons");
  const snap = await getDocs(query(col, orderBy("order", "asc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function recomputeCourseStats(courseId) {
  const lessons = await listLessons(courseId);
  const totalDurationMin = lessons.reduce((sum, l) => sum + (Number(l.durationMin) || 0), 0);
  await updateDoc(doc(db, "courses", courseId), {
    lessonCount: lessons.length,
    totalDurationMin,
    updatedAt: serverTimestamp()
  });
  state.cache.courses = null;
}

export async function saveLesson(courseId, lessonId, data) {
  const payload = {
    title: String(data.title || "").trim(),
    moduleName: String(data.moduleName || "Module 1").trim(),
    order: Number(data.order) || 1,
    videoProvider: data.videoProvider || "youtube",
    videoUrl: String(data.videoUrl || "").trim(),
    durationMin: Math.max(0, Number(data.durationMin) || 0),
    summary: String(data.summary || "").trim(),
    resources: Array.isArray(data.resources) ? data.resources.filter((r) => r.label && r.url) : [],
    updatedAt: serverTimestamp()
  };
  let id = lessonId;
  if (lessonId) {
    await updateDoc(doc(db, "courses", courseId, "lessons", lessonId), payload);
  } else {
    const ref = await addDoc(collection(db, "courses", courseId, "lessons"), {
      ...payload,
      createdAt: serverTimestamp()
    });
    id = ref.id;
  }
  await recomputeCourseStats(courseId);
  return id;
}

export async function deleteLesson(courseId, lessonId) {
  await deleteDoc(doc(db, "courses", courseId, "lessons", lessonId));
  await recomputeCourseStats(courseId);
}

/* ---------- Books ---------- */
export async function listBooks({ includeDrafts = false, force = false } = {}) {
  const cacheKey = includeDrafts ? "all" : "pub";
  if (!force && state.cache.books?.[cacheKey]) return state.cache.books[cacheKey];
  try {
    const col = collection(db, "books");
    const q = includeDrafts
      ? query(col, orderBy("updatedAt", "desc"))
      : query(col, where("status", "==", "published"), orderBy("updatedAt", "desc"));
    let snap;
    try {
      snap = await getDocs(q);
    } catch {
      const fallbackQ = includeDrafts ? col : query(col, where("status", "==", "published"));
      snap = await getDocs(fallbackQ);
    }
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    items.sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
    state.cache.books = { ...(state.cache.books || {}), [cacheKey]: items };
    return items;
  } catch (err) {
    captureError(err);
  }
}

export async function getBook(bookId) {
  const snap = await getDoc(doc(db, "books", bookId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveBook(bookId, data) {
  const payload = {
    title: String(data.title || "").trim(),
    author: String(data.author || "").trim(),
    description: String(data.description || "").trim(),
    category: String(data.category || "General").trim(),
    coverUrl: String(data.coverUrl || "").trim(),
    format: data.format === "pdf" ? "pdf" : "chapters",
    pdfUrl: String(data.pdfUrl || "").trim(),
    estimatedReadMin: Math.max(0, Number(data.estimatedReadMin) || 0),
    status: data.status === "published" ? "published" : "draft",
    isFeatured: Boolean(data.isFeatured),
    updatedAt: serverTimestamp()
  };
  if (bookId) {
    await updateDoc(doc(db, "books", bookId), payload);
    state.cache.books = null;
    return bookId;
  }
  const ref = await addDoc(collection(db, "books"), {
    ...payload,
    createdByUid: state.user.uid,
    chapterCount: 0,
    createdAt: serverTimestamp()
  });
  state.cache.books = null;
  return ref.id;
}

export async function deleteBook(bookId) {
  const chapters = await listChapters(bookId);
  const batch = writeBatch(db);
  for (const ch of chapters) {
    batch.delete(doc(db, "books", bookId, "chapters", ch.id));
  }
  batch.delete(doc(db, "books", bookId));
  await batch.commit();
  state.cache.books = null;
}

export async function listChapters(bookId) {
  const col = collection(db, "books", bookId, "chapters");
  const snap = await getDocs(query(col, orderBy("order", "asc")));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function recomputeBookStats(bookId) {
  const chapters = await listChapters(bookId);
  const estimatedReadMin = chapters.reduce((sum, c) => sum + (Number(c.readingTimeMin) || 0), 0);
  await updateDoc(doc(db, "books", bookId), {
    chapterCount: chapters.length,
    estimatedReadMin,
    updatedAt: serverTimestamp()
  });
  state.cache.books = null;
}

export async function saveChapter(bookId, chapterId, data) {
  const content = String(data.contentMarkdown || "");
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
  const readingTimeMin = Math.max(1, Number(data.readingTimeMin) || Math.ceil(wordCount / 220));
  const payload = {
    order: Number(data.order) || 1,
    title: String(data.title || "").trim(),
    contentMarkdown: content,
    readingTimeMin,
    updatedAt: serverTimestamp()
  };
  let id = chapterId;
  if (chapterId) {
    await updateDoc(doc(db, "books", bookId, "chapters", chapterId), payload);
  } else {
    const ref = await addDoc(collection(db, "books", bookId, "chapters"), {
      ...payload,
      createdAt: serverTimestamp()
    });
    id = ref.id;
  }
  await recomputeBookStats(bookId);
  return id;
}

export async function deleteChapter(bookId, chapterId) {
  await deleteDoc(doc(db, "books", bookId, "chapters", chapterId));
  await recomputeBookStats(bookId);
}

/* ---------- Progress, Bookmarks, Notes ---------- */
export async function listMyProgress(force = false) {
  if (!state.user) return [];
  if (!force && state.cache.progress) return state.cache.progress;
  const snap = await getDocs(collection(db, "users", state.user.uid, "progress"));
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  items.sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  state.cache.progress = items;
  return items;
}

export async function getProgress(itemId) {
  if (!state.user) return null;
  const snap = await getDoc(doc(db, "users", state.user.uid, "progress", itemId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveProgress(itemId, data) {
  if (!state.user || state.isSuspended) return;
  const payload = {
    ...data,
    updatedAt: serverTimestamp()
  };
  await setDoc(doc(db, "users", state.user.uid, "progress", itemId), payload, { merge: true });
  state.cache.progress = null;
}

export async function listMyBookmarks(force = false) {
  if (!state.user) return [];
  if (!force && state.cache.bookmarks) return state.cache.bookmarks;
  const snap = await getDocs(collection(db, "users", state.user.uid, "bookmarks"));
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  items.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  state.cache.bookmarks = items;
  return items;
}

export async function toggleBookmark({ bookmarkId, itemType, itemId, title, refId = "", subtitle = "" }) {
  if (!state.user || state.isSuspended) return false;
  const ref = doc(db, "users", state.user.uid, "bookmarks", bookmarkId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    await deleteDoc(ref);
    state.cache.bookmarks = null;
    return false;
  }
  await setDoc(ref, {
    itemType,
    itemId,
    title: String(title || "").slice(0, 200),
    refId: String(refId || "").slice(0, 120),
    subtitle: String(subtitle || "").slice(0, 200),
    createdAt: serverTimestamp()
  });
  state.cache.bookmarks = null;
  return true;
}

export async function deleteBookmark(bookmarkId) {
  if (!state.user) return;
  await deleteDoc(doc(db, "users", state.user.uid, "bookmarks", bookmarkId));
  state.cache.bookmarks = null;
}

export async function getNote(noteId) {
  if (!state.user) return null;
  const snap = await getDoc(doc(db, "users", state.user.uid, "notes", noteId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function saveNote(noteId, { itemType, itemId, refId = "", title = "", text = "" }) {
  if (!state.user || state.isSuspended) return;
  await setDoc(doc(db, "users", state.user.uid, "notes", noteId), {
    itemType,
    itemId,
    refId: String(refId || "").slice(0, 120),
    title: String(title || "").slice(0, 200),
    text: String(text || "").slice(0, 10000),
    updatedAt: serverTimestamp()
  });
  state.cache.notes = null;
}

export async function listMyNotes(force = false) {
  if (!state.user) return [];
  if (!force && state.cache.notes) return state.cache.notes;
  const snap = await getDocs(collection(db, "users", state.user.uid, "notes"));
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  items.sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  state.cache.notes = items;
  return items;
}

/* ---------- Announcements ---------- */
export async function listAnnouncements({ activeOnly = true, force = false } = {}) {
  const key = activeOnly ? "active" : "all";
  if (!force && state.cache.announcements?.[key]) return state.cache.announcements[key];
  try {
    const col = collection(db, "announcements");
    const q = activeOnly ? query(col, where("active", "==", true)) : col;
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    items.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    state.cache.announcements = { ...(state.cache.announcements || {}), [key]: items };
    return items;
  } catch {
    return [];
  }
}

export async function saveAnnouncement(id, { title, body, active = true }) {
  const payload = {
    title: String(title || "").trim(),
    body: String(body || "").trim(),
    active: Boolean(active)
  };
  if (id) {
    await updateDoc(doc(db, "announcements", id), { ...payload, updatedAt: serverTimestamp() });
  } else {
    await addDoc(collection(db, "announcements"), { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  state.cache.announcements = null;
}

export async function deleteAnnouncement(id) {
  await deleteDoc(doc(db, "announcements", id));
  state.cache.announcements = null;
}

/* ---------- Admin Users ---------- */
export async function listUsers() {
  const snap = await getDocs(collection(db, "users"));
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  items.sort((a, b) => (b.lastLoginAt?.seconds || 0) - (a.lastLoginAt?.seconds || 0));
  return items;
}

export async function updateUserAccess(uid, { role, status }) {
  const updates = {};
  if (role === "admin" || role === "user") updates.role = role;
  if (status === "active" || status === "suspended") updates.status = status;
  if (!Object.keys(updates).length) throw new Error("Choose a valid role or status.");
  await setUserAccessRemote({ uid, ...updates });
}
