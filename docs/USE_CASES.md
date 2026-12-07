# Clinioo — Product Use Cases & User Stories

> **Single Source of Truth** for every clinician, developer, and showcase user journey across **Clinioo** — the doctor-native SNOMED CT terminology server and guided clinical documentation engine.
> Aligned with [PRODUCT.md](../PRODUCT.md), [DESIGN.md](../DESIGN.md), and [docs/SPEC.md](SPEC.md).

---

## Personas

| Persona | Role & Context | Primary Goal in Clinioo |
|---|---|---|
| **Dr. Rahman (Senior OPD Clinician)** | 56-year-old Neurology/Medicine consultant seeing 70–100 OPD patients/day on a standard clinic monitor; non-tech-savvy, zero patience for coding jargon. | Document complete clinical notes in 3 minutes (keyboard, chips, or voice) and print a clean A4 prescription without ever seeing a SNOMED CT code. |
| **Arafat (EHR / Health-Tech Engineer)** | Senior backend/frontend engineer at a health-tech company building an eRx/EHR product; tired of raw Snowstorm ontology complexity. | Visually inspect how Clinioo ranks terms, guides SNOMED attributes, maps to FHIR R4 / ICD-10, and drop the API/SDK into his EHR in days instead of months. |
| **Dr. Nabila (Clinical Informaticist / Reviewer)** | Clinical lead auditing terminology quality, specialty packs, and safe synonym mappings. | Verify that every guided attribute, lexical promotion, and next-hop suggestion is clinically safe and human-governed. |

---

## Epic 1 — Rapid-Fire OPD Entry (`PLAIN` Mode · 3-Minute Visit)

### UC-1.1: Rapid Multi-Complaint Entry via Keyboard & Frequent Chips
- **User Story:** *As Dr. Rahman, I want to add 3–5 chief complaints back-to-back using keyboard search (`↓` / `↑` / `Enter`) or 1-click Frequent chips without the search pane ever closing or being hijacked, so I can keep pace with a 3-minute OPD visit.*
- **Flow:**
  1. Doctor starts in `PLAIN` mode on `C/C List`.
  2. Types `head` → `Headache` (`25064002`) is rank #1 → presses `Enter`.
  3. `Headache` appears as numbered Row `1.` in the right pane **collapsed**; search input clears and stays focused; `Headache` disappears from `Frequent` chips (no grayed-out ghost).
  4. Doctor clicks `Dizziness` (`404640003`) from `Frequent` → appears as Row `2.`.
- **Acceptance Criteria:**
  - Left search pane is never replaced or obscured by guided slot controls.
  - Dropdown rows show clean clinical text only (no `Finding` / `Disorder` ontology badges).
  - Server search P95 `< 10 ms`; E2E keystroke-to-render P95 `< 150 ms`.

### UC-1.2: South Asian Clinical English, Shorthand & Compound Macro Expansion
- **User Story:** *As Dr. Rahman, I want to type everyday clinic terms (`loose motion`, `LBP`, `H/O RTA`, `HTN + DM`) and have Clinioo resolve them to verified SNOMED CT concepts automatically, so I don't have to translate my vocabulary into textbook FSNs.*
- **Flow:**
  1. Doctor types `loose motion` → dropdown displays `Diarrhea` (`62315008`) with subtle `via "loose motion"` hint → `Enter` commits `Diarrhea`.
  2. Doctor types `HTN + DM` in `Medical History` → Clinioo expands it into **two separate numbered rows**: `Hypertension` (`38341003`) and `Diabetes mellitus` (`73211009`), backed by two separate FHIR R4 `Condition` resources.
- **Acceptance Criteria:**
  - Compound macro chips are NOT cluttering the main empty state; typing `HTN + DM` still triggers clean multi-concept expansion.
  - Each expanded item can be edited or removed independently.

### UC-1.3: On-Demand Late Elaboration in `PLAIN` Mode
- **User Story:** *As Dr. Rahman using `PLAIN` mode, I want to click `Elaborate` (or `Specify`) on any previously added row later in the consultation, so I am never locked out of structured details just because I started fast.*
- **Flow:**
  1. After adding 3 complaints in `PLAIN` mode, the patient mentions their low back pain has lasted 3 weeks.
  2. Doctor clicks **`Elaborate`** on Row `2.` → single-open accordion opens directly underneath Row `2.`.
  3. Doctor types `3`, clicks `Weeks`, and clicks outside → accordion auto-collapses, sentence reads `Low back pain for 3 weeks`.
