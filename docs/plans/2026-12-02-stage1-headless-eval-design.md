# Stage 1 Technical Design — Headless SNOMED CT Clinical Search & Offline Benchmark Engine

**Date:** 2026-12-02  
**Author:** Khondoker Tanvir Hossain (with Antigravity ASDLC)  
**Parent Spec:** [docs/SPEC.md](../SPEC.md) (v2.2 — Audit-Hardened)  
**Status:** Draft for Gate 2 Sign-Off

---

## 1. Intent & Why Stage 1 Exists First

Standard SNOMED CT browsers and default BM25 engines fail busy Bangladesh OPD clinicians: they bury concise clinical roots under 12-word rare syndromes, ignore box context (`CHIEF_COMPLAINT` vs. `RFE` vs. `DIAGNOSIS`), choke on South Asian clinical English (`"loose motion"`, `"burning micturition"`) and shorthand (`"H/O RTA"`, `"SOB"`, `"LBP"`), and risk dangerous medical opposite collisions (`hypoglycemia` vs. `hyperglycemia`) when naive typo tolerance is added.

Per Audit Resolution `M1` in [docs/SPEC.md](../SPEC.md), **Stage 1 proves retrieval quality, clinical safety, and sub-10ms server latency headlessly over the full ~150,000 active clinical 2026 SNOMED CT GPS index before building UI, SQLite persistence, or FHIR serialization.** If candidate recall, prefix ranking, phonetic/fuzzy safety, or latency fail offline against doctor-labeled Bangladesh OPD prescription lines, we fix the engine before putting 5 clinicians in front of Stage 2 or wiring Stage 3 persistence.

---

## 2. Goals, Non-Goals & Anti-Goals

### 2.1 Stage 1 Goals
1. **Corpus Preparation & Zero-Leakage Split:** Scrub PII from exported OPD prescription JSON/text, trim non-semantic framing (`"C/O "`) and trailing duration/severity tails (`"for 3 days"`, `"x 2 wks"`), split encounters 80/20 (bulk train vs. held-out evaluation), mine static clinical priors + inter-symptom co-occurrence weights, and accelerate doctor review of `seed/eval_gold_500.jsonl` via a Top-3 candidate pre-labeler.
2. **Authentic ~150k Active Clinical GPS Index:** Ingest `seed/snomed_gps_baseline.tsv.gz` (filtered strictly to `Active == 1` and semantic tags `{finding, disorder, event, procedure, situation}`) merged with 75 curated English-only `BD_OPD_CORE` concepts (`seed/bd_opd_snomed_seed.json`), enforced on every build by `SeedGpsIntegrityTest`.
3. **Sub-10ms Two-Stage NRT Search Engine (`L1 + L2`):**
   - **Stage L1 (Embedded Lucene `10.6.0`):** `ByteBuffersDirectory` + `IndexWriter` + `SearcherManager` (NRT), `FeatureField` static priors, exact + order-independent `EdgeNGram(1,15)` prefix + `phonetic_edge` 0-edit prefix + prefix-protected `FuzzyQuery` (`matchTier = FUZZY`, `didYouMean = true`), `ConfusableMedicalAffixGuard`, returning Top-250 unioned with matching doctor Top-50 and `BD_OPD_CORE` concepts.
   - **Stage L2 (`ClinicalL2RerankerService`):** Sub-0.5ms Java re-ranker supporting `mode = PLAIN | GUIDED`, `uiContext` multipliers, conciseness boost, bounded position-discounted time-decayed usage (`U <= 2.0`), soft `0.15x` demographic demotion (with `situation` / family-history exemptions), guided slot narrowing + Canonical Concept Promotion (`F4`), and empty-query inter-symptom co-occurrence (`I4`).
4. **Thin Stateless Search API Ready for Stage 2:** Expose `GET /api/search` (with Spring Boot CORS enabled) plus in-memory port interfaces (`UsageStatsPort`, `UnmappedTermPort`) so Stage 2's minimal `'use client'` Next.js workbench and Stage 3's SQLite/HAPI-FHIR adapters attach without modifying L1/L2 internals.
5. **Hard Quantitative Exit Verification:** Pass all 6 headless clinical scenarios, `SeedGpsIntegrityTest`, `Server P95 < 10 ms`, and `PrefixReplayEvaluator` benchmarks (`MRR@8 @Full >= 0.85`, `MRR@8 @3-chars >= 0.70`, `0` confusable cross-matches).

### 2.2 Explicit Stage 1 Non-Goals
- **No Frontend / Next.js UI** (deferred to Stage 2).
- **No SQLite JDBC Schema or Disk Persistence** (deferred to Stage 3; Stage 1 uses thread-safe in-memory `ConcurrentHashMap` adapters behind `UsageStatsPort` and `UnmappedTermPort`).
- **No HAPI FHIR R4 Serialization (`Condition` / `Observation` JSON)** or Admin Unmapped Review UI (deferred to Stage 3; Stage 1 verifies Canonical Concept Promotion IDs and escape-hatch capture at the domain/port level).
- **No Bangla Script or Transliterated Banglish** (`T5` — strictly English clinical terms, South Asian clinical English, and medical shorthand).
- **No Full RF2 Hierarchy / Transitive Closure / MRCM Graph Parsing** (`F2` — deferred to Production Phase 2).

