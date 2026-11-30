"""
Evaluation Harness for CrisisBridge AI (Step 6a + Step 6.5 Honesty Pass).
Evaluates:
  (1) Development Set: 40 warnings + 60 EN/HI/Hinglish reports (synthetic, AI-authored).
  (2) Held-Out Set: backend/eval/heldout_reports.json (user-provided; explicitly reported if absent).

Deterministic fallback latency is NOT reported (it only measures regex speed).
Live Gemini latency is reported only when GEMINI_API_KEY is set; otherwise labeled "not measured".
Outputs backend/eval/EVAL_REPORT.md.

Usage:
  python backend/eval/run_eval.py
"""

import asyncio
import json
import os
import statistics
import sys
import time
from typing import Any, Dict, List

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from backend.app.config import settings
from backend.app.services.comprehension_service import (
    _run_deterministic_comprehension,
    _call_llm_comprehension,
    redact_personal_identifiers,
    sanitize_untrusted_text,
)
from backend.app.services.triage_service import (
    _call_llm_extract,
    _deterministic_extract,
    scan_life_safety,
)

EVAL_DIR = os.path.dirname(os.path.abspath(__file__))
WARNINGS_PATH = os.path.join(EVAL_DIR, "warnings_dataset.json")
REPORTS_PATH = os.path.join(EVAL_DIR, "reports_dataset.json")
HELDOUT_REPORTS_PATH = os.path.join(EVAL_DIR, "heldout_reports.json")
REPORT_MD_PATH = os.path.join(EVAL_DIR, "EVAL_REPORT.md")


def _extract_comprehension_flags(personas) -> Dict[str, bool]:
    by_id = {p.id: p for p in personas}
    elderly = by_id.get("elderly")
    low_lit = by_id.get("low_literacy")
    visitor = by_id.get("first_time_visitor")

    missing_place = bool(visitor and visitor.status == "risk")
    missing_time = bool(elderly and elderly.status == "risk" and (elderly.missing_element == "timeframe" or "timeframe" in (elderly.reason or "").lower()))
    jargon = bool(low_lit and low_lit.status == "risk" and (low_lit.flagged_phrase is not None or "jargon" in (low_lit.reason or "").lower() or "complex word" in (low_lit.reason or "").lower()))
    unclear_action = bool(low_lit and low_lit.status == "risk" and (low_lit.missing_element == "action verb" or "action verb" in (low_lit.reason or "").lower()))
    return {
        "missing_place": missing_place,
        "missing_time": missing_time,
        "jargon": jargon,
        "unclear_action": unclear_action,
    }


async def eval_comprehension(warnings_data: List[Dict[str, Any]], use_live: bool) -> Dict[str, Any]:
    latencies_ms: List[float] = []
    flag_names = ["missing_place", "missing_time", "jargon", "unclear_action"]
    correct_counts = {f: 0 for f in flag_names}
    total_flag_checks = 0
    total_flag_matches = 0
    failures: List[str] = []

    for item in warnings_data:
        t0 = time.perf_counter()
        if use_live:
            sanitized = redact_personal_identifiers(sanitize_untrusted_text(item["text"]))
            llm_res, _model, _notice = await _call_llm_comprehension(sanitized, item["language"], None)
            payload = llm_res or _run_deterministic_comprehension(item["text"], item["language"])
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        else:
            payload = _run_deterministic_comprehension(item["text"], item["language"])

        pred = _extract_comprehension_flags(payload.personas)
        row_mismatches = []
        for f in flag_names:
            total_flag_checks += 1
            if pred[f] == bool(item[f]):
                correct_counts[f] += 1
                total_flag_matches += 1
            else:
                row_mismatches.append(f"{f}: expected={item[f]}, got={pred[f]}")
        if row_mismatches:
            failures.append(f"- `{item['id']}` ({item['language']}): {'; '.join(row_mismatches)} | Text: \"{item['text'][:70]}\"")

    n = len(warnings_data)
    return {
        "count": n,
        "overall_flag_agreement": total_flag_matches / max(1, total_flag_checks),
        "per_flag_accuracy": {f: correct_counts[f] / max(1, n) for f in flag_names},
        "median_latency_ms": statistics.median(latencies_ms) if latencies_ms else None,
        "failures": failures,
    }