- **Acceptance Criteria:**
  - `Elaborate` / `Specify` / `Notes` buttons remain visible and functional in **both `PLAIN` and `GUIDED` modes**.
  - `PLAIN` vs. `GUIDED` controls **only** whether adding a guided item auto-expands its accordion.

### UC-1.4: Zero-ms Free-Text Escape Hatch
- **User Story:** *As Dr. Rahman, when a patient describes an unusual or unmapped complaint, I want to press `Enter` and save it as free text in 0 ms, so the software never blocks me from finishing a prescription.*
- **Flow:**
  1. Doctor types `"clicking sound in jaw while chewing"` (no exact SNOMED match).
  2. Bottom row of dropdown shows `Add "clicking sound in jaw while chewing" as free text ↵`.
  3. Doctor presses `Enter` → saved immediately as a clean numbered row; marked `unmapped / free text` silently in the Inspector (`FHIR Condition.code.text` only).
- **Acceptance Criteria:**
  - Zero modal dialogs, zero forced coding, zero latency penalty.

---

## Epic 2 — Guided Clinical Elaboration (`GUIDED` Mode · High-Density Consult)

### UC-2.1: Right-Pane Auto-Expand Elaboration (Uninterrupted Left Search)
- **User Story:** *As Dr. Rahman in `GUIDED` mode, when I select `Low back pain`, I want its clinically verified SNOMED attributes (`Radiation`, `Course`, `Duration`, `+ More`) to expand automatically on the right while keeping my left search bar free, so I can either elaborate immediately or keep adding complaints.*
- **Flow:**
  1. Doctor switches segmented control to `GUIDED` and selects `Low back pain` (`279039007`).
  2. Row `1.` appears on the right with its **Single-Open Accordion** expanded:
     - **Tier 1:** `Radiation` (`left lower limb`, `right lower limb`, `bilateral lower limbs`, `localized lumbar`), `Course` (`radiating / radicular`, `mechanical`, `claudication`), `Duration` (`[ number ]` + `Hours | Days | Weeks | Months | Year`).
     - **Tier 2 (`+ More`):** `Onset` (`Acute`, `Sub-acute`, `Insidious`), `Severity` (`Mild`, `Moderate`, `Severe`), `Remarks` (`Add any remarks...`).
  3. As the doctor clicks `left lower limb`, `radiating / radicular`, and enters `3 Weeks`, Row `1.` updates live: `Low back pain radiating to left lower limb · radiating / radicular for 3 weeks`.
- **Acceptance Criteria:**
  - Only **one** row accordion may be open at a time (opening Row `2` collapses Row `1`).
  - Left search input remains 100% visible, clear, and focused for immediate next entry.

### UC-2.2: Strict Lexical Pre-Coordination (SNOMED Equivalence Only)
- **User Story:** *As Dr. Nabila, I want Clinioo to promote a root + attributes into a pre-coordinated SNOMED concept ONLY when it is 100% logically equivalent, and never guess a correlated diagnosis inside `C/C List`.*
- **Flow:**
  1. Doctor adds `Low back pain` (`279039007`) and selects `localized lumbar` + `mechanical` → underlying SCTID silently upgrades to **`279040009 | Mechanical low back pain`** (subtle green `✓ Matched: Mechanical low back pain` inside the open accordion only).
  2. Doctor adds `Nasal obstruction` (`232209000`) + `nose` + `foreign body` → promotes to **`74699008 | Foreign body in nose`**.
  3. Conversely, `Headache` + `unilateral` + `throbbing` stays `25064002 | Headache` in `C/C List` — `Migraine` (`37796009`) appears **only** as an explicit 1-click suggestion chip in `Diagnosis`.
- **Acceptance Criteria:**
  - Zero diagnostic auto-promotion inside `C/C List`.
  - Removing one of the qualifying slots reverts the underlying SCTID cleanly back to the root concept.

### UC-2.3: Zero-Layout-Shift Mid-Sentence Edit via Anchored Micro-Popover
- **User Story:** *As Dr. Rahman, when a patient corrects a single detail mid-visit ("actually 2 weeks, not 3 days"), I want to click the underlined word `3 days` directly and edit only Duration in a small floating popover without the whole list jumping.*
- **Flow:**
  1. On a collapsed row (`Low back pain radiating to left lower limb · radiating / radicular for 3 days`), doctor clicks underlined `3 days`.
  2. A translucent Apple-glass **Anchored Micro-Popover** opens directly below `3 days` (clamped inside viewport; **0px layout shift**) with `[ 3 ]` auto-focused + `Hours | Days | Weeks | Months | Year` + `Clear` + `Done`.
  3. Doctor types `2`, clicks `Weeks`, presses `Enter` → popover closes, sentence reads `for 2 weeks`.
  4. Clicking `left lower limb` opens a chip-only popover; clicking `right lower limb` updates the sentence and auto-closes immediately. Clicking `Clear` removes that single attribute.
