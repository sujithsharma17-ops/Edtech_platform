# Pratham Palep eLibrary — EdTech Platform

A free-tier EdTech platform for **books** (interactive Markdown chapters + PDF editions) and **video courses** (YouTube, Vimeo, Google Drive, MP4), built with:
- **Frontend:** Cloudflare Workers Static Assets (`Public/`) — zero-build ES modules
- **Authentication & Backend:** Firebase Auth + Cloud Firestore (Spark free tier)
- **Super Admin:** `sujithsharma17@gmail.com` (requires verified email)

## Live URL
- `https://edtech-platform.sujithsharma17.workers.dev`

## Project Structure
- `Public/index.html` — SPA entry shell
- `Public/css/` — Design tokens, app styles, reader & video player styles
- `Public/js/` — Firebase config, auth, Firestore data store, router, learner views, and Admin Studio
- `firestore.rules` — Firestore Security Rules (enforces verified admin RBAC & user data isolation)
- `firestore.indexes.json` — Composite Firestore indexes
- `firebase.json` — Firebase CLI config
- `wrangler.jsonc` — Cloudflare Workers Static Assets SPA config

## Firebase Setup Checklist (`edtechplatform-d4093`)
1. Enable **Cloud Firestore** database (Spark free tier).
2. In **Authentication → Settings → Authorized domains**, add `edtech-platform.sujithsharma17.workers.dev`.
3. In **Authentication → Sign-in method**, ensure **Email/Password** and **Google** are enabled.
4. Deploy security rules & indexes (requires Node.js + Firebase CLI):
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use edtechplatform-d4093
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
   ```

## Cloudflare Deployment
```bash
npx wrangler deploy
```
