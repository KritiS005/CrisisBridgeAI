# CrisisBridge AI — AI-Powered Disaster Communication and Response Verification Platform

[![Python](https://img.shields.io/badge/Python-3.12-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF.svg)](https://vitejs.dev/)
[![CAP v1.2](https://img.shields.io/badge/Standard-CAP%20v1.2-critical.svg)](https://docs.oasis-open.org/emergency/cap/v1.2/CAP-v1.2.html)

CrisisBridge AI is a closed-loop **Warning-to-Action disaster communication and response verification platform** (academic/project prototype). Rather than functioning as a one-way alert broadcast tool, it connects official disaster warnings with citizen comprehension checks, localized **Response Zones**, controlled **AI language simplification & translation**, a **Human Authority Approval Layer**, **voice and text emergency intake**, **authority triage**, **deterministic operational analytics** (Communication Gaps, Understanding Gaps, Assistance Surges, Warning-to-Action Scores), **information verification**, and **audit reporting**.

> [!IMPORTANT]
> **Project Demo Notice:** CrisisBridge AI is a **project prototype, not an emergency service**. Submitting an intake report or assistance request does **not** guarantee or automatically dispatch emergency help. In a real emergency, call your local emergency number (default configurable notice: `112`).

---

## 🌟 Key Innovations & Workflows

1. **Closed-Loop Warning-to-Action Cycle**:
   - Connects warning authoring, pre-send persona comprehension checks, citizen delivery, language simplification/read-aloud, voice/text emergency intake, and authority triage/dispatch.
2. **Geographical Response Zones**:
   - Subdivides affected target disaster regions into localized polygon Response Zones with population estimates, delivery tracking, and live operational statuses.
3. **Controlled AI with Human Review & Guardrails**:
   - Translates and simplifies technical emergency bulletins into plain-language English and Hindi with grounding checks against the original warning, `Resource` records, and SOPs (`ai_service.py`, `grounding_validator.py`).
   - Authorities review, edit, approve, or reject simplified warnings prior to citizen broadcast, and can run a 5-persona **Comprehension Simulator** before approval.
4. **Citizen Voice Input & Warning Read-Aloud**:
   - Voice input is designed for Hindi, English, and Hinglish (`MediaRecorder` -> `POST /api/v1/assistance/transcribe`) with citizen review/editing before submission. *(Live microphone and audio testing is pending.)*
   - Active warnings include a browser `speechSynthesis` **Listen / Pause / Resume / Stop** read-aloud bar. *(Live speaker hardware testing is pending.)*
5. **Deterministic Operational Analytics & WTA Score**:
   - Computes Delivery Rate, Acknowledgement Rate, Understanding Rate, Assistance Request Rate, No-Response Rate, Failure Rate, **Warning-to-Action (WTA) Score** (0–100), and situation classifications.
6. **Information Verification & Audit Logging**:
   - Citizens submit rumor/verification reports; authorities publish clarifications; selected actions and AI calls are recorded in the `audit_logs` table.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 8, React Router v7, Vanilla CSS Design System (with Dark/Light theme), Leaflet & React-Leaflet, Lucide React, Web Speech API (`speechSynthesis`) & `MediaRecorder` |
| **Backend API** | Python 3.10+, FastAPI, Uvicorn, Pydantic v2, WebSockets |
| **Database & Spatial** | SQLAlchemy 2.0 (SQLite default, PostgreSQL/PostGIS compatible), Shapely GeoJSON spatial analysis |
| **Authentication & RBAC** | JWT (`python-jose`), Passlib (`bcrypt`), Role-Based Access Control (`citizen`, `authority`, `administrator`) |
| **AI & Guardrails** | Google Gemini API (`GEMINI_MODEL`, default `gemini-2.5-flash`) & optional OpenAI API with deterministic template/rule fallbacks, grounding validator, and `sentence-transformers` / TF-IDF clustering |
| **Linting & Testing** | `oxlint` (frontend), `pytest` & `test_backend.py` (backend) |
| **Standards** | Common Alerting Protocol (OASIS CAP v1.2) alert serialization |

---

## 📁 Project Structure

```text
CrisisBridgeAI/
├── backend/
│   ├── app/
│   │   ├── knowledge/               # Disaster SOP documents & vector indices
│   │   │   ├── documents/           # SOP Markdown guides (flood, cyclone, earthquake, etc.)
│   │   │   ├── structured_sop_bullets.json
│   │   │   └── vector_index.json
│   │   ├── models/                  # SQLAlchemy ORM models
│   │   │   ├── assistance_request.py
│   │   │   ├── audit_log.py
│   │   │   ├── authority_notification.py
│   │   │   ├── citizen_response.py
│   │   │   ├── comprehension_test.py
│   │   │   ├── incident_report.py
│   │   │   ├── intake_triage.py
│   │   │   ├── notification_delivery_record.py
│   │   │   ├── resource.py
│   │   │   ├── response_zone.py
│   │   │   ├── system_config.py
│   │   │   ├── user.py
│   │   │   ├── verification_report.py
│   │   │   ├── warning.py
│   │   │   └── warning_target_area.py
│   │   ├── routers/                 # FastAPI API route controllers
│   │   │   ├── admin.py
│   │   │   ├── ai_tools.py          # Comprehension simulator & AI situation brief
│   │   │   ├── analytics.py
│   │   │   ├── assistance.py        # Assistance requests, AI understanding & voice transcribe
│   │   │   ├── auth.py
│   │   │   ├── citizen.py
│   │   │   ├── incidents.py
│   │   │   ├── notifications.py
│   │   │   ├── reports.py
│   │   │   ├── resources.py
│   │   │   ├── triage.py            # Citizen quick intake & authority triage console
│   │   │   ├── verification.py
│   │   │   ├── warnings.py
│   │   │   ├── ws.py                # WebSocket /ws endpoint
│   │   │   └── zones.py
│   │   ├── schemas/                 # Pydantic request/response schemas
│   │   ├── services/                # Core business logic services
│   │   │   ├── ai_service.py        # Simplification, translation & guardrails
│   │   │   ├── analytics_service.py # Deterministic metrics & WTA calculations
│   │   │   ├── assistance_ai_service.py # Assistance extraction & Gemini audio transcription
│   │   │   ├── audit_service.py     # Audit log recording
│   │   │   ├── auth_service.py      # Token creation, password hashing & RBAC
│   │   │   ├── brief_service.py     # Operational situation brief generator
│   │   │   ├── cap_service.py       # OASIS CAP v1.2 serialization
│   │   │   ├── comprehension_service.py # 5-persona warning comprehension simulator
│   │   │   ├── document_processor.py # SOP chunking & ingestion
│   │   │   ├── embedding_service.py # Sentence-Transformers with TF-IDF fallback
│   │   │   ├── geo_service.py       # Spatial polygon & location matching
│   │   │   ├── grounding_validator.py # Anti-hallucination validation
│   │   │   ├── maintenance_service.py
│   │   │   ├── notification_service.py
│   │   │   ├── rag_service.py       # Retrieval-augmented grounding
│   │   │   ├── triage_service.py    # Life-safety scan, extraction & clustering
│   │   │   ├── vector_store.py      # Local SOP vector index
│   │   │   └── websocket_manager.py # Role-scoped live WebSocket updates
│   │   ├── config.py                # Pydantic application settings
│   │   ├── database.py              # SQLAlchemy engine & session maker
│   │   ├── main.py                  # FastAPI application entrypoint
│   │   └── migrations.py            # Non-destructive additive database migrations
│   ├── eval/                        # Evaluation datasets & harness
│   │   ├── EVAL_REPORT.md
│   │   ├── reports_dataset.json
│   │   ├── run_eval.py
│   │   └── warnings_dataset.json
│   ├── scripts/                     # Operational & dev seeding scripts
│   │   ├── __init__.py
│   │   ├── cleanup_operational_warnings.py
│   │   ├── execute_permanent_purge.py
│   │   ├── safe_clear_warnings.py
│   │   └── seed_demo.py             # Dev-only Patna demo zones & drill reports
│   ├── tests/                       # Automated test suites (pytest & standalone)
│   │   ├── test_backend.py
│   │   ├── test_comprehension_simulator.py
│   │   ├── test_life_safety_adversarial.py
│   │   ├── test_multimodal_triage.py
│   │   ├── test_situation_brief.py
│   │   ├── test_voice_transcribe.py
│   │   └── ...                      # Additional workflow & DB integration tests
│   ├── requirements.txt             # Backend Python dependencies
│   ├── run.py                       # Backend development server runner
│   └── test_backend.py              # Backward-compatible test runner proxy
├── frontend/
│   ├── public/                      # Static assets, disaster imagery, icons
│   ├── src/
│   │   ├── assets/                  # Frontend image assets & illustrations
│   │   ├── components/
│   │   │   ├── authority/           # ComprehensionSimulator, SituationBriefCard, TriageConsole, CaseDrawer, AssistanceTriageTable, HumanApprovalModal, WarningCreator, GapDetectionAlerts, SituationMatrix
│   │   │   ├── citizen/             # ActiveWarningCard, AudioReadAloud, AssistanceModal, VoiceRecorderControl, QuickIntakeForm, CitizenFAQSection
│   │   │   ├── common/              # Sidebar, TopHeader, Navbar, Footer, LocationPicker, Modal, Badge, Toast, BackButton, EmptyState, LoadingSpinner, NotificationDropdown, AbstractGradientBackground
│   │   │   ├── incident/            # IncidentProgressTracker
│   │   │   └── map/                 # DisasterMap (Leaflet)
│   │   ├── context/                 # AuthContext, WebSocketContext, NotificationContext, SidebarWidthContext
│   │   ├── pages/                   # Route views (LandingPage, LoginPage, RegisterPage, CitizenDashboard, AuthorityDashboard, CreateWarningPage, TriagePage, AssistanceRequestDetail, AuthorityWarningDetail, ResponseZoneDetail, VerificationPortal, ResourcesPage, CitizenIncidentReports, AuthorityIncidentReports, PostDisasterReports, ReportDetail, AdminDashboard, NotFoundPage)
│   │   ├── services/                # api.js, citizenIncidentService.js
│   │   ├── styles/                  # components.css, pages.css, theme.css, index.css
│   │   ├── utils/                   # audioCoordinator.js
│   │   ├── App.jsx                  # Main router and view coordinator
│   │   └── main.jsx                 # React root mount
│   ├── package.json                 # Frontend dependencies, Vite build & oxlint scripts
│   └── vite.config.js               # Vite bundler configuration
├── .env.example                     # Environment template with placeholders
├── .gitignore                       # Git exclusion rules (protects *.db, .env, node_modules)
├── package.json                     # Monorepo orchestration scripts
├── README.md                        # Project documentation
└── requirements.txt                 # Root Python requirements
```

---

## ⚡ Prerequisites

Before running the application, make sure you have the following installed:
- **Node.js**: v18.0.0 or higher (v20+ recommended)
- **Python**: v3.10, v3.11, or v3.12
- **npm**: v9.0.0 or higher
- **Git**

---

## 🚀 Setup & Installation Guide (Windows PowerShell)

### 1. Clone the Repository
```powershell
git clone https://github.com/KritiS005/CrisisBridgeAI.git
cd CrisisBridgeAI
```

### 2. Configure Backend Environment
Create your local `.env` file from the template (`.env` is ignored by `.gitignore`):
```powershell
Copy-Item .env.example .env
```

Open `.env` and configure your settings (placeholders only):
- `JWT_SECRET_KEY`: Set a secure random string (e.g. `python -c "import secrets; print(secrets.token_hex(32))"`).
- `DATABASE_URL`: `.env.example` sets `sqlite:///./crisisbridge.db`. When copied to `.env`, Pydantic `BaseSettings` loads `.env` (`backend/app/config.py:55`), overriding the code default with this relative path — which depends on the working directory the app is started from (when started from the repository root, it resolves to `crisisbridge.db` in the root). When no `.env` or environment setting overrides it, the code default in `backend/app/config.py` (`_DEFAULT_DB_URL`) is `backend/crisisbridge.db`. For testing, set `DATABASE_URL` to an **absolute** path of a disposable copy outside the repo (note: `config.py:16` ignores OS environment `DATABASE_URL` values containing `"sqlite:///."`).
- `GEMINI_API_KEY` / `OPENAI_API_KEY`: *(Optional)* Add your key for live LLM simplification, comprehension simulation, situation briefs, intake extraction, or audio transcription (`/assistance/transcribe`). Leave empty to use deterministic fallbacks (audio transcription requires `GEMINI_API_KEY`).

### 3. Install Backend Dependencies
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 4. Run Safe Database Migrations
CrisisBridge AI uses non-destructive, additive migrations (`backend/app/migrations.py`) to add new tables (`comprehension_tests`, `intake_reports`, `triage_cases`, `authority_notifications`) and columns (including `assistance_requests` AI metadata columns) without dropping tables or clearing records:
```powershell
.\.venv\Scripts\python.exe -c "from backend.app.migrations import run_safe_migrations; run_safe_migrations()"
```

### 5. Install Frontend Dependencies
```powershell
cd frontend
npm install
cd ..
```

---

## 🖥️ Running the Application

### Option A: Monorepo Orchestration Scripts (Root)
From the **repository root** (`package.json`):
```powershell
# Start Backend from repo root (runs python backend/run.py at http://127.0.0.1:8000)
npm run start:backend

# Start Frontend in a separate terminal (runs cd frontend && npm run dev at http://localhost:5173)
npm run start:frontend
```

### Option B: Manual Startup (Windows PowerShell)

**Terminal 1 — Backend (run from the repository root):**
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```
*(Or `.\.venv\Scripts\python.exe backend/run.py` from the repository root)*
- API Server: `http://127.0.0.1:8000`
- Interactive OpenAPI Docs: `http://127.0.0.1:8000/docs`
- ReDoc Docs: `http://127.0.0.1:8000/redoc`

**Terminal 2 — Frontend:**
```powershell
cd frontend
npm run dev
```
- Frontend Web Portal: `http://localhost:5173` *(Note: browser microphone access on non-localhost network hosts normally requires HTTPS.)*

---

## 🧪 Verification, Test Suite & Frontend Checks

> [!WARNING]
> **Database, Server & AI Key Behaviour of Tests:**
> - **Import-time database side effects:** Almost all `backend/tests/*.py` files import `backend.app.main` (which runs `Base.metadata.create_all(bind=engine)` and `run_safe_migrations()` on the configured `DATABASE_URL` at import time), even if the test overrides `get_db` with `sqlite:///:memory:`. Only `backend/test_backend.py` (and `backend/tests/test_backend.py`), `test_location_targeting.py`, `test_warning_response_flow.py`, and `test_life_safety_adversarial.py` avoid importing `backend.app.main` (though `test_backend.py` still imports `backend.app.database`). **Always set `DATABASE_URL` to an absolute path of a disposable copy outside the repo before running tests.**
> - **Shared override conflicts:** `test_change_location_workflow.py`, `test_citizen_location_picker_flow.py`, `test_complete_warning_workflow.py`, and `test_resource_capacity_flow.py` set `app.dependency_overrides[get_db]` at import time, which conflicts with other tests when run in one `pytest` session.
> - **Tests using `SessionLocal()` / local `DATABASE_URL`:** `test_assistance_api_endpoints.py`, `test_assistance_triage_flow.py`, `test_live_e2e.py`, `test_multilingual_warning_flow.py`, `test_rag_pipeline_flow.py`, `test_session_isolation.py`, `test_understanding_column.py::test_12_*`, and `test_warning_cleanup_verification.py` read/write the database pointed to by `DATABASE_URL`.
> - **Tests that hardcode `crisisbridge.db` and call a running server:** `backend/tests/test_citizen_render_verification.py` and `backend/tests/verify_post_purge.py` connect directly with `sqlite3` to `crisisbridge.db` and make HTTP requests to `http://127.0.0.1:8000` (and `http://localhost:5173`). Do not run them against real data.
> - **External AI & Internet calls:** Only `test_comprehension_simulator.py`, `test_multimodal_triage.py`, `test_situation_brief.py`, and `test_voice_transcribe.py` explicitly monkeypatch `GEMINI_API_KEY`; having `GEMINI_API_KEY` or `OPENAI_API_KEY` set in `.env` may cause real external AI calls in other integration tests. `backend/tests/test_citizen_location_picker_flow.py` (`test_01`–`test_03`) calls live OpenStreetMap Nominatim endpoints.

### Running Backend Verification Tests (Against a Disposable Copy)
```powershell
$env:DATABASE_URL="sqlite:///C:/path/to/disposable_copy.db"
.\.venv\Scripts\python.exe backend/test_backend.py
.\.venv\Scripts\pytest.exe backend/tests/test_voice_transcribe.py backend/tests/test_comprehension_simulator.py backend/tests/test_multimodal_triage.py backend/tests/test_situation_brief.py backend/tests/test_life_safety_adversarial.py -v
```

### Building & Linting Frontend
```powershell
cd frontend
npm run build
npm run lint
```

---

## 🔒 Security, Privacy & Data Architecture Notice

> [!IMPORTANT]
> **Database Records and User Data are Never Committed to Git:**
> Cloning this repository provides the complete, working source code and assets. It does **not** transfer existing live user accounts, passwords, password hashes, historical disaster warnings, citizen feedback records, or incident reports.
>
> All database files (`*.db`, `*.sqlite`, `*.sqlite3`) and environment files containing real credentials (`.env`) are strictly excluded via `.gitignore`.
>
> When deployed in a new environment, running `backend/run.py` or `run_safe_migrations()` will initialize a clean, secure database schema ready for your operational use.

---

## 🤝 Features & Access Control by Role

### Citizen Features (`/citizen`, `/reports`, `/verification`, `/resources`)
- **Active Warning Cards & Multilingual Simplification (`ActiveWarningCard.jsx`):** View localized active warnings for your registered area in English or Hindi, confirm understanding, mark safe, flag confusion, or indicate you are outside the area.
- **Warning Read-Aloud (`AudioReadAloud.jsx`, `audioCoordinator.js`):** Every active warning card includes a **Listen** button with **Pause**, **Resume**, and **Stop** controls using the browser's `speechSynthesis` API. Reads the approved title, severity, affected area, and safety instructions in ordered sentence chunks in the displayed language (English or Hindi), stops automatically on language switch, page leave, logout, or when mic recording starts, and prefers local device voices (prompting before using an online browser voice). *Live speaker playback across devices/voices is pending real-device testing.*
- **Quick Help & Voice Input (`CitizenDashboard.jsx`, `QuickIntakeForm.jsx`, `VoiceRecorderControl.jsx`):** Always-available **I need help**, **Report something**, and **Speak / Voice Help** buttons (work with or without an active warning). Voice input is designed for Hindi, English, and Hinglish (`MediaRecorder` -> `POST /api/v1/assistance/transcribe` via `GEMINI_MODEL`, citizen-only, max 10 MB / 90s / 10 req/min); citizens review/edit the appended transcript before submitting (reviewed text is saved on submission), queue offline in `localStorage`, and track 4-step status (`Received`, `Triaged`, `Assigned`, `Resolved`). *Live microphone and audio testing is pending.*
- **AI-Assisted Warning Help Request (`AssistanceModal.jsx`):** On an active warning's **I Need Help / Rescue** flow, citizens can type or use voice input (`VoiceRecorderControl.jsx`, designed for Hindi, English, and Hinglish; *live testing pending*), click **Review Extracted Information** (`POST /api/v1/assistance/understand`) to preview structured fields, optionally **Apply to Emergency Form**, and confirm before submitting (`POST /api/v1/assistance`, which saves `voice_transcript` / `original_description` when submitted).
- **Citizen FAQ (`CitizenFAQSection.jsx`):** Collapsible FAQ section on the Citizen Dashboard below active warnings.
- **Detailed Incident Reporting (`/reports`), Rumor Verification (`/verification`), & Resources (`/resources`):** Submit structured incident reports (`CitizenIncidentReports.jsx`), submit rumor verification reports, and view nearby emergency resources.

### Authority & Administrator Features (`/authority`, `/authority/warnings/create`, `/triage`, `/assistance/:requestId`, `/zones/:id`, `/post-disaster-reports`, `/admin`)
- **Warning Creator & Comprehension Simulator (`WarningCreator.jsx`, `ComprehensionSimulator.jsx`, `POST /api/v1/ai/comprehension-test`):** Author CAP warnings, preview targeted population (`WarningCreator.jsx` table), and run a 5-persona comprehension check (**Elderly Resident**, **Low-Literacy Reader**, **Non-Hindi Speaker**, **Visually Impaired / Screen Reader**, **First-Time Visitor**) for a `0–100` score, risk flags, and grounded rewrite suggestions. Authorities explicitly **Accept**, **Edit**, or **Ignore** suggestions; `test_id` / `test_id_after` link server-side scores on approval.
- **Human Approval Modal (`HumanApprovalModal.jsx`):** Warm-palette review modal showing official warning details, retrieved SOP guidance, simplified English/Hindi messages, targeted population breakdown, and before/after comprehension scores before broadcast.
- **Operational Situation Brief & Drill Mode (`SituationBriefCard.jsx`, `GET /api/v1/ai/situation-brief`):** Summarizes deterministic metrics from `analytics_service` and `triage_cases` with number-grounding validation and deterministic template fallback. Drill reports (`is_drill=true`) are excluded by default unless **Drill Mode** is toggled (`"DRILL DATA SHOWN"` banner).
- **Authority Triage Console & Case Drawer (`TriagePage.jsx`, `TriageConsole.jsx`, `CaseDrawer.jsx`, `/triage`):** Urgency-sorted intake queue, persistent red life-safety banner, `"Needs human review"` lane for low-confidence extractions, clustered Leaflet map, and 3-column `CaseDrawer` (Raw Input | AI Fields | Editable Final Decision).
- **Assistance Triage Table & AI Detail View (`AssistanceTriageTable.jsx`, `AssistanceRequestDetail.jsx`):** Displays `AI` badge on citizen-confirmed AI-assisted requests and a **Generative AI Situation Assessment & Traceability Card** (summary, original description, voice transcript) alongside Acknowledge / Dispatch / Resolve actions.
- **Response Zones, Incident Management, Post-Disaster Reports & Admin (`/zones/:id`, `/reports`, `/post-disaster-reports`, `/admin`):** Zone health metrics, WTA scores, gap alerts, incident workflow, audit logs (`audit_logs`), user role management, and system configuration.

### Shared Platform Features
- **Authentication & RBAC (`/login`, `/register`):** JWT auth with `citizen`, `authority`, and `administrator` roles.
- **Real-Time WebSockets (`/ws`):** Supports role-filtered broadcasts (`target_role`/`target_roles` in `websocket_manager.py`, used for authority triage alerts) as well as general broadcasts for warnings and assistance updates.
- **Dark / Light Theme Toggle (`TopHeader.jsx`, `theme.css`):** Supports `prefers-color-scheme` and manual toggle persisted in `localStorage`.
- **Location Picker & Map (`LocationPicker.jsx`, `DisasterMap.jsx`):** Interactive Leaflet map + OpenStreetMap Nominatim geocoding.

---

## 👥 Contributors
- **Core Platform & Portal Workflows (Shared Team Work — CrisisBridge AI Team):** Warnings, CAP v1.2, RAG/SOPs, Response Zones, analytics/WTA, verification, resources, incidents, notifications, initial read-aloud (`AudioReadAloud.jsx`), and RBAC.
- **Kriti (`KritiS005`):** Pre-send comprehension simulator (`b28ef46`), quick intake & triage console (`CaseDrawer`, `triage_service`, `seed_demo.py`, `b28ef46`), AI situation brief & drill mode (`b28ef46`), evaluation harness (`b28ef46`), voice input improvements & standalone dashboard integration (`VoiceRecorderControl.jsx`, `Speak / Voice Help` in `CitizenDashboard.jsx`/`QuickIntakeForm.jsx`, `/assistance/transcribe` RBAC/rate-limit/`GEMINI_MODEL` updates, `c14cab1`), warning read-aloud upgrades (`AudioReadAloud.jsx` Listen/Pause/Resume/Stop, chunking, local-voice preference, `audioCoordinator.js`, `c14cab1`), theme/UI updates, and documentation.
- **Pragya Anand (`pragyaanand196`):** AI-powered emergency situation understanding & initial voice recording/transcription pipeline (`5207d68`: `AssistanceModal.jsx`, `assistance_ai_service.py`, `POST /api/v1/assistance/transcribe`, `AssistanceRequestDetail.jsx`, `AssistanceTriageTable.jsx`), `CitizenFAQSection` (`2a6eb2b`, `e78b96d`), `HumanApprovalModal` warm-palette styling (`2e77972`), and Targeted Population table & Incident modal layout (`89e9ed5`).
- *(No `LICENSE` file is included in this repository; `package.json` marks the workspace `"license": "UNLICENSED"`.)*


---

## 🧠 Decision-Support & Quick Intake Modules (Added)

### 1. Pre-Send Comprehension Simulator (`/api/v1/ai/comprehension-test`)
- Evaluates draft warning instructions across 5 citizen personas (**Elderly Resident**, **Low-Literacy Reader**, **Non-Hindi Speaker**, **Visually Impaired / Screen Reader**, **First-Time Visitor**) before broadcast.
- Returns a `0–100` readability score, persona risk reasons, missing-element chips, and a grounded plain-language rewrite.
- Authorities explicitly **Accept**, **Edit**, or **Ignore** suggestions (nothing auto-applies). Scores and ignored risks are stored server-side via `test_id` / `test_id_after` in `comprehension_tests` and linked on `approve-ai`.

### 2. Quick Intake and Triage (text) (`/triage`)
- **Citizen Quick Intake (text)** (`POST /api/v1/reports/intake`, `GET /api/v1/reports/mine`, `GET /api/v1/reports/intake/{id}`): Text-based quick help/reporting with configurable emergency notice (`VITE_EMERGENCY_NUMBER`, default `112`), `localStorage` offline queue with idempotent `client_request_id`, and live 4-step status tracker (`Received`, `Triaged`, `Assigned`, `Resolved`).
- **Authority Triage Console** (`GET /api/v1/triage/cases`, `PATCH /api/v1/triage/cases/{id}`): Urgency-sorted queue, persistent red life-safety banner, `"Needs human review"` lane for low-confidence extractions, clustered Leaflet map, and a 3-column `CaseDrawer` (Raw Input | AI Fields | Editable Final Decision).

### 3. Operational Situation Brief & Drill Mode (`GET /api/v1/ai/situation-brief`)
- Narrates deterministic metrics computed by `analytics_service` and `triage_cases`. Every number in the LLM narrative is validated against the computed metrics; ungrounded numbers trigger deterministic template fallback.
- **Drill Mode**: Synthetic drill reports (`is_drill=true`) are excluded from real analytics and the default triage queue unless `include_drill=true` is toggled (displaying a persistent `"DRILL DATA SHOWN"` banner).

### 4. New Environment Variables
- `GEMINI_MODEL` (default `gemini-2.5-flash`) & `GEMINI_MULTIMODAL_MODEL` *(reserved, not implemented)*
- `AI_REQUEST_TIMEOUT_SECONDS` (default `20.0`)
- `COMPREHENSION_RATE_LIMIT_PER_MINUTE` (default `10`)
- `INTAKE_CONFIDENCE_THRESHOLD` (default `0.65`)
- `INTAKE_RATE_LIMIT_USER_PER_MINUTE` (default `15`) & `INTAKE_RATE_LIMIT_IP_PER_MINUTE` (default `30`)
- `INTAKE_MAX_BODY_BYTES` (default `32768`) & `INTAKE_DUPLICATE_SIMILARITY_THRESHOLD` (default `0.78`)
- `EMBEDDING_INIT_TIMEOUT_SECONDS` (default `5.0`), `EMBEDDING_FORCE_DETERMINISTIC` (default `false`)
- `TRUSTED_PROXY` (default `false` — `X-Forwarded-For` ignored unless enabled)
- `VITE_EMERGENCY_NUMBER` (frontend, default `112`), `VITE_API_BASE_URL` (optional frontend override; defaults to `http://127.0.0.1:8000/api/v1`)

### 5. Dev Seeding & Evaluation Harness
- **Seed Patna Demo Data (dev-only):**
  ```bash
  python backend/scripts/seed_demo.py --i-know-this-is-dev
  ```
- **Run Evaluation Harness (40 warnings + 60 EN/HI/Hinglish reports):**
  ```bash
  python backend/eval/run_eval.py
  ```
  Writes `backend/eval/EVAL_REPORT.md` with a clear split between the **development set** (synthetic, AI-authored) and the **held-out set** (`backend/eval/heldout_reports.json`, user-provided).
  Latest **development set, deterministic fallback, not a real-world estimate** results (before $\to$ after Step 6.5 heuristic fixes):
  - **Life-Safety Recall / Precision (dev set, deterministic fallback, not a real-world estimate):** `100.0%` / `100.0%` (note: tuned on the development set; held-out set not yet provided)
  - **Need Type Accuracy (dev set, deterministic fallback, not a real-world estimate):** `68.3%` $\to$ `81.7%`
  - **Urgency Accuracy (dev set, deterministic fallback, not a real-world estimate):** `75.0%` $\to$ `88.3%`
  - **Comprehension Flag Agreement (dev set, deterministic fallback, not a real-world estimate):** `88.1%` (`missing_place` `67.5%`) $\to$ `93.8%` (`missing_place` `90.0%`)
  - **Live Model Latency:** `not measured` (no `GEMINI_API_KEY` set)

---

## 🛡️ Responsible AI, Privacy & External Services
- **Human Review & Approval Scope:** Warning simplifications (`approve-ai`), comprehension suggestions (`Accept` / `Edit` / `Ignore`), assistance form extraction (`ai_reviewed`), and triage final decisions (`CaseDrawer`) require explicit user action before finalization. By contrast, the AI Situation Brief (`SituationBriefCard.jsx`) and initial Quick Intake AI fields (`need_type`, `urgency`, `summary`) are displayed to authorities immediately (labeled `"AI-generated, review required"`).
- **Grounding Checks:** `comprehension_service.py` and `ai_service.py` validate outputs via `grounding_validator.py` against the original warning, `Resource` records, and SOPs; `brief_service.py` validates numbers against computed metrics. `assistance_ai_service.py` (`/understand`) relies on LLM prompt instructions and deterministic regex fallback rather than `grounding_validator.py`.
- **Deterministic Life-Safety Escalation:** Life-safety keywords (EN/HI/Hinglish, with clause-level negation & help-seeking rules) run *before* and independently of LLMs in `triage_service.py`, persisting and broadcasting immediately even if the LLM or embedder fails. *Limitation: the keyword scanner is a safety net, not a replacement for human monitoring.*
- **PII Redaction & Prompt-Injection Defense:**
  - **Redacts PII before external LLM calls:** `comprehension_service.py`, `triage_service.py` (including `sanitized_text` passed to `embedding_service.py`), and `brief_service.py` mask phone numbers/emails (`[REDACTED_PHONE]`, `[REDACTED_EMAIL]`) and strip prompt-injection directives.
  - **Does NOT redact PII before external calls:** `assistance_ai_service.py` (`/understand` and `/transcribe`), `ai_service.py` (warning simplification), and direct calls to `embedding_service.py` with unsanitized text do not run PII redaction.
- **External Service Data & Fallbacks:**
  - When `GEMINI_API_KEY` (or `OPENAI_API_KEY` where supported) is unset, text AI features degrade to deterministic fallbacks; **voice transcription (`/api/v1/assistance/transcribe`, designed for Hindi, English, and Hinglish; live testing pending) requires `GEMINI_API_KEY`** and sends recorded audio bytes in memory to the Gemini API. The transcription endpoint does not write raw audio files to disk or log transcripts, though reviewed transcripts are saved in the database when the citizen submits a request (`assistance_requests.voice_transcript` or `intake_reports.raw_text`).
  - Browser `speechSynthesis` prefers local device voices (`localService === true`). Non-local browser voices (`localService === false`) use the browser vendor's online TTS service and require explicit citizen confirmation in the UI.
  - Location search in `LocationPicker.jsx` queries OpenStreetMap Nominatim.
- **Audit Logging:** Selected actions and AI calls are recorded in the `audit_logs` table. Note that `/api/v1/assistance/understand` and `/api/v1/assistance/transcribe` do **not** create audit entries.
- **Known Limitations:** Not production-ready or deployed; development datasets are synthetic and AI-authored; live microphone and speaker hardware testing is pending; rate limiters are in-memory per worker process (use Redis for multi-worker deployments).

---

## 🔭 Future Work
- **Photo & multipart intake on `/reports/intake`:** Add image upload with file-signature (magic-byte) validation, EXIF location stripping, and authenticated media serving.
- **Multi-worker rate limiting:** Move per-user and per-IP rate limiters from in-memory to Redis.
- **Real SMS/WhatsApp delivery:** Replace simulated external broadcast channels with live gateway integrations.
- **Larger human-labeled evaluation set:** Expand and evaluate against real-world/held-out disaster reports (`backend/eval/heldout_reports.json`).