### 2.3 Anti-Goals (Failure Even If Code Compiles)
- **Silent Fuzzy Auto-Commit:** Returning a fuzzy match without `matchTier = "FUZZY"` and `didYouMean = true`, or counting a `FUZZY` rank-#1 hit as an auto-committable keystroke win in `PrefixReplayEvaluator` (`T4`).
- **Clinical Opposite Cross-Matching:** Suggesting `hyperglycemia` when typing `hypoglyc` (or any pair in `ConfusableMedicalAffixGuard`).
- **Hallucinated or Inactive Seed SCTIDs:** Any concept ID, `pairedConceptId`, `findingSite.id`, `possibleCauses[].id`, or `coOccursWith[]` clinical ID in `bd_opd_snomed_seed.json` that does not match an active SNOMED GPS concept (`F6`).
- **Train/Test Leakage:** Computing `corpus_priors.json` or co-occurrence weights over the 20% held-out lines used in `eval_gold_500.jsonl`.
- **Unbounded Popularity Feedback Loops:** Allowing historical usage counts to exceed `U = 2.0` (`T7`).

---

## 3. Constraints & Environment

- **Runtime & Build:** Java 25 LTS + Maven (`3.9+`) + Spring Boot `4.1.1` (`spring-boot-starter-web`, `spring-boot-starter-test`), Apache Lucene `10.6.0` (`lucene-core`, `lucene-analysis-common`, `lucene-queries`). *(Workstation note: JDK 25 and Maven will be installed via Homebrew on macOS arm64 at the start of Gate 4.)*
- **Memory & Startup Budget:** `ByteBuffersDirectory` footprint <= 80 MB RAM (~55–60 MB expected for ~150k clinical GPS docs); cold index build <= 3.0s on Apple Silicon M4.
- **Latency SLA:** `Server P95 < 10.0 ms` (and `P99 < 20.0 ms`) measured in-process and over local HTTP after JVM warmup across 1,000 mixed prefix/phonetic/fuzzy queries on the full ~150k index.
- **Data Privacy:** Raw or anonymized Niramoy prescription dumps and Dr. Uttam PDF extracts remain **gitignored** (`data/raw/`, `data/interim/`). Only aggregate non-identifying concept weights (`seed/corpus_priors.json`), `seed/snomed_gps_baseline.tsv.gz` (CC BY 4.0), `seed/bd_opd_snomed_seed.json`, and de-identified short symptom strings in `seed/eval_gold_*.jsonl` may live in the repository.

---

## 4. Architectural Approaches Considered

### Approach 1 — Hexagonal Plain-Java Search Core + Two-Tier Test Index + Python Stdlib Corpus CLI *(Selected)*
- **Structure:** `GpsAndSeedLoader`, `LuceneL1IndexService`, `ConfusableMedicalAffixGuard`, and `ClinicalL2RerankerService` are plain constructor-injected Java 25 classes talking to thin port interfaces (`UsageStatsPort`, `UnmappedTermPort`, `CanonicalPromotionService`), wrapped by a minimal Spring Boot `@Configuration` and `GET /api/search` `@RestController`.
- **Testing:** Fast TDD suites (`SearchScenarioTests`) run in < 1.5s against the 75 seed concepts + a 2,000-row adversarial GPS distractor fixture; full-scale suites (`SeedGpsIntegrityTest`, `FullGpsBenchmarkTest`, `PrefixReplayEvaluator`) reuse a JVM-cached ~150k GPS singleton index.
- **Corpus Tooling:** Zero-dependency Python 3 stdlib CLI (`scripts/corpus_pipeline.py`) scrubs/splits messy Rx exports and mines priors; Java `CandidatePreLabeler` uses the ~150k engine to pre-suggest Top-3 SCTIDs on held-out lines for rapid clinician verification.
- **Why Selected:** Preserves `SPEC.md` §6.2 (`ByteBuffersDirectory` + `SearcherManager`), keeps Red-Green-Refactor under 2 seconds, cleanly isolates Stage 3 SQLite/FHIR behind ports, and uses Python where messy text wrangling is fastest.

### Approach 2 — All-Java `@SpringBootTest` Monolith *(Rejected)*
- **Tradeoff:** Fewer files initially, but reloads Spring + 150k `EdgeNGram` docs (4–8s penalty) across test boundaries and makes ad-hoc regex scrubbing over messy JSON/PDF prescription exports slower to iterate.

### Approach 3 — Pre-Built Disk `MMapDirectory` via Build Step *(Rejected)*
- **Tradeoff:** Faster cold start (~50ms vs. ~1.8s), but violates `SPEC.md` §6.2 (`ByteBuffersDirectory`), couples committed binary segments to exact Lucene versions, and complicates isolated NRT synonym mutation tests.

---

## 5. Detailed Stage 1 Architecture & Data Flow

```
Offline Corpus Prep (Python 3 stdlib + Java Pre-Labeler)
┌───────────────────────────┐     80% Train    ┌──────────────────────────┐
│ Niramoy JSON (PII-free)   │ ───────────────► │ seed/corpus_priors.json  │
│ + Dr. Uttam PDF lines     │                  │ (priors + co-occurrence) │
│ [gitignored data/raw/]    │     20% Held-Out └────────────┬─────────────┘
└─────────────┬─────────────┘ ───────────────► CandidatePreLabeler (Top-3)
              │                                             │
              ▼                                             ▼ Doctor Review
   Scrub + Trim Framing/Duration               seed/eval_gold_500.jsonl
                                               (+ eval_gold_bootstrap.jsonl)

Runtime / Headless JVM (Java 25 + Spring Boot 4.1.1)
┌────────────────────────────────────┐
│ seed/snomed_gps_baseline.tsv.gz    │ (~350k rows -> ~150k Active Clinical)
│ seed/bd_opd_snomed_seed.json       │ (75 curated English-only OPD concepts)
│ seed/corpus_priors.json            │ (optional static weights & pairs)
└─────────────────┬──────────────────┘
                  ▼
        ┌───────────────────┐
        │ GpsAndSeedLoader  │
        └─────────┬─────────┘
                  ├──────────────────────────────┐
                  ▼                              ▼
┌───────────────────────────────────┐  ┌───────────────────────────────────┐
│ LuceneL1IndexService (L1, ~2-4ms) │  │ ClinicalL2RerankerService (<0.5ms)│
│ - ByteBuffersDirectory            │  │ - ConcurrentHashMap Concept Docs  │
│ - IndexWriter + SearcherManager   │─►│ - MatchTier * Refset * uiContext  │
│ - exact / word_edge / phonetic    │  │ - Conciseness + Bounded U <= 2.0  │
│ - FeatureField("prior")           │  │ - Soft 0.15x Demographic Guard    │
│ - Gated Fuzzy + AffixGuard        │  │ - Guided Slots & Canonical Promo  │
│ - Top-250 U DocTop50 U BD_OPD_CORE│  │ - Co-Occurrence (q == "")         │
└───────────────────────────────────┘  └─────────────────┬─────────────────┘
                                                         ▼
                                      SearchResult / GET /api/search / Replay
```

