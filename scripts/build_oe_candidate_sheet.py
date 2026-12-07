#!/usr/bin/env python3
"""
Builds a doctor/reviewer-ready SNOMED CT screening spreadsheet from the
BetterHealth Advanced O/E clinical signs JSON and the 2026 SNOMED CT GPS TSV.

Inputs:
  - seed/oe_clinical_signs_snomed.json
  - seed/snomed_gps_baseline.tsv  (Active == 1 only)

Output:
  - docs/data/oe_snomed_candidates_for_review.csv
"""

from __future__ import annotations

import csv
import json
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

OE_JSON = Path("seed/oe_clinical_signs_snomed.json")
GPS_TSV = Path("seed/snomed_gps_baseline.tsv")
OUT_CSV = Path("docs/data/oe_snomed_candidates_for_review.csv")

ALLOWED_TAGS = {
    "finding",
    "observable entity",
    "disorder",
    "qualifier value",
    "body structure",
}

# Higher weight = higher priority: finding / observable entity > disorder > qualifier value > body structure
TAG_BONUS = {
    "finding": 0.10,
    "observable entity": 0.095,
    "disorder": 0.065,
    "qualifier value": 0.035,
    "body structure": 0.015,
}

# Pure layout / UI labels to drop completely
NOISE_LABELS_EXACT = {
    "input field",
    "input filed",
    "input filed /6",
    "left",
    "right",
    "inspection",
    "palpation",
    "percussion",
    "auscultation",
    "others",
    "general",
    "points",
    "name",
    "side",
    "additional findings",
    "extra findings",
    "normal or bellow option (check box)",
    "total (eye(e) +verbal( v) + motor(m))",
    "(example: ball, car, man).",
    "the examiner says three objects",
    "other joints",
    "all",
    "none",
    "-",
    "--",
}

# Explicit typo fixes (case-insensitive normalized keys)
TYPO_FIXES = {
    "bigrnimy": "Bigeminy",
    "ansomia": "Anosmia",
    "barell-shaped": "Barrel-shaped",
    "decoricate": "Decorticate",
    "decoricate response": "Decorticate response",
    "papiloedema": "Papilledema",
    "papilloedema": "Papilledema",
    "nutrion": "Nutrition",
    "conciousness": "Consciousness",
    "cachetic": "Cachectic",
    "glassgow coma score": "Glasgow coma score",
    "maculopopular": "Maculopapular",
    "enderness": "Tenderness",
    "axiliary": "Axillary",
    "palmar erythaema": "Palmar erythema",
    "leuconychia": "Leukonychia",
    "right cardotid artery": "Right carotid artery",
    "rt hypochonodrium": "Right hypochondrium",
    "lt hypochonodrium": "Left hypochondrium",
    "left hypochonodrium": "Left hypochondrium",
    "rt lumber area": "Right lumbar area",
    "lt lumber area": "Left lumbar area",
    "left lumber area": "Left lumbar area",
    "lumber spine": "Lumbar spine",
    "scollosis": "Scoliosis",
    "ill-dfined": "Ill-defined",
    "exagerrated": "Exaggerated",
    "sensory deficite": "Sensory deficit",
    "sensory deficite in dermatomal distribution": "Sensory deficit in dermatomal distribution",
    "sensory deficite in nerve distribution": "Sensory deficit in nerve distribution",
    "sensory deficite in spinal cord distribution": "Sensory deficit in spinal cord distribution",
    "hemibalismus": "Hemiballismus",
    "dysdiadokokinesi": "Dysdiadochokinesia",
    "pattelar": "Patellar",
    "inguinal lumph nodes": "Inguinal lymph nodes",
    "subcentrimetric": "Subcentimeter",
    "extraordin": "Extraordinary",
}

