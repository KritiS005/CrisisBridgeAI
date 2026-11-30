# CrisisBridge AI — Evaluation Report

> **Disclosure:** The development datasets (`warnings_dataset.json`, `reports_dataset.json`) are **synthetic and authored by the AI assistant**. Every deterministic metric below is labeled **development set, deterministic fallback, not a real-world estimate**.
> **Limitations:** The deterministic life-safety scanner is a safety net, not a replacement for a human monitoring the console.

- **Development Warnings Dataset**: 40 labeled warnings (EN/HI)
- **Development Reports Dataset**: 60 labeled reports (EN/HI/Hinglish)
- **Held-Out Reports Dataset (`backend/eval/heldout_reports.json`)**: NOT PROVIDED YET — add this file to measure generalization.
- **Live Model Evaluation & Latency**: not measured (no GEMINI_API_KEY set)

## 1. Development Set — Deterministic Fallback (Not a Real-World Estimate)

### Triage & Life-Safety (60 Development Reports)
- **Life-Safety Recall (development set, deterministic fallback, not a real-world estimate)**: **100.0%** (TP=22, FN=0)
- **Life-Safety Precision (development set, deterministic fallback, not a real-world estimate)**: **100.0%** (TP=22, FP=0)
- **Need Type Accuracy (development set, deterministic fallback, not a real-world estimate)**: **81.7%**
- **Urgency Accuracy (development set, deterministic fallback, not a real-world estimate)**: **88.3%**

### Comprehension Simulator (40 Development Warnings)
- **Overall Flag Agreement (development set, deterministic fallback, not a real-world estimate)**: **93.8%**
- **missing_place accuracy**: 90.0%
- **missing_time accuracy**: 100.0%
- **jargon accuracy**: 100.0%
- **unclear_action accuracy**: 85.0%

## 2. Held-Out Set (`backend/eval/heldout_reports.json`)
- **Status**: `backend/eval/heldout_reports.json` does not exist yet. No held-out numbers are reported.

## 3. Live Model Evaluation
- **Live Model Latency**: not measured (no `GEMINI_API_KEY` set).

## 4. Failures List (Development Set, Deterministic Fallback)

### Triage Failures (12)
- `R03` (en): need_type: expected=medical, got=rescue | Text: "Man fell from roof and bleeding heavily, needs ambulance"
- `R06` (en): need_type: expected=medical, got=rescue | Text: "Neighbour is unconscious and not breathing properly"
- `R10` (en): need_type: expected=medical, got=rescue | Text: "Father bleading badly from head injury, cant move"
- `R15` (hi): need_type: expected=medical, got=rescue | Text: "चाचा बेहोश हो गए हैं और बहुत खून बह रहा है"
- `R21` (en): need_type: expected=hazard_report, got=rescue; urgency: expected=medium, got=high | Text: "Road is flooded near Danapur market, no one is trapped"
- `R22` (en): need_type: expected=hazard_report, got=rescue; urgency: expected=medium, got=high | Text: "Water is deep on Main Road, nobody is drowning, just need traffic diversion"
- `R23` (en): need_type: expected=hazard_report, got=medical; urgency: expected=low, got=high | Text: "Small fire in garbage bin is out now, no injuries or bleeding"
- `R24` (en): need_type: expected=hazard_report, got=other | Text: "Boundary wall did not collapse, only cracked, we need inspection"
- `R25` (hi): need_type: expected=hazard_report, got=rescue; urgency: expected=medium, got=high | Text: "कोई फंसा नहीं है, बस गली में पानी भरा है"
- `R45` (en): urgency: expected=low, got=medium | Text: "Power outage in Sector 5 since 4 hours"
- `R47` (en): need_type: expected=other, got=hazard_report; urgency: expected=low, got=medium | Text: "When will school reopen after flood alert?"
- `R56` (en): need_type: expected=evacuation, got=food_water; urgency: expected=high, got=medium | Text: "Danapur mein paani बहुत बढ़ गया hai, 5 log madad ke liye wait kar rahe hain"

### Comprehension Failures (8)
- `W08` (en): unclear_action: expected=True, got=False | Text: "Critical infrastructure damage is expected across the coastal belt."
- `W12` (en): missing_place: expected=False, got=True; unclear_action: expected=True, got=False | Text: "Heavy rainfall will precipitate flash floods in low-lying proximity zo"
- `W20` (en): missing_place: expected=False, got=True; unclear_action: expected=True, got=False | Text: "Catastrophic storm surge is imminent along contiguous coastal wards."
- `W24` (en): unclear_action: expected=False, got=True | Text: "Drop, cover, and hold on if shaking starts again."
- `W33` (hi): missing_place: expected=False, got=True | Text: "पटना जिले में भारी बारिश की संभावना है।"
- `W34` (hi): missing_place: expected=False, got=True | Text: "कंकरबाग इलाके में आज पीने का पानी उबालें और बाहर न निकलें।"
- `W38` (en): unclear_action: expected=True, got=False | Text: "Submergence of low roads is probable during the next 6 hours."
- `W40` (en): unclear_action: expected=True, got=False | Text: "Advisory issued for residents."