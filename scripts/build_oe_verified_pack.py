#!/usr/bin/env python3
"""
Builds seed/oe_clinical_signs_verified.json from:
  - seed/oe_snomed_verified_review.tsv (502 verified O/E rows + 53 SKIPs)
  - seed/oe_clinical_signs_snomed.json (12-tab rawGrid parent-child layout)
  - seed/snomed_gps_baseline.tsv (authoritative Active==1 FSN & semanticTag)
"""

import csv
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
TSV_PATH = ROOT / "seed" / "oe_snomed_verified_review.tsv"
RAW_JSON_PATH = ROOT / "seed" / "oe_clinical_signs_snomed.json"
GPS_PATH = ROOT / "seed" / "snomed_gps_baseline.tsv"
OUT_PATH = ROOT / "seed" / "oe_clinical_signs_verified.json"

SYSTEM_NORMALIZATION = {
    "General": "GENERAL",
    "Cardio vascular": "CARDIOVASCULAR",
    "Respiratory": "RESPIRATORY",
    "Abdominal": "ABDOMINAL",
    "Higher Cerebral function(Glassgow coma Score)": "NEUROLOGICAL",
    "Higher Cerebral function(MMSE Score)": "NEUROLOGICAL",
    "Cranial Nerves": "NEUROLOGICAL",
    "Motor function": "NEUROLOGICAL",
    "Sensory function": "NEUROLOGICAL",
    "Others": "NEUROLOGICAL",
    "Locomotor": "LOCOMOTOR",
    "Urogenital": "UROGENITAL",
}

OBSERVATION_METHOD_SCTIDS = {"53524009", "373620007"}


def extract_semantic_tag(fsn: str) -> str:
    open_idx = fsn.rfind("(")
    close_idx = fsn.rfind(")")
    if open_idx > 0 and close_idx == len(fsn) - 1 and close_idx > open_idx + 1:
        return fsn[open_idx + 1 : close_idx]
    return ""


def load_gps_baseline() -> dict[str, dict[str, str]]:
    gps: dict[str, dict[str, str]] = {}
    with GPS_PATH.open("r", encoding="utf-8") as f:
        next(f)  # skip header
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 4:
                continue
            cid, active, fsn, pt = parts[0], parts[1], parts[2], parts[3]
            gps[cid] = {
                "active": active,
                "fsn": fsn,
                "preferredTerm": pt,
                "semanticTag": extract_semantic_tag(fsn),
            }
    return gps


def require_active_gps(gps: dict[str, dict[str, str]], sctid: str, context: str) -> dict[str, str]:
    row = gps.get(sctid)
    if row is None:
        raise ValueError(f"SCTID {sctid} ({context}) not found in snomed_gps_baseline.tsv")
    if row["active"] != "1":
        raise ValueError(f"SCTID {sctid} ({context}) is inactive in snomed_gps_baseline.tsv")
    return row


def resolve_pick_sctid(row: dict[str, str], pick_col: str) -> str | None:
    pick = (row.get(pick_col) or "").strip()
    if pick == "SKIP":
        return None
    if pick == "1":
        return (row.get("Cand1_SCTID") or "").strip()
    if pick == "2":
        return (row.get("Cand2_SCTID") or "").strip()
    if pick == "3":
        return (row.get("Cand3_SCTID") or "").strip()
    if pick == "CUSTOM":
        return (row.get("Custom_SCTID") or "").strip()
    raise ValueError(f"Unexpected Reviewer_Pick={pick!r} for term={row.get('Term')!r}")


def normalize_systems(raw_systems: str) -> list[str]:
    result: list[str] = []
    for part in raw_systems.split(","):
        cleaned = part.strip()
        if not cleaned:
            continue
        mapped = SYSTEM_NORMALIZATION.get(cleaned)
        if mapped is None:
            raise ValueError(f"Unmapped system name: {cleaned!r}")
        if mapped not in result:
            result.append(mapped)
    return result


