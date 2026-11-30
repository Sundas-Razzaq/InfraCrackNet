# InfraCrackNet

**AI-assisted road and infrastructure crack inspection platform.**

InfraCrackNet lets field inspectors upload photos of roads and structures, runs a three-stage deep-learning pipeline that detects, classifies and measures every crack, and gives engineers a review workflow (validate, edit, annotate) that ends in a signed-off PDF report.

> Final Year Project, built by **Sundas Razzaq**.

---

## Table of contents

1. [Highlights](#highlights)
2. [System architecture](#system-architecture)
3. [AI pipeline](#ai-pipeline)
4. [Roles and workflow](#roles-and-workflow)
5. [Tech stack](#tech-stack)
6. [Project structure](#project-structure)
7. [Getting started](#getting-started)
8. [Environment variables](#environment-variables)
9. [Deployment](#deployment)
10. [Security](#security)
11. [Limitations and roadmap](#limitations-and-roadmap)

---

## Highlights

- **Per-crack analysis, not just a yes/no.** Every crack gets a type, length, maximum and mean width, area, severity (Low / Medium / High) and a confidence score.
- **Visual results.** Cracks are drawn on the original image as polygons (bounding box as fallback), colour-coded green / orange / red by severity, with a per-crack table and a per-image summary.
- **Quick Analysis.** Inspectors and engineers can drop in one photo (or capture one with the camera), run all three models and see the result in a modal. Nothing is saved.
- **Human in the loop.** Engineers confirm, edit or remove AI detections and can add cracks manually before approving an analysis.
- **Engineer-style recommendations.** Rule-based advice (patching, sealing, drainage checks, resurfacing, re-inspection interval) generated from the actual crack types, severities, widths and covered area, shown on the results pages and in the report.
- **Dynamic risk score (0-100).** Worst severity sets the band, crack data (area, width, count, spread, type) sets the position inside it.
- **PDF reports.** Project and inspection details, crack table (length, width, area), per-image summary and recommendations.
- **Team-based access control.** Admin, Engineer and Inspector roles; users only see data that belongs to their own team.
- **Admin monitoring.** Activity log, analysis and report monitoring, notifications.

## System architecture

```mermaid
flowchart LR
    U[Browser<br/>React + Vite] -->|REST + httpOnly cookie| B[Node / Express API]
    B --> M[(MongoDB Atlas)]
    B -->|upload| C[(Cloudinary)]
    B -->|image URL + x-api-key| ML[FastAPI ML service<br/>3 models]
    ML -->|download image by URL| C
```

| Part | Folder | Responsibility |
| --- | --- | --- |
| Frontend | `Infra-frontend/` | Role-based dashboards, results overlay, validation, reports |
| Backend | `Infra-Backend/` | Auth, roles, projects, inspections, analysis orchestration, PDF reports |
| ML service | `Infra-AI/` | Runs the three models and returns per-crack JSON |

The ML service is separate because the PyTorch / YOLO models are too heavy for a serverless host. The backend sends it a Cloudinary image URL; the service downloads the image itself, runs the models and returns structured results, which the backend normalises and stores.

## AI pipeline

```mermaid
flowchart LR
    I[Road photo] --> M1{Model 1<br/>Crack presence}
    M1 -- "P(cracked) below gate" --> S[Uncracked: stop]
    M1 -- "above gate" --> M2[Model 2<br/>Crack type + boxes]
    M2 --> M3[Model 3<br/>Segmentation]
    M3 -- "mask found" --> O[Per-crack JSON]
    M3 -- "no mask" --> F[OpenCV fallback<br/>Otsu + skeleton in boxes]
    F --> O
```

| Model | Weights | Output |
| --- | --- | --- |
| 1. Presence | `crack_presence_best.pt` | Probability that the image contains a crack; below the gate the heavier models are skipped |
| 2. Crack type | `road_crack_type_best.pt` | Boxes labelled Longitudinal, Transverse, Alligator, Pothole (anything else becomes Other) |
| 3. Segmentation | `crack_segmentation_best.pt` | Per-crack polygon, length, max / mean width, area and severity |

Severity thresholds live in `Infra-AI/models/severity_thresholds.json`. The gate is `GATE_MIN_CRACK_PROB` (default `0.2`).

Each response contains `crack_count`, the per-crack fields (`crack_id`, `crack_class`, `severity`, `length_px`, `max_width_px`, `mean_width_px`, `area_px`, `confidence`, `box`, `polygons`) and an image-level summary (presence, severity, severity metrics, image size, processing time).

> All measurements are in **pixels**. Converting to centimetres needs camera calibration, which is listed under [roadmap](#limitations-and-roadmap).

## Roles and workflow

| Role | Can do |
| --- | --- |
| **Admin** | Invite users, manage roles and status, create teams (one Engineer lead plus Inspectors), create projects, assign teams, monitor inspections / analyses / reports, read the activity log |
| **Engineer** | See and edit the projects of their team, run analysis, review / annotate / validate / reject AI results, Quick Analysis |
| **Inspector** | See their team's projects, create inspections, upload images, request analysis, view results, generate and download reports, Quick Analysis |

**Inspection lifecycle**

1. Inspector creates an inspection and uploads images (stored on Cloudinary).
2. Inspector requests analysis; the project's Engineer is notified.
3. Engineer runs the analysis; the backend calls the ML service for each image and saves per-crack results.
4. Engineer reviews the overlay and marks each crack Validated, Edited or Removed, or adds manual cracks.
5. Engineer approves the analysis; the Inspector is notified and generates the PDF report.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, React Router, Framer Motion, React Toastify |
| Backend | Node.js, Express 5, Mongoose (MongoDB), JWT, bcryptjs, Joi, Multer, pdfmake, Nodemailer |
| ML service | Python 3.11, FastAPI, Uvicorn, Ultralytics YOLO (PyTorch), OpenCV, scikit-image, NumPy |
| Services | MongoDB Atlas, Cloudinary, SMTP email |
| Hosting | Vercel (frontend and backend), ML service on its own host or tunnel |

## Project structure

```
Infra-frontend/        React app (pages, components, api, utils, styles)
Infra-Backend/         Express API (controllers, routes, models, services, middleware, pdf)
  src/services/mlClient.js          calls the ML service, retries, normalises the response
  src/services/realAnalysisService.js   real analysis flow (Cloudinary URL -> ML -> MongoDB)
  src/utils/recommendationGenerator.js  rule-based recommendations
  src/utils/riskScore.js                risk score (0-100)
Infra-AI/              FastAPI ML service
  app.py                            /health and /analyze
  ml_models/                        predict.py, predict_type.py, predict_severity.py
  models/                           *.pt weights + severity_thresholds.json
```

## Getting started

Requirements: Node.js LTS, a MongoDB database, a Cloudinary account, an SMTP account, and Python 3.11 for the ML service.

### 1. Backend

```bash
cd Infra-Backend
npm install
# create Infra-Backend/.env (see "Environment variables")
npm run seed:admin      # creates the first Admin from the ADMIN_* variables
npm run dev             # http://localhost:5000
```

### 2. Frontend

```bash
cd Infra-frontend
npm install
npm run dev             # http://localhost:5173
```

Other scripts: `npm run lint`, `npm run build`, `npm run preview`.

### 3. ML service (needed for real analysis)

```bash
cd Infra-AI
python -m venv .venv
# Windows: .venv\Scripts\activate      macOS / Linux: source .venv/bin/activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
# Windows: set ML_API_KEY=your-secret      macOS / Linux: export ML_API_KEY=your-secret
uvicorn app:app --port 8000
```

Open `http://127.0.0.1:8000/health`; every entry under `models_present` should be `true`.

Then point the backend at it:

```
AI_MODE=real
ML_SERVICE_URL=http://127.0.0.1:8000
ML_API_KEY=your-secret        # must match the ML service
```

With `AI_MODE` unset (or not `real`) the backend uses a mock analysis service and the admin panel labels results as simulated.

## Environment variables

### Backend (`Infra-Backend/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Secret for signing login tokens |
| `PORT` | no | API port (default 5000) |
| `NODE_ENV` | no | `development` or `production` |
| `FRONTEND_URL` | in production | Deployed frontend URL (CORS and email links) |
| `ALLOWED_ORIGINS` | no | Extra allowed origins, comma separated |
| `BCRYPT_SALT_ROUNDS` | no | Password hashing cost (default 12) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | yes | Image storage |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM` | yes | SMTP for invitations and password reset |
| `APP_NAME`, `EMAIL_BRAND_COLOR` | no | Email branding |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | for seeding | First Admin (password: 8+ characters, at least one number) |
| `AI_MODE` | no | `real` for the ML service, anything else for the mock service |
| `ML_SERVICE_URL` | real mode | Base URL of the ML service |
| `ML_API_KEY` | real mode | Shared secret sent as the `x-api-key` header |
| `ML_RETRY_DELAY_MS` | no | Delay between ML retries |
| `ANALYSIS_STUCK_MINUTES` | no | Minutes before a running analysis is flagged as stuck (default 15) |
| `TEAM_RECOMMENDED_MIN_INSPECTORS`, `TEAM_RECOMMENDED_MAX_INSPECTORS` | no | Team-size hint (defaults 2 and 3, not enforced) |

### ML service (`Infra-AI`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `ML_API_KEY` | yes | Requests without a matching `x-api-key` are rejected |
| `MODELS_DIR` | no | Folder with the weights (default `models`) |
| `ALLOWED_IMAGE_HOSTS` | no | Allowed image hosts (default `res.cloudinary.com`) |
| `GATE_MIN_CRACK_PROB` | no | Presence gate (default `0.2`) |

### Frontend (`Infra-frontend/.env`)

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Backend API URL, for example `http://localhost:5000/api` (default) |

`.env` files are git-ignored. Never commit secrets.

## Deployment

- **Backend** (`Infra-Backend/`): deployed to Vercel as a serverless function (`server.js`); PDF fonts are bundled through `includeFiles`. Add every backend variable in the Vercel project settings, set `FRONTEND_URL`, and redeploy after changing any variable.
- **Frontend** (`Infra-frontend/`): static Vite build with an SPA rewrite. Set `VITE_API_BASE_URL` to the backend URL ending in `/api` and redeploy (Vite reads it at build time).
- **ML service** (`Infra-AI/`): a `Dockerfile` is included (Python 3.11, CPU PyTorch, port 7860). It can run on a container host, or locally behind a tunnel such as ngrok for demos. Set `ML_SERVICE_URL` on the backend to its public HTTPS URL.

After the first deploy, run `npm run seed:admin` once against the production database.

## Security

- Passwords hashed with bcrypt; login token is a JWT valid for 1 day, stored in an `httpOnly` cookie (`secure` and `sameSite=none` in production).
- Role checks on routes (`protect`, `authorizeRoles`) and team-based data scoping.
- Joi validation on request bodies; CORS allow-list.
- ML service requires an API key, accepts only HTTPS image URLs from an allow-listed host (Cloudinary) and runs one inference at a time.
- Upload errors are returned as 400 responses; Mongoose schemas keep ML fields from being silently dropped.

## Limitations and roadmap

**Current limitations**

- Measurements are in pixels, not real-world units.
- CPU inference takes about 10 to 15 seconds per image, one image at a time.
- Vercel limits request bodies to 4.5 MB, which affects large photos.
- Risk-score weights and recommendation rules are engineering judgement, not validated against field data.
- No automated test suite, rate limiting or refresh-token flow yet.

**Roadmap**

- GPU or container hosting for the ML service and a job queue for batches.
- Pixel-to-centimetre calibration with a reference marker or camera metadata.
- GPS and map view of cracks, and crack-growth tracking across repeat inspections.
- Offline-friendly mobile capture flow.
- Automated tests, rate limiting, security headers and upload scanning.
- Retraining with more weather, lighting and surface variety, using engineer corrections as new data.

---

Built by **Sundas Razzaq** as a Final Year Project.