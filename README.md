# CrisisBridge AI — AI-Powered Disaster Communication and Response Verification Platform

[![Python](https://img.shields.io/badge/Python-3.12-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF.svg)](https://vitejs.dev/)
[![CAP v1.2](https://img.shields.io/badge/Standard-CAP%20v1.2-critical.svg)](https://docs.oasis-open.org/emergency/cap/v1.2/CAP-v1.2.html)
[![License](https://img.shields.io/badge/License-Proprietary-red.svg)](LICENSE)

CrisisBridge AI is a closed-loop **Warning-to-Action disaster communication and response verification platform**. Rather than functioning merely as a one-way alert broadcast system, it bridges the critical operational gap between official disaster warnings and confirmed citizen safety actions through localized **Response Zones**, controlled **AI language simplification & translation**, a strict **Human Authority Approval Layer**, real-time **citizen feedback tracking**, **deterministic operational analytics** (Communication Gaps, Understanding Gaps, Assistance Surges, Warning-to-Action Scores), **information verification & debunking**, and **immutable post-disaster audit reporting**.

---

## 🌟 Key Innovations & Workflows

1. **Closed-Loop Warning-to-Action Cycle**:
   - Continuous operational bridge connecting warning authoring $\to$ citizen delivery $\to$ language comprehension $\to$ emergency assistance triage $\to$ authority dispatch and resolution.
2. **Geographical Response Zones**:
   - Subdivides affected target disaster regions into localized polygon Response Zones with population estimates, delivery tracking, and live operational statuses.
3. **Controlled AI with Human Authority Approval Layer**:
   - Translates and simplifies technical emergency bulletins into accessible 6th-grade English and Hindi without hallucinating emergency shelters, helplines, or instructions.
   - Built with strict guardrails: authorities must review, edit, approve, or reject AI-generated simplifications prior to citizen broadcast.
4. **Deterministic Operational Analytics & WTA Score**:
   - Transparent, audit-proof mathematical calculations computing:
     - Delivery Rate, Acknowledgement Rate, Understanding Rate, Assistance Request Rate, No-Response Rate, Failure Rate.
     - **Warning-to-Action (WTA) Score** (0–100 operational communication effectiveness index).
     - Automated Situation Classifications: *Stable, Attention Required, Critical, Understanding Gap, Communication Gap, Assistance Surge, Insufficient Data, Location Mismatch, Conflicting Information, Warning Updated, Warning Cancelled, Notification Delivery Failure*.
5. **Information Verification & Rumor Clarification**:
   - Citizens and field observers submit conflicting rumors and misinformation reports. Authorities review claims, verify facts against official data, and publish official clarifications.
6. **Immutable Audit Trail & Post-Disaster Reports**:
   - 100% data-backed lifecycle analysis with chronological event timelines, audit logs, and bottleneck detection.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 8, React Router v7, Vanilla CSS Design System, Leaflet & React-Leaflet, Lucide React |
| **Backend API** | Python 3.12, FastAPI, Uvicorn, Pydantic v2, WebSockets |
| **Database & Spatial** | SQLAlchemy 2.0 (PostgreSQL / PostGIS compatible, SQLite fallback), Shapely GeoJSON spatial analysis |
| **Authentication & RBAC** | JWT (JSON Web Tokens via python-jose), Passlib (bcrypt), Role-Based Access Control (`citizen`, `authority`, `administrator`) |
| **AI & Guardrails** | OpenAI GPT & Google Gemini API integrations with automated fallback to deterministic template engine and HuggingFace Sentence-Transformers |
| **Standards** | Common Alerting Protocol (OASIS CAP v1.2) compliant alert serialization |

---

## 📁 Project Structure

```text
CrisisBridge AI/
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
│   │   │   ├── incident_report.py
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
│   │   │   ├── analytics.py
│   │   │   ├── assistance.py
│   │   │   ├── auth.py
│   │   │   ├── citizen.py
│   │   │   ├── incidents.py
│   │   │   ├── notifications.py
│   │   │   ├── reports.py
│   │   │   ├── resources.py
│   │   │   ├── verification.py
│   │   │   ├── warnings.py
│   │   │   ├── ws.py
│   │   │   └── zones.py
│   │   ├── schemas/                 # Pydantic request/response schemas
│   │   ├── services/                # Core business logic services
│   │   │   ├── ai_service.py        # Simplification, translation & guardrails
│   │   │   ├── analytics_service.py # Deterministic metrics & WTA calculations
│   │   │   ├── auth_service.py      # Token creation & password verification
│   │   │   ├── cap_service.py       # OASIS CAP v1.2 serialization
│   │   │   ├── geo_service.py       # Spatial polygon & location matching
│   │   │   ├── notification_service.py
│   │   │   ├── rag_service.py       # Retrieval-augmented grounding
│   │   │   └── websocket_manager.py # Live updates & alerts
│   │   ├── config.py                # Pydantic application settings
│   │   ├── database.py              # SQLAlchemy engine & session maker
│   │   ├── main.py                  # FastAPI application entrypoint
│   │   └── migrations.py            # Non-destructive additive database migrations
│   ├── tests/                       # Automated test suites
│   │   ├── __init__.py
│   │   ├── test_backend.py          # Comprehensive 8-stage verification test suite
│   │   ├── test_assistance_api_endpoints.py
│   │   ├── test_assistance_triage_flow.py
│   │   ├── test_change_location_workflow.py
│   │   ├── test_citizen_location_picker_flow.py
│   │   ├── test_complete_warning_workflow.py
│   │   ├── test_live_e2e.py
│   │   ├── test_location_targeting.py
│   │   ├── test_multilingual_warning_flow.py
│   │   ├── test_rag_pipeline_flow.py
│   │   ├── test_resource_capacity_flow.py
│   │   ├── test_session_isolation.py
│   │   ├── test_understanding_column.py
│   │   ├── test_warning_cleanup_verification.py
│   │   ├── test_warning_response_flow.py
│   │   └── verify_post_purge.py
│   ├── scripts/                     # Operational & administrative maintenance scripts
│   │   ├── __init__.py
│   │   ├── cleanup_operational_warnings.py
│   │   ├── execute_permanent_purge.py
│   │   └── safe_clear_warnings.py
│   ├── requirements.txt             # Backend Python dependencies
│   ├── run.py                       # Backend development server runner
│   ├── test_backend.py              # Backward-compatible test runner proxy
│   ├── cleanup_operational_warnings.py # Backward-compatible maintenance proxy
│   └── safe_clear_warnings.py       # Backward-compatible maintenance proxy
├── frontend/
│   ├── public/                      # Static assets, disaster imagery, icons
│   │   ├── disaster-rescue-bg.png
│   │   ├── flood-rescue-convoy.png
│   │   ├── flood-rescue-convoy.jpg
│   │   ├── hero-disaster.jpg
│   │   ├── community-safety.jpg
│   │   ├── favicon.svg
│   │   └── icons.svg
│   ├── src/
│   │   ├── assets/                  # Frontend image assets & illustrations
│   │   ├── components/
│   │   │   ├── authority/           # Authority consoles (Triage table, Approval modal, etc.)
│   │   │   ├── citizen/             # Citizen portals (Active warning cards, Audio reader, etc.)
│   │   │   ├── common/              # Shared UI components (Navbar, Sidebar, Modals, Badges)
│   │   │   ├── incident/            # Incident reporting and tracking components
│   │   │   └── map/                 # Leaflet disaster maps and response zone overlays
│   │   ├── context/                 # React Contexts (Auth, WebSocket, Notification, Sidebar)
│   │   ├── pages/                   # Application route views (Dashboards, Details, Portals)
│   │   ├── services/                # API client wrappers (api.js, citizenIncidentService.js)
│   │   ├── styles/                  # CSS design system (components.css, pages.css, theme.css, index.css)
│   │   ├── App.jsx                  # Main router and view coordinator
│   │   ├── index.css                # Style import bundle
│   │   └── main.jsx                 # React root mount
│   ├── package.json                 # Frontend dependencies and build scripts
│   ├── README.md                    # Frontend-specific documentation
│   └── vite.config.js               # Vite bundler configuration
├── .env.example                     # Environment template with placeholders
├── .gitignore                       # Git exclusion rules (protects data, node_modules, keys)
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

## 🚀 Setup & Installation Guide

### 1. Clone the Repository
```bash
git clone https://github.com/pragyaanand196/CrisisBridgeAI.git
cd CrisisBridgeAI
```

### 2. Configure Backend Environment
Create your local environment file by copying the template:
```bash
# On Linux/macOS
cp .env.example .env

# On Windows PowerShell
Copy-Item .env.example .env
```

Open `.env` and configure your settings:
- `JWT_SECRET_KEY`: Set a secure random string (e.g. run `openssl rand -hex 32` or `python -c "import secrets; print(secrets.token_hex(32))"`).
- `DATABASE_URL`: Defaults to `sqlite:///./backend/crisisbridge.db`. For production PostgreSQL, set `postgresql://<user>:<password>@<host>:5432/<dbname>`.
- `OPENAI_API_KEY` / `GEMINI_API_KEY`: *(Optional)* Add your API key for live LLM simplification, or leave empty to use the built-in deterministic fallback engine.

### 3. Install Backend Dependencies
It is recommended to use a Python virtual environment:
```bash
# Create and activate virtual environment
python -m venv .venv

# On Windows PowerShell
.venv\Scripts\Activate.ps1

# On Linux/macOS
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### 4. Run Safe Database Migrations
CrisisBridge AI uses non-destructive, additive migrations to configure and upgrade database schemas without wiping existing data:
```bash
python -c "from backend.app.migrations import run_safe_migrations; run_safe_migrations()"
```

### 5. Install Frontend Dependencies
```bash
cd frontend
npm install
cd ..
```

---

## 🖥️ Running the Application

### Option A: Monorepo Orchestration Scripts (Root)
From the project root directory:
```bash
# Start Backend (runs at http://127.0.0.1:8000)
npm run start:backend

# Start Frontend (in a separate terminal, runs at http://localhost:5173)
npm run start:frontend
```

### Option B: Manual Startup

**Terminal 1 — Backend:**
```bash
python backend/run.py
```
- API Server: `http://127.0.0.1:8000`
- Interactive OpenAPI Docs: `http://127.0.0.1:8000/docs`
- ReDoc Docs: `http://127.0.0.1:8000/redoc`

**Terminal 2 — Frontend:**
```bash
cd frontend
npm run dev
```
- Frontend Web Portal: `http://localhost:5173`

---

## 🧪 Verification & Test Suite

### Running Backend Verification Tests
The backend test suite runs against an **isolated in-memory SQLite database** (`sqlite:///:memory:`), ensuring your development and live database records are never modified:
```bash
python backend/test_backend.py
# or directly:
python backend/tests/test_backend.py
```
This tests:
1. User registration, password hashing (bcrypt), and RBAC JWT issuance.
2. OASIS Common Alerting Protocol (CAP v1.2) serialization.
3. Controlled AI simplification and Hindi translation fallback.
4. Warning creation and spatial Response Zone subdivision.
5. Citizen feedback capture and response tracking.
6. Deterministic analytics, situation matrix, and Understanding Gap detection.
7. Emergency assistance surge detection and triage priority.
8. Rumor verification and authority debunk logging.

### Building Frontend for Production
```bash
cd frontend
npm run build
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

## 🤝 Roles & Access Control

- **Citizen**: View active localized disaster warnings, receive plain-language and Hindi instructions, confirm understanding or flag confusion, request emergency assistance, and submit rumor clarification reports.
- **Authority**: Create technical CAP warnings, review and edit AI plain-language adaptations through the Human Approval Modal, monitor Response Zone delivery metrics, triage emergency assistance requests, and publish debunk notices.
- **Administrator**: Full platform audit logs, authority user onboarding, system configuration, and post-disaster operational review.

---

## 📄 License
This project is proprietary and maintained by the CrisisBridge AI Team.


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
- `VITE_EMERGENCY_NUMBER` (frontend, default `112`)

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

## 🛡️ Responsible AI & Safety Guardrails
- **Human-in-the-Loop Approval:** AI outputs are labeled `"AI-generated, review required"` and never published or finalized without explicit authority action.
- **Grounding & Anti-Hallucination:** Rewrites reject any phone number, shelter, or address not present in the original warning, `Resource` DB, or SOPs. Situation briefs reject any number not present in computed metrics.
- **Deterministic Life-Safety Escalation:** Life-safety keywords (EN/HI/Hinglish, with clause-level negation & help-seeking rules) run *before* and independently of LLMs, persisting and broadcasting immediately even if the LLM or embedder fails. **Limitations: the life-safety scanner is a safety net, not a replacement for a human monitoring the console.**
- **PII Redaction & Prompt-Injection Defense:** Personal phone numbers and emails are masked (`[REDACTED_PHONE]`, `[REDACTED_EMAIL]`), and prompt-injection directives are stripped before external LLM calls.
- **Immutable Audit Trail & Fallbacks:** All AI calls, scores, models, SHA-256 input hashes, and authority overrides are logged in `audit_logs`. When no API key is set or an LLM call fails/times out, every feature degrades gracefully to deterministic engines.
- **Known Limitations:** Development datasets are synthetic and AI-authored; deterministic `need_type` (`68.3%` initial / `81.7%` post-fix on dev set), Hinglish handling, and `missing_place` heuristics have limited generalization without a live LLM or held-out evaluation; rate limiters are in-memory per worker process (use Redis for multi-worker deployments).

---

## 🔭 Future Work
- **Voice and photo intake:** Needs a new multipart upload endpoint, file-signature (magic-byte) validation, EXIF location stripping, and authenticated media serving.
- **Multi-worker rate limiting:** Move per-user and per-IP rate limiters from in-memory to Redis.
- **Real SMS/WhatsApp delivery:** Replace simulated external broadcast channels with live gateway integrations.
- **Larger human-labeled evaluation set:** Expand and evaluate against real-world/held-out disaster reports (`backend/eval/heldout_reports.json`).