def build_option(label: str, sctid: str, gps: dict[str, dict[str, str]]) -> dict[str, str]:
    info = require_active_gps(gps, sctid, f"guidedSlot option '{label}'")
    return {
        "label": label,
        "sctid": sctid,
        "fsn": info["fsn"],
    }


def lookup_term_sctid(term_to_sctid: dict[str, str], *candidates: str) -> str:
    for cand in candidates:
        key = cand.strip().lower()
        if key in term_to_sctid:
            return term_to_sctid[key]
    raise KeyError(f"Could not find verified SCTID in TSV for any of {candidates}")


def build_guided_slots_map(
    term_to_sctid: dict[str, str],
    gps: dict[str, dict[str, str]],
    raw_grids: dict[str, list[list[str]]],
) -> dict[str, dict[str, Any]]:
    """
    Extracts verified dynamic guidedSlots for key parent O/E signs grounded in
    the 12-tab rawGrid parent-child layouts and verified TSV child SCTIDs.
    """
    # Confirm expected 12-tab rawGrid presence
    assert "General" in raw_grids and "Respiratory" in raw_grids and "Cranial Nerves" in raw_grids

    def opt(label: str, *tsv_keys: str) -> dict[str, str]:
        sctid = lookup_term_sctid(term_to_sctid, *(tsv_keys or (label,)))
        return build_option(label, sctid, gps)

    grade_options = [
        opt("absent (0)", "absent (0)"),
        opt("doubtful (+/-)", "doubtful (+/-)"),
        opt("mild (+)", "mild (+)"),
        opt("moderate (++)", "moderate (++)"),
        opt("severe (+++)", "severe (+++)"),
    ]

    slots: dict[str, dict[str, Any]] = {}

    # 1. General inspection signs (General rawGrid row 6-11)
    for sign in ("Jaundice", "Anaemia", "Dehydration", "Cyanosis", "Oedema"):
        slots[sign.lower()] = {
            "primaryLabel": "Grade",
            "options": grade_options,
        }

    # 2. Pulse (General / Cardiovascular rawGrid row 0-5)
    slots["pulse"] = {
        "primaryLabel": "Rhythm",
        "options": [
            opt("regular", "regular"),
            opt("reg. irregular", "reg. irregular"),
            opt("irreg. irregular", "irreg. irregular"),
            opt("bigeminy", "Bigeminy"),
        ],
        "secondaryLabel": "Volume",
        "secondaryOptions": [
            opt("normal", "normal"),
            opt("low", "low"),
            opt("high", "high"),
        ],
    }

    # 3. Respiratory parent signs (Respiratory rawGrid rows 7-24)
    slots["trachea"] = {
        "primaryLabel": "Position",
        "options": [
            opt("central", "central"),
            opt("deviated to left", "deviated to left"),
            opt("deviated to right", "deviated to right"),
        ],
    }
    slots["percussion note"] = {
        "primaryLabel": "Note",
        "options": [
            opt("normal", "normal"),
            opt("dull", "dull"),
            opt("stony dull", "stony dull"),
            opt("resonant", "resonant"),
            opt("hyperresonant", "hyperresonant"),
        ],
    }
    slots["breath sound"] = {
        "primaryLabel": "Sound",
        "options": [
            opt("normal", "normal"),
            opt("absent", "absent"),
            opt("reduced", "reduced"),
        ],
    }

    # 4. Cranial Nerves I..XII (Cranial Nerves rawGrid rows 0-42)
    slots["i(olfactory)"] = {
        "primaryLabel": "Finding",
        "laterality": ["Left", "Right"],
        "options": [
            opt("Normal", "normal"),
            opt("Anosmia", "Anosmia"),
            opt("Parosmia", "Parosmia"),
            opt("Cannot be assessed", "Cannot be assessed"),
        ],
    }
    slots["ii(optic)"] = {
        "primaryLabel": "Fundoscopy / Vision",
        "laterality": ["Left", "Right"],
        "options": [
            opt("Normal", "normal"),
            opt("Impaired", "Impaired"),
            opt("Papilledema", "Papilledema"),
            opt("Optic atrophy", "Optic atrophy"),
            opt("DM retinopathy", "DM retinopathy"),
            opt("HTN retinopathy", "HTN retinopathy"),
        ],
    }
    for cn in (
        "III(Oculomotor)",
        "IV(Trochlear)",
        "VI(Abducens)",
        "IX(Glossopharyngeal)",
        "X(Vagus)",
        "XI(Accessory)",
        "XII(Hypoglossal)",
    ):
        slots[cn.lower()] = {
            "primaryLabel": "Finding",
            "laterality": ["Left", "Right"],
            "options": [
                opt("Normal", "normal"),
                opt("Palsy", "Palsy"),
            ],
        }
    slots["v(trigeminal)"] = {
        "primaryLabel": "Motor / Sensory",
        "laterality": ["Left", "Right"],
        "options": [
            opt("Intact", "Intact"),
            opt("Impaired", "Impaired"),
        ],
    }
    slots["vii(facial)"] = {
        "primaryLabel": "Finding",
        "laterality": ["Left", "Right"],
        "options": [
            opt("Normal", "normal"),
            opt("Palsy", "Palsy"),
            opt("UMNL", "UMNL"),
            opt("LMNL", "LMNL"),
        ],
    }
    slots["viii(vestibulocochlear)"] = {
        "primaryLabel": "Hearing / Balance",
        "laterality": ["Left", "Right"],
        "options": [
            opt("Normal", "normal"),
            opt("Impaired", "Impaired"),
        ],
    }

    # 5. Deep Tendon Reflex & Plantar (Others rawGrid rows 26-40)
    slots["reflexes"] = {
        "primaryLabel": "Response",
        "laterality": ["Left", "Right", "Bilateral"],
        "options": [
            opt("Normal", "normal"),
            opt("Diminished", "diminished"),
            opt("Exaggerated", "Exaggerated"),
            opt("Absent", "absent"),
            opt("Brisk", "brisk"),
        ],
    }
    slots["plantar"] = {
        "primaryLabel": "Response",
        "laterality": ["Left", "Right", "Bilateral"],
        "options": [
            opt("Flexor", "flexor"),
            opt("Extensor", "extensor"),
            opt("Equivocal", "equivoc."),
        ],
    }

    # 6. Additional high-frequency O/E parents from the 12-tab grids
    if "raised" in term_to_sctid:
        slots["jvp"] = {
            "primaryLabel": "Level",
            "options": [
                opt("normal", "normal"),
                opt("raised", "raised"),
            ],
        }
    if "present" in term_to_sctid:
        slots["neck stiffness"] = {
            "primaryLabel": "Finding",
            "options": [
                opt("absent", "absent"),
                opt("present", "present"),
            ],
        }
        slots["clonus"] = {
            "primaryLabel": "Finding",
            "laterality": ["Left", "Right", "Bilateral"],
            "options": [
                opt("Absent", "absent"),
                opt("Present", "present"),
            ],
        }
    gait_opts = [
        lbl for lbl in ("normal", "hemiplegic", "paraplegic", "high-stepping", "festinant", "ataxic", "apraxic")
        if lbl in term_to_sctid
    ]
    if gait_opts:
        slots["gait"] = {
            "primaryLabel": "Pattern",
            "options": [opt(lbl, lbl) for lbl in gait_opts],
        }

    return slots


