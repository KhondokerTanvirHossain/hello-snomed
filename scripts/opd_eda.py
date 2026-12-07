#!/usr/bin/env python3
"""
Exploratory Data Analysis (EDA) for OPD Historical Prescriptions.

- Strips all patient PII in memory before writing any outputs.
- Splits each doctor's prescriptions chronologically by PrescriptionDate:
    * Oldest 80% -> Mining Split (used for all EDA statistics)
    * Newest 20% -> Held-Out Eval Split (exported PII-scrubbed to seed/holdout_20pct_raw.jsonl)
- Generates a structured Markdown report at docs/data/opd_eda_report.md.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

# ---------------------------------------------------------------------------
# Configuration & Constants
# ---------------------------------------------------------------------------

DEFAULT_INPUT = os.path.expanduser("~/Downloads/prescriptionData.json")
DEFAULT_REPORT = "docs/data/opd_eda_report.md"
DEFAULT_HOLDOUT = "seed/holdout_20pct_raw.jsonl"

SECTIONS = [
    ("cc", "C/C List"),
    ("history", "Medical History"),
    ("oe", "On Examination"),
    ("investigation", "Investigation"),
    ("diagnosis", "Diagnosis"),
]

# Patterns for flagging South Asian / clinical OPD shorthand in reports
SHORTHAND_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("H/O", re.compile(r"\bh/o\b", re.I)),
    ("K/C/O", re.compile(r"\bk/c/o\b", re.I)),
    ("C/O", re.compile(r"\bc/o\b", re.I)),
    ("USG", re.compile(r"\busg\b", re.I)),
    ("loose motion", re.compile(r"\bloose\s+motion", re.I)),
    ("acidity", re.compile(r"\bacidity\b", re.I)),
    ("DM/HTN", re.compile(r"\b(dm|htn|ihd|ckd|copd|ba|gerd|ibs|uti)\b", re.I)),
    ("LBP/PLID", re.compile(r"\b(lbp|plid|oa|ra|cvd|cva|tia)\b", re.I)),
    ("bilat/B/L", re.compile(r"\b(bilat\.?|b/l|rt\.?|lt\.?)\b", re.I)),
    ("NAD/WNL", re.compile(r"\b(nad|wnl|dtr)\b", re.I)),
    ("RBS/FBS/CBC", re.compile(r"\b(rbs|fbs|cbc|esr|crp|tsh|ft4|ecg|eeg|ncs|emg|mri|ct)\b", re.I)),
]

# Keywords indicating structured qualification / modifiers in Chief Complaints
QUALIFIER_KEYWORDS = {
    "for", "days", "day", "weeks", "week", "months", "month", "years", "year",
    "left", "right", "lt", "rt", "bilateral", "bilat", "both", "radiating",
    "upper", "lower", "whole", "all", "side", "sided", "unilateral",
    "severe", "mild", "moderate", "intermittent", "chronic", "acute",
    "progressive", "recurrent", "occasional", "persistent", "sudden",
}

MODIFIER_PATTERNS: dict[str, re.Pattern[str]] = {
    "laterality": re.compile(r"\b(left|right|lt\.?|rt\.?|bilateral|bilat\.?|both|unilateral|sided?)\b", re.I),
    "site/region": re.compile(
        r"\b(upper|lower|neck|back|low back|lumbar|cervical|chest|head|frontal|temporal|occipital|"
        r"arm|arms|hand|hands|leg|legs|foot|feet|ankle|ankles|knee|knees|shoulder|shoulders|"
        r"limb|limbs|face|facial|eye|eyes|ear|ears|abdomen|abdominal|hip|finger|fingers|toe|toes|sole|soles|whole body|4 limbs|four limbs)\b",
        re.I,
    ),
    "radiation": re.compile(r"\b(radiating|radiation|spreading|going down|to the)\b", re.I),
    "duration/course": re.compile(
        r"\b(for\s+\d+|days?|weeks?|months?|years?|since|acute|chronic|intermittent|progressive|recurrent|sudden|long|standing|recent)\b",
        re.I,
    ),
    "severity/quality": re.compile(
        r"\b(severe|mild|moderate|burning|tingling|throbbing|dull|sharp|aching|pulling|unusual|heavy|heaviness|pricking|pins and needles)\b",
        re.I,
    ),
}

# Ordered clinical root matching rules (more specific roots first)
ROOT_RULES: list[tuple[str, re.Pattern[str]]] = [
    ("low back pain", re.compile(r"\b(low\s*back\s*pain|lbp|lumbago|lumbar\s*pain|backache|back\s*pain)\b", re.I)),
    ("neck pain", re.compile(r"\b(neck\s*pain|cervical\s*pain|nape\s*pain)\b", re.I)),
    ("headache", re.compile(r"\b(headache|head\s*ache|migraine|hemicrania|head\s*pain)\b", re.I)),
    ("burning sensation", re.compile(r"\b(burning|burn\s+sensation)\b", re.I)),
    ("tingling / paresthesia", re.compile(r"\b(tingling|paresthesia|paraesthesia|pins\s+and\s+needles|pricking|unusual\s+sensation|abnormal\s+sensation)\b", re.I)),
    ("numbness", re.compile(r"\b(numbness|numb|loss\s+of\s+sensation|sensory\s+loss)\b", re.I)),
    ("weakness", re.compile(r"\b(weakness|weak|hemiparesis|paraparesis|monoparesis|paralysis|palsy|unable\s+to\s+move|power\s+loss)\b", re.I)),
    ("dizziness / vertigo", re.compile(r"\b(vertigo|dizziness|dizzy|giddiness|spinning|lightheaded|imbalance|unsteadiness|ataxia)\b", re.I)),
    ("tremor / shaking", re.compile(r"\b(tremor|shaking|shivering|twitching|fasciculation|jerking|myoclonus)\b", re.I)),
    ("seizure / convulsion", re.compile(r"\b(seizure|convulsion|fit|fits|epilepsy|blackout|loss\s+of\s+consciousness|loc|syncope|fainting)\b", re.I)),
    ("sleep disturbance", re.compile(r"\b(insomnia|sleep|sleepless|disturbed\s+sleep|poor\s+sleep|hypersomnia)\b", re.I)),
    ("memory / cognitive", re.compile(r"\b(memory|forgetful|confusion|dementia|concentration|behavioral|behavioural)\b", re.I)),
    ("speech / swallowing", re.compile(r"\b(speech|slurring|slurred|dysarthria|aphasia|dysphagia|swallowing|hoarseness)\b", re.I)),
    ("visual disturbance", re.compile(r"\b(vision|visual|blurring|blurred|diplopia|double\s+vision|ptosis|eye\s+pain)\b", re.I)),
    ("gait / walking difficulty", re.compile(r"\b(walking|gait|claudication|difficulty\s+in\s+walking|unable\s+to\s+walk|fall|falls|falling)\b", re.I)),
    ("tinnitus / hearing", re.compile(r"\b(tinnitus|hearing|deafness|ear\s+ringing)\b", re.I)),
    ("joint / limb / body pain", re.compile(r"\b(pain|ache|aching|cramps?|cramping|arthralgia|myalgia|neuralgia|sciatica)\b", re.I)),
    ("anxiety / mood", re.compile(r"\b(anxiety|anxious|depression|depressed|low\s+mood|panic|palpitation|restless|irritable|stress)\b", re.I)),
    ("bowel / bladder", re.compile(r"\b(constipation|urinary|incontinence|retention|frequency|urgency|loose\s+motion|bowel|bladder)\b", re.I)),
    ("fatigue / malaise", re.compile(r"\b(fatigue|tiredness|generalized\s+weakness|lethargy|malaise|exhaustion)\b", re.I)),
    ("stiffness / spasm", re.compile(r"\b(stiffness|spasm|rigidity|tightness|spasticity)\b", re.I)),
    ("nausea / vomiting / GI", re.compile(r"\b(nausea|vomiting|acidity|gastric|bloating|heartburn|anorexia|appetite)\b", re.I)),
    ("fever", re.compile(r"\b(fever|febrile|chills)\b", re.I)),
    ("swelling", re.compile(r"\b(swelling|edema|oedema)\b", re.I)),
]


# ---------------------------------------------------------------------------
# Normalization & Parsing Helpers
# ---------------------------------------------------------------------------

def normalize_phrase(text: str) -> str:
    """Normalize clinical phrase for Pareto aggregation while keeping semantics intact."""
    if not text:
        return ""
    # Replace unicode dashes and non-breaking spaces
    s = text.replace("\u00a0", " ").replace("\u2013", "-").replace("\u2014", "-").replace("\u2011", "-")
    s = s.strip().lower()
    # Strip leading bullets / numbering like "- ", "• ", "* ", "1. "
    s = re.sub(r"^[\-\*\•\·\+\>\s]+", "", s)
    # Collapse internal whitespace
    s = re.sub(r"\s+", " ", s)
    # Normalize spaces around slashes and hyphens slightly (keep slash intact for H/O, K/C/O)
    s = re.sub(r"\s*/\s*", "/", s)
    # Strip trailing punctuation (keep closing paren if balanced)
    s = re.sub(r"[\.,;:!\?]+$", "", s).strip()
    return s


def canonical_dedup_key(norm: str) -> str:
    """Looser key used only to detect obvious near-duplicates among top terms."""
    # Remove parenthetical expansions like "(complete blood count)" or "(known)"
    s = re.sub(r"\([^)]*\)", "", norm)
    # Remove filler prepositions and punctuation
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    tokens = [t for t in s.split() if t not in {"of", "the", "with", "and", "in", "on", "for", "to", "a", "an"}]
    return " ".join(tokens)


def flag_shorthand(raw_or_norm: str) -> list[str]:
    flags = []
    for label, pat in SHORTHAND_PATTERNS:
        if pat.search(raw_or_norm):
            flags.append(label)
    return flags


def extract_records_from_file(path: Path) -> tuple[int, list[dict[str, Any]]]:
    """Load prescriptions from DBeaver SQL-wrapper JSON or raw JSON list. Strip PII immediately."""
    with path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    if isinstance(data, list):
        raw_rows = data
    elif isinstance(data, dict):
        # DBeaver export: {"SELECT ...": [{"PrescriptionData": "..."}, ...]}
        raw_rows = []
        for v in data.values():
            if isinstance(v, list):
                raw_rows.extend(v)
    else:
        raise ValueError(f"Unsupported top-level JSON type in {path}: {type(data).__name__}")

    cleaned: list[dict[str, Any]] = []
    for row in raw_rows:
        if not isinstance(row, dict):
            continue
        if "PrescriptionData" in row:
            pd = row["PrescriptionData"]
            if not pd:
                continue
            obj = json.loads(pd) if isinstance(pd, str) else pd
        else:
            obj = row

        if not isinstance(obj, dict):
            continue

        # Build strictly PII-free record (explicit allowlist — drops PatientId, PatientAge, PatientName, Phone, Email, Address, etc.)
        visit_date = (obj.get("PrescriptionDate") or obj.get("CreatedAt") or "").strip()
        doctor_id = str(obj.get("DoctorId") or "unknown_doctor").strip()
        rx_id = str(obj.get("Id") or "").strip()
        visit_type = str(obj.get("VisitType") or "").strip()

        # 1. C/C List
        cc_items = []
        for c in obj.get("ChiefComplaints") or []:
            if not isinstance(c, dict):
                continue
            term = str(c.get("Term") or "").strip()
            if not term:
                continue
            cc_items.append({
                "term": term,
                "duration": str(c.get("Duration") or "").strip(),
                "onset": str(c.get("Onset") or "").strip(),
                "progression": str(c.get("Progression") or "").strip(),
                "remarks": str(c.get("Remarks") or "").strip(),
            })

        # 2. Medical History
        hist_items = []
        for h in obj.get("PreviousHistories") or []:
            if not isinstance(h, dict):
                continue
            term = str(h.get("Term") or "").strip()
            if term:
                hist_items.append(term)
        for intake in obj.get("PatientHistoryIntakes") or []:
            if isinstance(intake, dict):
                name_en = str(intake.get("nameEn") or "").strip()
                if name_en:
                    hist_items.append(name_en)

        # 3. On Examination (ClinicalFindings split by newline)
        oe_raw = str(obj.get("ClinicalFindings") or "")
        oe_items = [line.strip() for line in oe_raw.splitlines() if line.strip()]

        # 4. Investigation
        inv_items = []
        for inv in obj.get("Investigations") or []:
            if not isinstance(inv, dict):
                continue
            name = str(inv.get("Name") or "").strip()
            if name:
                inv_items.append(name)

        # 5. Diagnosis
        dx_items = []
        for dx in obj.get("Diagnoses") or []:
            if not isinstance(dx, dict):
                continue
            name = str(dx.get("DiagnosisName") or "").strip()
            if name:
                dx_items.append(name)

        # Vitals (non-PII numeric observations)
        vitals = {}
        for vk in ("BpSystolic", "BpDiastolic", "PulseRate", "Temperature", "Weight", "Height", "OxygenSaturation", "RespiratoryRate"):
            val = str(obj.get(vk) or "").strip()
            if val:
                vitals[vk] = val

        cleaned.append({
            "rx_id": rx_id,
            "doctor_id": doctor_id,
            "visit_date": visit_date,
            "visit_type": visit_type,
            "chief_complaints": cc_items,
            "medical_history": hist_items,
            "on_examination": oe_items,
            "investigations": inv_items,
            "diagnoses": dx_items,
            "vitals": vitals,
        })

    return len(raw_rows), cleaned


def chronological_split(records: list[dict[str, Any]], train_ratio: float = 0.8) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, dict[str, Any]]]:
    """Split each doctor's records chronologically: oldest 80% mining, newest 20% holdout."""
    by_doc: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in records:
        by_doc[r["doctor_id"]].append(r)

    mining: list[dict[str, Any]] = []
    holdout: list[dict[str, Any]] = []
    split_meta: dict[str, dict[str, Any]] = {}

    for doc_id, doc_recs in sorted(by_doc.items()):
        doc_recs.sort(key=lambda x: (x["visit_date"], x["rx_id"]))
        cut = int(len(doc_recs) * train_ratio)
        doc_mining = doc_recs[:cut]
        doc_holdout = doc_recs[cut:]
        mining.extend(doc_mining)
        holdout.extend(doc_holdout)
        split_meta[doc_id] = {
            "total": len(doc_recs),
            "mining_count": len(doc_mining),
            "holdout_count": len(doc_holdout),
            "all_min_date": doc_recs[0]["visit_date"][:10] if doc_recs else "",
            "all_max_date": doc_recs[-1]["visit_date"][:10] if doc_recs else "",
            "mining_range": (
                doc_mining[0]["visit_date"][:10] if doc_mining else "",
                doc_mining[-1]["visit_date"][:10] if doc_mining else "",
            ),
            "holdout_range": (
                doc_holdout[0]["visit_date"][:10] if doc_holdout else "",
                doc_holdout[-1]["visit_date"][:10] if doc_holdout else "",
            ),
        }

    return mining, holdout, split_meta