# UK <-> US spelling normalization rules (normalize both sides to US English for matching)
UK_TO_US_PATTERNS = [
    (re.compile(r"\bpapilloedema\b", re.I), "papilledema"),
    (re.compile(r"\boedema\b", re.I), "edema"),
    (re.compile(r"\banaemia\b", re.I), "anemia"),
    (re.compile(r"\bcolour\b", re.I), "color"),
    (re.compile(r"\bhaem", re.I), "hem"),
    (re.compile(r"\berythaema\b", re.I), "erythema"),
    (re.compile(r"\bgynae", re.I), "gyne"),
    (re.compile(r"\bdiarrhoea\b", re.I), "diarrhea"),
    (re.compile(r"\btumour\b", re.I), "tumor"),
    (re.compile(r"\blocalised\b", re.I), "localized"),
    (re.compile(r"\bappendicectomy\b", re.I), "appendectomy"),
    (re.compile(r"\bcaesarian\b", re.I), "cesarean"),
    (re.compile(r"\bhyperaesthetic\b", re.I), "hyperesthetic"),
    (re.compile(r"\bdysaesthetic\b", re.I), "dysesthetic"),
]

# Clinical synonyms / medical abbreviation expansions (all resolved strictly against GPS TSV)
CLINICAL_ALIASES = {
    "weight": "body weight",
    "pigeon chest": "pectus carinatum",
    "htn retinopathy": "hypertensive retinopathy",
    "dm retinopathy": "diabetic retinopathy",
    "barrel-shaped": "barrel chest",
    "rickety rosary": "rachitic rosary",
    "bigeminy": "bigeminal pulse",
    "papilledema": "optic disc edema",
    "anosmia": "loss of sense of smell",
    "breathless": "dyspnea",
    "oral thrush": "oral candidiasis",
    "angular stomatitis": "angular cheilitis",
    "aphthous ulcer": "aphthous ulcer of mouth",
    "rash": "eruption of skin",
    "dull": "dullness on percussion",
    "stony dull": "stony dullness on percussion",
    "resonant": "normal resonance on percussion",
    "hyperresonant": "hyperresonance on percussion",
    "jvp": "jugular venous pressure",
    "gcs": "glasgow coma scale",
    "glasgow coma score": "glasgow coma scale",
    "corn. refl": "corneal reflex",
    "umnl": "upper motor neuron lesion",
    "lmnl": "lower motor neuron lesion",
    "periph. pulses": "peripheral pulse",
    "post. tibial": "posterior tibial pulse",
    "dorsalis pedis": "dorsalis pedis pulse",
    "reg. irregular": "regularly irregular pulse",
    "irreg. irregular": "irregularly irregular pulse",
    "s1": "first heart sound",
    "s2": "second heart sound",
    "s3": "third heart sound",
    "s4": "fourth heart sound",
    "decorticate response": "decorticate posture",
    "decerebrate response": "decerebrate posture",
    "absent (0)": "absent",
    "doubtful (+/-)": "equivocal",
    "mild (+)": "mild",
    "moderate (++)": "moderate",
    "severe (+++)": "severe",
    "depressed": "depressed mood",
    "reduced": "decreased",
    "abduc.": "abduction",
    "oppos.": "opposition",
    "plantar flex.": "plantar flexion",
    "equivoc.": "equivocal",
    "maxil": "maxillary nerve",
    "mandib": "mandibular nerve",
    "ophth": "ophthalmic nerve",
    "crepitations": "crackle",
    "rhonchi": "rhonchus",
    "morbid obese": "morbid obesity",
    "fingers clubbed": "clubbing of finger",
    "flapping tremor": "asterixis",
    "neck stiffness": "stiff neck",
    "past-pointing": "dysmetria",
    "fasciculations +": "fasciculation",
    "u limb paralysis": "paralysis of upper limb",
    "l limb paralysis": "paralysis of lower limb",
    "u limb paresis": "paresis of upper limb",
    "l limb paresis": "paresis of lower limb",
    "rt lat. bending": "right lateral bending",
    "lt lat. bending": "left lateral bending",
    "s-i joint": "sacroiliac joint",
    "right s-i joint": "right sacroiliac joint",
    "left s-i joint": "left sacroiliac joint",
    "cmc": "carpometacarpal joint",
    "mcp": "metacarpophalangeal joint",
    "mcps": "metacarpophalangeal joint",
    "mtp": "metatarsophalangeal joint",
    "mtps": "metatarsophalangeal joint",
    "pip": "proximal interphalangeal joint",
    "pips": "proximal interphalangeal joint",
    "tmt": "tarsometatarsal joint",
    "tmts": "tarsometatarsal joint",
}

