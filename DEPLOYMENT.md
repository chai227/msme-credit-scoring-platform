# Deployment & Configuration Guide

## 1. Missing Credentials You Must Supply
Never commit secrets to Git. Before connecting to live Firestore in production or local Admin mode:
1. Open [Firebase Console](https://console.firebase.google.com/) → Project `msme-credit-platform` → **Project Settings** → **Service accounts**.
2. Click **Generate new private key** and save it as `backend/serviceAccountKey.json` (already in `.gitignore`), OR paste its single-line JSON into `FIREBASE_SERVICE_ACCOUNT_JSON`.
3. In Firebase Console → **Authentication** → **Settings** → **Authorized domains**, ensure your deployed domains (e.g., `msme-credit-platform.web.app`, `msme-credit-platform.firebaseapp.com`, and `localhost`) are listed.
4. Restrict the browser API key (`apiKey` in `script.js`) in Google Cloud Console → **APIs & Services** → **Credentials** by HTTP referrers (`https://msme-credit-platform.web.app/*`, `http://localhost:*`).

## 2. Deploy Python ML Service (Render / Railway / Cloud Run)
- Root directory: `ml-service`
- Build command: `pip install -r requirements.txt && python -m src.train`
- Start command: `uvicorn src.app:app --host 0.0.0.0 --port $PORT`
- Verify `GET /health` returns `"model_loaded": true`.

## 3. Deploy Node.js Backend (Render / Railway / Cloud Run)
- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`
- Environment variables:
  - `NODE_ENV=production`
  - `FIREBASE_PROJECT_ID=msme-credit-platform`
  - `FIREBASE_SERVICE_ACCOUNT_JSON=<paste single-line JSON>`
  - `ML_SERVICE_URL=<deployed ML service URL>`
  - `CORS_ORIGINS=https://msme-credit-platform.web.app,https://msme-credit-platform.firebaseapp.com`

## 4. Deploy Frontend & Firestore Rules (Firebase Hosting)
1. Update `js/config.js` production fallback URL if your backend URL differs from `https://msme-credit-backend.onrender.com/api`.
2. Deploy rules and hosting from the project root (`msme_platform/`):
   ```bash
   firebase login
   firebase deploy --only firestore:rules,firestore:indexes,hosting
   ```
   `firebase.json` is configured with `"public": "."` and ignores `backend/**` and `ml-service/**`, so `/index.html` and `/pages/*.html` are served directly while keeping backend and ML code off Hosting.

## 5. Granting an Administrator Account
Run from `backend/` with `serviceAccountKey.json` present:
```bash
node scripts/setAdminRole.js <FIREBASE_USER_UID> admin
```
The user should sign out and sign back in to receive the updated Firebase custom claim.