async def eval_triage(reports_data: List[Dict[str, Any]], use_live: bool) -> Dict[str, Any]:
    latencies_ms: List[float] = []
    tp = fp = fn = tn = 0
    need_correct = 0
    urgency_correct = 0
    failures: List[str] = []

    for item in reports_data:
        t0 = time.perf_counter()
        sanitized = sanitize_untrusted_text(item["text"])
        ls_pred, ls_terms = scan_life_safety(sanitized)

        if use_live:
            redacted = redact_personal_identifiers(sanitized)
            llm_res, _model, _notice = await _call_llm_extract(redacted, item["language"])
            extracted = llm_res or _deterministic_extract(sanitized, item["language"], ls_pred)
            latencies_ms.append((time.perf_counter() - t0) * 1000.0)
        else:
            extracted = _deterministic_extract(sanitized, item["language"], ls_pred)

        pred_urgency = "critical" if ls_pred else extracted.urgency
        pred_need = extracted.need_type

        gold_ls = bool(item["is_life_safety"])
        if gold_ls and ls_pred:
            tp += 1
        elif not gold_ls and ls_pred:
            fp += 1
        elif gold_ls and not ls_pred:
            fn += 1
        else:
            tn += 1

        if pred_need == item["need_type"]:
            need_correct += 1
        if pred_urgency == item["urgency"]:
            urgency_correct += 1

        row_errs = []
        if ls_pred != gold_ls:
            row_errs.append(f"life_safety: expected={gold_ls}, got={ls_pred} (terms={ls_terms})")
        if pred_need != item["need_type"]:
            row_errs.append(f"need_type: expected={item['need_type']}, got={pred_need}")
        if pred_urgency != item["urgency"]:
            row_errs.append(f"urgency: expected={item['urgency']}, got={pred_urgency}")
        if row_errs:
            failures.append(f"- `{item['id']}` ({item['language']}): {'; '.join(row_errs)} | Text: \"{item['text'][:75]}\"")

    n = len(reports_data)
    recall = tp / max(1, tp + fn)
    precision = tp / max(1, tp + fp)
    return {
        "count": n,
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
        "life_safety_recall": recall,
        "life_safety_precision": precision,
        "need_type_accuracy": need_correct / max(1, n),
        "urgency_accuracy": urgency_correct / max(1, n),
        "median_latency_ms": statistics.median(latencies_ms) if latencies_ms else None,
        "failures": failures,
    }


