<div align="center">

# Anti Proxy Era

**AI-powered college attendance system with a tactile 3D two-volume bookshelf entrance, real-time face recognition, and live 75% exam eligibility tracking.**

![Next.js](https://img.shields.io/badge/Next.js-15.3-111111?style=flat-square&logo=nextdotjs)
![Three.js](https://img.shields.io/badge/Three.js-r181-1E3A5F?style=flat-square&logo=threedotjs)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%2017-1E5238?style=flat-square&logo=supabase)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi)
![Python](https://img.shields.io/badge/Python-3.11%20arm64-3776AB?style=flat-square&logo=python&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-YuNet%20%2B%20SFace-7C2D36?style=flat-square&logo=opencv)
![Status](https://img.shields.io/badge/Status-Demo%20Ready-8A5A12?style=flat-square)

<br />

<img src="docs/screenshots/01-landing-3d-shelf.png" alt="Anti Proxy Era 3D Two-Volume Bookshelf Entrance" width="100%" />

</div>

---

## Overview & Key Features

**Anti Proxy Era** replaces roll-call sheets and proxy sign-ins with a calm, editorial workflow built around just two portals: **Teacher** and **Student**. Right now the app runs in **login-free quick name-entry mode** — visitors click either volume, enter their name (and optional roll number for students), and get their own persistent Supabase-backed profile stored in `localStorage` and the `ape_active_user` cookie (no password or OAuth required during demos).

### 3D Bookshelf Entrance & Caching (`/`)
- Localized two-volume customization of ThreeUI's `AshenPress` (**Three.js r181** + custom GLSL cloth/paper shaders) with **Teacher Portal** and **Student Portal** books centered on a floating oak shelf.
- Self-hosted Three.js vendor files (`frontend/public/ashen-press/vendor/`), Cache-First service worker (`frontend/public/sw.js`) scoped strictly to `/ashen-press/*`, and instant repeat-visit JPEG snapshots in `localStorage`.
- Clicking either book CTA or bottom pill opens a warm-paper **Quick Name Entry Modal** — the WebGL canvas unmounts completely upon entering `/teacher` or `/student` so inner pages stay fast on mobile.

### Teacher Portal (`/teacher`)
- **Subject Management:** Create Lecture or Lab subjects with auto-generated, one-click copyable 6-character **Join Codes**.
- **AI Attendance Capture (`/teacher/subjects/[id]/attendance`):** Upload up to **8 classroom photos** or a **15-second lab video clip**, inspect the live ML status pill (`AI Ready · sface-2021dec`), run matching, and review detected students with confidence scores.
- **Practical Overrides:** Mark absent students as **`Manual`**, **`Medical`**, **`Fest / On-Duty`**, or run the optional lightweight **`Voice`** desk verification check (`voice_present`) using browser 16 kHz PCM-to-WAV recording.
- **Reports & Exports (`/teacher/subjects/[id]/report`):** Search/filter `Below 75%` students, add students manually to the roster, adjust past absent dates live (updating both Subject % and Overall %), download formatted **`.xlsx` Excel reports** (generated client-side via `xlsx`), and preview **WhatsApp summary messages**.

### Student Portal (`/student`)
- **Face Enrollment:** Upload 1–3 portrait photos for real 128-d embedding extraction via `/enroll-face`, plus an optional 3-second WAV voice backup.
- **Read-Only Eligibility Tracking:** Large monospace overall attendance standing with a `75%` threshold marker, subject breakdown cards, and credited `Medical` / `Fest` tags.
- **Self-Enrollment:** Join classes immediately using the teacher's 6-character **Join Code** synced live to the teacher's roster.

---

## Screenshots Gallery

| Landing — 3D Two-Volume Shelf (`1440×900`) | Teacher Portal (`1440×900`) |
| :---: | :---: |
| ![3D Bookshelf Entrance](docs/screenshots/01-landing-3d-shelf.png) | ![Teacher Portal](docs/screenshots/02-teacher-portal.png) |

| Take Attendance — Photo & Video Capture (`1440×900`) | Class Report & Overrides (`1440×900`) |
| :---: | :---: |
| ![Take Attendance](docs/screenshots/03-take-attendance.png) | ![Class Report](docs/screenshots/04-class-report.png) |

| Student Portal (`1440×900`) | FastAPI ML Docs (`1440×900`) |
| :---: | :---: |
| ![Student Portal](docs/screenshots/05-student-portal.png) | ![FastAPI Swagger Docs](docs/screenshots/07-ml-api-docs.png) |

<div align="center">

**Mobile Responsive View (`390×844`)**

<img src="docs/screenshots/06-mobile-view.png" alt="Mobile Responsive Teacher Portal" width="320" />

</div>

---

## Architecture (Split Layout — No `backend/` Folder)

Each layer lives in its own cleanly separated top-level directory so frontend, database SQL, and Python ML dependencies never collide:

```mermaid
flowchart LR
  Browser["Browser (Desktop / Mobile)"] -->|"HTTP :3000"| FE["frontend/<br/>Next.js 15 App Router<br/>+ Three.js r181 + xlsx export"]
  FE -->|"Supabase JS<br/>(anon key)"| DB["supabase/<br/>Cloud PostgreSQL 17<br/>(5-table schema)"]
  FE -->|"multipart/form-data<br/>HTTP :8000"| ML["ml-service/<br/>FastAPI + .venv (Python 3.11)<br/>OpenCV YuNet + SFace ONNX"]
```

```text
.
├── docs/
│   ├── reference-photos/       # 5-photo test set instructions (README.md)
│   └── screenshots/            # Real desktop, mobile, and Swagger screenshots
├── frontend/                   # Next.js 15, TypeScript, Tailwind CSS v4, Three.js r181
│   ├── public/
│   │   ├── ashen-press/        # Localized 2-book WebGL scene + vendored Three.js r181
│   │   └── sw.js               # Versioned Cache-First SW strictly for /ashen-press/*
│   ├── src/
│   │   ├── app/                # /, /teacher, /teacher/subjects/[id]/{attendance,report}, /student
│   │   ├── components/         # PortalHeader, JoinCodeBadge, VoiceDeskModal, WhatsAppShareModal, 3D wrapper
│   │   ├── context/            # LedgerContext (Supabase sync + active visitor session)
│   │   └── lib/                # ml-client.ts, portal-user.ts, audio-wav.ts, types.ts, supabase/
│   └── .env.example            # Placeholder env vars
├── ml-service/                 # Isolated Python 3.11 FastAPI ML microservice (.venv gitignored)
│   ├── core/
│   │   ├── face_engine.py      # YuNet detector + SFace 128-d L2-normalized embeddings
│   │   ├── video_frames.py     # Video frame sampling + Laplacian blur filter
│   │   ├── matcher.py          # Cosine similarity + per-frame 1:1 matching & dedup
│   │   └── voice_fallback.py   # Optional lightweight MFCC voiceprint check
│   ├── models/                 # Auto-downloaded ONNX weights (gitignored)
│   ├── main.py                 # FastAPI routes & CORS
│   ├── requirements.txt        # Pinned macOS arm64 wheels
│   └── .env.example            # Placeholder ML config
├── supabase/
│   └── schema.sql              # Clean 5-table SQL blueprint + commented Auth RLS policies
├── start.sh                    # Helper script starting both :8000 and :3000 together
├── .gitignore
└── README.md
```

---

## Database Schema Overview

Defined in [`supabase/schema.sql`](supabase/schema.sql) with **strictly 5 tables** and two roles (`teacher` / `student`):

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| **`users`** | Teachers & students (supports pre-registered students before sign-up) | `id`, `auth_id` (nullable), `name`, `email` (`UNIQUE`), `role`, `roll_no`, `face_embedding` (`jsonb`), `face_enrolled_at`, `voice_embedding` (`jsonb`), `voice_enrolled_at` |
| **`subjects`** | Lecture / Lab courses owned by a teacher | `id`, `code`, `name`, `class_type` (`lecture` / `lab`), `join_code` (`UNIQUE`), `teacher_id` |
| **`enrollments`** | Many-to-many student roster per subject | `id`, `student_id`, `subject_id`, `UNIQUE (student_id, subject_id)` |
| **`sessions`** | Individual attendance captures | `id`, `subject_id`, `teacher_id`, `session_date`, `mode` (`photo` / `video` / `manual`) |
| **`attendance`** | Per-student status for each session | `id`, `session_id`, `student_id`, `status` (`present`, `manual_present`, `voice_present`, `absent`, `medical`, `fest`), `confidence_score`, `override_note`, `UNIQUE (session_id, student_id)` |

> **Security Note (Demo vs. Production):** Temporary permissive Row Level Security policies (`temp_open_*`, `TO anon, authenticated USING (true) WITH CHECK (true)`) are currently active so visitors can try both portals immediately without logging in. Before deploying publicly, drop those policies, uncomment the original `auth.uid()`-based RLS policies at the bottom of [`supabase/schema.sql`](supabase/schema.sql), and restore `supabase.auth.getUser()` at the `TODO` markers in `frontend/src/`.

---

## AI / ML Pipeline (Viva & Demo Friendly)

Powered by native **macOS arm64** wheels in `ml-service/` — **no `cmake`, `dlib`, or PyTorch required**:

1. **Face Detection (`YuNet` ONNX):** `face_detection_yunet_2023mar.onnx` (~227 KB) detects multiple faces per classroom frame with 5-point facial landmarks (EXIF-rotated automatically for phone portraits).
2. **Normalized Embeddings (`SFace` ONNX):** `face_recognition_sface_2021dec.onnx` (~37 MB) aligns each face and extracts a **128-dimensional L2-normalized vector**. Enrollment averages 1–3 clear selfies into one unit vector stored as `jsonb` in `public.users.face_embedding`.
3. **Photo Burst & Lab Video Sampling:** Photo mode decodes up to 8 images strictly in memory. Video mode samples ~1.5 FPS (up to 20 sharp frames) and skips motion-blurred frames using **Laplacian variance**.
4. **Cosine Similarity Matching:** Compares every detected face embedding against enrolled roster embeddings using dot-product cosine similarity (official SFace threshold **`0.363`**), mapped smoothly onto a `0–99.9%` display score.
5. **Per-Frame 1-to-1 & Multi-Frame Deduplication:** Greedy one-to-one assignment prevents one strong face from falsely claiming two students in the same frame, and keeps each student's best match across all photos or video frames.

### FastAPI Endpoints (`http://localhost:8000`)

| Endpoint | Description |
| :--- | :--- |
| `GET /health` | Readiness status, active models (`yunet-2023mar`, `sface-2021dec`), embedding dim (`128`), and threshold |
| `POST /enroll-face` | Extracts normalized 128-d face embedding from 1–3 portrait photos |
| `POST /recognize` | Matches classroom photos (`mode=photo`) or lab clip (`mode=video`) against `roster_json` |
| `POST /enroll-voice` | Optional lightweight MFCC voiceprint extraction (`mfcc-stats-v1`, 16 kHz WAV/FLAC/OGG) |
| `POST /verify-voice` | Optional secondary desk voice check (`VOICE_MATCH_THRESHOLD=0.78`) |

> **Privacy First:** Uploaded photos are decoded strictly in memory and never saved on disk or in Supabase Storage. Lab video clips are written only to a short-lived temporary file and deleted immediately inside a `finally` block.

---

## Demo Reference Photos

See [`docs/reference-photos/README.md`](docs/reference-photos/README.md) for the 5-photo local demo workflow:

1. Enroll **Rohan** (`student-1-rohan.png`), **Ananya** (`student-2-ananya.png`), and **Vikram** (`student-3-vikram.png`) in **Student Portal**.
2. Upload **`classroom-4-students.png`** in **Take Attendance** to verify all 3 enrolled students match while the 4th unenrolled student is rejected.
3. Upload **`classroom-2-students.png`** in a second session to verify partial attendance and test **`Medical`** / **`Fest`** overrides.

---

## Setup & Run Guide (macOS Apple Silicon)

### Option A — One-Command Launch (After First-Time Install)

```bash
chmod +x start.sh
./start.sh          # Production frontend (:3000) + FastAPI ML API (:8000)
# or ./start.sh --dev
```

### Option B — Step-by-Step Setup

**1. Supabase Database**
- Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor.
- Copy your **Project URL** and **Anon / Publishable Key**.

**2. Frontend (`frontend/` — Port `3000`)**
```bash
cd frontend
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm install
npm run dev
```
Open **`http://localhost:3000`**. (For a faster production preview, run `npm run build && npm run start -- --port 3000`.)

**3. Python ML Service (`ml-service/` — Port `8000`)**
```bash
cd ml-service
python3.11 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env   # optional overrides
.venv/bin/python -m uvicorn main:app --host 0.0.0.0 --port 8000
```
On first boot, `YuNet` and `SFace` ONNX weights download automatically into `ml-service/models/` (gitignored).

### Environment Variables

| File | Variable | Example Placeholder |
| :--- | :--- | :--- |
| `frontend/.env.local` | `NEXT_PUBLIC_SUPABASE_URL` | `https://your-project-ref.supabase.co` |
| `frontend/.env.local` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `your-supabase-anon-or-publishable-key` |
| `frontend/.env.local` | `NEXT_PUBLIC_USE_MOCK_ML` | `false` *(set `true` for offline UI-only preview)* |
| `frontend/.env.local` | `NEXT_PUBLIC_ML_API_URL` | `http://localhost:8000` |
| `ml-service/.env` *(optional)* | `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` |
| `ml-service/.env` *(optional)* | `FACE_MATCH_THRESHOLD` | `0.363` |
| `ml-service/.env` *(optional)* | `VOICE_MATCH_THRESHOLD` | `0.78` |
| `ml-service/.env` *(optional)* | `VIDEO_TARGET_FPS` / `VIDEO_MAX_FRAMES` | `1.5` / `20` |

*(Copy exact keys from [`frontend/.env.example`](frontend/.env.example) and [`ml-service/.env.example`](ml-service/.env.example). Never commit `.env.local` or `.env`.)*

---

## Deployment Snapshot & Quick Troubleshooting

| Layer | Recommended Host | Root / Entry |
| :--- | :--- | :--- |
| **Frontend** | Vercel | Root Directory: `frontend` (`NEXT_PUBLIC_ML_API_URL` → deployed ML URL) |
| **Database** | Supabase | Cloud PostgreSQL 17 (`supabase/schema.sql`) |
| **ML API** | Render / Railway / VPS | Root Directory: `ml-service` (`uvicorn main:app --host 0.0.0.0 --port $PORT`) |

### Common Fixes

| Issue | Fix |
| :--- | :--- |
| **Port `3000` or `8000` already in use** | Inspect with `lsof -i :3000 -i :8000`, stop the conflicting server, then rerun `./start.sh`. |
| **`zsh: command not found: npm`** | Add your Node binary folder to `~/.zshrc` (e.g., `export PATH="$HOME/.local/node/bin:$PATH"`), then run `source ~/.zshrc`. |
| **`ML Offline` pill in UI** | Start `ml-service` on port `8000` via `./start.sh`, or set `NEXT_PUBLIC_USE_MOCK_ML=true` in `frontend/.env.local` for offline simulated preview. |