### 5.1 Repository Layout (Stage 1 Slice)

```
hello-snomed/
├── docs/
│   ├── SPEC.md
│   └── plans/
│       └── 2026-12-02-stage1-headless-eval-design.md
├── scripts/
│   ├── corpus_pipeline.py                # De-ID scrub, duration trim, 80/20 split, prior/co-occur miner
│   └── test_corpus_pipeline.py           # Python stdlib unittest suite for scrubber/trimmer/leakage
├── seed/
│   ├── snomed_gps_baseline.tsv.gz        # Official 2026 GPS compressed (~8 MB, user-supplied before Gate 4)
│   ├── bd_opd_snomed_seed.json           # 75 curated BD OPD & RFE concepts (English + shorthand only)
│   ├── corpus_priors.json                # Static clinical weights + co-occurrence pairs (baseline + mined)
│   ├── eval_gold_bootstrap.jsonl         # Committed 120-line stratified BD OPD benchmark fixture
│   └── eval_gold_500.jsonl               # 300–500 doctor-verified held-out benchmark (populated from Niramoy/Uttam)
└── backend/
    ├── pom.xml                           # Java 25, Spring Boot 4.1.1, Lucene 10.6.0, Jackson, JUnit 5
    └── src/
        ├── main/java/org/eliooo/hellosnomed/
        │   ├── HelloSnomedApplication.java
        │   ├── config/
        │   │   ├── SearchEngineConfig.java
        │   │   └── CorsConfig.java
        │   ├── model/                    # Immutable Java 25 records (ClinicalConceptDoc, SearchRequest, etc.)
        │   ├── ingest/
        │   │   └── GpsAndSeedLoader.java
        │   ├── search/
        │   │   ├── ClinicalAnalyzers.java
        │   │   ├── ConfusableMedicalAffixGuard.java
        │   │   ├── LuceneL1IndexService.java
        │   │   ├── ClinicalL2RerankerService.java
        │   │   ├── CanonicalPromotionService.java
        │   │   └── HpiSearchOrchestrator.java
        │   ├── port/
        │   │   ├── UsageStatsPort.java
        │   │   ├── InMemoryUsageStatsAdapter.java
        │   │   ├── UnmappedTermPort.java
        │   │   └── InMemoryUnmappedTermAdapter.java
        │   ├── controller/
        │   │   └── HpiSearchController.java      # GET /api/search (Stage 1 scope)
        │   └── tools/
        │       └── CandidatePreLabeler.java      # CLI pre-filling Top-3 SCTIDs for held-out Rx review
        └── test/
            ├── java/org/eliooo/hellosnomed/
            │   ├── SeedGpsIntegrityTest.java
            │   ├── ConfusableMedicalAffixGuardTest.java
            │   ├── SearchScenarioTests.java      # Scenarios 1-6 over seed + 2k adversarial slice
            │   ├── FullGpsLatencyAndScenarioTest.java
            │   └── PrefixReplayEvaluator.java    # MRR@8 (@3, @Full), Hit@1, Keystrokes-to-#1 harness
            └── resources/
                └── gps_adversarial_2k.tsv        # Deterministic fast-TDD distractor fixture
```

---

## 6. Component Specifications & Locked Decisions

