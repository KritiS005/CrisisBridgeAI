# UI Changes Log

## New Files
- `frontend/src/components/authority/ComprehensionSimulator.jsx` — Pre-send comprehension simulator panel (SVG score gauge, 5 persona cards, missing-element chips, side-by-side rewrite diff, Accept/Edit/Ignore, fallback & grounding notices, 429 countdown, stale detection).
- `frontend/src/components/citizen/QuickIntakeForm.jsx` — Citizen quick help/report text intake form with configurable emergency notice (`VITE_EMERGENCY_NUMBER`, default `112`), native-script language picker (`en`/`hi`), `LocationPicker`, `localStorage` offline queue with `client_request_id`, and live 4-step status tracker (`Received`, `Triaged`, `Assigned`, `Resolved`).
- `frontend/src/components/authority/CaseDrawer.jsx` — Three-column authority triage drawer (Raw Citizen Input | AI Extracted Fields | Editable Final Decision).
- `frontend/src/components/authority/TriageConsole.jsx` — Authority triage queue with persistent red life-safety banner, "Needs human review" lane, clustered Leaflet map, filters, and search.
- `frontend/src/pages/TriagePage.jsx` — Page wrapper for `/triage`.

## New Routes
- `/triage` (`ProtectedRoute requireRole="authority"`) — Authority/Administrator Intake & Triage Console (added to `App.jsx` and `Sidebar.jsx`).

## Modified Files
- `frontend/src/services/api.js` — Added `err.status`, `testWarningComprehension`, `submitQuickIntake`, `getMyQuickReports`, `getMyQuickReportDetail`, `getTriageCases`, `updateTriageCase`.
- `frontend/src/components/authority/WarningCreator.jsx` — Integrated `ComprehensionSimulator` on Step 1.
- `frontend/src/pages/CreateWarningPage.jsx` & `frontend/src/components/authority/HumanApprovalModal.jsx` — Display before/after comprehension scores and unresolved persona risks; submit `test_id` / `test_id_after` on approval.
- `frontend/src/pages/CitizenDashboard.jsx` — Added `"I need help"` and `"Report something"` quick intake buttons alongside existing detailed `/reports` link.
- `frontend/src/styles/components.css` — Added `.cb-touch-target`, `.cb-skeleton`, and comprehension simulator styles.
- `frontend/src/components/authority/SituationBriefCard.jsx` — Authority dashboard AI Situation Brief card with Drill Mode toggle (`DRILL DATA SHOWN` banner), refresh timestamp, metrics pills, and fallback notice.
- `frontend/src/components/common/TopHeader.jsx` & `frontend/src/styles/theme.css` — Added `prefers-color-scheme` dark mode + manual theme toggle persisted in `localStorage`.
