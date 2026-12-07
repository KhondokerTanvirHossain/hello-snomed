#!/usr/bin/env python3
"""
Extracts all 12 tabs from the BetterHealth Advanced O/E Google Sheet dump
(/tmp/oe_raw_sheets.json), normalizes spelling typos, and auto-matches every
exam sign and option value against the verified 2026 SNOMED CT GPS TSV
(seed/snomed_gps_baseline.tsv, Active == 1).

Outputs: seed/oe_clinical_signs_snomed.json
"""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

RAW_DUMP = Path("/tmp/oe_raw_sheets.json")
GPS_TSV = Path("seed/snomed_gps_baseline.tsv")
OUTPUT_JSON = Path("seed/oe_clinical_signs_snomed.json")

TYPO_FIXES = {
    "bigrnimy": "Bigeminy",
    "nutrion": "Nutrition",
    "conciousness": "Consciousness",
    "decoricate response": "Decorticate response",
    "barell-shaped": "Barrel-shaped",
    "ansomia": "Anosmia",
    "papiloedema": "Papilledema",
    "papilloedema": "Papilledema",
    "cachetic": "Cachectic",
    "glassgow": "Glasgow",
}

UK_TO_US = [
    (re.compile(r"\boedema\b", re.I), "edema"),
    (re.compile(r"\banaemia\b", re.I), "anemia"),
    (re.compile(r"\bhaem", re.I), "hem"),
    (re.compile(r"\bcolour\b", re.I), "color"),
    (re.compile(r"\bpapilloedema\b", re.I), "papilledema"),
    (re.compile(r"\bdiarrhoea\b", re.I), "diarrhea"),
    (re.compile(r"\bcyanosed\b", re.I), "cyanosis"),
]

ALLOWED_TAGS = {
    "finding", "disorder", "observable entity",
    "qualifier value", "body structure", "procedure", "situation",
}

TAG_PRIORITY = {
    "finding": 1,
    "observable entity": 2,
    "disorder": 3,
    "qualifier value": 4,
    "body structure": 5,
    "procedure": 6,
    "situation": 7,
}

# Explicit high-frequency O/E overrides (verified against 2026 GPS TSV)
EXPLICIT_ALIASES = {
    "absent (0)": "absent",
    "mild (+)": "mild",
    "moderate (++)": "moderate",
    "severe (+++)": "severe",
    "doubtful (+/-)": "equivocal",
    "regular": "regular",
    "reg. irregular": "regularly irregular",
    "irreg. irregular": "irregularly irregular",
    "bigeminy": "bigeminal pulse",
    "jaundice": "jaundice",
    "anaemia": "anemia",
    "anemia": "anemia",
    "oedema": "edema",
    "edema": "edema",
    "dehydration": "dehydration",
    "cyanosis": "cyanosis",
    "breathless": "dyspnea",
    "drowsy": "drowsy",
    "alert": "alert",
    "confused": "confused",
    "agitated": "agitated",
    "anxious": "anxious",
    "depressed": "depressed mood",
    "pectus excavatum": "pectus excavatum",
    "pigeon chest": "pectus carinatum",
    "barrel-shaped": "barrel chest",
    "rickety rosary": "rachitic rosary",
    "anosmia": "anosmia",
    "parosmia": "parosmia",
    "papilledema": "papilledema",
    "optic atrophy": "optic atrophy",
    "dm retinopathy": "diabetic retinopathy",
    "htn retinopathy": "hypertensive retinopathy",
    "aphthous ulcer": "aphthous ulcer of mouth",
    "angular stomatitis": "angular cheilitis",
    "oral thrush": "oral candidiasis",
    "gingivitis": "gingivitis",
    "dental caries": "dental caries",
    "atrophic glossitis": "atrophic glossitis",
    "coated tongue": "coated tongue",
    "acne vulgaris": "acne vulgaris",
    "rash": "eruption of skin",
    "normal": "normal",
    "intact": "intact",
    "impaired": "impaired",
    "absent": "absent",
    "reduced": "decreased",
    "dull": "dullness on percussion",
    "stony dull": "stony dullness on percussion",
    "resonant": "normal resonance on percussion",
    "hyperresonant": "hyperresonance on percussion",
    "central": "central",
    "palsy": "palsy",
    "left": "left",
    "right": "right",
}


def normalize_key(text: str) -> str:
    s = text.strip().lower()
    s = re.sub(r"\s+", " ", s)
    return s


def uk_to_us(text: str) -> str:
    out = text
    for pat, repl in UK_TO_US:
        out = pat.sub(repl, out)
    return out


def clean_cell(raw: str) -> tuple[str, str | None]:
    orig = str(raw).strip()
    low = normalize_key(orig)
    if low in TYPO_FIXES:
        return TYPO_FIXES[low], orig
    return orig, None