TOKEN_ABBREV = {
    "rt": "right",
    "lt": "left",
    "intercost": "intercostal",
    "sp": "space",
    "post": "posterior",
    "periph": "peripheral",
    "lat": "lateral",
    "htn": "hypertensive",
    "dm": "diabetic",
    "u": "upper",
    "l": "lower",
}

STOPWORDS = {"of", "in", "on", "to", "the", "a", "an", "and", "or", "with", "over"}

CRANIAL_NERVE_RE = re.compile(
    r"^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\s*\(\s*([^)]+?)\s*\)$",
    re.I,
)
NUMERIC_RE = re.compile(r"^\d+(?:\.\d+)?$")
TAG_RE = re.compile(r"\(([^()]+)\)\s*$")
WORD_RE = re.compile(r"[a-z0-9]+")


@dataclass(slots=True)
class Concept:
    cid: str
    fsn: str
    pt: str
    tag: str
    pt_norm: str
    pt_us: str
    tokens: frozenset[str]
    content_tokens: frozenset[str]
    pt_len: int


def collapse_ws(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip())


def normalize_key(text: str) -> str:
    return collapse_ws(text).lower()


def uk_to_us(text: str) -> str:
    out = text
    for pat, repl in UK_TO_US_PATTERNS:
        out = pat.sub(repl, out)
    return out


def tokenize(text: str, expand_abbrev: bool = False) -> list[str]:
    toks = WORD_RE.findall(text.lower())
    if expand_abbrev:
        toks = [TOKEN_ABBREV.get(t, t) for t in toks]
    return toks


def is_noise_term(raw_label: str) -> bool:
    norm = normalize_key(raw_label)
    if not norm:
        return True
    if NUMERIC_RE.match(norm):
        return True
    if norm in NOISE_LABELS_EXACT:
        return True
    if norm.startswith("input field") or norm.startswith("input filed"):
        return True
    return False


def clean_term_label(raw_label: str) -> tuple[str, str | None]:
    """Return (cleaned_display_label, note_if_typo_fixed)."""
    collapsed = collapse_ws(raw_label)
    key = collapsed.lower()
    if key in TYPO_FIXES:
        fixed = TYPO_FIXES[key]
        if fixed.lower() != key:
            return fixed, f"Typo fixed from '{collapsed}'"
        return fixed, None
    return collapsed, None


def extract_search_queries(display_term: str) -> tuple[list[str], bool]:
    """
    Build ordered search query variants for a cleaned O/E term.
    Returns (queries, prefer_body_structure).

    Does NOT blindly strip parentheticals. For Cranial Nerve labels like
    'I(Olfactory)', extracts 'Olfactory nerve' and 'Olfactory nerve structure'.
    """
    prefer_body_structure = False
    queries: list[str] = []

    m = CRANIAL_NERVE_RE.match(display_term.strip())
    if m:
        nerve_name = collapse_ws(m.group(1))
        prefer_body_structure = True
        queries.append(f"{nerve_name} nerve structure")
        queries.append(f"{nerve_name} nerve")
        return queries, prefer_body_structure

    base = normalize_key(display_term)
    us_base = normalize_key(uk_to_us(base))

    if base in CLINICAL_ALIASES:
        queries.append(CLINICAL_ALIASES[base])
    if us_base in CLINICAL_ALIASES and CLINICAL_ALIASES[us_base] not in queries:
        queries.append(CLINICAL_ALIASES[us_base])

    if us_base not in queries:
        queries.append(us_base)
    if base not in queries:
        queries.append(base)

    # Expanded abbreviation variant (e.g. 'rt iliac fossa' -> 'right iliac fossa')
    exp_tokens = tokenize(us_base, expand_abbrev=True)
    exp_str = " ".join(exp_tokens)
    if exp_str and exp_str not in queries:
        queries.append(exp_str)

    return queries, prefer_body_structure