- **Acceptance Criteria:**
  - Clicking an underlined word on a **collapsed** row never opens the full accordion.
  - While a row's full accordion IS already open, its slot words do NOT spawn a duplicate popover on top of the open drawer.

### UC-2.4: Defocus Auto-Collapse
- **User Story:** *As Dr. Rahman, I want any expanded Elaborate drawer to get out of my way automatically the moment I move on, so I never have to hunt for a `Hide` button.*
- **Flow:**
  - Clicking anywhere outside the expanded row, typing a new character in the left search bar, switching tabs, or pressing `Esc` immediately collapses the open accordion (and closes any open micro-popover).

---

## Epic 3 — Full 5-Tab Clinical Encounter & Cross-Section Intelligence

### UC-3.1: `Medical History` with Sub-Filters & FHIR Resource Routing
- **User Story:** *As Dr. Rahman, I want to record chronic illnesses, surgeries, drug allergies (or NKDA), family history, and lifestyle under one `Medical History` tab with clean sub-filters and the `Specify` action verb.*
- **Flow:**
  - Sub-filters: `All`, `Chronic`, `Surgical`, `Allergy`, `Family`, `Social`.
  - Verified concepts include `Hypertension` (`38341003`), `Diabetes mellitus` (`73211009`), `History of stroke` (`407153006`), `No known drug allergy` (`409137002`), routing automatically to `Condition`, `Procedure`, `AllergyIntolerance`, or `FamilyMemberHistory` in FHIR R4.

### UC-3.2: `On Examination` with Sub-Filters, Compact Vitals & Graded Signs
- **User Story:** *As Dr. Rahman, I want to enter quick Vitals (`BP`, `Pulse`, `Temp`, `SpO2`, `Weight`) and structured clinical signs (`Jaundice`, `Pallor`, `Wheezing`, Cranial Nerves) across organ-system sub-filters (`All O/E`, `General`, `CVS`, `Respiratory`, `Abdominal`, `Neuro`) using the `Specify` verb.*
- **Flow:**
  - Vitals strip accepts rapid tabular numeric entry (`120/80 mmHg`, `78 /min`, `98.6 °F`, `98 %`).
  - Clicking `Jaundice` (`18165001`) lets the doctor specify grade (`absent (0)`, `mild (+)`, `moderate (++)`, `severe (+++)`).
  - Laterality attributes (`Left` `7771000`, `Right` `24028007`, `Bilateral` `51440002`) bind strictly to SNOMED **`Laterality (272741003)`** (never `Finding site`).

### UC-3.3: `Investigation` with Next-Hop Suggestions (`Notes` Verb)
- **User Story:** *As Dr. Rahman, after documenting `Low back pain radiating to left lower limb` and `Fever`, I want `Investigation` to pre-suggest `MRI of lumbar spine` (`241648005`) and `CBC with ESR` (`26604007`) as 1-click `Suggested from C/C` chips.*
- **Acceptance Criteria:**
  - Action verb on `Investigation` rows is **`Notes`** (for fasting instructions / clinical notes).
  - Maps to HL7 FHIR R4 `ServiceRequest`.

### UC-3.4: `Diagnosis` with Explicit 1-Click Next-Hop Approval (`Specify` Verb)
- **User Story:** *As Dr. Rahman, when I open `Diagnosis`, I want Clinioo to surface `Lumbosacral radiculopathy` (`2415007`) or `Migraine` (`37796009`) as 1-click `Suggested from C/C` chips so I stay in full clinical control of the diagnosis.*
- **Acceptance Criteria:**
  - Suggestions require explicit clinician click to commit; never pre-committed automatically.
  - Supports `Specify` (e.g., `Provisional` / `Confirmed`, `Laterality`, `Remarks`).

---

## Epic 4 — Voice-Driven Guided Documentation & Clinical Safety

### UC-4.1: Voice-to-Slot Guided Assistant (Push-to-Talk & Live Demo)
- **User Story:** *As a doctor or showcase visitor, I want to click the microphone button and speak naturally ("Low back pain radiating to left lower limb for 3 weeks, severe") so Clinioo transcribes my speech, maps the verified SNOMED concept and guided slots, stages them for 1-click confirmation, and lights up the linked knowledge graph in real time.*
- **Flow:**
  1. User activates the Voice Assistant (real Web Speech API when available, plus 1-click sample clinical voice scripts in the showcase).
  2. Live transcript bar displays recognized words with detected SNOMED concept + slot chips highlighted in a **Review & Confirm** strip.
  3. Clicking **Confirm (or `Enter`)** commits the structured row into the active tab; clicking `×` discards any misheard slot.
