# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (embeddable eRx UI workbench + interactive developer showcase & terminology API)

## Users

- **Primary buyer & integrator:** Software engineers, CTOs, and health-tech product teams building EHR / eRx products for doctors who want a ready-to-use, doctor-native clinical terminology server instead of spending months turning raw Snowstorm/SNOMED into an OPD-usable UI.
- **Primary end-user:** Practicing Outpatient Department (OPD) doctors — including 45–65-year-old senior clinicians who are not tech-savvy — seeing 60–100 patients/day under intense time pressure (with Bangladesh OPD / BetterHealth eRx as the initial proving ground).
- **Secondary visitor (Public Showcase):** Health-tech founders, clinical informaticists, and doctors testing Clinioo live on the web to visually inspect the depth of the SNOMED CT graph, guided slots, voice-to-slot flow, and on-the-fly clinical document generation.

## Product Purpose

**Clinioo is the doctor-native SNOMED CT terminology server — built for engineers to ship EHRs clinicians actually love, and showcased visually so anyone can see the depth of the engine.**

- **Why it exists:** Raw SNOMED CT and Snowstorm servers are built for terminologists and medical coders, not practicing clinicians. Embedding them directly into a 3-minute OPD workflow creates massive engineering overhead and unusable flat dropdowns. Clinioo adds the clinical intelligence, South Asian clinical English interface terminology, guided SNOMED attribute UX, voice-to-slot guidance, and self-learning per-doctor ranking layer so SNOMED CT works effortlessly in daily practice.
- **What success means:**
  - **For doctors:** Search naturally (by typing or speaking), elaborate complaints into clinically complete sentences in seconds, approve clinically connected Investigation and Diagnosis suggestions, and print/copy a clean clinical document while SNOMED CT + HL7 FHIR R4 data is captured silently in the background.
  - **For engineers & showcase visitors:** Visually see the depth of the terminology server in real time — every keystroke, chip click, and spoken phrase lighting up the linked SNOMED CT knowledge graph, attribute edges, strict lexical promotions, next-hop clinical pathways, ranking scores, and FHIR R4 / cross-map outputs.

## Positioning

Unlike raw terminology servers (such as Snowstorm or standard SNOMED CT browsers) and generic BM25 autocomplete boxes that dump hundreds of pre-coordinated strings on a busy doctor, Clinioo combines five capabilities in one embeddable engine:

1. **Clinician-first interface terminology:** Maps natural clinical search, South Asian clinical English (*"loose motion"*, *"acidity"*, *"burning micturition"*, *"giddiness"*), and medical shorthand (*"H/O RTA"*, *"LBP"*, *"SOB"*, *"K/C/O HTN + DM"*) to verified active SNOMED CT concepts without requiring doctors to memorize codes or FSNs.
2. **Guided clinical elaboration (keyboard & voice):** Walks clinicians through clinically verified SNOMED attributes (e.g., *"Low back pain"* → *"radiating to left lower limb"*, *"radiating / radicular"*, duration, onset, severity, remarks) via click, keyboard, or speech-to-text so complaints become fully specified and readable in place.
3. **Clinically safe cross-section next-hop suggestions:** Uses committed complaints to surface clinically connected suggestions in downstream sections — e.g., suggesting **Lumbosacral radiculopathy** in `Diagnosis` and **MRI of lumbar spine / MRI of brain / CBC with ESR** in `Investigation` — while strictly forbidding diagnostic auto-promotion inside `C/C List`.
4. **Self-learning, per-doctor personalization:** Automatically improves ranking as clinical usage flows through Clinioo and maintains multi-layer node caching (`Global OPD Base` → `Specialty Packs` → `Doctor Overlay`) so each doctor's frequent items, co-occurring chips, and guided slots adapt to their real specialty and practice.
5. **Visual depth & multi-code readiness:** Exposes an interactive visual SNOMED knowledge graph, live FHIR R4 payloads, and an extensible cross-mapping architecture (SNOMED CT as the canonical hub mapped outward to ICD-10/11 and downstream coding systems).

## Deployment & Data Tiers

- **Public / Free Showcase & Stateless Composer:** Generates clean clinical documents on the fly (Print / Copy-to-EHR) with **zero PHI stored**. Inputs are stateless and de-identified; raw patient notes are never persisted on Clinioo servers.
- **Paid / B2B Enterprise Engine:** Hosted or dedicated OPD terminology server + APIs for paying EHR/health-tech customers — supports full **HIPAA-ready processing**, tenant-isolated personalization from clinical data, and custom specialty packs.

## Operating Context & Two Seamless Views

Clinioo operates through **two complementary views over one live engine**:

