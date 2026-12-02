# MSME Credit Scoring Platform

Full-stack academic major project for evaluating MSME creditworthiness with:
- **Frontend**: Responsive HTML5, CSS3, and modular ES JavaScript + Chart.js + Firebase Authentication (`13.1.0`).
- **Backend**: Node.js + Express REST API + Firebase Admin SDK + Firestore + explainable weighted scoring engine (`300–900` scale).
- **ML Service**: Python 3.12 + Scikit-learn + Pandas + NumPy + Matplotlib + FastAPI microservice predicting default probability independently from the rule-based score.

## Local Quickstart

### 1. Start Python ML Service
```powershell
cd ml-service
.\.venv\Scripts\python.exe -m src.train
.\.venv\Scripts\python.exe -m uvicorn src.app:app --host 127.0.0.1 --port 8000
```

### 2. Configure & Start Node.js Backend
Copy `backend\.env.example` to `backend\.env`, add `serviceAccountKey.json` (or set `USE_DEV_MEMORY_STORE=true` for local testing without a service account key), then run:
```powershell
cd backend
npm install
npm start
```

### 3. Serve Frontend
Serve the root `msme_platform/` directory using a static HTTP server (e.g. `npx serve . -p 5500` or VS Code Live Server on port `5500`) and open `http://localhost:5500/index.html`.

See [API_DOCS.md](API_DOCS.md) and [DEPLOYMENT.md](DEPLOYMENT.md) for endpoint details and cloud deployment.
