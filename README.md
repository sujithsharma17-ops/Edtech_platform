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
- `storage.rules` — Firebase Storage rules for administrator media uploads
- `functions/` — callable super-admin access changes and audit records
- `firestore.indexes.json` — Composite Firestore indexes
- `firebase.json` — Firebase CLI config
- `wrangler.jsonc` — Cloudflare Workers Static Assets SPA config

## Firebase Setup Checklist (`edtechplatform-d4093`)
1. Enable **Cloud Firestore** database (Spark free tier).
2. In **Authentication → Settings → Authorized domains**, add `edtech-platform.sujithsharma17.workers.dev`.
3. In **Authentication → Sign-in method**, ensure **Email/Password** and **Google** are enabled.
4. Enable Firebase Storage and Cloud Functions for the project. Cloud Functions deployment requires a billing-enabled Firebase plan and the relevant Google APIs. Configure a Storage bucket for this project.
5. Deploy security rules, functions & indexes (requires Node.js + Firebase CLI):
   ```bash
   npx -y firebase-tools@latest login
   npx -y firebase-tools@latest use edtechplatform-d4093
   npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,storage,functions
   ```

## Cloudflare Deployment
```bash
npx wrangler deploy
```

## Uploads, ownership & deployment automation
- Admin Studio accepts JPG, PNG and WebP thumbnails/covers (up to 10 MB) and PDF book/lesson resources (up to 50 MB). Uploads are stored under `media/{uid}/{kind}/` and the resulting Firebase download URL is saved with the content.
- Courses and books can only be edited/deleted by their creator or the super admin. Existing books without `createdByUid` remain super-admin managed until they are updated/migrated.
- User role/status changes call the `setUserAccess` Cloud Function. The function checks the verified super-admin identity and writes an `adminAuditLogs` record. The client cannot write audit records.
- `.github/workflows/deploy.yml` deploys Firebase rules/functions and the Cloudflare Worker after a push to `main` or a manual workflow dispatch. Configure GitHub Actions secrets `FIREBASE_SERVICE_ACCOUNT` (JSON service account with Firebase deploy permissions), `CLOUDFLARE_API_TOKEN`, and `CLOUDFLARE_ACCOUNT_ID` before enabling this workflow on the production repository.
- `.github/workflows/firestore-backup.yml` runs a daily managed Firestore export. Configure `FIRESTORE_BACKUP_BUCKET` and grant the same service account Firestore export and Cloud Storage bucket permissions. Exports are retained in the bucket; configure a bucket lifecycle policy for retention.
- Deployments are not run by feature-branch pushes. Merge to `main` after review to trigger the deploy workflow.