def load_gps_lookup() -> dict[str, dict[str, Any]]:
    """Index Active==1 GPS concepts by normalized Preferred Term (best semantic tag wins)."""
    tag_re = re.compile(r"\(([^()]+)\)\s*$")
    by_pt: dict[str, dict[str, Any]] = {}
    with GPS_TSV.open("r", encoding="utf-8") as f:
        next(f)
        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 4 or parts[1] != "1":
                continue
            cid, _, fsn, pt = parts[0], parts[1], parts[2], parts[3]
            m = tag_re.search(fsn)
            tag = m.group(1) if m else ""
            if tag not in ALLOWED_TAGS:
                continue
            key = normalize_key(pt)
            rec = {"conceptId": cid, "fsn": fsn, "preferredTerm": pt, "semanticTag": tag}
            prev = by_pt.get(key)
            if prev is None or TAG_PRIORITY[tag] < TAG_PRIORITY[prev["semanticTag"]]:
                by_pt[key] = rec
    return by_pt


def match_snomed(term: str, gps_by_pt: dict[str, dict[str, Any]]) -> dict[str, Any]:
    k = normalize_key(term)
    # 1. Exact Preferred Term
    if k in gps_by_pt:
        return {**gps_by_pt[k], "matchStatus": "AUTO_EXACT"}
    # 2. Explicit clinical alias
    if k in EXPLICIT_ALIASES:
        ak = normalize_key(EXPLICIT_ALIASES[k])
        if ak in gps_by_pt:
            return {**gps_by_pt[ak], "matchStatus": "AUTO_ALIAS"}
    # 3. UK -> US spelling normalization
    us = normalize_key(uk_to_us(k))
    if us in gps_by_pt:
        return {**gps_by_pt[us], "matchStatus": "AUTO_UK_US"}
    # 4. Strip trailing parenthetical qualifiers like "(0)", "(+)"
    stripped = re.sub(r"\s*\([^)]*\)\s*$", "", us).strip()
    if stripped and stripped in gps_by_pt:
        return {**gps_by_pt[stripped], "matchStatus": "AUTO_STRIPPED"}
    return {"conceptId": None, "fsn": None, "preferredTerm": None, "semanticTag": None, "matchStatus": "NEEDS_REVIEW"}


def main() -> None:
    raw = RAW_DUMP.read_text(encoding="utf-8")
    parts = re.split(r"^--- (.+?) ---$", raw, flags=re.M)
    gps_by_pt = load_gps_lookup()
    print(f"Loaded {len(gps_by_pt):,} unique active GPS preferred terms for O/E matching.\n")

    systems = []
    overall_stats = Counter()
    typo_log = []

    for i in range(1, len(parts), 2):
        tab_name = parts[i].strip()
        body = parts[i + 1].strip()
        grid = json.loads(body) if body else []

        # Collect unique cleaned terms per tab (preserving order & grid coordinates)
        seen: dict[str, dict[str, Any]] = {}
        tab_stats = Counter()

        for r_idx, row in enumerate(grid):
            for c_idx, cell in enumerate(row):
                text = str(cell).strip()
                if not text or text.lower() in {"input field", "-", "--"}:
                    continue
                cleaned, orig_typo = clean_cell(text)
                if orig_typo:
                    typo_log.append((tab_name, orig_typo, cleaned))
                key = normalize_key(cleaned)
                if key not in seen:
                    snomed = match_snomed(cleaned, gps_by_pt)
                    tab_stats[snomed["matchStatus"]] += 1
                    overall_stats[snomed["matchStatus"]] += 1
                    seen[key] = {
                        "label": cleaned,
                        "originalTypo": orig_typo,
                        "row": r_idx + 1,
                        "col": c_idx + 1,
                        "snomed": snomed,
                    }

        total_u = len(seen)
        matched_u = total_u - tab_stats["NEEDS_REVIEW"]
        pct = (matched_u * 100.0 / total_u) if total_u else 0.0
        print(f"{tab_name:46s} | unique terms={total_u:3d} | auto-matched={matched_u:3d} ({pct:5.1f}%) | needs review={tab_stats['NEEDS_REVIEW']:3d}")

        systems.append({
            "systemName": tab_name,
            "uniqueTermCount": total_u,
            "autoMatchedCount": matched_u,
            "needsReviewCount": tab_stats["NEEDS_REVIEW"],
            "rawGrid": grid,
            "terms": list(seen.values()),
        })

    total_all = sum(overall_stats.values())
    matched_all = total_all - overall_stats["NEEDS_REVIEW"]
    print(f"\nTOTAL across 12 O/E tabs: {total_all} unique terms | {matched_all} auto-matched ({matched_all*100/total_all:.1f}%) | {overall_stats['NEEDS_REVIEW']} need clinician/AI review")
    print(f"Typo fixes applied: {len(typo_log)}")

    OUTPUT_JSON.write_text(json.dumps({
        "source": "Copy of Dr. Uttom Chacha Prescription (12 Advanced O/E Tabs)",
        "gpsBaseline": "SnomedINTL_GPSRelease_PRODUCTION_20260101T120000Z.txt",
        "summary": {
            "totalSystems": len(systems),
            "totalUniqueTerms": total_all,
            "autoMatched": matched_all,
            "needsReview": overall_stats["NEEDS_REVIEW"],
            "breakdown": dict(overall_stats),
        },
        "systems": systems,
    }, indent=2), encoding="utf-8")
    print(f"\nSaved -> {OUTPUT_JSON}")


if __name__ == "__main__":
    main()