- **Acceptance Criteria:**
  - AI/STT **proposes**; deterministic SNOMED templates **validate**; clinician **confirms** (zero silent auto-commit of unverified speech).

### UC-4.2: Clinical Safety Guardrails (Fuzzy Typos, Opposite Affixes, Mutual Exclusion)
- **User Story:** *As Dr. Nabila, I want hard deterministic safety guardrails so typos and contradictory clicks can never corrupt a patient's prescription.*
- **Acceptance Criteria:**
  1. **Fuzzy typo safety:** Typing `nemonia` shows `Pneumonia` (`233604007`) with an amber **`Did you mean?`** badge; `activeIndex` is `-1` so pressing `Enter` NEVER silently auto-commits a fuzzy guess.
  2. **Opposite-affix block:** `hypo-`/`hyper-`, `dysphagia`/`dysphasia`, `brady-`/`tachy-` never cross-match via fuzzy edit distance.
  3. **Mutually exclusive slots:** Selecting `localized lumbar` automatically clears `radiating / radicular` (and vice versa) so clinically contradictory sentences cannot be formed.
  4. **Tab-wise `Clear` & Empty State:** Right-aligned `Clear` clears only the active tab; empty tabs display a calm **Clini** geometric owl prompt (never shown inside active rows, header, or printout).

---

## Epic 5 — Visual Depth Studio, Print Output & Developer Platform

### UC-5.1: Seamless Toggle Between Clinician View (`Operate`) and Visual Depth Studio (`Experience`)
- **User Story:** *As Arafat (EHR Engineer) or a health-tech founder visiting Clinioo, I want to switch seamlessly between the pure Clinician View and the **Visual Depth Studio** so I can visually watch every keystroke, chip click, and voice command animate through the live SNOMED CT knowledge graph.*
- **Flow:**
  1. Default **Clinician View** proves zero clutter for a 55-year-old OPD doctor.
  2. Switching to **Visual Depth Studio** opens a live linked **Interactive SNOMED Knowledge Graph** beside/below the workbench:
     - Shows **Root Concept Node** → **Attribute Edges** (`Finding site 363698007`, `Laterality 272741003`, `Clinical course 263502005`, `Duration`) → **Strict Promotion Node** (when matched) → **Bracketed Dashed Next-Hop Arcs** to `Diagnosis` and `Investigation` → **Cross-Map Preview** (`ICD-10-CM` / `FHIR R4`).
     - Hovering or clicking any node highlights the corresponding clinical sentence in the workbench (bidirectional link).

### UC-5.2: Live API, Ranking Breakdown & 3-Layer Personalization Inspector
- **User Story:** *As Arafat, I want to inspect the exact REST API request/response, FHIR R4 Bundle, ranking score breakdown (`Global OPD Base → Specialty Pack → Doctor Overlay`), and copyable `curl` / SDK embed snippet so I can evaluate integration effort in 5 minutes.*
- **Acceptance Criteria:**
  - Inside Clinician View, all telemetry (`Server ms`, `Coded %`, `SNOMED Graph | Table | JSON`) stays strictly inside the **bottom collapsed PoC Inspector drawer**.
  - Inside Visual Depth Studio, engineers can switch between `Knowledge Graph`, `FHIR R4 & Cross-Map`, `Ranking & Cache`, and `API / Embed SDK`.

### UC-5.3: Theme-Invariant A4 Print Preview & Copy-to-EHR (Free Stateless vs. Paid HIPAA Tiers)
- **User Story:** *As Dr. Rahman (or a doctor trying the free stateless composer), I want to click `Print & Preview` and immediately get a crisp white A4 prescription (or copy clean formatted clinical text into my EHR) with zero SNOMED codes and zero PHI stored on Clinioo's servers.*
- **Acceptance Criteria:**
  - `#print-sheet` is always `#FFFFFF` paper with `#000000` ink even when the app is in Dark Mode; `@media print` isolates only `#print-sheet`.
  - Zero SNOMED SCTIDs, zero Clini mascot, zero telemetry ever appear on the printout.
  - Free Showcase displays a quiet trust indicator: *"Stateless Demo — Zero PHI Stored"* (while Enterprise API docs explain HIPAA-ready hosted processing for paid tenants).
