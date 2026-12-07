# SNOMED CT Clinical Search & Bangladesh OPD HPI Engine

## Architecture, Evaluation & Staged PoC Specification (v2.4 — Data-Driven eRx Edition)

**Author:** Khondoker Tanvir Hossain  
**Last Updated:** December 5, 2026

## 1. Executive Summary & Problem Statement

Standard terminology browsers—such as the official [SNOMED CT Browser](https://browser.ihtsdotools.org/) powered by Snowstorm—and default full-text search engines (out-of-the-box Elasticsearch BM25) are built for medical coders browsing a static dictionary, not busy clinicians documenting an encounter in real time.

In high-volume Bangladesh Outpatient Departments (OPDs), encounters range from high-density 7–10 minute consultations—where coding precision and low cognitive load are paramount—to rapid 3–5 minute visits. While ambient speech-to-text (STT) promises hands-free documentation, ambient voice capture frequently breaks down in South Asian OPDs due to loud background noise, missing microphones, local English accents, or patient privacy concerns. Clinicians must have a bulletproof, keyboard-first search engine as a primary input mechanism or reliable fallback.

* **Flat Dictionary Overload:** Searching a symptom returns hundreds of pre-coordinated strings instead of guiding the doctor step-by-step from a clinical root (e.g., *Obstruction*) to anatomical site (*Nose*) to cause (*Foreign body / Pin*), or suggesting co-occurring OPD symptoms (*Fever* → *Headache*, *Body ache*, *Cough*).
* **BM25 Ranking Mismatch:** Standard text scoring ranks obscure 10-word genetic syndromes alongside core complaints, ignores UI box context (*Chief Complaint* vs. *Reason for Encounter* vs. *Diagnosis*), fails on partial word prefixes while typing, and lacks per-doctor or seasonal usage memory.
* **Pre-Coordination Gaps in HPI:** Subjective Chief Complaints and History of Present Illness (HPI) combine clinical findings with objects, duration, onset, and narrative context (e.g., *"Obstruction in nose due to a pin for 2 hours"*) that no single pre-coordinated SNOMED CT concept captures completely.
* **South Asian Clinical English Reality:** Patients and doctors communicate in a rapid blend of South Asian clinical English (*"loose motion"*, *"acidity"*, *"burning micturition"*, *"giddiness"*) and medical shorthand (*"C/O"*, *"H/O RTA"*, *"K/C/O HTN"*, *"LBP"*, *"SOB"*). Doctors type exclusively in English and medical shorthand. Vernacular Banglish and Bangla script are explicitly out of scope, while South Asian clinical English expressions are transparently bound to formal SNOMED CT concepts.

### Core Objective

Design, benchmark, and clinically evaluate a **sub-10ms server (sub-150ms end-to-end render), keyboard-first Clinical HPI, Reason-for-Encounter (RFE) & Diagnosis Search Engine** over the verified **193,232 active clinical SNOMED CT Global Patient Set (GPS 2026-01-01)** index that feels like IDE IntelliSense + Google Autocomplete:

* **Latency & Rendering SLA:** Guarantees Server P95 < 10 ms and End-to-End Keystroke-to-Render P95 < 150 ms on simulated clinic Wi-Fi (80 ms RTT).
* **Offline Prefix-Replay Benchmark:** Evaluates candidate retrieval offline over 300–500 de-identified, doctor-labeled Bangladesh OPD prescription lines, reporting MRR@8 and Keystrokes-to-#1 across exact, prefix, phonetic, and fuzzy queries.
* **Clinician A/B Evaluation:** Measures 5 doctors across 30 standardized clinical vignettes per doctor (15 `PLAIN`, 15 `GUIDED`, randomized crossover order) comparing `mode=PLAIN` (ranked concept autocomplete) vs. `mode=GUIDED` (autocomplete + lean 2–3 optional slots) on seconds/complaint, total keystrokes, In-Session Coding Rate (%), accuracy, and SUS usability preference.

## 2. Core Architectural Principles

### 2.1 Decouple Interface Terminology from Reference Terminology

Clinicians should never be forced to memorize SNOMED CT's Fully Specified Names (FSNs) or pre-coordinated concept structures.

* **Interface Terminology (Clinician-Facing):** High-frequency South Asian clinical English expressions, acronyms, and shorthand doctors naturally write (*"loose motion"*, *"acidity"*, *"burning micturition"*, *"H/O RTA"*, *"LBP"*, *"SOB"*), rendered transparently with `matchedSynonym` feedback badges. When a vernacular term like *"acidity"* maps to distinct clinical entities, Top-8 results surface explicit disambiguation badges (e.g., `16331000 | Heartburn` vs. `162031009 | Dyspepsia`).
* **Reference Terminology (System-Facing):** Standardized SNOMED CT Concept IDs (SCTID) and compositional slot values stored silently in the EHR payload.

### 2.2 Dual-Engine Autocomplete + Co-Occurrence Architecture

Just like modern search bars separate query completion from document retrieval, the search engine coordinates dual interaction modes toggled via a feature flag (`mode=PLAIN | GUIDED`):

* **Engine A — Intra-Symptom Slot, Co-Occurrence & Cross-Section Predictor:**
  * *Intra-symptom (Guided Mode — 2-Tier Progressive Disclosure):* When `mode=GUIDED`, surfaces a lean primary strip capped at **2–3 visible optional slot rows** (`Site`, `Cause/Character/Radiation`, `Duration/Laterality`) anchored on the **EDA-proven qualified OPD roots** (40.8% of real C/C entries are qualified: *Joint/Limb pain*, *Headache*, *Dizziness/Vertigo*, *Low back pain*, *Seizure/Convulsion*, *Weakness*, *Tingling/Paresthesia*, *Neck pain*, *Memory impairment*, *Burning sensation*, plus *Nasal obstruction*). Additional SNOMED MRCM-valid attributes (e.g., `Severity`, `Onset`, `Episodicity`) stay collapsed behind a **`+ More`** chip (never cluttering the default strip) and auto-promote/demote based on real `slot_transitions` click rate (≥ 15% → primary strip; < 3% → collapsed). Free typing or pressing `Enter` immediately skips any or all slots without blocking.
  * *Intra-section Co-Occurrence & Pertinent Negatives:* When the query box is empty after committing an item, surfaces `nextSymptomChips[]` (e.g., `[Fever]` → `Headache`, `Body ache`, `Cough`; `[Phonophobia]` → `Photophobia`; `[No convulsion]` → `No incontinence`; `On Examination` pertinent negatives like `Fundus: normal`, `No focal neurological signs`, `DTR: normal`).
  * *Cross-Section Pre-Warming:* Committed items in `C/C List` automatically pre-warm `Investigation` and `Diagnosis` before the doctor types (e.g., `Low back pain + Lt lower limb radiation` → `MRI of L/S spine` in Investigation and `Lumbosacral radiculopathy (Lt)` in Diagnosis; `Memory impairment (progressive)` → `MRI of brain` + `Dementia`).
  * *1-Click Compound Macro Expansion:* High-frequency multi-concept clinic shorthand (e.g., `HTN + DM`, observed 473× in real prescriptions) expands in 1 click into **multiple separate SNOMED CT items** (`Hypertension` + `Diabetes mellitus`).
* **Engine B — Two-Stage Ranked Concept Resolver (L1 Lucene + L2 Java Re-Ranker):**
  * In both `PLAIN` and `GUIDED` modes, Engine B continuously resolves query tokens, active facet chips, and the active **5-section BetterHealth eRx `uiContext`** (`CHIEF_COMPLAINT`, `MEDICAL_HISTORY`, `ON_EXAMINATION`, `INVESTIGATION`, `DIAGNOSIS`) against all **193,232 active clinical GPS concepts** using an L1 Lucene NRT index paired with an L2 in-memory re-ranker.

### 2.3 Standards-Compliant HL7 FHIR R4 Modeling, Canonical Promotion & Medico-Legal Safety

Every Chief Complaint, RFE, and HPI entry is mapped strictly to HL7 FHIR R4 specifications:

* **Strict `CodeableConcept.coding[]` Semantic Rule & Compound Macro Expansion:** Placing distinct clinical concepts (e.g., `232209000 | Nasal obstruction` + `19227008 | Foreign body`, or `38341003 | Hypertension` + `73211009 | Diabetes mellitus`) inside a single `CodeableConcept.coding[]` array is strictly prohibited by HL7 FHIR. The `coding[]` array is reserved exclusively for translations of the exact same concept across different code systems (e.g., SNOMED CT + ICD-11). Compound shorthand macros (`HTN + DM`) MUST expand into separate FHIR `Condition` resources in 1 click.
* **Resource-Type Routing Across the 5 eRx Sections:** `CHIEF_COMPLAINT` and `DIAGNOSIS` map to `Condition`; `MEDICAL_HISTORY` routes across 5 FHIR-native sub-categories—**Chronic/Past Medical** (`Condition` with `Known/Resolved` + `years`), **Surgical/Procedure** (`Procedure` with `year`), **Allergy & Intolerance** (`AllergyIntolerance` over GPS `substance`/`medicinal product` with `Reaction` + `Severity` + `NKDA` shortcut), **Family History** (`FamilyMemberHistory` with `Relative`), and **Social/Lifestyle** (`Observation` with `Current/Ex/Never`)—plus the existing Drug DB (`MedicationStatement`); `ON_EXAMINATION` maps to `Observation` (powered by the unified 12-system O/E SNOMED knowledge pack); `INVESTIGATION` maps to `ServiceRequest` / `Procedure`; RFE encounters (`390906007 | Follow-up encounter (procedure)`) map to `Encounter.reasonCode`—never `Condition.code`.
* **Strict Lexical Promotion Rule (No Diagnostic Auto-Promotion in `C/C List`):** Automatic canonical promotion inside `C/C List` is **strictly restricted to 100% logically equivalent SNOMED pre-coordinations** with zero diagnostic inference (e.g., `[Obstruction]` + `[Site: Nose]` + `[Cause: Foreign body]` → `74699008 | Foreign body in nose`, or `[Low back pain]` + `[Localized lumbar]` + `[Mechanical]` → `279040009 | Mechanical low back pain`). Symptom combinations that merely *correlate* with a disease (e.g., `Headache + Unilateral + Throbbing` → `Migraine`, or `Low back pain + Lt lower limb radiation` → `Lumbosacral radiculopathy`) MUST NEVER auto-promote inside `C/C List`; they remain coded as the subjective symptom (`25064002 | Headache`, `279039007 | Low back pain`) with their part-of-speech SNOMED codes, and surface the correlated disease ONLY as an explicit 1-click suggestion chip (`crossSectionChips[]`) in the `Diagnosis` tab so the clinician decides. `Condition.bodySite` MUST contain a valid SNOMED anatomical body structure (`<<442083009`, e.g., `45206002 | Nasal structure`), never a bare laterality qualifier (`24028007 | Right`) alone; laterality is attached via a lateralized body-structure concept or standard FHIR laterality qualifier extension. Duration populates `Condition.onsetString`, and secondary symptoms populate separate `Condition` / `Observation` resources or `Condition.evidence`.
* **Escape Hatch & Medico-Legal Guard (Decoupled from `Condition.verificationStatus`):** Free-text escape hatch commits save `Condition.code.text` (or `Encounter.reasonCode.text`) immediately in 0 ms with `coding: []`. Asynchronous AI candidate mappings are stored strictly in the terminology curation queue (`unmapped_terms_log` with `mapping_status = PENDING_REVIEW`) and NEVER written into a patient's `Condition.code` or conflated with `Condition.verificationStatus = provisional` (which denotes clinical diagnostic uncertainty, not terminology-admin review status). Overall system efficiency is evaluated via the **In-Session Coding Rate (%)**—the percentage of encounters committed with structured SNOMED CT codes during the visit.

## 3. Data Strategy & SNOMED CT Licensing (PoC vs. Production)

| Dimension | Phase 1: Verified 2026 GPS PoC | Phase 2/3: Production EHR |
| :---- | :---- | :---- |
| **SNOMED Source** | **Expanded 2026 GPS + Seed (Verified):** 75 curated Bangladesh OPD JSON concepts + SNOMED CT Global Patient Set (`SnomedINTL_GPSRelease_PRODUCTION_20260101T120000Z.txt`, `CC BY-ND 4.0`, 429,674 total / 378,553 active rows) filtered strictly to `Active == 1` and clinical semantic tags (`{disorder, event, finding, procedure, situation}`) = **193,232 active clinical concepts** (`91,663` disorder, `56,722` procedure, `36,453` finding, `5,081` situation, `3,313` event). Full real-world distractor scale out of the box—no synthetic padding required. | Full SNOMED CT International Edition RF2 Release via [SNOMED MLDS](https://mlds.ihtsdotools.org/). Note: Bangladesh is classified by the World Bank as a Lower-Middle Income Economy; production deployment requires a commercial Band C Affiliate License (~$652/year per institution, unless a formal country fee waiver is granted by SNOMED International) plus annual usage statement filings. Non-commercial PoC testing under GPS `CC BY-ND 4.0` remains royalty-free. |
| **Domain Coverage** | Findings, Disorders, Events, RFE Procedures (*wound dressing*, *immunization*), and Explicit Context Situations (*follow-up visit*, *prescription refill*) | Active descendants across `<<404684003 | Clinical finding` (120,000+ concepts), `<<272379006 | Event`, `<<71388002 | Procedure` (RFE subset), and `<<243796009 | Situation`, prioritized via `BD_OPD_CORE`, `CORE Problem List`, and `GPS` refset boosts |
| **Graph & Demographic Metadata** | Curated explicit facets (`findingSite`, `possibleCauses`, `qualifiers`) on the 75 seed concepts + `semantic_tag` parsed from GPS FSN parenthetical suffixes + lightweight FSN/tag demographic rules | Automated extraction of `Finding site`, `Associated morphology`, transitive-closure `ancestors` bitmaps, and MRCM age/sex domain rules from RF2 via Snowstorm or Hermes |
| **Search Infrastructure** | Single Spring Boot 4.1 (`4.1.1`) service on Java 25 LTS: embedded Near-Real-Time (NRT) Apache Lucene (`10.6.0`) L1 index via `SearcherManager` (`MMapDirectory`) + Java `ConcurrentHashMap` L2 re-ranker + SQLite JDBC async store | Snowstorm (Spring Boot + Elasticsearch) or Hermes terminology microservice + Redis ZSET real-time L2 scoring store |

**Technical Note on Ingestion & Memory Footprint:** `GpsAndSeedLoader.java` filters the 2026-01-01 GPS TSV (`40 MB`, `429,674` rows) to `Active == 1` and clinical semantic tags `{finding, disorder, event, procedure, situation}` (**193,232 concepts**). Using Lucene's `MMapDirectory` backed by OS page cache (rather than JVM-heap `ByteBuffersDirectory`) keeps GC pressure minimal under NRT synonym updates while preserving sub-millisecond read latency (~65–75 MB on disk/page cache). GPS `CC BY-ND 4.0` licensing permits royalty-free internal research and evaluation; production EHR rollout transitions to an official MLDS affiliate license.

### 3.1 Prescription Corpus Mining & Gold Evaluation Pipeline

To ensure search ranking reflects real-world clinical documentation rather than synthetic assumptions, the data strategy incorporates a 3-stage corpus mining pipeline:

1. **De-identification & Chronological Split (Zero Data Leakage):** Extract and scrub patient identifiers from historical OPD prescriptions, then split each doctor's prescriptions **chronologically** (oldest **80% Mining Split** for frequency/co-occurrence/slot mining; newest **20% Held-Out Split** strictly reserved for offline evaluation). *(Doctor 1 Neurology OPD completed: 4,009 Rx → 3,207 mining / 802 held-out in `seed/holdout_20pct_raw.jsonl`, EDA report in `docs/data/opd_eda_report.md`, 76–78% temporal Top-50 habit stability; Doctor 2 General Medicine export to be merged when collected.)*
2. **Expert Gold Standard Labeling:** A team clinician manually maps 300–500 held-out prescription lines (from the 20% holdout) to exact SNOMED CT Concept IDs. Trailing narrative text (e.g., duration, severity) is trimmed to isolate the target symptom string for character-by-character prefix replay evaluation (measuring MRR@8 and Keystrokes-to-#1).
3. **Static Frequency, Co-Occurrence & Cross-Section Mining:** The 80% mining split is mined to extract static clinical priors (split into `doctor_prior` vs. `global_opd_prior`, populated into Lucene `FeatureField("prior", "clinical_weight", weight)` and mirrored in L2), regional shorthand, intra-section co-occurrence pairs, cross-section `C/C → Investigation / Diagnosis` pairs, and qualified `GUIDED` slot roots.

### 3.2 CI Seed & Reference Terminology Integrity Check

To prevent invalid Concept IDs or outdated terms from entering the seed dataset, an automated CI unit test (`SeedGpsIntegrityTest.java`) executes on every build. It verifies that every concept in `bd_opd_snomed_seed.json` exists in the 2026-01-01 GPS baseline (`seed/snomed_gps_baseline.tsv`), has `Active == 1`, and matches its exact GPS FSN and semantic tag verbatim.

## 4. Two-Stage Search Indexing, Safe Fuzzy Matching & Ranking Design

### 4.1 Flattened Concept Document Schema & Lucene Near-Real-Time Indexing

Concept documents are indexed at startup into an embedded Lucene `MMapDirectory` index managed via `SearcherManager`. Live synonym teaching persists the alias to SQLite (`taught_synonyms`) so it survives JVM restarts, then calls `IndexWriter.updateDocument()` followed by `SearcherManager.maybeRefreshBlocking()` to make newly taught aliases instantly searchable in Near-Real-Time (NRT):

* `concept_id`: Official SNOMED CT identifier (`"232209000"`).
* `preferred_term`: Clean clinical display label (`"Nasal obstruction"`).
* `fsn`: Full SNOMED CT Fully Specified Name (`"Nasal obstruction (disorder)"`).
* `root_kernel`: Core symptom/finding root (`"Obstruction"`, populated on curated seed concepts).
* `semantic_tag`: Extracted from FSN suffix (`"finding"`, `"disorder"`, `"event"`, `"procedure"`, `"situation"`).
* `refsets`: Membership priors (`["BD_OPD_CORE", "GPS"]` vs. baseline `["GPS"]`).
* `synonyms`: Official synonyms + South Asian clinical English expressions (kept individually inspectable to populate `matchedSynonym`).
* `shorthand`: Dedicated normalized keyword/prefix field for slash-containing medical shorthand (`"H/O RTA"`, `"C/O"`, `"K/C/O HTN"`, `"LBP"`, `"SOB"`), preserving `/` and indexing collapsed forms (`"ho rta"`, `"kco htn"`) so `StandardTokenizer` never splits `"H/O"` into noisy single-letter tokens `"h"` and `"o"`.
* `prior`: `FeatureField("prior", "clinical_weight", weight)` encoding corpus frequency priors for fast L1 Block-Max WAND scoring.
* `phonetic_folded`: Orthographically folded text field applying word-boundary folding (`\bph -> f`, `\bpn -> n`, `\bps -> s`, `\brh -> r`, `ae|oe -> e`, `hoea -> hea`) via token-level `PatternReplaceFilter` after `StandardTokenizer` (never field-anchored `^` in a `CharFilter`, which would fail on multi-word terms like `"acute pharyngitis"` or `"viral pneumonia"`). Used for exact phonetic matching and gated `FuzzyQuery` fallback.
* `phonetic_edge`: Same token-level phonetic folding pipeline followed by `EdgeNGramTokenFilter` for 0-edit char-0 phonetic prefix matches (`"faryng"` → `"pharyngitis"`, `"neumonia"` → `"pneumonia"`, `"diarrhoea"` ↔ `"diarrhea"`).
* `facets` (on curated clinical concepts):
  * `finding_site`: `{"id": "45206002", "label": "Nose"}`
  * `possible_causes`: `[{"id": "19227008", "label": "Foreign body", "examples": ["pin", "bead", "seed"]}]`
  * `qualifiers`: `["laterality", "duration", "severity", "episodicity"]`
* `demographic_guard`: PoC constraint (`"MALE_ONLY"`, `"FEMALE_ONLY"`, `"PEDIATRIC_NEONATAL_ONLY"`, or `"NONE"`) derived from seed tags + FSN regex heuristics. Exception: `situation` concepts and terms containing *"history of"* or *"maternal history"* are explicitly exempted from demographic filtering (e.g., a male patient presenting with a maternal family history of ovarian cancer).

### 4.2 Stage L1 — Embedded Lucene Candidate Retrieval (~2–4 ms → Top-250)

1. **Context Filter & Startup Warmup:** Restricts/weights `semantic_tag` across the **5 BetterHealth left-side eRx sections** (`CHIEF_COMPLAINT`, `MEDICAL_HISTORY`, `ON_EXAMINATION`, `INVESTIGATION`, `DIAGNOSIS`) and runs 8–10 warmup queries on `ApplicationReadyEvent` to eliminate cold-start JVM JIT / OS page-cache latency spikes (~20 ms cold → ~2 ms warm).
   * `CHIEF_COMPLAINT`: `finding`, `event`, `disorder` (with `situation` / `procedure` allowed at low weight).
   * `MEDICAL_HISTORY`: `situation`, `disorder`, `finding`, `procedure`.
   * `ON_EXAMINATION`: `finding`, `disorder`.
   * `INVESTIGATION`: `procedure` (primary — 56,722 active procedures in 2026 GPS).
   * `DIAGNOSIS`: `disorder`, `finding`.
2. **Lexical, Shorthand & Prefix Retrieval:**
   * Exact keyword / shorthand match (`TermQuery` / `PrefixQuery` on normalized `root_kernel`, `concept_id`, and `shorthand`).
   * Order-independent word-prefix match via `EdgeNGramTokenFilter` (`minGram = 1`, `maxGram = 15`) combined with `BooleanClause.Occur.MUST` across query tokens (`"nas obs"` == `"obs nas"`). For single-character queries (`len(q) == 1`), enforce Block-Max WAND via `FeatureField` (or route to a pre-indexed top-prior bucket per leading letter) so 1-char posting lists never breach the 10 ms P95 SLA.
   * Token-level `phonetic_edge` analyzer stage (`\bph -> f`, `\bpn -> n`, `\bps -> s`, `\brh -> r`, `ae|oe -> e`, `hoea -> hea` + `EdgeNGramTokenFilter`) at both index and query time so char-0 phonetic prefixes (`"faryng"` → `"pharyngitis"`, `"neumonia"` → `"pneumonia"`) and UK/US variants (`"diarrhoea"` ↔ `"diarrhea"`) match via sub-millisecond prefix filtering without edit distance—including on multi-word phrases (`"acute pharyngitis"`, `"viral pneumonia"`).
3. **Candidate Retrieval Expansion, Static Priors & Gated Fuzzy Fallback:**
   * L1 retrieves up to **Top-250** candidates by combining text matching clauses with `FeatureField.newSaturationQuery("prior", "clinical_weight")`. To ensure physician habituation, L1 union-includes any matching concepts from the active doctor's top 50 historically committed concepts and `BD_OPD_CORE` refsets.
   * Character `NGramTokenFilter` trigrams are **explicitly excluded** to avoid dangerous medical prefix/suffix collisions.
   * When exact, prefix, and phonetic queries yield `< 3` high-tier matches (and `queryTokens.size() <= 4`), L1 falls back to a gated Damerau-Levenshtein `FuzzyQuery(term, maxEdits, prefixLength = 1, maxExpansions = 25, transpositions = true)` with `maxEdits = 1` for `length <= 5` and `maxEdits = 2` only for `length >= 6`, executed ONLY against whole-word `preferred_term`/`synonyms` and non-EdgeNGram `phonetic_folded` fields (NEVER `EdgeNGram` fields)—keeping fuzzy latency `< 8 ms` while allowing `"nemonia"` → `"neumonia"` (1 edit) and `"daibetes"` → `"diabetes"` (1 transposition). Fuzzy expansion is strictly forbidden across recognized clinical prefixes (e.g., `hypo-`, `hyper-`, `brady-`, `tachy-`). Results retrieved via fuzzy matching are tagged with `matchTier = "FUZZY"` and render in the UI with an explicit *"Did you mean…?"* badge. Silent auto-committing of fuzzy matches at rank #1 is strictly prohibited.
   * **Expanded Confusable Medical Affix Guard:** `ConfusableMedicalAffixGuard` penalizes or blocks cross-matching opposite clinical pairs: `hypotension` ↔ `hypertension`, `hypothyroidism` ↔ `hyperthyroidism`, `hypoglycemia` ↔ `hyperglycemia`, `dysphagia` ↔ `dysphasia`, `aphasia` ↔ `aphagia`, `perineal` ↔ `peroneal`, `-tomy` ↔ `-stomy`, `ileum` ↔ `ilium`, `abduction` ↔ `adduction`, `-kalemia` ↔ `-calcemia`, and `prostate` ↔ `prostrate`.

### 4.3 Stage L2 — Java In-Memory Behavioral Re-Ranker (<0.5 ms → Top-8)

Lucene BM25 + `FeatureField` determines Top-250 admission in L1. To prevent unbounded BM25 scores from drowning out clinical context or match tiers, L2 computes an explicit, deterministic composite score over the Top-250 candidates:

`L2Score(c) = (M × refsetPrior × C × L × U × facetBoost × demoFactor) + (α × normalizedStaticPrior)`

Where `α = 15.0` (tunable in Stage 1 offline eval) and `normalizedStaticPrior ∈ [0.0, 1.0]` is the corpus frequency prior mirrored from L1 `FeatureField`.

1. **Match Tier (`M`) & Refset Prior (`refsetPrior`):**
   * `M`: Exact kernel / shorthand match (`100`) > Exact South Asian clinical English synonym (`90`) > All-token word-prefix or zero-edit phonetic prefix match (`75`) > Guarded Levenshtein fuzzy match (`35`).
   * `refsetPrior`: `BD_OPD_CORE` (`1.6`) > `GPS` baseline (`1.0`).
2. **uiContext Semantic-Tag Multiplier (`C`) & Lab/Exam Noise Demotion (Empirically Tuned on 193k GPS):**
   * `CHIEF_COMPLAINT`: `finding` (`1.4`), `event` (`1.2`), `disorder` (`1.1`), `situation` (`0.6`), `procedure` (`0.3`). *(Narrowed from `3.0/1.0` after live 193k CLI tests showed `Pharyngitis` and `Pneumonia` disorders being buried under obscure lab findings.)*
   * `MEDICAL_HISTORY`: `situation` (`2.5`), `disorder` (`1.8`), `finding` (`1.2`), `procedure` (`0.8`).
   * `ON_EXAMINATION`: `finding` (`2.6`), `disorder` (`0.9`), `event` (`0.4`), `procedure` (`0.2`).
   * `INVESTIGATION`: `procedure` (`3.2`), `finding` (`0.4`), `disorder` (`0.3`).
   * `DIAGNOSIS`: `disorder` (`3.0`), `finding` (`1.2`), `situation` (`0.5`), `procedure` (`0.2`).
   * **Lab/Exam Noise Demotion:** Apply `0.7×` on non-core terms containing lab/reflex/exam noise tokens (`" present"`, `" reflex"`, `" waveform"`, `" culture"`, `" species"`, `" finding"`) in `CHIEF_COMPLAINT` and `DIAGNOSIS`.
3. **Conciseness Boost (`L`):**
   * `L = 1.0 / (1.0 + 0.05 × preferred_term_length)` — guarantees concise clinical roots (*Obstruction*, *Fever*, *Diabetes mellitus*) outrank 12-word rare sub-syndromes on short prefixes.
4. **Three-Tier Time-Decayed Usage Boost (`U`):**
   * Tracks lazy exponentially decayed counters (`decayed_count × 0.5^(days_elapsed / 30.0)`) with a 30-day half-life so seasonal surges (e.g., monsoon Dengue outbreaks) rise naturally without event-stream infrastructure.
   * Hard-capped at `U <= 2.0` to prevent historical usage bias from burying relevant search hits:
   * `U = Math.min(2.0, 1.0 + Math.log10(1.0 + 5.0 × doctorDecayedCount + 2.5 × specialtyDecayedCount + 1.0 × globalDecayedCount))`
   * **Position-Bias Discounting:** Selecting rank #1 adds `+0.2` weight, whereas selecting lower ranks (#2–#8) adds full `+1.0` weight.
5. **Facet Boost (`facetBoost`) & Demographic Factor (`demoFactor`):**
   * `facetBoost = 2.0` when matching locked facet chips (`kernel`, `site`, `cause`), else `1.0`.
   * `demoFactor = 0.15` (soft demotion rather than hard exclusion) if `demographic_guard` conflicts with patient age/sex (unless exempted as a `situation` or family history concept), else `1.0`.
6. **Intra-Section & Cross-Section Co-Occurrence Scoring Formula:**
   * When query `q` is empty and active committed concepts `A` exist (either in the same section for `nextSymptomChips[]` or in `C/C List` for cross-section pre-warming of `INVESTIGATION` and `DIAGNOSIS`), candidate concept `c` is scored via:
   * `coOccurrenceScore(A, c) = sum_{a in A} [ corpusPriorWeight(a, c) + Math.min(3.0, Math.log1p(decayedCommitPairs(a, c))) ]`

### 4.4 Step-by-Step Clinician Keystroke Flow (Example Journey)

Target encounter: *Child presented with nasal obstruction after inserting a pin into the right nostril 2 hours ago.*

1. **Keystroke `o` / `ob` (`uiContext = CHIEF_COMPLAINT`):**
   * Top Root Suggestions: **`Obstruction`** · `Otitis / Ear pain` · `Oral ulcer` (concise `BD_OPD_CORE` findings beat baseline GPS distractors).
2. **Doctor selects `Obstruction`:**
   * Input locks pill `[Obstruction]`.
   * Engine aggregates valid **Body Sites** (`363698007 | Finding site`) ranked by OPD frequency:
     * Prompt chips: **`Nose`** · `Airway` · `Throat` · `Ear`
3. **Doctor selects `Nose` → picks `Foreign body`:**
   * Input locks 2–3 lean slot chips: `[Obstruction]` → `[Site: Nose]` → `[Cause: Foreign body]`.
   * Engine promotes **`74699008 | Foreign body in nose (disorder)`** as the primary canonical concept in `Condition.code` (identically matching the `"pin nose"` direct shortcut).
   * **FHIR R4 Structure Output:** `Condition.code = 74699008 | Foreign body in nose`, `Condition.bodySite = 45206002 | Nasal structure (body structure)` with laterality qualifier `24028007 | Right` (or pre-coordinated lateralized nasal structure when available), `Condition.onsetString = "2 hours"`.
   * **Direct Shortcut:** Typing `"pin in nose"` from keystroke 1 skips manual stepping and ranks **`Foreign body in nose`** `#1` immediately.

## 5. South Asian Clinical English Shorthand & Disambiguation

### 5.1 South Asian Clinical English Mapping & Disambiguation Table

The local interface dictionary maps regional South Asian clinical English expressions and medical shorthand directly to SNOMED CT concepts with transparent `matchedSynonym` badges:

| Doctor Input / Shorthand | Clinical Register | Mapped Preferred Term / Disambiguation | SCTID | Semantic Tag | Target FHIR Resource |
| :---- | :---- | :---- | :---- | :---- | :---- |
| `loose motion`, `watery stool`, `diarrhoea` | South Asian English | Diarrhea | `62315008` | finding | `Condition` |
| `burning micturition` | South Asian Clinical | Dysuria | `49650001` | finding | `Condition` |
| `acidity`, `gastric` | OPD Vernacular | Disambiguated: Heartburn vs. Indigestion (Dyspepsia) | `16331000` / `162031009` | finding | `Condition` |
| `dizziness`, `giddiness` | South Asian English | Dizziness (Distinct from Vertigo) | `404640003` | finding | `Condition` |
| `vertigo` | Clinical Term | Vertigo | `399153001` | finding | `Condition` |
| `H/O RTA` | Medical Shorthand | Injury due to motor vehicle accident / History of traumatic injury | `407153006` / `1332133006` | disorder / situation | `Condition` / `Encounter.reasonCode` |
| `RTA`, `road accident` | Acute Shorthand | Motor vehicle traffic accident (Acute event) | `214031005` | event | `Condition` / `Encounter.reasonCode` |
| `LBP` | Shorthand | Low back pain | `279039007` | finding | `Condition` |
| `SOB` | Shorthand | Dyspnea | `267036007` | finding | `Condition` |
| `follow up` | RFE Vernacular | Follow-up encounter | `390906007` | procedure | `Encounter.reasonCode` |
| `wound dressing` | RFE Procedure | Dressing of wound | `182531007` | procedure | `Encounter.reasonCode` / `Procedure` |

### 5.2 Asynchronous Unmapped Free-Text Flywheel

1. **Capture:** Any entry saved via the free-text escape hatch (`coding: []`) logs to `unmapped_terms_log` (normalized string, `uiContext`, `specialty`, `doctorId`, occurrence count).
2. **Weekly Pareto Aggregation:** Group unmapped terms by frequency (80%+ of OPD misses cluster around a few hundred recurring local expressions).
3. **AI Candidate Suggestion (Offline Worker):** Run Gemini / biomedical embeddings (SapBERT) asynchronously to propose candidate SNOMED CT Concept IDs for the top unmapped phrases, stored in `unmapped_terms_log` with `mapping_status = PENDING_REVIEW`.
4. **Continuous Learning & Admin Curation:** Unreviewed AI proposals never mutate patient FHIR records. Only after a clinical terminology administrator approves a mapping is it persisted to `taught_synonyms` and pushed into the Lucene NRT index (`SearcherManager`) and L2 lookup map.

### 5.3 Three-Layer Knowledge Hierarchy & Semi-Autonomous Governance

To scale across specialties without hand-curating per doctor—while keeping clinical coding safe—the curated knowledge layer (`seedById` in PoC; DB-backed Knowledge Packs in Production) follows a strict 3-layer inheritance model and a semi-autonomous update boundary:

* **Layer 1 — Global BD OPD Base (Curated):** Shared nationwide clinical English synonyms, shorthand (`H/O RTA`, `LBP`, `SOB`, `CBC`), and core OPD complaints.
* **Layer 2 — Specialty Packs (Curated + Corpus-Mined):** Specialty-specific guided slot templates, canonical promotion rules, pertinent-negative bundles, and cross-section `C/C → Investigation / Diagnosis` links (e.g., *Neurology*, *General Medicine*, *Pediatrics*, *OB-GYN*). Gives every newly onboarded doctor ~80% hit rate on Day 1.
* **Layer 3 — Doctor Overlay (100% Automatic):** Per-doctor 30-day decayed ranking weights (`5.0× doctor` > `2.5× specialty` > `1.0× global`), frequent chips, slot chip order, and personal compound macros—adapted automatically from `POST /api/commit` without leaking personal quirks to other doctors.

**Governance Boundary (Self-Adapting Ranking vs. Human-Gated Clinical Truth):**
* **100% Automatic (Every Commit):** Doctor/specialty/seasonal decay weights, intra-section & cross-section co-occurrence weights, chip ordering, and unmapped phrase clustering + offline AI candidate generation.
* **Human-Approved Only (~15 min/week Admin Review):** Binding new synonyms/shorthand to SNOMED SCTIDs and approving new `GUIDED` slot templates or canonical promotion rules. Unsupervised auto-binding of SNOMED SCTIDs is explicitly prohibited to prevent silent clinical coding corruption.

## 6. Minimum-Effort Proof of Concept (PoC) Plan

### 6.1 PoC Goal, Scope Boundaries & Staged Go/No-Go Gates

Validate the technical latency, offline retrieval accuracy, and clinical efficiency of **two-stage ranking + guided slot/co-occurrence chips + South Asian clinical English transparency** against the verified **193,232 active clinical SNOMED CT GPS (2026-01-01)** index.

#### Three Staged Execution Phases (with Explicit Exit Gates)

* **Stage 1a (3–4 Days) — Headless Engine & Pilot Benchmark:** Build the Lucene NRT L1 + L2 search engine over all **193,232 active clinical GPS concepts** (`seed/snomed_gps_baseline.tsv`); run `SeedGpsIntegrityTest`; run `PrefixReplayEvaluator` on an initial 50-line pilot gold set; verify **Server P95 < 10 ms** (including 1-char prefixes).
* **Stage 1b (Parallel, 1–2 Weeks) — Real OPD Corpus Mining & Full Offline Benchmark:** De-identify and clinician-label 300–500 Bangladesh OPD prescription lines into `eval_gold_500.jsonl`; re-run `PrefixReplayEvaluator`.
  * **Stage 1 Exit Gate:** `MRR@8 >= 0.80`, `Median Keystrokes-to-#1 <= 4`, `Server P95 < 10 ms`, `SeedGpsIntegrityTest` 100% pass.
* **Stage 2 (1 Week) — Minimal UI & Clinician A/B Evaluation:** Build a minimal Next.js interface with `mode=PLAIN | GUIDED` switcher. Conduct a timed directional usability evaluation with **5 clinicians × 30 standardized clinical vignettes per doctor (15 `PLAIN`, 15 `GUIDED`, randomized crossover order)** to control for learning-effect bias (treated as directional validation rather than claiming statistical power at `N=5`). Verify End-to-End P95 < 150 ms under simulated clinic Wi-Fi (80 ms RTT). (Participating Doctors & Dates: `[TBD — Assign before Stage 2]`).
  * **Stage 2 Exit Gate:** Winning mode achieves `In-Session Coding Rate >= 75%`, `SUS >= 70`, `E2E Keystroke-to-Render P95 < 150 ms` (at 80 ms RTT), and zero unsafe silent fuzzy auto-commits.
* **Stage 3 (1 Week) — Persistence, Integration & Admin Panel:** Built ONLY after Stages 1 and 2 pass their exit gates. Implements SQLite bounded decay persistence (`concept_usage_decay`, `slot_transitions`, `concept_co_occurrence`, `unmapped_hpi_logs`, `taught_synonyms` with startup NRT replay), canonical HAPI FHIR R4 serialization, NRT synonym teaching via `SearcherManager`, and the unmapped review drawer.

### 6.2 Locked PoC Tech Stack (Verified Maven Central & npm Versions)

* **Backend Runtime & Framework:** Java 25 LTS + [Spring Boot 4.1](https://spring.io/projects/spring-boot) (`4.1.1` on Maven Central, Gradle `9.9.3` Kotlin DSL build via `./gradlew`) — single JVM service, zero external containers required.
* **Embedded L1 Search & Facet Engine:** [Apache Lucene 10.6](https://lucene.apache.org/) (`10.6.0`: `lucene-core`, `lucene-analysis-common`, `lucene-queries`, `lucene-facet`) using `MMapDirectory` + NRT `SearcherManager`.
* **FHIR R4 Serialization:** [HAPI FHIR](https://hapifhir.io/) (`8.10.2`: `hapi-fhir-structures-r4`) for standards-compliant HL7 FHIR R4 `CodeableConcept`, `Condition`, `Encounter`, `Procedure`, and `Observation` JSON payloads. *(Smoke-checked under Java 25 + Spring Boot `4.1.1` + Gradle `9.9.3`.)*
* **Persistence & L2 Backing Store:** In-memory `ConcurrentHashMap` backed asynchronously by embedded SQLite (`poc_state.db`) via `org.xerial:sqlite-jdbc` + Spring `JdbcClient` (`concept_usage_decay`, `slot_transitions`, `concept_co_occurrence`, `unmapped_hpi_logs`, `taught_synonyms`).
* **Frontend:** [Next.js 16.4](https://nextjs.org/) (`16.4.6` Active LTS, App Router, React 19, TypeScript, Tailwind CSS) configured as a split-screen clinical OPD workbench.
* **Keystroke Latency Guardrail (Critical):** Mark interactive search components (`HpiSearchBar.tsx`, `QualifierBar.tsx`) with `'use client'` and call `http://localhost:8080/api/search` directly from the browser (with `AbortController` cancellation + Spring Boot CORS enabled), bypassing Next.js Server Actions and `/api` proxy routes. Memoize the most recent `q=""` response in React state inside `HpiSearchBar.tsx` so focusing/clearing the input renders `nextSymptomChips[]` in 0 ms with zero TypeScript ranking logic, and run a 5-minute Chrome DevTools "Fast 4G" (80 ms RTT) throttling check during **Stage 2** E2E verification.

### 6.3 Core PoC Data & API Contracts

#### Curated Seed Concept Schema (`seed/bd_opd_snomed_seed.json`)

```json
{
  "conceptId": "232209000",
  "preferredTerm": "Nasal obstruction",
  "fsn": "Nasal obstruction (disorder)",
  "rootKernel": "Obstruction",
  "semanticTag": "disorder",
  "refsets": ["BD_OPD_CORE", "GPS"],
  "demographicGuard": "NONE",
  "synonyms": [
    "Blocked nose",
    "Nasal congestion",
    "Nose block"
  ],
  "shorthand": [],
  "coOccursWith": ["386661006", "49727002", "267036007"],
  "facets": {
    "findingSite": { "id": "45206002", "label": "Nose" },
    "possibleCauses": [
      {
        "id": "19227008",
        "label": "Foreign body",
        "pairedConceptId": "74699008",
        "pairedPreferredTerm": "Foreign body in nose",
        "objectExamples": ["pin", "bead", "button battery", "seed"]
      },
      {
        "id": "68235000",
        "label": "Nasal congestion"
      },
      {
        "id": "736500007",
        "label": "Polyp of nasal cavity"
      }
    ],
    "qualifiers": ["laterality", "duration", "severity"]
  },
  "baseWeight": 85
}
```

#### PoC REST API Endpoints

1. `GET /api/search?q={query}&mode={PLAIN|GUIDED}&uiContext={CHIEF_COMPLAINT|MEDICAL_HISTORY|ON_EXAMINATION|INVESTIGATION|DIAGNOSIS}&site={site}&cause={cause}&doctorId={docId}&specialty={spec}&patientAge={age}&patientSex={M|F}&activeConcepts={csvIds}&ccConcepts={csvIds}`
   * Returns in a single sub-5 ms payload:
     * `nextSlotPrompt`: Current suggested slot (`"kernel"`, `"findingSite"`, `"cause"`, `"radiation"`, or `"qualifier"`).
     * `slotOptions[]`: Ranked facet chips for intra-symptom drill-down (and `promotedConcept` when a canonical `pairedConceptId` matches).
     * `nextSymptomChips[]`: Intra-section co-occurring chips when `q` is empty and `activeConcepts` is non-empty (e.g., `Fever` → `Headache`, `Body ache`, `Cough`; `No convulsion` → `No incontinence`).
     * `crossSectionChips[]`: Cross-section pre-warm suggestions when `q` is empty and `ccConcepts` is non-empty (e.g., `Low back pain + Lt radiation` → `MRI of L/S spine` in `INVESTIGATION`, `Lumbosacral radiculopathy` in `DIAGNOSIS`).
     * `frequentChips[]`: Clean, deduplicated per-section frequent concepts & pertinent-negative bundles (plus compound macros with `compoundExpandsTo[]` such as `HTN + DM` → `[38341003, 73211009]`).
     * `matchedConcepts[]`: Top 8 concepts with `conceptId`, `preferredTerm`, `semanticTag`, `matchedSynonym`, `matchTier` (`EXACT|PREFIX|PHONETIC|FUZZY`), `didYouMean` (boolean), `hasGuidedSlots` (boolean), `compoundExpandsTo[]` (optional), `l1Score`, `l2Score`, and `scoreBreakdown`.
2. `POST /api/hpi/commit`
   * Accepts committed encounter item with `selectedRank` (1–8 for position-bias discounting). Evaluates slot combinations to promote canonical pre-coordinated concept IDs (e.g., `74699008 | Foreign body in nose`), updates L2 decayed weights, persists to SQLite, and returns standards-compliant HL7 FHIR R4 `Condition`, `Observation`, `Encounter.reasonCode`, or `Procedure` payloads based on `semanticTag` and `uiContext`.
3. `GET /api/unmapped` & `POST /api/synonyms/teach`
   * Lists unmapped free-text complaints grouped by frequency and lets the reviewer bind a new local alias live during the demo, persisting to `taught_synonyms` and refreshing the Lucene NRT index immediately via `SearcherManager`.

### 6.4 Six PoC Verification Scenarios (Definition of Done)

1. **Scenario 1 — Guided Slot Flow & Canonical Concept Promotion:** Selecting `Obstruction` → `Nose` → `Foreign body` promotes `74699008 | Foreign body in nose (disorder)` as canonical `Condition.code` with valid anatomical `Condition.bodySite` (`45206002 | Nasal structure`) + laterality qualifier (`24028007 | Right`), outranking all 193,232 baseline GPS distractors.
2. **Scenario 2 — Direct Multi-Word Shortcut & Inter-Symptom Co-Occurrence:** Typing `"pin nose"` ranks `Foreign body in nose` `#1` directly; committing `Fever (386661006)` with an empty input prompts `Headache`, `Body ache`, and `Cough` via `nextSymptomChips[]`.
3. **Scenario 3 — South Asian English Vernacular, Shorthand & Disambiguation:** Typing `"loose motion"` ranks `62315008 | Diarrhea` `#1` with `matchedSynonym: "loose motion"`; typing `"H/O RTA"` ranks `407153006 | Injury due to motor vehicle accident` / `1332133006 | History of traumatic injury` via the `shorthand` field; typing `"acidity"` surfaces explicit disambiguation between `Heartburn (16331000)` and `Indigestion / Dyspepsia (162031009)`.
4. **Scenario 4 — Safe Typo Handling, Phonetic Prefixes & Confusable Guard:** Typing prefix `"faryng"` or `"neumonia"` (including multi-word `"acute faryng"`) matches `Pharyngitis` / `Pneumonia` via zero-edit token-level `phonetic_edge` analyzer; typing completed typo `"nemonia"` (matched against `phonetic_folded`) or `"daibetes"` under `uiContext=DIAGNOSIS` matches `Pneumonia` or `Diabetes mellitus` tagged as `matchTier="FUZZY"` with an explicit *"Did you mean…?"* badge and no silent `#1` auto-commit. Clinical opposites (`hypoglyc` vs. `hyperglyc`) are strictly blocked from fuzzy cross-matching.
5. **Scenario 5 — uiContext Weighting & Position-Bias Decayed Usage:** Switching `uiContext` from `CHIEF_COMPLAINT` to `RFE` promotes `Follow-up encounter` (serialized to `Encounter.reasonCode`, not `Condition.code`); committing a rank `#3` concept logs position-discounted usage (`+1.0`) to elevate it over time under `doctorId=dr-rahim` with usage capped at `U <= 2.0`.
6. **Scenario 6 — Zero-Friction Escape Hatch & Durable NRT Teaching Refresh:** Pressing `Enter` on unmapped free text saves `Condition.code.text` immediately in 0 ms with `coding: []`; binding a new alias via `/api/synonyms/teach` persists to `taught_synonyms` and executes NRT refresh via `SearcherManager` for instant autocomplete on the next keystroke (surviving JVM restarts).

## 7. Production Roadmap (Post-PoC)

* **Phase 2 — Full RF2 Terminology Backbone & Redis L2:**
  * Deploy official Bangladesh MLDS SNOMED CT RF2 release under an institutional Band C Affiliate License (~$652/year, unless a country waiver is granted).
  * Extract full transitive-closure `ancestors` Roaring Bitmaps (`<<404684003`, `<<272379006`, `<<71388002`, `<<243796009`), MRCM domain/age/sex rules, and `Finding site` / `Associated morphology` relationships.
  * Swap SQLite backing persistence for **Redis ZSETs** while keeping the identical Spring Boot L2 re-ranker, HAPI FHIR DTOs, and Next.js workbench intact.
* **Phase 3 — Offline Resilience, Global Search & AI Coding Co-Pilot:**
  * Add `/api/bootstrap` client-side prefix caching if clinic 4G/Wi-Fi telemetry shows P95 RTT > 60 ms, plus federated `GLOBAL` EHR navigation if needed.
  * Add background **SapBERT + Gemini** semantic candidate generation for unmapped HPI narratives and voice-to-HPI ambient scribing.

## 8. Google Antigravity Execution Blueprint (`hello-snomed`)

Export this document as `docs/SPEC.md` in `hello-snomed` and run a gated ASDLC process (*brainstorming* → *design* → *sprint planning* → *TDD execution*).

### 8.1 Target Repository Layout

```text
hello-snomed/
├── docs/
│   └── SPEC.md                                          # Synced from this Google Doc
├── seed/
│   ├── bd_opd_snomed_seed.json                          # 75 curated BD OPD + RFE concepts
│   ├── snomed_gps_baseline.tsv                          # Active clinical SNOMED CT GPS baseline
│   ├── eval_gold_pilot_50.jsonl                         # Stage 1a 50-line pilot gold set
│   └── eval_gold_500.jsonl                              # Stage 1b 300–500 doctor-labeled OPD lines
├── backend/
│   ├── build.gradle.kts                                 # Java 25, Spring Boot 4.1.1, Lucene 10.6.0, HAPI FHIR 8.10.2, sqlite-jdbc (Gradle 9.9.3)
│   └── src/
│       ├── main/java/org/eliooo/hellosnomed/
│       │   ├── HelloSnomedApplication.java
│       │   ├── config/CorsConfig.java                   # Direct browser -> localhost:8080 CORS
│       │   ├── model/ClinicalConceptDoc.java
│       │   ├── ingest/GpsAndSeedLoader.java             # Ingests Active==1 clinical GPS concepts + taught_synonyms replay
│       │   ├── search/LuceneL1IndexService.java         # MMapDirectory + SearcherManager NRT, shorthand, phonetic_edge/folded, gated FuzzyQuery
│       │   ├── search/ConfusableMedicalAffixGuard.java  # Expanded clinical opposite guard
│       │   ├── search/ClinicalL2RerankerService.java    # ConcurrentHashMap, explicit L2 formula, uiContext, bounded usage decay (U<=2.0)
│       │   ├── fhir/FhirMapperService.java              # Canonical FHIR R4 Condition, Observation, Encounter.reasonCode, Procedure mapper
│       │   ├── repository/UsageSqliteRepository.java    # Async SQLite persistence + co-occurrence + taught_synonyms
│       │   └── controller/HpiSearchController.java      # /api/search, /api/hpi/commit, /api/unmapped, /api/synonyms/teach
│       └── test/java/org/eliooo/hellosnomed/
│           ├── SearchScenarioTests.java                 # JUnit 5 tests verifying all 6 scenarios
│           ├── SeedGpsIntegrityTest.java                # Verifies seed SCTIDs against GPS + verified-RF2 allowlist
│           └── PrefixReplayEvaluator.java               # Offline benchmark harness computing MRR@8 and Keystrokes-to-#1
└── frontend/
    ├── package.json                                     # Next.js 16.4.6, React 19, Tailwind CSS
    ├── next.config.ts
    └── src/app/
        ├── layout.tsx
        ├── page.tsx                                     # Clinical Workbench with mode=PLAIN|GUIDED switcher
        └── components/
            ├── ContextAndPatientBar.tsx                 # 'use client' uiContext, mode, doctorId, age/sex bar
            ├── HpiSearchBar.tsx                         # 'use client' search input with didYouMean badge
            ├── QualifierBar.tsx                         # 'use client' Laterality, duration tags
            ├── FhirInspector.tsx                        # Live canonical FHIR R4 JSON viewer
            └── UnmappedDrawer.tsx                       # NRT synonym-teaching panel
```

### 8.2 Sprint / Workstream Breakdown

1. **Stage 1a (3–4 Days) — Headless Engine & Pilot Eval:** Smoke-check Spring Boot `4.1.1` + HAPI FHIR `8.10.2` dependencies; verify GPS TSV row count; build `LuceneL1IndexService` + `ClinicalL2RerankerService`; pass `SeedGpsIntegrityTest` and `SearchScenarioTests`; benchmark `PrefixReplayEvaluator` on `eval_gold_pilot_50.jsonl` and verify Server P95 < 10 ms.
2. **Stage 1b (Parallel, 1–2 Weeks) — Real OPD Corpus Labeling & Gate Check:** De-identify and clinician-label 300–500 Bangladesh OPD prescription lines into `eval_gold_500.jsonl`; confirm Stage 1 exit gate (`MRR@8 >= 0.80`, `Median Keystrokes-to-#1 <= 4`, `Server P95 < 10 ms`).
3. **Stage 2 (1 Week) — Minimal UI & Clinician A/B Evaluation:** Build minimal Next.js interface with `mode=PLAIN | GUIDED` switcher; conduct 5-doctor × 30-vignette randomized crossover trial; verify End-to-End P95 < 150 ms under simulated clinic Wi-Fi (80 ms RTT); confirm Stage 2 exit gate (`In-Session Coding Rate >= 75%`, `SUS >= 70`).
4. **Stage 3 (1 Week) — Persistence, Integration & Admin Panel:** Built ONLY after Stages 1 and 2 pass exit gates. Implements SQLite bounded decay persistence + `taught_synonyms` replay, canonical HAPI FHIR R4 serialization, NRT synonym teaching via `SearcherManager`, and the unmapped review drawer.

## 9. Architectural Decision Log — Signed Off & Locked in v2.4

### 9.1 Accepted & Hardened Decisions

* **Verified Expanded 2026 GPS Baseline (193,232 Active Clinical Concepts, `CC BY-ND 4.0`):** Verified directly against `SnomedINTL_GPSRelease_PRODUCTION_20260101T120000Z.txt` (`429,674` total / `378,553` active / `193,232` active clinical concepts), providing full real-world distractor scale royalty-free; all seed SCTIDs verified `Active == 1` against the GPS file.
* **5-Section BetterHealth eRx Architecture & Cross-Section Pre-Warming:** Aligned directly to the 5 left-side clinical prescription sections (`CHIEF_COMPLAINT`, `MEDICAL_HISTORY`, `ON_EXAMINATION`, `INVESTIGATION`, `DIAGNOSIS`) with `C/C → Investigation / Diagnosis` cross-section pre-warming, 1-click compound macro expansion (`HTN + DM` → 2 separate `Condition` resources), pertinent-negative bundles, and EDA-backed `GUIDED` roots (40.8% qualified C/C rate).
* **Empirically Tuned L1/L2 Engine (`CHIEF_COMPLAINT` 1.4/1.2/1.1 + Fast Fuzzy Guardrails):** Verified live on 193,232 concepts (`Pharyngitis` `#1` in 1.92 ms, `Pneumonia` `#1` in 7.32 ms), with `0.7×` lab/exam noise demotion, `maxEdits = 1` for `len <= 5`, `maxExpansions = 25`, fuzzy skipped on `> 4` tokens, and startup JIT warmup.
* **Explicit Deterministic L2 Composite Formula:** Locks `L2Score(c) = (M × refsetPrior × C × L × U × facetBoost × demoFactor) + (α × normalizedStaticPrior)` so BM25 cannot drown out clinical context or match tiers.
* **Token-Level Phonetic Folding, Dedicated Shorthand Field & Dual-Field Fuzzy Fallback:** Fixes multi-word phonetic folding (`\bph -> f` token-level), preserves `/` shorthand (`H/O RTA`), and runs gated `FuzzyQuery` against both raw text and `phonetic_folded` (`"nemonia"` → `"neumonia"`).
* **Strict HL7 FHIR R4 Resource & `bodySite` Semantics:** Routes RFE situations/procedures to `Encounter.reasonCode` / `Procedure`, requires anatomical body structures in `Condition.bodySite` (never bare `24028007 | Right`), and decouples AI mapping review (`mapping_status = PENDING_REVIEW`) from `Condition.verificationStatus`.
* **Durable Lucene NRT (`MMapDirectory` + `SearcherManager` + `taught_synonyms`):** Eliminates heap GC pressure and ensures live-taught synonyms survive JVM restarts.
* **Pre-Committed Stage 1 & Stage 2 Quantitative Exit Gates:** Locks `MRR@8 >= 0.80`, `Median Keystrokes-to-#1 <= 4`, `In-Session Coding Rate >= 75%`, and `SUS >= 70` before Stage 3 investment.

## 10. Audit Decision Tracker

### 10.1 v2.1 Devil's Advocate Review → v2.2 Resolution

| Audit ID | Category | Reviewer Finding Summary | v2.2 Audit Resolution & Implementation Details |
| :---- | :---- | :---- | :---- |
| `P1` | Product Strategy | Guided slots may slow down experienced clinicians in high-speed OPD visits. | **Resolved:** Added feature flag `mode=PLAIN | GUIDED` and established a 5-doctor A/B trial comparing autocomplete vs. guided slots on speed, keystrokes, and coding rate. |
| `P2` | Product Strategy | Curating guided templates for thousands of symptoms is unscalable. | **Resolved:** Capped guided templates at 2–3 optional slots over top ~75–150 corpus-mined complaints; all other queries fall back to plain ranked autocomplete. |
| `P3` | Product Strategy | 3–5 min visits rely on free typing, rendering complex slots underused. | **Resolved:** Reframed target visits around 7–10 min careful entry plus keyboard fallback for 3–5 min visits when voice capture fails; added free typing escape hatch that skips all slots instantly. |
| `P4` | Product Strategy | Evaluation relied solely on synthetic scenarios without real OPD prescription data. | **Resolved:** Added 3-stage corpus mining pipeline: de-identify OPD lines, label 300–500 held-out gold test lines, and run offline character-by-character prefix replay reporting MRR@8 and Keystrokes-to-#1. |
| `F1` | Clinical/FHIR | Inaccurate licensing claim regarding fee waivers for Bangladesh. | **Resolved:** Corrected licensing text: Bangladesh is Lower-Middle Income; production requires an MLDS Band C Affiliate License (~$652/yr) unless a formal waiver is granted; PoC evaluation under GPS CC BY 4.0 is royalty-free. |
| `F2` | Clinical/FHIR | GPS dataset lacks relationship tables for automated hierarchy extraction. | **Resolved:** Clarified that GPS PoC relies on FSN semantic tags + seed metadata for facets; full RF2 hierarchy parsing is explicitly deferred to Phase 2. |
| `F3` | Clinical/FHIR | Placing distinct clinical concepts inside one `CodeableConcept.coding[]` violates FHIR. | **Resolved:** Enforced strict FHIR rule: `coding[]` is reserved strictly for translations of the exact same concept; distinct concepts map to separate resources or evidence elements. |
| `F4` | Clinical/FHIR | Guided slot combinations did not map to single canonical SNOMED codes. | **Resolved:** Added Canonical Concept Promotion Rule: slot selections (`Obstruction + Nose + Foreign body`) automatically promote pre-coordinated `74699008 | Foreign body in nose` (corrected from `232361009` in v2.3) as primary `Condition.code`. |
| `F5` | Clinical/FHIR | Vernacular term *"acidity"* collapsed distinct concepts into one row. | **Resolved:** Updated mapping table to surface explicit disambiguation between Heartburn (16331000) and Dyspepsia (162031009) in Top-8 results. |
| `F6` | Clinical/FHIR | Hand-curated seed JSON risk of containing invalid or hallucinated SCTIDs. | **Resolved:** Added automated `SeedGpsIntegrityTest.java` CI test verifying every seed SCTID exists and matches its FSN. |
| `T1` | Technical/Lucene | Top-100 L1 retrieval window was too narrow, risking exclusion of relevant concepts. | **Resolved:** Widened L1 retrieval to Top-250; integrated Lucene `FeatureField` for static priors; unioned doctor's top 50 and `BD_OPD_CORE` concepts. |
| `T2` | Technical/Lucene | Live synonym teaching required NRT IndexWriter management. | **Resolved:** Implemented Lucene Near-Real-Time (NRT) search infrastructure via `SearcherManager` and `maybeRefreshBlocking()` on synonym updates. |
| `T3` | Technical/Lucene | Phonetic analyzer mismatch on prefix queries (e.g., `"faryng"`). | **Resolved:** Replaced token-level Double Metaphone with `phonetic_edge` analyzer (hardened to token-level folding in v2.3). |
| `T4` | Technical/Lucene | Fuzzy matching risked auto-committing dangerous medical misspellings at #1. | **Resolved:** Forbidden fuzzy matching across clinical prefixes; tagged fuzzy hits as `matchTier="FUZZY"` with *"Did you mean…?"* badge; prohibited silent #1 auto-commits. |
| `T5` | Technical/Lucene | Bangla/Banglish tokenization added noise without clear clinical scope. | **Resolved:** Explicitly scoped search engine to South Asian clinical English and medical shorthand typed by doctors; removed Bangla script/Banglish from scope (stale remnants cleaned in v2.3). |
| `T6` | Technical/Lucene | Hard demographic exclusions risked suppressing valid family history items. | **Resolved:** Replaced hard demographic exclusions with soft 0.15x demotion; explicitly exempted `situation` and family history concepts from demographic filtering. |
| `T7` | Technical/Lucene | Unbounded usage counts risked creating self-reinforcing feedback loops. | **Resolved:** Applied position-bias discounting (+0.2 at rank #1 vs. +1.0 at ranks #2–#8) and hard-capped usage multiplier at `U <= 2.0`. |
| `T8` | Technical/Lucene | Next.js proxy routes added network overhead to keystroke latency. | **Resolved:** Enforced direct browser-to-Spring Boot API calls via CORS; set P95 server latency SLA < 10 ms and End-to-End render SLA < 150 ms under 80 ms RTT. |
| `T9` | Technical/Lucene | Asynchronous AI auto-mapping risked silently altering official EHR records. | **Resolved:** Kept unreviewed AI suggestions out of official patient records (refined in v2.3 to avoid misusing `Condition.verificationStatus`). |
| `I1` | Implementation | Inconsistent dataset sizes across specification sections. | **Resolved:** Reconciled into explicit GPS baseline vs. 150k scale track in v2.3. |
| `I2` | Implementation | Sub-10 ms latency SLA lacked specification of server vs. end-to-end scope. | **Resolved:** Disaggregated SLA metrics: Server P95 < 10 ms; End-to-End Keystroke-to-Render P95 < 150 ms over simulated clinic Wi-Fi (80 ms RTT). |
| `I3` | Implementation | Claimed "immutable index" contradicted live synonym teaching requirements. | **Resolved:** Replaced "immutable index" with Lucene NRT via `SearcherManager` (stale Section 3 table cell fixed in v2.3). |
| `I4` | Implementation | Missing explicit mathematical formula for inter-symptom co-occurrence. | **Resolved:** Added explicit scoring formula: `coOccurrenceScore(A, c) = sum[ corpusPriorWeight(a, c) + min(3.0, log1p(decayedCommitPairs(a, c))) ]`. |
| `I5` | Implementation | Table 5.1 contained nested sub-tables and misaligned columns. | **Resolved:** Cleaned up Table 5.1 layout into a flat multi-column structure. |
| `I6` | Implementation | Minor formatting defects in repository tree and duplicate headings. | **Resolved:** Cleaned up file tree indentation and removed duplicate Out-of-Scope headings in Section 6.1. |
| `M1` | Methodology | All-at-once engineering approach created unnecessary execution risk. | **Resolved:** Re-ordered PoC plan into 3 staged execution gates (with quantitative pass/fail thresholds added in v2.3). |

### 10.2 v2.2 Deep Technical Audit → v2.3 Resolution

| Audit ID | Severity | Finding Summary | v2.3 Resolution |
| :---- | :---- | :---- | :---- |
| `V23-C1` | Critical | Unverified GPS dataset count, license type (`CC BY 4.0` vs `CC BY-ND 4.0`), and 8 wrong/hallucinated SCTIDs in seed examples (`232361009`, `214264003`, `275526006`, `267100006`, `41607009`, `706689008`, plus tag/PT mismatches on `390906007` and `162031009`). | **Resolved:** Verified directly against `SnomedINTL_GPSRelease_PRODUCTION_20260101T120000Z.txt` (**193,232 active clinical concepts**, `CC BY-ND 4.0`), replaced all 8 wrong/mismatched SCTIDs with exact `Active == 1` GPS IDs (`74699008`, `232209000`, `214031005`, `407153006`/`1332133006`, `736500007`, `19227008`, `390906007` as `procedure`, `162031009` as `Indigestion`). |
| `V23-C2` | Critical | Section 4.3 listed L2 factors without a composite equation or L1→L2 handoff rule. | **Resolved:** Locked explicit formula `L2Score(c) = (M × refsetPrior × C × L × U × facetBoost × demoFactor) + (α × normalizedStaticPrior)` and clarified L1 BM25 admission vs. L2 deterministic ranking. |
| `V23-H1` | High | `^ph -> f` in `PatternReplaceCharFilter` only folds index 0 of a field, breaking multi-word terms like `"acute pharyngitis"`. | **Resolved:** Switched to token-level `PatternReplaceFilter` (`\bph -> f`, `\bpn -> n`, `\bps -> s`, `\brh -> r`) after `StandardTokenizer` and before `EdgeNGramTokenFilter`. |
| `V23-H2` | High | `"nemonia"` contradicted `phonetic_edge` and failed `FuzzyQuery(prefixLength=1)` on raw text (`n` ≠ `p`). | **Resolved:** Corrected Section 4.2 example to `"neumonia" -> "pneumonia"` and added non-EdgeNGram `phonetic_folded` field for gated `FuzzyQuery` fallback (`"nemonia"` → `"neumonia"` at edit distance 1). |
| `V23-H3` | High | `StandardTokenizer` splits slash-shorthand (`H/O RTA`, `K/C/O HTN`) into noisy single-letter tokens. | **Resolved:** Added dedicated normalized `shorthand` field preserving `/` and collapsed forms; added 1-char prefix Block-Max WAND / bucket latency guard. |
| `V23-H4` | High | FHIR R4 errors: bare `24028007 (Right)` in `Condition.bodySite`, RFE procedures/situations in `Condition`, and misusing `Condition.verificationStatus = provisional` for AI review. | **Resolved:** Enforced anatomical body structures in `Condition.bodySite` + laterality qualifier; routed RFE items to `Encounter.reasonCode` / `Procedure`; decoupled AI curation (`mapping_status = PENDING_REVIEW`) from `Condition.verificationStatus`. |
| `V23-H5` | High | Stale v2.1 leftovers (`Banglish/Bangla` in 4.3 & 6.3, `"immutable index"` in Section 3, `"Sprint 3"` in 6.2) and ephemeral `ByteBuffersDirectory` losing taught synonyms on restart. | **Resolved:** Scrubbed all stale leftovers, switched to `MMapDirectory`, and added `taught_synonyms` SQLite table with startup NRT replay. |
| `V23-H6` | High | Stage 1 & Stage 2 exit gates lacked numeric pass/fail thresholds. | **Resolved:** Added explicit exit criteria (`MRR@8 >= 0.80`, `Median Keystrokes-to-#1 <= 4`, `In-Session Coding Rate >= 75%`, `SUS >= 70`, `E2E P95 < 150 ms`). |
| `V23-M1` | Medium | Stage 1 timeline (3–4 days) conflated clinician gold-labeling with engine build; Stage 2 lacked crossover design. | **Resolved:** Split Stage 1 into 1a (3–4 day engine + 50-line pilot) and 1b (parallel 1–2 week 300–500 line clinician labeling); specified 5 doctors × 30 vignettes/doctor randomized crossover design in Stage 2. |
| `V23-M2` | Medium | Unverified Spring Boot `4.1.1` + HAPI FHIR `8.10.2` compatibility; doc formatting defects (broken JSON fence, smart chips, double numbering). | **Resolved:** Verified Gradle `9.9.3` smoke test (Java 25 + Spring Boot `4.1.1` + Lucene `10.6.0` + HAPI FHIR `8.10.2`) and cleaned up all markdown/JSON/heading formatting. |

### 10.3 Empirical 193k CLI & Real-OPD EDA Refinements (v2.3 → v2.4)

| Change ID | Source | Evidence / Finding | v2.4 Spec Update |
| :--- | :--- | :--- | :--- |
| `V24-1` | Live 193k CLI Test | `CHIEF_COMPLAINT` `3.0 / 1.0` buried `Pharyngitis` and `Pneumonia` (`disorder`) below obscure lab findings; `FuzzyQuery` `maxEdits=2` spiked to 31–46 ms; cold JIT query took 20 ms. | Narrowed `CHIEF_COMPLAINT` to `1.4 / 1.2 / 1.1` + `0.7×` lab/exam noise demotion; tightened `FuzzyQuery` (`maxEdits=1` for `len<=5`, `maxExpansions=25`, skip `>4` tokens, whole-word fields only); added `ApplicationReadyEvent` warmup. |
| `V24-2` | Production eRx Audit | Real BetterHealth eRx has 5 left-side clinical sections (`C/C List`, `Medical History`, `On Examination` + Vitals, `Investigation`, `Diagnosis`). | Replaced generic 3-context model with all 5 eRx `uiContext` values and unified split-pane UI design (`docs/design/opd-erx-canvas.html`). |
| `V24-3` | Doctor 1 EDA (4,009 Rx) | `C/C` entries strongly predict `Investigation` (up to 62.6× lift) and `Diagnosis` (up to 93.8× lift); 40.8% of C/C entries are qualified. | Added `crossSectionChips[]` pre-warming (`C/C → Investigation / Diagnosis`) and anchored `GUIDED` slot templates on the top 10 EDA-proven qualified roots. |
| `V24-4` | Doctor 1 EDA (4,009 Rx) | `HTN + DM` appeared 473×; `On Examination` & `C/C` had 1,100+ pertinent negatives (`Fundus: normal`, `No focal neurological signs`, `No convulsion → No incontinence`). | Added 1-click FHIR-compliant compound macro expansion (`compoundExpandsTo[]`) and pertinent-negative bundles. |
| `V24-5` | Design Review | Needed clear boundary between SNOMED MRCM completeness, OPD corpus filtering, specialty/doctor scaling, and UI minimalism. | Added **Section 5.3** (3-layer `Global → Specialty → Doctor` hierarchy + semi-autonomous governance) and **2-Tier Progressive Disclosure** for `GUIDED` slots (2–3 primary rows + collapsed `+ More` chip, promoted/demoted via `slot_transitions` click rate ≥ 15% / < 3%). |
| `V24-6` | Clinical Safety Review | Auto-promoting correlated symptoms (`Headache + Unilateral + Throbbing` → `Migraine`, `Low back pain + Lt leg` → `Lumbosacral radiculopathy`) inside `C/C List` makes an unsafe diagnostic leap without doctor approval. | Restricted `C/C List` auto-promotion strictly to 100% logically equivalent lexical pre-coordinations (`Obstruction + Nose + Foreign body` → `74699008`); moved correlated diseases strictly to `crossSectionChips[]` in the `Diagnosis` tab; added single-line inline clinical sentences + dedicated **Settled SNOMED CT Codes** tray displaying both primary and all part-of-speech SCTIDs. |
| `V24-7` | Clinical Depth Review (O/E & Medical History) | Doctors reported Medical History was too shallow (missing Allergy, Surgical, Family, Social structure) and Advanced O/E needed to be searchable from the quick bar. | Added 5 FHIR-native **Medical History** sub-categories (`Chronic`, `Surgical`, `Allergy` + `NKDA`, `Family`, `Social`) with fixed section-level inline qualifiers (`Condition`, `Procedure`, `AllergyIntolerance`, `FamilyMemberHistory`, `Observation`), and unified BetterHealth's 12-tab Advanced O/E sheet (`seed/oe_clinical_signs_snomed.json`) as a single SNOMED-mapped source for both Quick O/E search and Advanced O/E forms. |