def load_gps_index() -> tuple[list[Concept], dict[str, list[int]], dict[str, list[int]]]:
    """
    Load Active == 1 concepts in ALLOWED_TAGS from seed/snomed_gps_baseline.tsv.
    Returns:
      - concepts: list[Concept]
      - exact_pt_map: normalized US PT -> list of concept indices
      - token_index: token -> list of concept indices
    """
    concepts: list[Concept] = []
    exact_pt_map: dict[str, list[int]] = defaultdict(list)
    token_index: dict[str, list[int]] = defaultdict(list)

    with GPS_TSV.open("r", encoding="utf-8") as f:
        next(f)  # header
        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) < 4 or parts[1] != "1":
                continue
            cid, _, fsn, pt = parts[0], parts[1], parts[2], parts[3]
            m = TAG_RE.search(fsn)
            tag = m.group(1) if m else ""
            if tag not in ALLOWED_TAGS:
                continue

            pt_norm = normalize_key(pt)
            pt_us = normalize_key(uk_to_us(pt_norm))
            toks = frozenset(tokenize(pt_us))
            content_toks = frozenset(t for t in toks if t not in STOPWORDS) or toks

            idx = len(concepts)
            concepts.append(
                Concept(
                    cid=cid,
                    fsn=fsn,
                    pt=pt,
                    tag=tag,
                    pt_norm=pt_norm,
                    pt_us=pt_us,
                    tokens=toks,
                    content_tokens=content_toks,
                    pt_len=len(pt),
                )
            )
            exact_pt_map[pt_us].append(idx)
            if pt_norm != pt_us:
                exact_pt_map[pt_norm].append(idx)

            for tok in content_toks:
                token_index[tok].append(idx)

    return concepts, exact_pt_map, token_index


def score_candidate(
    query: str,
    q_tokens: frozenset[str],
    q_content: frozenset[str],
    concept: Concept,
    prefer_body_structure: bool,
    is_exact: bool,
) -> float:
    tag_bonus = TAG_BONUS[concept.tag]
    if prefer_body_structure and concept.tag == "body structure":
        tag_bonus = 0.14

    # Concise-term preference: shorter preferred terms get a small edge
    concise_bonus = 0.06 / (1.0 + 0.03 * max(0, concept.pt_len - len(query)))

    if is_exact:
        return 2.0 + tag_bonus + concise_bonus

    # Token Jaccard & recall on content tokens
    inter = len(q_content & concept.content_tokens)
    union = len(q_content | concept.content_tokens)
    jaccard = inter / union if union else 0.0
    recall = inter / len(q_content) if q_content else 0.0

    # Prefix similarity (string-level + token-level prefix matching)
    c_str = concept.pt_us
    if c_str.startswith(query) or query.startswith(c_str):
        prefix_sim = min(len(query), len(c_str)) / max(len(query), len(c_str), 1)
    else:
        prefix_sim = 0.0

    token_prefix_hits = 0.0
    if q_content and concept.content_tokens:
        for qt in q_content:
            if len(qt) >= 3:
                if any(ct.startswith(qt) or qt.startswith(ct) for ct in concept.content_tokens):
                    token_prefix_hits += 1.0
        token_prefix_ratio = token_prefix_hits / len(q_content)
    else:
        token_prefix_ratio = 0.0

    seq_sim = SequenceMatcher(None, query, c_str).ratio()

    score = (
        0.42 * jaccard
        + 0.28 * recall
        + 0.14 * max(prefix_sim, token_prefix_ratio * 0.85)
        + 0.16 * seq_sim
        + tag_bonus
        + concise_bonus
    )
    return score