1. **Clinician View (`Operate` Mode — Embeddable eRx Workbench):**
   - Built for 60–100 patients/day OPD workflows on standard clinic monitors across 5 eRx sections: `C/C List`, `Medical History` (Chronic, Surgical, Allergy + NKDA, Family, Social), `On Examination` (General, CVS, Respiratory, Abdominal, Neuro + Vitals), `Investigation`, and `Diagnosis`.
   - Precision, scanability, restraint, and zero visual noise — zero SNOMED codes or telemetry visible to the clinician.
2. **Visual Depth / Studio View (`Experience` Mode — Interactive Showcase & Developer Explorer):**
   - Built for engineers, founders, and visitors exploring Clinioo's depth without a 3-minute rush.
   - Displays the **Live Linked SNOMED Knowledge Graph** (2D/2.5D/3D spatial node visualization), **Voice-to-Slot Pipeline**, **Ranking & 3-Layer Cache Breakdown**, **FHIR R4 & Cross-Map Output**, and copyable API/SDK snippets reacting in real time as the user types, clicks, or speaks.

- **Authoritative references:** [docs/SPEC.md](docs/SPEC.md) (v2.4 architecture, ranking, FHIR R4, and evaluation specification), [DESIGN.md](DESIGN.md) (Apple HIG Botanical Emerald design system), and [docs/USE_CASES.md](docs/USE_CASES.md) (complete user stories and acceptance criteria).

## Capabilities and Constraints

### Locked Product & UX Invariants
- **Zero visible engineering noise in Clinician View:** Zero SNOMED codes, server milliseconds, or engineering telemetry appear in the clinician's field of view; technical inspection lives strictly inside the collapsed PoC Inspector drawer (or the explicit Studio / Visual Depth view).
- **Uninterrupted left search pane:** The left pane is 100% pure search + `Suggested` + `Frequent` chips (hiding already-added items) and is never hijacked or blocked by guided attribute slots.
- **Structured right documentation pane:**
  - Numbered clinical sentences (`tabular-nums`) with tab-wise `Clear`.
  - Single-open `[Elaborate]` / `[Specify]` / `[Notes]` → `[Hide]` accordion per item, **clickable in both `PLAIN` and `GUIDED` modes**, auto-collapsing on any defocus (outside click, typing in search, tab switch, `Esc`).
  - `PLAIN` vs. `GUIDED` controls only whether adding a guided item auto-expands its right-pane accordion.
  - BetterHealth-style Duration bar (`[ number ]` + `Hours | Days | Weeks | Months | Year`) + Tier 2 `+ More` (`Onset`, `Severity`, `Remarks`).
  - Zero-layout-shift **Anchored Micro-Popover** when clicking any underlined attribute word on a collapsed row (never overlaps an already-open accordion).
- **Exact per-section action verbs:** `Elaborate` on `C/C List`; `Specify` on `Medical History`, `On Examination`, and `Diagnosis`; `Notes` on `Investigation`.
- **Voice-to-Slot Guided Assistant:** Opt-in speech-to-text extracts candidate concepts and SNOMED slot attributes, highlights/stages them for fast clinician confirmation (never silently auto-committing unverified clinical terms), and lights up the linked knowledge graph live.
- **Dual-theme & clean print output:** Strict Light (White) and Dark mode parity in the workspace; A4 Print Preview is always crisp white `#FFFFFF` paper with `#000000` ink and **zero SNOMED codes**.

### Clinical Safety, Terminology & Performance Constraints
- **No diagnostic auto-promotion in `C/C List`:** Automatic canonical promotion inside `C/C List` is restricted strictly to 100% logically equivalent SNOMED lexical pre-coordinations (e.g., `Obstruction + Nose + Foreign body` → `74699008 | Foreign body in nose`; `Low back pain + localized lumbar + mechanical` → `279040009 | Mechanical low back pain`). Correlated diseases (`Lumbosacral radiculopathy`, `Migraine`) surface only as explicit 1-click suggestion chips in `Diagnosis`.
- **Mutually exclusive attribute guards:** Clinically contradictory slot combinations (e.g., `localized lumbar` + `radiating / radicular`) are mutually exclusive and never coexist on the same sentence.
- **Safe search & escape hatch:** No silent rank-#1 auto-commit on fuzzy typo matches (explicit amber *"Did you mean?"* badge required); opposite clinical affixes (`hypo-`/`hyper-`, `dysphagia`/`dysphasia`, etc.) are blocked from fuzzy cross-matching; free-text escape hatch saves immediately in 0 ms without blocking the doctor.
- **Verified SCTIDs only:** Every SNOMED CT concept ID must be verified active (`Active == 1`) against `seed/snomed_gps_baseline.tsv` (SNOMED CT GPS 2026-01-01).
- **Governance boundary:** Ranking weights, co-occurrence, and per-doctor node caching adapt automatically (`30-day` exponential decay, position-bias discounting, `U <= 2.0` cap). Binding new synonyms/shorthand to SNOMED SCTIDs or approving new slot templates is strictly human-gated; unreviewed AI mappings never mutate patient records.
- **Language scope:** English, South Asian clinical English, and medical shorthand. Vernacular Banglish and Bangla script are out of scope for V1.
- **Latency targets:** Server P95 < 10 ms and End-to-End Keystroke-to-Render P95 < 150 ms under simulated clinic Wi-Fi (80 ms RTT).
- **Standards compliance:** HL7 FHIR R4 resource routing (`Condition`, `Procedure`, `AllergyIntolerance`, `FamilyMemberHistory`, `Observation`, `ServiceRequest`, `Encounter.reasonCode`), with compound macros (`HTN + DM`) expanding into separate FHIR resources.