### 6.1 Corpus Pipeline (`scripts/corpus_pipeline.py`) & Gold Schema
1. **Input Contract (`data/raw/` — gitignored):** Accepts Niramoy PII-excluded JSON (array or JSONL of encounters with complaint/diagnosis strings or arrays, optional `specialty`, `age`, `sex`) and optional plain-text/JSONL lines extracted from Dr. Uttam Kumar's PDFs.
2. **Deterministic Scrubber & Trimmer:**
   - **PII Guard:** Strips BD mobile numbers (`(?:\+?88)?01[3-9]\d{8}`), emails, NID/MRN-like 8+ digit strings, dates (`\d{1,2}[/-]\d{1,2}[/-]\d{2,4}`), and honorific name spans (`Mr\.|Mrs\.|Md\.|Mst\.|Dr\.` followed by capitalized words).
   - **Framing vs. Semantic Prefix Rule *(Decided in Gate 1)*:**
     - **Strip pure framing prefixes** (`^(?:c/o|c\\o|complains of|chief complaint:?)\s+`, case-insensitive) when generating `replayQuery` (and mirror this exact strip in L1 query normalization so live doctors typing `"C/O fever"` aren't penalized).
     - **Preserve semantic prefixes** (`H/O `, `K/C/O `, `F/H/O `, `P/H/O `) because they alter semantic tag and target SCTID (e.g., `H/O RTA` -> `situation` vs. `RTA` -> `event`).
   - **Trailing Modifier Trim:** Strips trailing duration/onset/severity tails (`\b(?:for|since|x|×)\s+\d+\s*(?:hr|hrs|hour|hours|d|day|days|wk|wks|week|weeks|mo|month|months|yr|yrs|year|years)\b.*$`, `(?:mild|moderate|severe)\s*$`) into metadata while preserving the core clinical phrase in `replayQuery`.
3. **Deterministic 80/20 Encounter Split:** Hash `encounterId` (SHA-256 mod 100): `< 80` goes to bulk prior/co-occurrence mining (`seed/corpus_priors.json`); `>= 80` goes to held-out candidate pool (`data/interim/heldout_unlabeled.jsonl`) for `CandidatePreLabeler` -> doctor sign-off -> `seed/eval_gold_500.jsonl`. Zero encounter overlap.
4. **Locked `eval_gold_*.jsonl` Row Schema *(Decided in Gate 1)*:**
   ```json
   {
     "id": "opd-0001",
     "rawLine": "C/O loose motion for 3 days",
     "replayQuery": "loose motion",
     "uiContext": "CHIEF_COMPLAINT",
     "querySlice": "SYNONYM_SHORTHAND",
     "expectedConceptIds": ["62315008"],
     "patientAge": 32,
     "patientSex": "M",
     "specialty": "MEDICINE"
   }
   ```
   - `uiContext`: `"CHIEF_COMPLAINT" | "RFE" | "DIAGNOSIS"`
   - `querySlice`: `"EXACT" | "SYNONYM_SHORTHAND" | "PHONETIC" | "FUZZY"`

### 6.2 2026 SNOMED GPS Ingestion & `SeedGpsIntegrityTest`
1. **GPS File Format (`seed/snomed_gps_baseline.tsv.gz`):**
   - Streamed via `GZIPInputStream` + `BufferedReader` (`UTF-8`).
   - **Author Call — Header-Driven Column Resolution:** Parse header line by column name (`ConceptID`/`id`, `Active`/`active`, `FSN`/`FullySpecifiedName`, `USPreferredTerm`/`PreferredTerm`) rather than hardcoded column indices, defaulting to standard 4-column GPS order (`ConceptID \t Active \t FSN \t USPreferredTerm`) if header names vary slightly.
   - **Filtering:** Keep rows where `Active == "1"` and the trailing parenthetical semantic tag in `FSN` (regex `\(([^()]+)\)\s*$`) is in `{"finding", "disorder", "event", "procedure", "situation"}`.
2. **Demographic Guard Heuristic on Baseline GPS (`SPEC.md` §4.1 & `T6`):**
   - Explicit `demographicGuard` in `bd_opd_snomed_seed.json` wins when present.
   - Otherwise inferred once at load time from lowercase `FSN` (exempting immediately if `semanticTag == "situation"` or `FSN` contains `"history of"`, `"family history"`, `"maternal history"`, or `"paternal history"` -> `NONE`):
     - `FEMALE_ONLY`: contains `"pregnancy"`, `"maternal"`, `"obstetric"`, `"uterine"`, `"uterus"`, `"ovarian"`, `"ovary"`, `"vaginal"`, `"vulval"`, `"cervix"`, `"menstrual"`, `"dysmenorrhea"`, `"amenorrhea"`, `"endometriosis"`, `"eclamps"`.
     - `MALE_ONLY`: contains `"prostat"`, `"testicular"`, `"testis"`, `"scrotal"`, `"penile"`, `"erectile"`, `"spermat"`, `"epididym"`.
     - `PEDIATRIC_NEONATAL_ONLY`: contains `"neonatal"`, `"newborn"`, `"perinatal"`, `"infantile"`, `"congenital pyloric"`.
     - Otherwise `NONE`.
3. **Seed Merge & `SeedGpsIntegrityTest` (`F6`):**
   - All 75 curated entries in `seed/bd_opd_snomed_seed.json` overlay rich fields (`rootKernel`, English/shorthand `synonyms[]`, `coOccursWith[]`, `facets`, `baseWeight`, `"BD_OPD_CORE"` refset) onto their matching GPS concept.
   - **Residual `T5` Cleanup:** `bd_opd_snomed_seed.json` contains **zero** Bangla Unicode (`\u0980-\u09FF`) or Banglish transliterations; `SeedGpsIntegrityTest` asserts ASCII/Latin clinical English & shorthand only, verifies every seed `conceptId`, `pairedConceptId`, and `coOccursWith[]` ID exists in `snomed_gps_baseline.tsv.gz` with `Active == 1`, and verifies `fsn` matches GPS verbatim. *(Author Call: Anatomical `findingSite.id` / non-clinical object IDs in `facets` that belong to `body structure` or `physical object` hierarchies excluded by our 5-tag clinical filter are validated either against the unfiltered GPS stream during `SeedGpsIntegrityTest` if present in 2026 GPS, or syntax-validated via Verhoeff SCTID checksum.)*

### 6.3 Stage L1 — NRT Lucene `10.6.0` Index & Query Architecture
1. **Lucene Document Fields (`LuceneL1IndexService`):**
   - `concept_id`: `StringField` (stored, unique key for `IndexWriter.updateDocument(new Term("concept_id", id), doc)`).
   - `semantic_tag`: `StringField` (not stored or stored; used for `TermInSetQuery` `uiContext` filter).
   - `refset`: multi-valued `StringField` (`"GPS"`, `"BD_OPD_CORE"`).
   - `exact_norm`: multi-valued `StringField` — lowercase, whitespace-normalized `preferredTerm`, `rootKernel`, `conceptId`, and each `synonym` (enables 0-ambiguity exact phrase/shorthand hit).
   - `word_tokens`: `TextField` analyzed with `StandardTokenizer` + `LowerCaseFilter` + `ASCIIFoldingFilter` (used for whole-token match & `FuzzyQuery`).
   - `word_edge`: `TextField` analyzed with `StandardTokenizer` + `LowerCaseFilter` + `ASCIIFoldingFilter` + `EdgeNGramTokenFilter(1, 15)` at **index time**, and `StandardTokenizer` + `LowerCaseFilter` + `ASCIIFoldingFilter` (no `EdgeNGram`, truncated to 15 chars) at **query time**. Includes `preferredTerm`, `synonyms[]`, `rootKernel`, `facets.findingSite.label`, `facets.possibleCauses[].label`, and `facets.possibleCauses[].objectExamples[]` (so `"pin nose"` matches `Foreign body in nose` directly!).
   - `phonetic_edge`: `TextField` using custom `ClinicalPhoneticCharFilter` / token folding (`^ph->f`, `^pn->n`, `^ps->s`, `^rh->r`, `^wr->r`, `ae->e`, `oe->e`, `hoea->hea`, `oea->ea`) + `EdgeNGramTokenFilter(1, 15)` at index time, and folded non-ngram tokens at query time (`"faryng"` -> `"faryng"` matches `"pharyngitis"` -> `"faryngitis"` at `matchTier = PHONETIC`).
   - **`phonetic_tokens` *(Author Call to guarantee Scenario 4 `"nemonia"` -> `"Pneumonia"`)*:** Same phonetic folding **without** `EdgeNGramTokenFilter`. Because `"nemonia"` drops both `'p'` and `'u'`, raw `FuzzyQuery("word_tokens", "nemonia", 2, prefixLength=1)` would fail (`'n' != 'p'`). Running `FuzzyQuery` against `phonetic_tokens` (`"nemonia"` vs. `"neumonia"`) preserves `prefixLength = 1` (`'n' == 'n'`) and resolves in 1 edit as `matchTier = FUZZY`!
   - `prior`: `FeatureField("prior", "clinical_weight", weight)` where `weight` is strictly `> 0.0f` (`1.0f` for baseline GPS; `max(1.0f, seed.baseWeight + corpusPrior)` for curated/mined concepts).
2. **NRT Lifecycle (`T2`, `I3`):**
   - Backed by `ByteBuffersDirectory`, single open `IndexWriter`, and `SearcherManager(writer, true, true, null)`.
   - Reads use `SearcherManager.acquire()` inside `try / finally { searcherManager.release(searcher); }`.
   - `teachSynonym(conceptId, newAlias)` updates both the in-memory `ClinicalConceptDoc` map and `IndexWriter.updateDocument(...)`, then calls `searcherManager.maybeRefreshBlocking()` so the next keystroke sees the taught alias in < 5ms.
3. **L1 Query Execution & Candidate Union (`T1`, `T4`):**
   - Strip leading framing `c/o ` if present; preserve `h/o `, `k/c/o `, `f/h/o `. Normalize slashes in known shorthands (`h/o` -> token `ho` + exact `h/o`) so standard tokenization doesn't split `"H/O"` into single letters.
   - **Pass 1 (Non-Fuzzy):** `BooleanQuery` with `FILTER` on `uiContext` allowed `semantic_tag`s + `SHOULD` clauses across `exact_norm` (boost `8.0f`), `MUST`-all-tokens on `word_edge` (boost `4.0f`), `MUST`-all-tokens on `phonetic_edge` (boost `2.5f`), plus `SHOULD` `FeatureField.newSaturationQuery("prior", "clinical_weight")`. Collect **Top-250**.
   - **Doctor Top-50 & `BD_OPD_CORE` Habituation Union (`T1`):** Scan the active doctor's top 50 committed concepts (from `UsageStatsPort`) + matching `BD_OPD_CORE` concepts in memory; union any concept matching the query prefix/phonetic/facet constraints into the L1 candidate set before L2 scoring.
   - **Pass 2 (Gated Fuzzy Fallback — `T4`):** Triggered **only** when `q.trim().length() >= 4` and Pass 1 returns `< 3` candidates (or when an earlier token in a multi-token query has 0 exact/prefix/phonetic matches).
     - **Hard Prefix Block:** If any query token starts with a protected clinical prefix (`hypo`, `hyper`, `brady`, `tachy`, `olig`, `poly`, `micro`, `macro`, `intra`, `extra`, `pre`, `post`, `sub`, `supra`, `anti`, `pro`, `ab`, `ad`), **skip fuzzy expansion on that token** (or strip/lock the prefix and require exact prefix match on the candidate).
     - Otherwise run `FuzzyQuery(term, maxEdits = token.length() >= 6 ? 2 : 1, prefixLength = 1, maxExpansions = 50, transpositions = true)` across `word_tokens` and `phonetic_tokens`.
     - Pass every fuzzy hit through `ConfusableMedicalAffixGuard.isConfusable(queryToken, candidateMatchedTerm)`: if true, **reject** the fuzzy candidate completely.
     - Tag surviving Pass-2-only candidates with `matchTier = MatchTier.FUZZY` and `didYouMean = true`.

### 6.4 `ConfusableMedicalAffixGuard` (`SPEC.md` §4.2)
Deterministic bidirectional guard table checking query tokens against candidate terms/synonyms whenever edit-distance or phonetic fallback is active:
- Prefix opposites: `hypo*` <-> `hyper*` (`hypotension`/`hypertension`, `hypoglycemia`/`hyperglycemia`, `hypothyroidism`/`hyperthyroidism`, `hyponatremia`/`hypernatremia`, `hypokalemia`/`hyperkalemia`), `brady*` <-> `tachy*`, `abduct*` <-> `adduct*`, `pre*` <-> `post*`, `ante*` <-> `retro*`.
- Suffix / root confusables: `dysphagia` <-> `dysphasia`, `aphagia` <-> `aphasia`, `perineal` <-> `peroneal`, `*otomy` <-> `*ostomy`, `ileum`/`ileal` <-> `ilium`/`iliac`, `*kalemia` <-> `*calcemia`, `prostate`/`prostatic` <-> `prostrate`/`prostration`, `ureter*` <-> `urethr*`, `vesical` <-> `vesicular`.

### 6.5 Stage L2 — Composite Behavioral Re-Ranker (`ClinicalL2RerankerService`)
For each candidate `c` in the L1 union set (when `q` is non-empty OR guided slot filters `kernel`/`site`/`cause` are active):

#### 1. Match Tier & Synonym Attribution (`M_tier` & `matchedSynonym`)
Evaluate normalized `q` against `c.preferredTerm`, `c.rootKernel`, and each `s` in `c.synonyms` (plus `objectExamples`):
- **`EXACT` (`100.0`):** `q` equals `preferredTerm`, `rootKernel`, `conceptId`, or an exact synonym/shorthand (`"loose motion"`, `"H/O RTA"`, `"SOB"`). *(Author Call — resolving residual `T5` table note in `SPEC.md` §4.3: Exact preferred/kernel/shorthand = `100.0`, Exact English vernacular synonym = `95.0` so exact preferred term wins ties while vernacular synonyms still crush prefix distractors; populate `matchedSynonym` whenever the best match came via a synonym rather than `preferredTerm`.)*
- **`PREFIX` (`75.0`):** All query tokens prefix-match words in `preferredTerm`, a single `synonym`, or combined `preferredTerm + facets/objectExamples` (`"pin nose"`).
- **`PHONETIC` (`62.0`):** *(Author Call)* 0-edit match achieved via `phonetic_edge` folding (`"faryng"` -> `Pharyngitis`, `"neumonia"` -> `Pneumonia`). Ranked cleanly below true orthographic prefix (`75.0`) and well above fuzzy (`35.0`).
- **`FUZZY` (`35.0`):** Retrieved only via Pass-2 `FuzzyQuery`; always sets `didYouMean = true`.

#### 2. Refset & Static Corpus Prior Multiplier (`P`)
- `refsetBoost`: `1.6` if `c.refsets` contains `"BD_OPD_CORE"`, else `1.0`.
- `priorBoost`: `1.0 + 0.15 * Math.log1p(c.clinicalPriorWeight)` (gentle monotonic tie-breaker from `baseWeight` + `corpus_priors.json`, bounded ~`1.0..1.7` so text match quality stays dominant).

#### 3. `uiContext` Semantic-Tag Multiplier (`C`)
| `uiContext` | `finding` | `disorder` | `event` | `situation` | `procedure` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `CHIEF_COMPLAINT` | `3.0` | `1.0` | `2.2` | *(filtered)* | *(filtered)* |
| `RFE` | `2.5` | `1.5` | `2.2` | `2.5` | `2.5` |
| `DIAGNOSIS` | `1.2` | `3.0` | *(filtered)* | *(filtered)* | *(filtered)* |

#### 4. Conciseness Boost (`L`)
- `L = 1.0 / (1.0 + 0.05 * c.preferredTerm().length())`

#### 5. Three-Tier Time-Decayed Usage Boost (`U <= 2.0`, `T7`)
- Lazy decay on read: `decayed = rawWeight * Math.pow(0.5, daysElapsed / 30.0)`.
- `U = Math.min(2.0, 1.0 + Math.log10(1.0 + 5.0 * docDecayed + 2.5 * specDecayed + 1.0 * globalDecayed))`.
- Position-bias update rule (`UsageStatsPort.recordCommit`): `+0.2` if `selectedRank == 1`, else `+1.0` (for `selectedRank >= 2` or guided promotion).

#### 6. Guided Facet & Canonical Promotion Multiplier (`F`) + Demographic Guard (`D`)
- **Demographic Guard (`D`, `T6`):** `1.0` if compatible or `patientAge`/`patientSex` is null or concept is `situation` / family-history exempt; **`0.15`** if `demographicGuard` conflicts (`MALE_ONLY` on `F`, `FEMALE_ONLY` on `M`, `PEDIATRIC_NEONATAL_ONLY` on `patientAge >= 18`).
- **Guided Slot Narrowing & Canonical Concept Promotion (`F`, `F4`):**
  - When `mode == GUIDED`:
    - Locking `kernel` boosts concepts with matching `rootKernel` (`2.5x`).
    - Locking `site` boosts concepts with matching `facets.findingSite.label/id` (`3.0x`).
    - Locking `cause` boosts concepts matching `facets.possibleCauses[].label/id` (`3.0x`), **and** if `(kernel/parent + site + cause)` resolves to a `pairedConceptId` in `CanonicalPromotionService` (e.g., `Obstruction + Nose + Foreign body` -> `74686005 | Foreign body in nose`), inject that canonical target concept into the candidate pool with **`F = 12.0x`** (`matchTier = EXACT`) so the canonical pre-coordinated SNOMED GPS concept is guaranteed Rank `#1`!
- **Final L2 Composite Score:**
  ```java
  double l2Score = M_tier * refsetBoost * priorBoost * C * L * U * F * D;
  ```
  *(Every factor is returned inside `ScoreBreakdown` on each `MatchedConcept` DTO for full explainability and unit-test assertions.)*

#### 7. Engine A — Guided Slot Prompting & Empty-Query Co-Occurrence (`I4`)
- **Intra-Symptom Slots (`mode == GUIDED`):**
  - No `kernel` locked & top/active seed concept has `rootKernel`: `nextSlotPrompt = "kernel"`.
  - `kernel` locked, `site` null: aggregate distinct `findingSite` values across seed concepts sharing `kernel`, sorted by `baseWeight * U`, emit top 6 in `slotOptions[]`, set `nextSlotPrompt = "findingSite"`.
  - `kernel` + `site` locked, `cause` null: emit `possibleCauses[]` labels for that `(kernel, site)` in `slotOptions[]`, set `nextSlotPrompt = "cause"`.
  - `kernel` + `site` + `cause` locked (or no causes defined): emit `qualifiers[]` (`laterality`, `duration`, `severity`), set `nextSlotPrompt = "qualifier"`.
  - In `mode == PLAIN`: `nextSlotPrompt = null`, `slotOptions = List.of()`.
- **Inter-Symptom Co-Occurrence (`q.isBlank()` and `!activeConcepts.isEmpty()`):**
  - Candidate pool = union of `coOccursWith[]` from seed + `corpus_priors.json` pairs + in-memory `UsageStatsPort` committed pairs, excluding concepts already in `activeConcepts` and respecting `uiContext` filter + `D` demographic guard.
  - Score via locked `I4` formula:
    `coOccurrenceScore(A, c) = sum_{a in A} [ corpusPriorWeight(a, c) + Math.min(3.0, Math.log1p(decayedCommitPairs(a, c))) ]`
  - Return top 6 in `nextSymptomChips[]`.

### 6.6 Stage 1 Java Contracts & Thin REST Endpoint
- **`SearchRequest` Record *(includes `kernel` fix agreed in Gate 1)*:**
  ```java
  public record SearchRequest(
      String q,
      SearchMode mode,          // PLAIN (default if null), GUIDED
      UiContext uiContext,      // CHIEF_COMPLAINT (default), RFE, DIAGNOSIS
      String kernel,            // optional locked rootKernel (e.g. "Obstruction")
      String site,              // optional locked findingSite label or SCTID
      String cause,             // optional locked cause label or SCTID
      String doctorId,          // optional (e.g. "dr-rahim")
      String specialty,         // optional (e.g. "MEDICINE")
      Integer patientAge,       // optional
      String patientSex,        // optional ("M" | "F")
      List<String> activeConcepts
  ) {}
  ```
- **`GET /api/search` (`HpiSearchController`):** Maps query params directly to `SearchRequest` and returns `SearchResponse`:
  - `nextSlotPrompt`, `slotOptions[]`, `nextSymptomChips[]`, `matchedConcepts[]` (Top 8, each with `conceptId`, `preferredTerm`, `fsn`, `semanticTag`, `matchedSynonym`, `matchTier`, `didYouMean`, `autoCommittable` [`matchTier != FUZZY`], `l1Score`, `l2Score`, `scoreBreakdown`), `serverElapsedMicros`.
- **Headless Stage 1 Service Hooks (for Scenarios 5 & 6 tests without Stage 3 HTTP/SQLite/FHIR):**
  - `HpiSearchOrchestrator.recordCommit(...)`: resolves canonical promotion (`CanonicalPromotionService`), updates `UsageStatsPort` (position-discounted `+0.2` vs `+1.0` + co-occurrence pairs) if coded, or records raw free text in `UnmappedTermPort` in 0ms if unmapped (`conceptId == null`). Returns lightweight Stage 1 `CommittedEntryResult(canonicalConceptId, freeText, autoPromoted)` (Stage 3 wraps this in `FhirMapperService` + `UsageSqliteRepository`).
  - `HpiSearchOrchestrator.teachSynonym(conceptId, synonym)`: updates `ClinicalConceptDoc`, refreshes Lucene NRT via `SearcherManager.maybeRefreshBlocking()`, and marks alias `provisional = true`.

---

## 7. Verification Strategy, `PrefixReplayEvaluator` & Exit Gates

### 7.1 `PrefixReplayEvaluator` Metric Specification *(Locked Option A)*
Given a JSONL evaluation file (`eval_gold_bootstrap.jsonl` in CI; `eval_gold_500.jsonl` on full corpus):
For each row `i` with `replayQuery` of length `N` and gold set `G = expectedConceptIds`:
1. **`MRR@8 @3-chars`:** Execute search at `q = replayQuery.substring(0, Math.min(3, N))`. Let `r` be the highest rank (`1..8`) among `matchedConcepts` whose `conceptId` is in `G` (`0` if absent). Contribute `r > 0 ? 1.0 / r : 0.0`.
2. **`MRR@8 @Full`:** Execute search at `q = replayQuery`. Contribute `r_full > 0 ? 1.0 / r_full : 0.0`.
3. **`Hit@1 (%)` & `Hit@8 (%)`:** Percentage of queries where a gold ID is at rank `#1` (or within `#1..#8`) at `q = replayQuery`.
4. **`Keystrokes-to-#1` & `Keystrokes Saved (%)` (Non-Fuzzy Only, `T4`):**
   - Replay `k = 1, 2, ..., N`. Find smallest `k` where `matchedConcepts[0].conceptId` is in `G` **and** `matchedConcepts[0].matchTier != FUZZY`.
   - Record `k` on hits and `keystrokesSavedPct = (1.0 - (double) k / N) * 100.0`.
   - For `querySlice == FUZZY` rows, separately assert and report **`DidYouMean@8 (%)`** (gold concept surfaced in Top-8 with `didYouMean == true` and `autoCommittable == false`).
5. **Per-Slice Report:** Prints Markdown + JSON summary broken down across `ALL`, `EXACT`, `SYNONYM_SHORTHAND`, `PHONETIC`, and `FUZZY`.

### 7.2 Six Mandatory Headless Scenario Tests (`SearchScenarioTests` & `FullGpsLatencyAndScenarioTest`)
*(Note: Exact SNOMED CT IDs in seed & assertions—such as `74686005 | Foreign body in nose`—are verified verbatim against `snomed_gps_baseline.tsv.gz` by `SeedGpsIntegrityTest`.)*
1. **Scenario 1 — Guided Slot Flow & Canonical Promotion:** `mode=GUIDED`, locking `kernel=Obstruction` -> `site=Nose` -> `cause=Foreign body` promotes `Foreign body in nose` to Rank `#1` and canonical commit code over ~150k GPS distractors.
2. **Scenario 2 — Multi-Word Shortcut & Co-Occurrence:** `"pin nose"` (and `"nose pin"`) ranks `Foreign body in nose` `#1` directly; `q=""` with `activeConcepts=[Fever]` returns `Headache`, `Body ache`, `Cough` in `nextSymptomChips[]`.
3. **Scenario 3 — South Asian Clinical English & Disambiguation:** `"loose motion"` ranks `62315008 | Diarrhea` `#1` with `matchedSynonym="loose motion"`; `"acidity"` surfaces both `16331000 | Heartburn` and `162031009 | Dyspepsia` in Top-8 with disambiguation metadata.
4. **Scenario 4 — Phonetic Prefix, Safe Fuzzy & Confusable Guard:** `"faryng"` -> `Pharyngitis #1` (`PHONETIC`); `"neumonia"` -> `Pneumonia #1` (`PHONETIC`); `"nemonia"` and `"daibetes"` (`DIAGNOSIS`) -> `Pneumonia` / `Diabetes mellitus` with `matchTier=FUZZY`, `didYouMean=true`, `autoCommittable=false`; `"hypoglyc"` never returns `Hyperglycemia` in Top-8 (and vice versa across all confusable pairs).
5. **Scenario 5 — `uiContext` & Bounded Position-Discounted Usage:** `"follow up"` promotes `Follow-up encounter` under `RFE`; rank-3 commits for `doctorId=dr-rahim` increment by `+1.0` (vs. `+0.2` at rank 1), elevating the doctor's preferred concept while 10,000 simulated commits never exceed `U == 2.0`. Soft `0.15x` demographic guard demotes sex/age-mismatched findings while exempting `situation` and `"family history"` concepts.
6. **Scenario 6 — Escape Hatch & NRT Synonym Teaching:** Unmapped text commit logs immediately in `UnmappedTermPort` with `canonicalConceptId = null`; calling `teachSynonym` refreshes `SearcherManager` in NRT so the new English shorthand ranks `#1` on the very next search call.

### 7.3 Hard Stage 1 Exit Criteria (Gate to Unlock Stage 2)
- [ ] `python3 -m unittest scripts/test_corpus_pipeline.py` passes (PII scrubbing, `C/O` vs `H/O` handling, zero train/test leakage).
- [ ] `mvn test` passes 100% including `SeedGpsIntegrityTest` against real 2026 `snomed_gps_baseline.tsv.gz` (75/75 seed concepts valid, active, verbatim FSN, zero Bangla/Banglish).
- [ ] All 6 clinical scenarios pass on both the fast 2k adversarial index and the full ~150k GPS index.
- [ ] Full ~150k GPS latency benchmark (200 warmup + 1,000 measured queries) achieves **`Server P95 < 10.0 ms`**.
- [ ] `PrefixReplayEvaluator` achieves **`MRR@8 @Full >= 0.85`**, **`MRR@8 @3-chars >= 0.70`**, and **`0` confusable affix cross-matches** on `eval_gold_bootstrap.jsonl` (and on `eval_gold_500.jsonl` once Niramoy/Uttam lines are dropped in).

---

## 8. Explicit Author Calls vs. Details Left to the Builder

### 8.1 Author Calls Made in This Design (Check While Reviewing)
1. **Added `phonetic_tokens` (whole folded token field alongside `phonetic_edge`):** Required so char-0 phonetic typos that *also* have an internal edit (`"nemonia"` -> `"pneumonia"`) satisfy `FuzzyQuery(..., prefixLength = 1)` without dropping `prefixLength` to `0` (which would blow the < 10ms SLA on 150k docs).
2. **Match Tier Scalar Refinement (`M_tier`):** Replaced the residual `T5` Bangla tier (`90`) in `SPEC.md` §4.3 with: `EXACT` preferred/kernel/shorthand (`100.0`), `EXACT` English vernacular synonym (`95.0`), `PREFIX` (`75.0`), `PHONETIC` (`62.0`), `FUZZY` (`35.0`).
3. **Added `kernel` to `SearchRequest` & `GET /api/search`:** Patches the missing parameter in `SPEC.md` §6.3 so stateless Guided slot stepping (`Obstruction` -> `Nose` -> `Foreign body`) retains the root kernel when `q` is cleared.
4. **Header-Based GPS TSV Parser + SCTID Validation for Non-Clinical Facet IDs:** Anatomical site IDs (`45206002 | Nasal structure`) have tag `(body structure)` rather than the 5 indexed clinical tags; `SeedGpsIntegrityTest` validates those facet IDs against the raw unfiltered GPS file (before clinical-tag filtering) so anatomical SCTIDs are verified too.

### 8.2 Left to the Builder (Gate 3 Plan & Gate 4 Implementation)
- Exact selection of the 75 `BD_OPD_CORE` concepts in `bd_opd_snomed_seed.json` (beyond the mandatory concepts required by Table 5.1 and Scenarios 1–6), derived directly from the real 2026 GPS TSV.
- Exact composition of the 120 rows in `seed/eval_gold_bootstrap.jsonl` and 2,000 rows in `gps_adversarial_2k.tsv`, stratified across `EXACT`, `SYNONYM_SHORTHAND`, `PHONETIC`, `FUZZY`, and confusable traps.
- Internal package helper classes, Jackson serializer annotations, and exact tuning of `FeatureField.newSaturationQuery` weight/pivot constants provided all Stage 1 scenarios, `MRR@8`, and `P95 < 10 ms` gates pass.