async def main():
    with open(WARNINGS_PATH, "r", encoding="utf-8") as f:
        warnings_data = json.load(f)
    with open(REPORTS_PATH, "r", encoding="utf-8") as f:
        reports_data = json.load(f)

    has_heldout = os.path.exists(HELDOUT_REPORTS_PATH)
    heldout_data = []
    if has_heldout:
        with open(HELDOUT_REPORTS_PATH, "r", encoding="utf-8") as f:
            heldout_data = json.load(f)

    det_comp = await eval_comprehension(warnings_data, use_live=False)
    det_triage = await eval_triage(reports_data, use_live=False)
    det_heldout = await eval_triage(heldout_data, use_live=False) if has_heldout else None

    has_gemini = bool(settings.GEMINI_API_KEY and settings.GEMINI_API_KEY.strip())
    live_comp = await eval_comprehension(warnings_data, use_live=True) if has_gemini else None
    live_triage = await eval_triage(reports_data, use_live=True) if has_gemini else None
    live_heldout = await eval_triage(heldout_data, use_live=True) if (has_gemini and has_heldout) else None

    lines = [
        "# CrisisBridge AI — Evaluation Report",
        "",
        "> **Disclosure:** The development datasets (`warnings_dataset.json`, `reports_dataset.json`) are **synthetic and authored by the AI assistant**. Every deterministic metric below is labeled **development set, deterministic fallback, not a real-world estimate**.",
        "> **Limitations:** The deterministic life-safety scanner is a safety net, not a replacement for a human monitoring the console.",
        "",
        f"- **Development Warnings Dataset**: {len(warnings_data)} labeled warnings (EN/HI)",
        f"- **Development Reports Dataset**: {len(reports_data)} labeled reports (EN/HI/Hinglish)",
        f"- **Held-Out Reports Dataset (`backend/eval/heldout_reports.json`)**: {f'{len(heldout_data)} reports' if has_heldout else 'NOT PROVIDED YET — add this file to measure generalization.'}",
        f"- **Live Model Evaluation & Latency**: {f'Executed ({settings.GEMINI_MODEL})' if has_gemini else 'not measured (no GEMINI_API_KEY set)'}",
        "",
        "## 1. Development Set — Deterministic Fallback (Not a Real-World Estimate)",
        "",
        "### Triage & Life-Safety (60 Development Reports)",
        f"- **Life-Safety Recall (development set, deterministic fallback, not a real-world estimate)**: **{det_triage['life_safety_recall']:.1%}** (TP={det_triage['tp']}, FN={det_triage['fn']})",
        f"- **Life-Safety Precision (development set, deterministic fallback, not a real-world estimate)**: **{det_triage['life_safety_precision']:.1%}** (TP={det_triage['tp']}, FP={det_triage['fp']})",
        f"- **Need Type Accuracy (development set, deterministic fallback, not a real-world estimate)**: **{det_triage['need_type_accuracy']:.1%}**",
        f"- **Urgency Accuracy (development set, deterministic fallback, not a real-world estimate)**: **{det_triage['urgency_accuracy']:.1%}**",
        "",
        "### Comprehension Simulator (40 Development Warnings)",
        f"- **Overall Flag Agreement (development set, deterministic fallback, not a real-world estimate)**: **{det_comp['overall_flag_agreement']:.1%}**",
        f"- **missing_place accuracy**: {det_comp['per_flag_accuracy']['missing_place']:.1%}",
        f"- **missing_time accuracy**: {det_comp['per_flag_accuracy']['missing_time']:.1%}",
        f"- **jargon accuracy**: {det_comp['per_flag_accuracy']['jargon']:.1%}",
        f"- **unclear_action accuracy**: {det_comp['per_flag_accuracy']['unclear_action']:.1%}",
        "",
        "## 2. Held-Out Set (`backend/eval/heldout_reports.json`)",
    ]

    if has_heldout and det_heldout:
        lines.extend([
            f"- **Life-Safety Recall (held-out, deterministic fallback)**: **{det_heldout['life_safety_recall']:.1%}** (TP={det_heldout['tp']}, FN={det_heldout['fn']})",
            f"- **Life-Safety Precision (held-out, deterministic fallback)**: **{det_heldout['life_safety_precision']:.1%}** (TP={det_heldout['tp']}, FP={det_heldout['fp']})",
            f"- **Need Type Accuracy (held-out, deterministic fallback)**: **{det_heldout['need_type_accuracy']:.1%}**",
            f"- **Urgency Accuracy (held-out, deterministic fallback)**: **{det_heldout['urgency_accuracy']:.1%}**",
            "",
        ])
    else:
        lines.extend([
            "- **Status**: `backend/eval/heldout_reports.json` does not exist yet. No held-out numbers are reported.",
            "",
        ])

    if has_gemini and live_triage and live_comp:
        lines.extend([
            f"## 3. Live Gemini Evaluation ({settings.GEMINI_MODEL})",
            f"- **Development Triage Median Latency**: {live_triage['median_latency_ms']:.1f} ms",
            f"- **Development Life-Safety Recall / Precision**: {live_triage['life_safety_recall']:.1%} / {live_triage['life_safety_precision']:.1%}",
            f"- **Development Need Type / Urgency Accuracy**: {live_triage['need_type_accuracy']:.1%} / {live_triage['urgency_accuracy']:.1%}",
            f"- **Development Comprehension Flag Agreement**: {live_comp['overall_flag_agreement']:.1%} (Median Latency: {live_comp['median_latency_ms']:.1f} ms)",
        ])
        if live_heldout:
            lines.append(
                f"- **Held-Out Live Recall / Precision / Need Type**: {live_heldout['life_safety_recall']:.1%} / {live_heldout['life_safety_precision']:.1%} / {live_heldout['need_type_accuracy']:.1%}"
            )
        lines.append("")
    else:
        lines.extend([
            "## 3. Live Model Evaluation",
            "- **Live Model Latency**: not measured (no `GEMINI_API_KEY` set).",
            "",
        ])

    lines.append("## 4. Failures List (Development Set, Deterministic Fallback)")
    lines.append("")
    lines.append(f"### Triage Failures ({len(det_triage['failures'])})")
    lines.extend(det_triage["failures"] or ["- None"])
    lines.append("")
    lines.append(f"### Comprehension Failures ({len(det_comp['failures'])})")
    lines.extend(det_comp["failures"] or ["- None"])

    report_md = "\n".join(lines)
    with open(REPORT_MD_PATH, "w", encoding="utf-8") as f:
        f.write(report_md)

    print(report_md)


if __name__ == "__main__":
    asyncio.run(main())
