import {
  auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile
} from "./firebase.js";

export function friendlyAuthError(err) {
  const code = err?.code || "";
  const map = {
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/user-not-found": "No account found with this email.",
    "auth/wrong-password": "Incorrect password.",
    "auth/email-already-in-use": "An account already exists with this email.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/popup-closed-by-user": "Sign-in popup was closed before completing.",
    "auth/unauthorized-domain": "This domain is not yet added to Firebase Auth Authorized Domains. Add edtech-platform.sujithsharma17.workers.dev in Firebase Console → Authentication → Settings.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/network-request-failed": "Network error. Check your internet connection."
  };
  return map[code] || err?.message || "Authentication failed.";
}

export async function loginWithEmail(email, password) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signupWithEmail(name, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name?.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // Non-fatal if rate limited
  }
  return cred;
}

export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, provider);
}

export async function resetPassword(email) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerification() {
  if (!auth.currentUser) throw new Error("Not signed in.");
  await sendEmailVerification(auth.currentUser);
}

export async function logout() {
  return signOut(auth);
}