### Explicitly Undecided Product Facts
- Commercial pricing tiers and SNOMED MLDS affiliate licensing rollout beyond the GPS PoC remain open.
- Full production billing crosswalks (conditional SNOMED→ICD-10-CM / RxNorm rules) are post-V1; V1 exposes an extensible cross-map block on demo concepts.

## Brand Commitments

- **Product name:** **Clinioo**
- **Visual identity:** High-contrast Apple Botanical Emerald (`#007038` light / `#22C55E` dark) + Sunlit Lime brand accent, interlocking emerald clinical cross loop mark (`docs/design/assets/clinioo-logo-mark.png`), and **Clini** minimal geometric owl mascot (empty states, onboarding, and docs only — never in the active OPD header, clinical rows, or A4 print sheet).
- **Voice & writing standard:** Grounded in Apple HIG Writing — calm, concise, clinician-facing language with zero ontology jargon in Clinician View; clear, developer-grade precision in Studio / API View.

## Evidence on Hand

- **Architecture & clinical spec:** [docs/SPEC.md](docs/SPEC.md) (v2.4 — verified against 193,232 active clinical concepts from SNOMED CT GPS 2026-01-01, `CC BY-ND 4.0`).
- **Design system:** [DESIGN.md](DESIGN.md) and [docs/design/design-system.html](docs/design/design-system.html).
- **Real OPD corpus EDA:** [docs/data/opd_eda_report.md](docs/data/opd_eda_report.md) (4,009 de-identified Doctor 1 Neurology OPD prescriptions; 76–78% temporal Top-50 habit stability; 40.8% qualified C/C rate; `HTN + DM` observed 473×).
- **Terminology seed & O/E audit:** [seed/snomed_gps_baseline.tsv](seed/snomed_gps_baseline.tsv), [seed/bd_opd_snomed_seed.json](seed/bd_opd_snomed_seed.json), and [seed/oe_snomed_verified_review.tsv](seed/oe_snomed_verified_review.tsv) (502 verified active O/E concepts).
- **Absences (do not fabricate):** No customer testimonials, case studies, press, pricing claims, or completed Stage 2 clinician A/B trial results exist yet.

## Product Principles

Aligned with Apple's Human Interface Guidelines (**Purpose**, **Agency**, **Responsibility**, **Familiarity**, **Flexibility**):

1. **Purpose — Clinicians first, visual depth on demand:** Keep the 3-minute OPD view razor-clean while letting engineers and visitors open the Visual Depth Studio to see every SNOMED node, edge, and ranking decision live.
2. **Agency — Never interrupt clinical flow:** Uninterrupted left search, optional single-open right-pane elaboration, 0 ms free-text escape hatch, and clinician-confirmed voice staging.
3. **Responsibility — Guide, never diagnose for the doctor:** Explicit 1-click next-hop suggestions in `Investigation` and `Diagnosis`, strict lexical promotion only in `C/C List`, no silent fuzzy auto-commit, and hard Zero-PHI boundaries on the free tier.
4. **Familiarity — Match real OPD mental models:** 5 eRx sections, South Asian clinical English & shorthand, numbered clinical sentences, `Elaborate`/`Specify`/`Notes`, and crisp white A4 printouts.
5. **Flexibility — Adapt to every doctor, mode, and clinic:** `PLAIN` and `GUIDED` modes, Light and Dark modes, keyboard + voice input, WCAG 2.1 AA+ legibility for 45–65-year-old clinicians, and automatic 3-layer personalized ranking.

## Accessibility & Inclusion

- **Locked standard:** **WCAG 2.1 AA minimum** across all interactive controls, targeting **WCAG AAA** primary ink contrast (`>= 7:1`) for 45–65-year-old clinicians on standard clinic monitors, with full keyboard navigation, `prefers-reduced-motion`, `prefers-reduced-transparency`, and `prefers-contrast: more` support.
