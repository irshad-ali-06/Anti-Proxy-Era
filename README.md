# Anti Proxy Era

AI-powered college attendance system — currently at the **frontend UI prototype** milestone with two clean portals: **Teacher** and **Student**.

## Repository Structure

```text
.
├── frontend/          # Next.js App Router, TypeScript, Tailwind CSS, 3D WebGL entrance
├── .gitignore         # Ignores node_modules, .next, env secrets, Python venvs, macOS files
└── README.md
```

*(Future `backend/` and ML pipelines can be placed alongside `frontend/`.)*

## Running the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

## Key Features (Local Demo State)

- **3D Two-Volume Entrance (`/`):** Localized two-book customization of ThreeUI's `AshenPress` (Three.js r181 + custom GLSL shaders + torn-paper reveal) for **Teacher Portal** and **Student Portal**, unmounted once entering either portal.
- **Torn-Paper Login Modal:** Role switcher, Sign In / Register tabs, Google button, and instant **Preview Portal** navigation.
- **Teacher Portal (`/teacher`):** Add subjects with auto-generated 6-character **Join Codes** (copyable in one click), capture classroom photos or lab videos with AI scanning state (`/teacher/subjects/[id]/attendance`), run voice verification overrides, add students manually via **+ Add Student**, adjust absent dates live, export Excel `.xlsx` reports, and preview WhatsApp summaries (`/teacher/subjects/[id]/report`).
- **Student Portal (`/student`):** Face enrollment (1–3 photos + optional voice backup), overall 75% eligibility standing, subject breakdown cards with 75% threshold markers, and Google Classroom-style **+ Join Class** synced live with the teacher roster via React Context and `localStorage`.
