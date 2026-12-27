import { auth, app } from "./firebase.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-storage.js";

const storage = getStorage(app);
const uploadKinds = {
  courseThumbnail: { folder: "course-thumbnails", types: ["image/jpeg", "image/png", "image/webp"], max: 10 * 1024 * 1024 },
  bookCover: { folder: "book-covers", types: ["image/jpeg", "image/png", "image/webp"], max: 10 * 1024 * 1024 },
  bookPdf: { folder: "book-pdfs", types: ["application/pdf"], max: 50 * 1024 * 1024 },
  lessonResource: { folder: "lesson-resources", types: ["application/pdf"], max: 50 * 1024 * 1024 }
};

export async function uploadAdminMedia(file, kind) {
  const config = uploadKinds[kind];
  if (!config) throw new Error("Unsupported upload type.");
  if (!auth.currentUser) throw new Error("Sign in before uploading.");
  if (!config.types.includes(file.type)) throw new Error("Choose a JPG, PNG, WebP image or PDF file of the matching type.");
  if (file.size <= 0 || file.size > config.max) throw new Error(`File must be smaller than ${Math.round(config.max / (1024 * 1024))} MB.`);
  const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-100) || "upload";
  const path = `media/${auth.currentUser.uid}/${config.folder}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
  const uploaded = await uploadBytes(ref(storage, path), file, { contentType: file.type });
  return getDownloadURL(uploaded.ref);
}