def rank_candidates(
    display_term: str,
    concepts: list[Concept],
    exact_pt_map: dict[str, list[int]],
    token_index: dict[str, list[int]],
    top_k: int = 3,
) -> tuple[str, float, list[Concept]]:
    queries, prefer_body_structure = extract_search_queries(display_term)

    best_score_by_idx: dict[int, float] = {}
    has_exact_match = False

    # 1. Exact Preferred Term matches (including UK<->US & explicit clinical aliases)
    for q_rank, q in enumerate(queries):
        q_us = normalize_key(uk_to_us(q))
        exact_indices = exact_pt_map.get(q_us, [])
        if exact_indices:
            has_exact_match = True
            q_toks = frozenset(tokenize(q_us))
            q_content = frozenset(t for t in q_toks if t not in STOPWORDS) or q_toks
            # Slight tie-breaker favoring earlier/primary query variant
            q_bonus = 0.02 * max(0, 3 - q_rank)
            for idx in exact_indices:
                sc = score_candidate(
                    q_us, q_toks, q_content, concepts[idx], prefer_body_structure, is_exact=True
                ) + q_bonus
                if sc > best_score_by_idx.get(idx, -1.0):
                    best_score_by_idx[idx] = sc

    # 2. Inverted-index candidate retrieval for token/prefix overlap
    for q_rank, q in enumerate(queries):
        q_us = normalize_key(uk_to_us(q))
        q_toks = frozenset(tokenize(q_us))
        q_content = frozenset(t for t in q_toks if t not in STOPWORDS) or q_toks
        if not q_content:
            continue

        # Gather candidate concept indices sharing at least one content token
        cand_counts: Counter[int] = Counter()
        for tok in q_content:
            for idx in token_index.get(tok, ()):
                cand_counts[idx] += 1

        # If a single-token/abbreviated query had few exact token hits, also check prefix tokens
        if not cand_counts and len(q_content) <= 2:
            for tok in q_content:
                if len(tok) >= 4:
                    for indexed_tok, idxs in token_index.items():
                        if indexed_tok.startswith(tok):
                            for idx in idxs[:200]:
                                cand_counts[idx] += 1

        if not cand_counts:
            continue

        # Pre-filter to top 600 by shared token count (and shortest PT on ties) for speed
        if len(cand_counts) > 600:
            pool = sorted(
                cand_counts.keys(),
                key=lambda i: (-cand_counts[i], concepts[i].pt_len),
            )[:600]
        else:
            pool = list(cand_counts.keys())

        q_penalty = 0.01 * q_rank
        for idx in pool:
            if idx in best_score_by_idx and best_score_by_idx[idx] >= 2.0:
                continue
            sc = score_candidate(
                q_us, q_toks, q_content, concepts[idx], prefer_body_structure, is_exact=False
            ) - q_penalty
            if sc > best_score_by_idx.get(idx, -1.0):
                best_score_by_idx[idx] = sc

    ranked_indices = sorted(
        best_score_by_idx.keys(),
        key=lambda i: (-best_score_by_idx[i], concepts[i].pt_len, concepts[i].cid),
    )[:top_k]

    top_concepts = [concepts[i] for i in ranked_indices]
    top_score = best_score_by_idx[ranked_indices[0]] if ranked_indices else 0.0

    if has_exact_match and top_score >= 2.0:
        confidence = "HIGH"
    elif top_score >= 0.68:
        confidence = "MEDIUM"
    else:
        confidence = "LOW"

    return confidence, top_score, top_concepts