def section_raw_items(rx: dict[str, Any], sec_key: str) -> list[str]:
    if sec_key == "cc":
        return [c["term"] for c in rx["chief_complaints"]]
    if sec_key == "history":
        return rx["medical_history"]
    if sec_key == "oe":
        return rx["on_examination"]
    if sec_key == "investigation":
        return rx["investigations"]
    if sec_key == "diagnosis":
        return rx["diagnoses"]
    raise KeyError(sec_key)


# ---------------------------------------------------------------------------
# Analysis Functions (Strictly on 80% Mining Split)
# ---------------------------------------------------------------------------

def analyze_pareto(mining: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    results = {}
    for sec_key, sec_label in SECTIONS:
        norm_counts: Counter[str] = Counter()
        raw_variants: dict[str, Counter[str]] = defaultdict(Counter)
        rx_filled = 0

        for rx in mining:
            items = section_raw_items(rx, sec_key)
            if items:
                rx_filled += 1
            for raw in items:
                norm = normalize_phrase(raw)
                if not norm:
                    continue
                norm_counts[norm] += 1
                raw_variants[norm][raw.strip()] += 1

        total_mentions = sum(norm_counts.values())
        unique_count = len(norm_counts)
        ranked = norm_counts.most_common()

        coverage = {}
        for k in (25, 50, 100, 200):
            top_sum = sum(c for _, c in ranked[:k])
            coverage[k] = (top_sum / total_mentions * 100.0) if total_mentions else 0.0

        # Detect near-duplicate clusters among top 120 normalized terms
        dedup_groups: dict[str, list[tuple[str, int]]] = defaultdict(list)
        for norm, cnt in ranked[:120]:
            ck = canonical_dedup_key(norm)
            if ck:
                dedup_groups[ck].append((norm, cnt))
        near_dupes = [
            sorted(group, key=lambda x: -x[1])
            for group in dedup_groups.values()
            if len(group) > 1
        ]
        near_dupes.sort(key=lambda g: -sum(c for _, c in g))

        top40 = []
        cum = 0
        for norm, cnt in ranked[:40]:
            cum += cnt
            variants = raw_variants[norm].most_common(3)
            top40.append({
                "norm": norm,
                "count": cnt,
                "pct": (cnt / total_mentions * 100.0) if total_mentions else 0.0,
                "cum_pct": (cum / total_mentions * 100.0) if total_mentions else 0.0,
                "raw_examples": [v for v, _ in variants],
                "num_raw_variants": len(raw_variants[norm]),
                "shorthand": flag_shorthand(variants[0][0] if variants else norm),
            })

        results[sec_key] = {
            "label": sec_label,
            "rx_filled": rx_filled,
            "fill_rate": (rx_filled / len(mining) * 100.0) if mining else 0.0,
            "total_mentions": total_mentions,
            "unique_count": unique_count,
            "coverage": coverage,
            "top40": top40,
            "near_dupes": near_dupes[:15],
        }
    return results


def analyze_intra_cooccurrence(mining: list[dict[str, Any]], sec_key: str, min_support: int = 5, top_n: int = 20) -> list[dict[str, Any]]:
    """Compute intra-section co-occurrence A -> B with support >= min_support, ranked by P(B | A)."""
    n_rx = len(mining)
    item_rx_counts: Counter[str] = Counter()
    pair_counts: Counter[tuple[str, str]] = Counter()

    for rx in mining:
        items = sorted({normalize_phrase(x) for x in section_raw_items(rx, sec_key) if normalize_phrase(x)})
        for a in items:
            item_rx_counts[a] += 1
        for i in range(len(items)):
            for j in range(i + 1, len(items)):
                pair_counts[(items[i], items[j])] += 1

    directed_rows = []
    for (a, b), sup in pair_counts.items():
        if sup < min_support:
            continue
        p_b_given_a = sup / item_rx_counts[a]
        p_a_given_b = sup / item_rx_counts[b]
        lift = (sup * n_rx) / (item_rx_counts[a] * item_rx_counts[b])
        # Keep the stronger directional implication per unordered pair to avoid mirror clutter
        if p_b_given_a >= p_a_given_b:
            src, dst, cond, src_n, dst_n = a, b, p_b_given_a, item_rx_counts[a], item_rx_counts[b]
        else:
            src, dst, cond, src_n, dst_n = b, a, p_a_given_b, item_rx_counts[b], item_rx_counts[a]
        directed_rows.append({
            "a": src,
            "b": dst,
            "support": sup,
            "count_a": src_n,
            "count_b": dst_n,
            "p_b_given_a": cond,
            "lift": lift,
        })

    directed_rows.sort(key=lambda r: (-r["p_b_given_a"], -r["support"], -r["lift"]))
    return directed_rows[:top_n]


def analyze_cross_section(
    mining: list[dict[str, Any]],
    src_key: str,
    dst_key: str,
    min_support: int = 5,
    top_n: int = 20,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Compute cross-section predictive pairs src -> dst (support >= min_support).
    Returns two rankings:
      1. Ranked by P(target | src) (with lift >= 1.2 to filter trivial base-rate noise if possible, fallback unfiltered)
      2. Ranked by Lift (highest specificity predictive pairs)
    """
    # Use prescriptions where BOTH sections are populated for clean conditional probabilities,
    # or full mining denominator for base rate. Using full mining split makes P(target | CC) realistic at C/C entry time!
    n_rx = len(mining)
    src_counts: Counter[str] = Counter()
    dst_counts: Counter[str] = Counter()
    pair_counts: Counter[tuple[str, str]] = Counter()

    for rx in mining:
        srcs = {normalize_phrase(x) for x in section_raw_items(rx, src_key) if normalize_phrase(x)}
        dsts = {normalize_phrase(x) for x in section_raw_items(rx, dst_key) if normalize_phrase(x)}
        for s in srcs:
            src_counts[s] += 1
        for d in dsts:
            dst_counts[d] += 1
        for s in srcs:
            for d in dsts:
                pair_counts[(s, d)] += 1

    rows = []
    for (s, d), sup in pair_counts.items():
        if sup < min_support:
            continue
        p_d_given_s = sup / src_counts[s]
        p_d = dst_counts[d] / n_rx
        lift = p_d_given_s / p_d if p_d > 0 else 0.0
        rows.append({
            "src": s,
            "dst": d,
            "support": sup,
            "src_count": src_counts[s],
            "dst_count": dst_counts[d],
            "p_dst_given_src": p_d_given_s,
            "lift": lift,
        })

    by_prob = sorted(rows, key=lambda r: (-r["p_dst_given_src"], -r["lift"], -r["support"]))[:top_n]
    by_lift = sorted(rows, key=lambda r: (-r["lift"], -r["p_dst_given_src"], -r["support"]))[:top_n]
    return by_prob, by_lift


def classify_cc_root(norm_cc: str) -> str:
    for root_name, pat in ROOT_RULES:
        if pat.search(norm_cc):
            return root_name
    return "other / ungrouped"


def analyze_guided_slots(mining: list[dict[str, Any]]) -> dict[str, Any]:
    """
    Identify C/C entries with >= 4 words, qualifier keywords, or populated structured fields
    (Duration/Onset/Progression/Remarks), grouped by clinical root symptom.
    """
    total_cc = 0
    qualified_cc = 0
    structured_field_cc = 0

    root_total: Counter[str] = Counter()
    root_qualified: Counter[str] = Counter()
    root_structured: Counter[str] = Counter()
    root_modifiers: dict[str, Counter[str]] = defaultdict(Counter)
    root_examples: dict[str, Counter[str]] = defaultdict(Counter)

    for rx in mining:
        for c in rx["chief_complaints"]:
            raw = c["term"].strip()
            norm = normalize_phrase(raw)
            if not norm:
                continue
            total_cc += 1
            root = classify_cc_root(norm)
            root_total[root] += 1

            words = re.findall(r"[a-z0-9]+", norm)
            has_len = len(words) >= 4
            has_kw = any(w in QUALIFIER_KEYWORDS for w in words)
            has_struct = bool(c["duration"] or c["onset"] or c["progression"] or c["remarks"])
            if has_struct:
                structured_field_cc += 1
                root_structured[root] += 1

            if has_len or has_kw or has_struct:
                qualified_cc += 1
                root_qualified[root] += 1
                for mname, mpat in MODIFIER_PATTERNS.items():
                    if mpat.search(norm):
                        root_modifiers[root][mname] += 1
                if c["duration"]:
                    root_modifiers[root]["duration/course"] += 1
                if c["onset"] or c["progression"]:
                    root_modifiers[root]["onset/progression"] += 1

                # Build display example (append structured fields if present)
                ex = raw
                extras = [f"{k}={c[k]}" for k in ("duration", "onset", "progression", "remarks") if c[k]]
                if extras:
                    ex = f"{raw} [{'; '.join(extras)}]"
                root_examples[root][ex] += 1

    # Rank clinical roots (exclude 'other / ungrouped' from top 15 clinical roots, report it separately)
    top_roots = []
    for root, q_cnt in root_qualified.most_common():
        if root == "other / ungrouped":
            continue
        t_cnt = root_total[root]
        top_roots.append({
            "root": root,
            "total": t_cnt,
            "qualified": q_cnt,
            "qualified_pct": (q_cnt / t_cnt * 100.0) if t_cnt else 0.0,
            "structured_fields": root_structured[root],
            "top_modifiers": [f"{m} ({cnt})" for m, cnt in root_modifiers[root].most_common(4)],
            "examples": [ex for ex, _ in root_examples[root].most_common(4)],
        })
        if len(top_roots) >= 15:
            break

    return {
        "total_cc": total_cc,
        "qualified_cc": qualified_cc,
        "qualified_pct": (qualified_cc / total_cc * 100.0) if total_cc else 0.0,
        "structured_field_cc": structured_field_cc,
        "top_roots": top_roots,
        "ungrouped_qualified": root_qualified["other / ungrouped"],
    }


def analyze_overlap(mining: list[dict[str, Any]]) -> dict[str, Any]:
    """
    If >= 2 doctors exist, compute Doctor 1 vs Doctor 2 Jaccard & Top-50 overlap per section.
    If only 1 doctor exists, report that explicitly AND compute Early 50% vs Late 50%
    temporal self-consistency on the mining split.
    """
    by_doc: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for rx in mining:
        by_doc[rx["doctor_id"]].append(rx)

    doc_ids = sorted(by_doc.keys(), key=lambda d: -len(by_doc[d]))

    def vocab_counters(recs: list[dict[str, Any]], sec_key: str) -> Counter[str]:
        c: Counter[str] = Counter()
        for rx in recs:
            for raw in section_raw_items(rx, sec_key):
                n = normalize_phrase(raw)
                if n:
                    c[n] += 1
        return c

    def compare_groups(recs_a: list[dict[str, Any]], recs_b: list[dict[str, Any]]) -> list[dict[str, Any]]:
        rows = []
        for sec_key, sec_label in SECTIONS:
            ca = vocab_counters(recs_a, sec_key)
            cb = vocab_counters(recs_b, sec_key)
            sa, sb = set(ca.keys()), set(cb.keys())
            inter = sa & sb
            union = sa | sb
            jaccard = (len(inter) / len(union) * 100.0) if union else 0.0

            top50_a = {k for k, _ in ca.most_common(50)}
            top50_b = {k for k, _ in cb.most_common(50)}
            t50_inter = top50_a & top50_b
            t50_denom = min(50, len(top50_a), len(top50_b)) or 1
            t50_overlap = len(t50_inter) / t50_denom * 100.0

            rows.append({
                "section": sec_label,
                "vocab_a": len(sa),
                "vocab_b": len(sb),
                "shared_vocab": len(inter),
                "jaccard_pct": jaccard,
                "top50_shared": len(t50_inter),
                "top50_overlap_pct": t50_overlap,
            })
        return rows

    if len(doc_ids) >= 2:
        d1, d2 = doc_ids[0], doc_ids[1]
        return {
            "mode": "two_doctor",
            "group_a": f"Doctor 1 ({d1[:8]}..., n={len(by_doc[d1])})",
            "group_b": f"Doctor 2 ({d2[:8]}..., n={len(by_doc[d2])})",
            "rows": compare_groups(by_doc[d1], by_doc[d2]),
        }
    else:
        d1 = doc_ids[0]
        recs = sorted(by_doc[d1], key=lambda x: (x["visit_date"], x["rx_id"]))
        mid = len(recs) // 2
        early, late = recs[:mid], recs[mid:]
        return {
            "mode": "single_doctor_temporal",
            "doctor_id": d1,
            "group_a": f"Early 50% ({early[0]['visit_date'][:10]} to {early[-1]['visit_date'][:10]}, n={len(early)})",
            "group_b": f"Late 50% ({late[0]['visit_date'][:10]} to {late[-1]['visit_date'][:10]}, n={len(late)})",
            "rows": compare_groups(early, late),
        }


# ---------------------------------------------------------------------------
# Markdown Report Writer
# ---------------------------------------------------------------------------

def md_escape(s: str) -> str:
    return s.replace("|", "\\|").replace("\n", " ").strip()


def write_report(
    report_path: Path,
    input_paths: list[Path],
    raw_row_count: int,
    valid_count: int,
    mining: list[dict[str, Any]],
    holdout: list[dict[str, Any]],
    split_meta: dict[str, dict[str, Any]],
    pareto: dict[str, dict[str, Any]],
    intra_cc: list[dict[str, Any]],
    intra_inv: list[dict[str, Any]],
    cross_cc_inv: tuple[list[dict[str, Any]], list[dict[str, Any]]],
    cross_cc_dx: tuple[list[dict[str, Any]], list[dict[str, Any]]],
    guided: dict[str, Any],
    overlap: dict[str, Any],
) -> None:
    lines: list[str] = []
    w = lines.append

    w("# OPD Historical Prescription EDA Report (80% Mining Split)")
    w("")
    w("> **Data Leakage & Privacy Safeguards**")
    w("> - All patient PII fields (`PatientId`, `PatientAge`, names, phones, emails, addresses) were stripped in memory before analysis.")
    w(f"> - Chronological 80/20 split performed per doctor on `PrescriptionDate`: **{len(mining):,} mining** vs. **{len(holdout):,} held-out eval** prescriptions.")
    w("> - All statistics below are computed **strictly on the 80% Mining Split**. The newest 20% was exported PII-scrubbed to `seed/holdout_20pct_raw.jsonl` (gitignored).")
    w("")

    # 1. Dataset Overview
    w("## 1. Dataset Overview")
    w("")
    w(f"- **Source file(s):** {', '.join(f'`{p.name}`' for p in input_paths)}")
    w(f"- **Raw rows in export:** {raw_row_count:,} ({raw_row_count - valid_count} empty/null rows dropped -> **{valid_count:,} valid prescriptions**)")
    w(f"- **Doctors found in export:** {len(split_meta)}")
    if len(split_meta) == 1:
        w("  - *Note:* The export query in `prescriptionData.json` filtered to a single `DoctorId` (Neurology OPD profile). Re-run `scripts/opd_eda.py` with Doctor 2's export included to populate cross-doctor overlap.")
    w("")

    w("### Chronological Split per Doctor")
    w("| Doctor ID | Total Valid Rx | Date Range (All) | Mining Split (80%) | Mining Date Range | Holdout Split (20%) | Holdout Date Range |")
    w("|---|---:|---|---:|---|---:|---|")
    for doc_id, m in split_meta.items():
        w(
            f"| `{doc_id}` | {m['total']:,} | {m['all_min_date']} -> {m['all_max_date']} | "
            f"{m['mining_count']:,} | {m['mining_range'][0]} -> {m['mining_range'][1]} | "
            f"{m['holdout_count']:,} | {m['holdout_range'][0]} -> {m['holdout_range'][1]} |"
        )
    w("")

    w("### Section Fill-Rates (80% Mining Split)")
    w("| eRx Section | Source Field | Filled Rx | Fill Rate (%) | Total Mentions | Avg Items / Filled Rx | Unique Normalized Phrases |")
    w("|---|---|---:|---:|---:|---:|---:|")
    source_map = {
        "cc": "`ChiefComplaints[].Term`",
        "history": "`PreviousHistories[].Term`",
        "oe": "`ClinicalFindings` (newline-split)",
        "investigation": "`Investigations[].Name`",
        "diagnosis": "`Diagnoses[].DiagnosisName`",
    }
    for sec_key, sec_label in SECTIONS:
        p = pareto[sec_key]
        avg_items = (p["total_mentions"] / p["rx_filled"]) if p["rx_filled"] else 0.0
        w(
            f"| **{sec_label}** | {source_map[sec_key]} | {p['rx_filled']:,} / {len(mining):,} | "
            f"{p['fill_rate']:.1f}% | {p['total_mentions']:,} | {avg_items:.2f} | {p['unique_count']:,} |"
        )
    bp_filled = sum(1 for rx in mining if rx["vitals"].get("BpSystolic") or rx["vitals"].get("BpDiastolic"))
    w("")
    w(f"*Vitals note (Mining Split):* Blood Pressure (`BpSystolic`/`BpDiastolic`) is recorded in **{bp_filled:,} / {len(mining):,} ({bp_filled/len(mining)*100:.1f}%)** prescriptions.")
    w("")

    # 2. Pareto Vocabulary per Section
    w("## 2. Pareto Vocabulary per Section")
    w("")
    w("### Cumulative Coverage Summary")
    w("| Section | Total Mentions | Unique Phrases | Top 25 Cov. | Top 50 Cov. | Top 100 Cov. | Top 200 Cov. |")
    w("|---|---:|---:|---:|---:|---:|---:|")
    for sec_key, sec_label in SECTIONS:
        p = pareto[sec_key]
        c = p["coverage"]
        w(
            f"| **{sec_label}** | {p['total_mentions']:,} | {p['unique_count']:,} | "
            f"{c[25]:.1f}% | {c[50]:.1f}% | {c[100]:.1f}% | {c[200]:.1f}% |"
        )
    w("")

    for sec_key, sec_label in SECTIONS:
        p = pareto[sec_key]
        w(f"### 2.{[k for k, _ in SECTIONS].index(sec_key) + 1} {sec_label} — Top 40 Phrases")
        w("")
        w("| Rank | Normalized Phrase | Count | Share % | Cum % | Raw Examples / Variants | Shorthand Flags |")
        w("|---:|---|---:|---:|---:|---|---|")
        for idx, row in enumerate(p["top40"], start=1):
            raw_str = " / ".join(f"`{md_escape(x)}`" for x in row["raw_examples"][:2])
            if row["num_raw_variants"] > 2:
                raw_str += f" *(+{row['num_raw_variants'] - 2} more)*"
            sh = ", ".join(row["shorthand"]) if row["shorthand"] else "—"
            w(
                f"| {idx} | `{md_escape(row['norm'])}` | {row['count']:,} | "
                f"{row['pct']:.2f}% | {row['cum_pct']:.1f}% | {raw_str} | {sh} |"
            )
        w("")
        if p["near_dupes"]:
            w(f"**Obvious Duplicate / Synonym Clusters Detected in Top 120 ({sec_label}):**")
            for grp in p["near_dupes"][:8]:
                formatted = ", ".join(f"`{md_escape(t)}` ({c})" for t, c in grp)
                w(f"- {formatted}")
            w("")

    # 3. Intra-Section Co-Occurrence
    w("## 3. Intra-Section Co-Occurrence (`nextSymptomChips[]`)")
    w("")
    w("*Pairs with support >= 5 in the 80% Mining Split, showing the stronger directional implication `A -> B` ranked by `P(B | A)`.*")
    w("")

    for title, rows in [
        ("3.1 C/C List — Top 20 Co-Occurring Pairs", intra_cc),
        ("3.2 Investigation — Top 20 Co-Occurring Pairs", intra_inv),
    ]:
        w(f"### {title}")
        w("| Rank | Anchor (`A`) | Co-Occurring (`B`) | Support | Count(`A`) | `P(B \\| A)` | Lift |")
        w("|---:|---|---|---:|---:|---:|---:|")
        for i, r in enumerate(rows, start=1):
            w(
                f"| {i} | `{md_escape(r['a'])}` | `{md_escape(r['b'])}` | "
                f"{r['support']} | {r['count_a']} | {r['p_b_given_a']*100:.1f}% | {r['lift']:.2f}x |"
            )
        w("")

    # 4. Cross-Section Predictive Pairs
    w("## 4. Cross-Section Predictive Pairs (Tab Pre-Warm)")
    w("")
    w("*Support >= 5 across the 80% Mining Split. Ranked by `P(target | CC)` with Lift shown to distinguish true clinical specificity from high-base-rate defaults.*")
    w("")

    for title, (by_prob, by_lift) in [
        ("4.1 C/C List -> Investigation", cross_cc_inv),
        ("4.2 C/C List -> Diagnosis", cross_cc_dx),
    ]:
        w(f"### {title} (Top 20 by `P(target | CC)`)")
        w("| Rank | Chief Complaint (`CC`) | Target | Support | Count(`CC`) | `P(target \\| CC)` | Lift |")
        w("|---:|---|---|---:|---:|---:|---:|")
        for i, r in enumerate(by_prob, start=1):
            w(
                f"| {i} | `{md_escape(r['src'])}` | `{md_escape(r['dst'])}` | "
                f"{r['support']} | {r['src_count']} | {r['p_dst_given_src']*100:.1f}% | {r['lift']:.2f}x |"
            )
        w("")
        w(f"### {title} (Top 10 Highest-Lift Specific Pairs)")
        w("| Rank | Chief Complaint (`CC`) | Target | Support | `P(target \\| CC)` | Lift |")
        w("|---:|---|---|---:|---:|---:|")
        for i, r in enumerate(by_lift[:10], start=1):
            w(
                f"| {i} | `{md_escape(r['src'])}` | `{md_escape(r['dst'])}` | "
                f"{r['support']} | {r['p_dst_given_src']*100:.1f}% | {r['lift']:.2f}x |"
            )
        w("")

    # 5. Data-Driven GUIDED Slot Discovery
    w("## 5. Data-Driven `GUIDED` Slot Discovery")
    w("")
    w(
        f"- **Total C/C entries (Mining Split):** {guided['total_cc']:,}\n"
        f"- **Qualified C/C entries** (`>= 4 words`, modifier/laterality/site/duration keyword, or structured `Duration`/`Onset`/`Progression`/`Remarks` populated): "
        f"**{guided['qualified_cc']:,} ({guided['qualified_pct']:.1f}%)**\n"
        f"- **Entries using structured metadata fields** (`Duration`/`Onset`/`Progression`/`Remarks`): **{guided['structured_field_cc']:,}**"
    )
    w("")
    w("### Top 15 Clinical Roots Requiring `GUIDED` Slot Templates")
    w("| Rank | Clinical Root | Total C/C | Qualified | Qual. % | Structured Meta | Dominant Modifier Slots | Representative Raw Examples |")
    w("|---:|---|---:|---:|---:|---:|---|---|")
    for i, r in enumerate(guided["top_roots"], start=1):
        mods = ", ".join(r["top_modifiers"]) if r["top_modifiers"] else "—"
        exs = "; ".join(f"`{md_escape(e)}`" for e in r["examples"][:3])
        w(
            f"| {i} | **{r['root']}** | {r['total']:,} | {r['qualified']:,} | "
            f"{r['qualified_pct']:.1f}% | {r['structured_fields']:,} | {mods} | {exs} |"
        )
    w("")

    # 6. 2-Doctor Overlap vs Personal Habit Check
    w("## 6. 2-Doctor Overlap vs. Personal Habit Check")
    w("")
    if overlap["mode"] == "two_doctor":
        w(f"Comparing **{overlap['group_a']}** vs. **{overlap['group_b']}**:")
    else:
        w(
            f"> [!NOTE]\n"
            f"> The current export (`prescriptionData.json`) contains **1 doctor** (`{overlap['doctor_id']}`). "
            f"Doctor 1 vs. Doctor 2 overlap will populate automatically once Doctor 2's prescriptions are added and `scripts/opd_eda.py` is re-run.\n"
            f"> As an interim personal-habit stability check, the table below compares **Early 50% vs. Late 50%** of this doctor's mining split:\n"
            f"> - Group A: {overlap['group_a']}\n"
            f"> - Group B: {overlap['group_b']}"
        )
    w("")
    w("| Section | Vocab A | Vocab B | Shared Vocab | Jaccard Similarity | Top-50 Shared | Top-50 Overlap % |")
    w("|---|---:|---:|---:|---:|---:|---:|")
    for r in overlap["rows"]:
        w(
            f"| **{r['section']}** | {r['vocab_a']:,} | {r['vocab_b']:,} | {r['shared_vocab']:,} | "
            f"{r['jaccard_pct']:.1f}% | {r['top50_shared']} / 50 | {r['top50_overlap_pct']:.1f}% |"
        )
    w("")

    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text("\n".join(lines), encoding="utf-8")


# ---------------------------------------------------------------------------
# Main Entrypoint
# ---------------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description="Run OPD Prescription EDA on 80% chronological mining split.")
    parser.add_argument(
        "--input",
        nargs="+",
        default=[DEFAULT_INPUT],
        help="Path(s) to raw prescription JSON export(s).",
    )
    parser.add_argument("--report", default=DEFAULT_REPORT, help="Output Markdown report path.")
    parser.add_argument("--holdout", default=DEFAULT_HOLDOUT, help="Output PII-scrubbed 20%% holdout JSONL path.")
    args = parser.parse_args()

    input_paths = [Path(os.path.expanduser(p)) for p in args.input]
    total_raw = 0
    all_records: list[dict[str, Any]] = []
    for p in input_paths:
        raw_n, recs = extract_records_from_file(p)
        total_raw += raw_n
        all_records.extend(recs)

    mining, holdout, split_meta = chronological_split(all_records, train_ratio=0.8)

    # Export PII-scrubbed 20% holdout split
    holdout_path = Path(args.holdout)
    holdout_path.parent.mkdir(parents=True, exist_ok=True)
    with holdout_path.open("w", encoding="utf-8") as hf:
        for rx in holdout:
            hf.write(json.dumps(rx, ensure_ascii=False) + "\n")

    # Run all EDA analyses strictly on the 80% mining split
    pareto = analyze_pareto(mining)
    intra_cc = analyze_intra_cooccurrence(mining, "cc", min_support=5, top_n=20)
    intra_inv = analyze_intra_cooccurrence(mining, "investigation", min_support=5, top_n=20)
    cross_cc_inv = analyze_cross_section(mining, "cc", "investigation", min_support=5, top_n=20)
    cross_cc_dx = analyze_cross_section(mining, "cc", "diagnosis", min_support=5, top_n=20)
    guided = analyze_guided_slots(mining)
    overlap = analyze_overlap(mining)

    report_path = Path(args.report)
    write_report(
        report_path=report_path,
        input_paths=input_paths,
        raw_row_count=total_raw,
        valid_count=len(all_records),
        mining=mining,
        holdout=holdout,
        split_meta=split_meta,
        pareto=pareto,
        intra_cc=intra_cc,
        intra_inv=intra_inv,
        cross_cc_inv=cross_cc_inv,
        cross_cc_dx=cross_cc_dx,
        guided=guided,
        overlap=overlap,
    )

    print(f"Done! Valid Rx: {len(all_records):,} | Mining (80%): {len(mining):,} | Holdout (20%): {len(holdout):,}")
    print(f"Holdout written to: {holdout_path}")
    print(f"EDA report written to: {report_path}")


if __name__ == "__main__":
    main()
