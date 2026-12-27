const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");

initializeApp();
const db = getFirestore();
const SUPER_ADMIN_EMAIL = "sujithsharma17@gmail.com";

exports.setUserAccess = onCall({ region: "us-central1" }, async (request) => {
  const actor = request.auth;
  if (!actor || actor.token.email_verified !== true ||
      String(actor.token.email || "").toLowerCase() !== SUPER_ADMIN_EMAIL) {
    throw new HttpsError("permission-denied", "Only the verified super admin can change user access.");
  }

  const { uid, role, status } = request.data || {};
  if (typeof uid !== "string" || !uid || uid === actor.uid) {
    throw new HttpsError("invalid-argument", "A different target user ID is required.");
  }
  const updates = {};
  if (role !== undefined) {
    if (!["user", "admin"].includes(role)) throw new HttpsError("invalid-argument", "Invalid role.");
    updates.role = role;
  }
  if (status !== undefined) {
    if (!["active", "suspended"].includes(status)) throw new HttpsError("invalid-argument", "Invalid status.");
    updates.status = status;
  }
  if (!Object.keys(updates).length) throw new HttpsError("invalid-argument", "No access changes were supplied.");

  const targetRef = db.collection("users").doc(uid);
  await db.runTransaction(async (tx) => {
    const target = await tx.get(targetRef);
    if (!target.exists) throw new HttpsError("not-found", "User profile was not found.");
    const targetEmail = String(target.data().email || "").toLowerCase();
    if (targetEmail === SUPER_ADMIN_EMAIL) throw new HttpsError("permission-denied", "The super admin account is protected.");
    tx.update(targetRef, updates);
    tx.create(db.collection("adminAuditLogs").doc(), {
      actorUid: actor.uid,
      targetUid: uid,
      changes: updates,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { ok: true };
});