def load_and_clean_oe_terms() -> tuple[int, list[dict[str, Any]]]:
    """
    Read seed/oe_clinical_signs_snomed.json, filter out noise/numeric cells,
    apply typo fixes, and deduplicate identical normalized terms across all 12 tabs.
    """
    data = json.loads(OE_JSON.read_text(encoding="utf-8"))
    raw_count = 0
    dedup: dict[str, dict[str, Any]] = {}

    for sys_obj in data.get("systems", []):
        sys_name = sys_obj["systemName"]
        for item in sys_obj.get("terms", []):
            raw_count += 1
            raw_label = str(item.get("label", "")).strip()
            if is_noise_term(raw_label):
                continue

            cleaned, note = clean_term_label(raw_label)
            if is_noise_term(cleaned):
                continue

            # Deduplicate by normalized UK->US key (so e.g. 'Oedema' & 'Edema' merge cleanly)
            dedup_key = normalize_key(uk_to_us(cleaned))
            if dedup_key not in dedup:
                dedup[dedup_key] = {
                    "term": cleaned,
                    "systems": [sys_name],
                    "notes": [note] if note else [],
                }
            else:
                if sys_name not in dedup[dedup_key]["systems"]:
                    dedup[dedup_key]["systems"].append(sys_name)
                if note and note not in dedup[dedup_key]["notes"]:
                    dedup[dedup_key]["notes"].append(note)

    return raw_count, list(dedup.values())


def main() -> None:
    concepts, exact_pt_map, token_index = load_gps_index()
    raw_count, unique_terms = load_and_clean_oe_terms()

    rows: list[dict[str, Any]] = []
    tier_counts: Counter[str] = Counter()

    for entry in unique_terms:
        term = entry["term"]
        systems_str = ", ".join(entry["systems"])
        notes_str = "; ".join(entry["notes"])

        conf, top_score, cands = rank_candidates(term, concepts, exact_pt_map, token_index, top_k=3)
        tier_counts[conf] += 1

        row = {
            "Systems": systems_str,
            "Term": term,
            "Confidence": conf,
            "Cand1_SCTID": cands[0].cid if len(cands) > 0 else "",
            "Cand1_FSN": cands[0].fsn if len(cands) > 0 else "",
            "Cand2_SCTID": cands[1].cid if len(cands) > 1 else "",
            "Cand2_FSN": cands[1].fsn if len(cands) > 1 else "",
            "Cand3_SCTID": cands[2].cid if len(cands) > 2 else "",
            "Cand3_FSN": cands[2].fsn if len(cands) > 2 else "",
            "Reviewer_Pick (1/2/3/CUSTOM/SKIP)": "",
            "Custom_SCTID": "",
            "Notes": notes_str,
            "_score": top_score,
        }
        rows.append(row)

    conf_order = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
    rows.sort(key=lambda r: (conf_order[r["Confidence"]], -r["_score"], r["Term"].lower()))

    fieldnames = [
        "Systems",
        "Term",
        "Confidence",
        "Cand1_SCTID",
        "Cand1_FSN",
        "Cand2_SCTID",
        "Cand2_FSN",
        "Cand3_SCTID",
        "Cand3_FSN",
        "Reviewer_Pick (1/2/3/CUSTOM/SKIP)",
        "Custom_SCTID",
        "Notes",
    ]

    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    with OUT_CSV.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for r in rows:
            writer.writerow({k: r[k] for k in fieldnames})

    print(f"Indexed {len(concepts):,} active GPS concepts across {len(ALLOWED_TAGS)} semantic tags.")
    print(f"Raw O/E terms: {raw_count} -> Filtered unique clinical terms: {len(rows)}")
    print(
        f"Confidence breakdown: "
        f"HIGH={tier_counts['HIGH']} | MEDIUM={tier_counts['MEDIUM']} | LOW={tier_counts['LOW']}"
    )
    print(f"Saved -> {OUT_CSV}\n")

    sanity_terms = [
        "I(Olfactory)",
        "II(Optic)",
        "Weight",
        "Jaundice",
        "Pigeon chest",
        "HTN retinopathy",
    ]
    by_term = {r["Term"].lower(): r for r in rows}
    print("Sanity check (Top-1 candidates):")
    for st in sanity_terms:
        r = by_term.get(st.lower())
        if not r:
            print(f"  [MISSING] {st}")
        else:
            print(
                f"  {r['Term']:18s} | {r['Confidence']:6s} | "
                f"{r['Cand1_SCTID']:12s} | {r['Cand1_FSN']}"
            )


if __name__ == "__main__":
    main()