def main() -> None:
    gps = load_gps_baseline()
    with RAW_JSON_PATH.open("r", encoding="utf-8") as f:
        raw_json = json.load(f)
    raw_grids = {s["systemName"]: s.get("rawGrid", []) for s in raw_json.get("systems", [])}

    with TSV_PATH.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f, delimiter="\t")
        rows = list(reader)

    pick_col = next(c for c in rows[0].keys() if c.startswith("Reviewer_Pick"))
    role_col = next(c for c in rows[0].keys() if c.startswith("Secondary_Role"))

    term_to_sctid: dict[str, str] = {}
    parsed_rows: list[dict[str, Any]] = []
    skipped = 0

    for row in rows:
        sctid = resolve_pick_sctid(row, pick_col)
        if sctid is None:
            skipped += 1
            continue
        term = (row.get("Term") or "").strip()
        systems = normalize_systems(row.get("Systems") or "")
        gps_info = require_active_gps(gps, sctid, f"primarySctid for '{term}'")

        lat_sctid = (row.get("Laterality_SCTID") or "").strip() or None
        if lat_sctid:
            require_active_gps(gps, lat_sctid, f"lateralitySctid for '{term}'")

        sec_sctid = (row.get("Secondary_SCTID") or "").strip() or None
        sec_role = (row.get(role_col) or "").strip() or None
        sec_fsn = None
        if sec_sctid:
            sec_info = require_active_gps(gps, sec_sctid, f"secondarySctid for '{term}'")
            sec_fsn = sec_info["fsn"]
            if sec_role not in ("co_code", "finding_site", "qualifier"):
                raise ValueError(f"Invalid secondaryRole={sec_role!r} for '{term}'")

        fhir_target = "Observation.method" if sctid in OBSERVATION_METHOD_SCTIDS else "Observation"

        term_to_sctid[term.lower()] = sctid
        parsed_rows.append(
            {
                "term": term,
                "systems": systems,
                "primarySctid": sctid,
                "fsn": gps_info["fsn"],
                "semanticTag": gps_info["semanticTag"],
                "lateralitySctid": lat_sctid,
                "secondarySctid": sec_sctid,
                "secondaryRole": sec_role,
                "secondaryFsn": sec_fsn,
                "fhirTarget": fhir_target,
            }
        )

    guided_slots_map = build_guided_slots_map(term_to_sctid, gps, raw_grids)

    entries: list[dict[str, Any]] = []
    guided_count = 0
    for item in parsed_rows:
        entry: dict[str, Any] = {
            "term": item["term"],
            "systems": item["systems"],
            "primarySctid": item["primarySctid"],
            "fsn": item["fsn"],
            "semanticTag": item["semanticTag"],
            "fhirTarget": item["fhirTarget"],
        }
        if item["lateralitySctid"]:
            entry["lateralitySctid"] = item["lateralitySctid"]
        if item["secondarySctid"]:
            entry["secondarySctid"] = item["secondarySctid"]
            entry["secondaryRole"] = item["secondaryRole"]
            entry["secondaryFsn"] = item["secondaryFsn"]

        gs = guided_slots_map.get(item["term"].lower())
        if gs is not None:
            entry["guidedSlots"] = gs
            guided_count += 1

        entries.append(entry)

    # Fallback binary guided options for rare Lucene O/E findings outside the 502-concept pack
    fallback_slots = {
        "primaryLabel": "Finding",
        "options": [
            build_option("Present (+ve)", "52101004", gps),
            build_option("Absent (Nil)", "2667000", gps),
        ],
    }

    pack = {
        "version": "oe-verified-2026.1",
        "sourceTsv": TSV_PATH.name,
        "sourceGridJson": RAW_JSON_PATH.name,
        "totalEntries": len(entries),
        "skippedRows": skipped,
        "guidedParentCount": guided_count,
        "systems": [
            "GENERAL",
            "CARDIOVASCULAR",
            "RESPIRATORY",
            "ABDOMINAL",
            "NEUROLOGICAL",
            "LOCOMOTOR",
            "UROGENITAL",
        ],
        "fallbackGuidedSlots": fallback_slots,
        "entries": entries,
    }

    OUT_PATH.write_text(json.dumps(pack, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(
        f"Generated {OUT_PATH.relative_to(ROOT)}: "
        f"{len(entries)} verified O/E entries ({skipped} skipped), "
        f"{guided_count} parent signs with dynamic guidedSlots."
    )


if __name__ == "__main__":
    main()
