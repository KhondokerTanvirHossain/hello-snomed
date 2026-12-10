# Clinioo — MVP User Stories & Acceptance Criteria (Option B: B2B Embed Pilot)

> **Status:** Locked v3 (Hardened for single-tenant B2B EHR Embed Pilot — all technical, FHIR, embed, privacy, and governance gaps resolved)
> **Date:** 2026-12-08
> **Target Outcome:** A Pilot EHR engineering team embeds Clinioo's OPD Clinical Documentation Workbench in `< 1 day` with zero user-table sync; clinicians document `C/C` → `Diagnosis` in `< 45 seconds` within a 3–5 minute visit, outputting HL7-validated FHIR R4 data.
> **Pre-Pilot Non-Technical Gate:** Written IP ownership, Data Processing Agreement (DPA for in-transit FHIR export), and authorized de-identified corpus data-use agreement must be signed before live pilot deployment.
> **References:** [MVP_FEATURE_MATRIX.md](MVP_FEATURE_MATRIX.md) · [PRODUCT.md](../PRODUCT.md) · [DESIGN.md](../DESIGN.md) · [USE_CASES.md](USE_CASES.md)

---

## Personas

| Persona | Who They Are | Phase 1 Goal |
| :--- | :--- | :--- |
| **Rafi (Pilot EHR Integrator / CTO — Primary Buyer)** | Engineer/CTO running a live host EHR product. | Embed Clinioo via Shadow DOM SDK + scoped JWTs in `< 1 day`, hydrate existing encounters, integrate clinical output into the host EHR's printout, and receive validated HL7 FHIR R4 `collection` bundles with strict tenant isolation. |
| **Dr. Karim (OPD Clinician — End User)** | 45–65-year-old practicing doctor (General Medicine / Neurology) seeing 60–100 patients/day (3–5 min/visit), or clinic assistant entering notes under `authorRole: assistant`. | Document `C/C` → `Diagnosis` in `< 45 seconds` inside the host EHR with non-jumping quick chips, zero ontology jargon, and resilient offline fallback. |
| **Clinioo Admin & Clinical Reviewer** | Clinioo founder / clinical informaticist + reviewing physician. | Curate authorized de-identified specialty corpora via Visual SNOMED Mapper, perform explicit pack-level clinical sign-off, and hot-reload validated packs with zero downtime. |
| **Public Visitor** | Doctor or engineer testing the public showcase without an account. | Test search, elaboration, and client-side FHIR/Print with guaranteed zero server-side PHI capture or analytics leakage. |

---

## Phase 1 Traceability Index (12 Focused P0 Stories)

| Story ID | Title | Features | Priority |
| :--- | :--- | :--- | :---: |
| `US-1` | Curated Global Base, Medicine & Neurology Packs & Graceful Fallback | `F-17`, `F-11`, `F-08` | P0 |
| `US-2` | Persistent 3-Layer Personalization & Non-Jumping Muscle-Memory Chips | `F-05`, `F-19` | P0 |
| `US-3` | Clinical Section Completeness (`Diagnosis` Status & `Family History` Relationship) | `F-09` | P0 |
| `US-4` | One-Click Copy-to-EHR, Embed-Safe Print Iframe & Host `getPrintModel()` | `F-13`, `F-14` | P0 |
| `US-5` | Pilot Tenant API Keys, Short-Lived Scoped JWTs & OpenAPI 3.1 | `F-25` | P0 |
| `US-6` | Zero-Sync Opaque `doctorId` (`authorRole`) & Strict One-Way Isolation | `F-18`, `F-20` | P0 |
| `US-7` | Embeddable Clinical Workbench SDK (Shadow DOM, Hydration, Circuit Breaker) | `F-26` | P0 |
| `US-8` | Validated HL7 FHIR R4 `collection` Export (Backend & Client Parity) | `F-28` | P0 |
| `US-9` | Public Zero-PHI Stateless Mode (Log-Safe Search, No Autocapture, Client FHIR) | `F-27` | P0 |
| `US-10` | Pack Upload, Active-SCTID & Inactivation Check, Explicit Pack Sign-Off & Hot-Reload | `F-23` | P0 |
| `US-11` | Visual SNOMED Mapper — Doctor-Assisted Corpus Curation & Adjudication | `F-30` | P0 |
| `US-12` | PHI-Free Pilot Telemetry & Phase 2 Exit Criteria | `F-31` | P0 |

*Carried-over Phase 1 PoC `Keep` features (`F-01`, `F-02`, `F-03`, `F-04`, `F-06`, `F-07`, `F-10`, `F-12`, `F-16`, `F-29`) remain governed by [USE_CASES.md](USE_CASES.md) and [DESIGN.md](../DESIGN.md) (with Clini mascot strictly excluded from Embed Mode). Phase 2 items (`F-15`, `F-21`, `F-22`, `F-24`, `F-32`) are documented in [MVP_FEATURE_MATRIX.md](MVP_FEATURE_MATRIX.md) and deferred until Pilot Exit Criteria (`US-12`) are met.*

---

## Epic 1 — Clinical Depth, Personalization & Clinician Workflow

### US-1: Curated Global Base, Medicine & Neurology Packs & Graceful Fallback
**Maps to:** `F-17`, `F-11`, `F-08` · **Priority:** `P0`

> **As** Dr. Karim documenting an OPD visit inside the host EHR,
> **I want** search results, guided slots, and cross-section recall suggestions to reflect my specialty from Day 1,
> **So that** I complete structured documentation in `< 45 seconds` without waiting weeks for personalization.

**Acceptance Criteria:**
1. **Medicine & Neurology Packs Active at Launch:**
   - **Given** a scoped JWT carries `specialty=medicine` (or omits `specialty`),
   - **When** the workbench loads or searches,
   - **Then** the engine applies `Global OPD Base` + `Medicine Pack` (curated priors, local synonyms/shorthand, Tier 1/Tier 2 guided slots, and next-hop recall suggestions).
   - **Given** `specialty=neurology`, **Then** `Neurology Pack` applies without Medicine-only boosts leaking in.
2. **Graceful Fallback for Unpacked Specialties:**
   - **Given** a JWT specifies an unpacked specialty (e.g., `specialty=ent`),
   - **When** search or commit runs,
   - **Then** the API returns HTTP `200`, falls back to `Global OPD Base` + the `193,232` active SNOMED CT GPS concepts, and still records that doctor's passive `Doctor Overlay`.
3. **Recall Suggestions (Not Clinical Decision Support):**
   - **Given** a doctor commits a complaint (e.g., `Low back pain` radiating to `left lower limb`),
   - **When** they open `Investigation` or `Diagnosis`,
   - **Then** clinically associated items appear strictly as opt-in 1-click `Suggested` chips framed as workflow recall suggestions — never auto-added, and `C/C List` **never** auto-promotes a complaint into a diagnosis.
4. **Separate Sign-Off Blast Radius:**
   - `Global OPD Base` carries its own explicit clinical sign-off metadata (since updates affect **all** specialties); each Specialty Pack (`Medicine`, `Neurology`) carries independent pack-level sign-off metadata (`clinicalReviewerName`, `clinicalReviewerCredential`, `reviewedAt`, `packVersion`).

---

### US-2: Persistent 3-Layer Personalization & Non-Jumping Muscle-Memory Chips
**Maps to:** `F-05`, `F-19` · **Priority:** `P0`

> **As** Dr. Karim (45–65 years old) seeing 60–100 patients/day,
> **I want** my personal clinical habits to persist across sessions without making my quick-chip buttons jump or reflow while I'm clicking,
> **So that** I build reliable muscle memory and click faster every week.

**Acceptance Criteria:**
1. **Persistence Across Restarts:**
   - **Given** `(tenantId, doctorId)` commits coded concepts and slot values via `POST /api/commit`,
   - **When** the backend restarts or the doctor opens a new session,
   - **Then** their pseudonymous `Doctor Overlay` weights persist intact.
2. **Observable Lexical Safety Precedence:**
   - **Given** a doctor has committed `Hypertension` 200 times and `Hypotension` 0 times,
   - **When** the doctor types exact query `"hypotension"`,
   - **Then** `Hypotension` **always** ranks `#1` above `Hypertension` (an exact lexical match must always outrank a personalized partial/fuzzy match).
3. **Explicit 30-Day Half-Life Decay:**
   - **Given** concept A was committed 20 times 60 days ago (`20 × 0.5^(60/30) = 5.0`) and concept B was committed 8 times today (`8.0`), both with equal static priors,
   - **When** ranked in `Frequent` chips or tie-broken search results,
   - **Then** concept B ranks strictly above concept A.
4. **Non-Jumping Muscle-Memory Chips (Fixed Slots + Daily Cadence Only):**
   - **Given** a doctor clicks a `Frequent` chip in `C/C List` during an encounter,
   - **Then** that chip remains in its exact fixed slot position, **dimmed with a subtle `✓` checkmark** (disabled against duplicate click) so sibling chips **never** reflow mid-encounter.
   - **Daily-only ordering:** The top-6 `Frequent` chip order refreshes strictly on a **once-daily cadence** (never reshuffling mid-day between encounters).
5. **Defined Pilot Peak Performance Budget:**
   - **Given** **`200 req/s`** concurrent search load (representing ~30–50 concurrent typing clinicians at 4–6 req/s with **`80–100 ms` debounce** + `AbortController`) against the 193K-concept index + persisted doctor overlays hosted in Singapore (`asia-southeast1`) or Mumbai (`asia-south1`),
   - **Then** server-side search latency P95 is **`< 10 ms`**, **post-debounce request-to-render P95** from Dhaka (`~60–80 ms` RTT) is **`< 150 ms`**, and **wall-clock keystroke-to-render P95** (including `80–100 ms` debounce) is **`~230–250 ms`** (with `0 ms` synchronous local filtering of cached `Frequent` chips while in flight).

---

### US-3: Clinical Section Completeness (`Diagnosis` Status & `Family History` Relationship)
**Maps to:** `F-09` · **Priority:** `P0`

> **As** Dr. Karim documenting diagnoses and family history,
> **I want** a fast 1-click toggle for `Provisional` vs. `Confirmed` diagnosis and a relationship selector (`Father`, `Mother`, `Sibling`, etc.) for `Family History`,
> **So that** the clinical sentence and exported FHIR R4 record are accurate without extra typing.

**Acceptance Criteria:**
1. **Diagnosis Verification Status:**
   - **Given** a doctor adds an item in `Diagnosis`,
   - **Then** it defaults to `Provisional` and offers a 1-click inline toggle (`Provisional` | `Confirmed`) inside `Specify` and the anchored micro-popover.
2. **Family History Relationship Selector:**
   - **Given** a doctor adds an item under `Medical History → Family`,
   - **Then** `Specify` includes a quick chip row for relationship (`Mother`, `Father`, `Sister`, `Brother`, `Paternal relative`, `Maternal relative`, `Other` — mapped to HL7 v3 `RoleCode` values), defaulting cleanly to `FAMMEMB` if unselected.

---

### US-4: One-Click Copy-to-EHR, Embed-Safe Print Iframe & Host `getPrintModel()`
**Maps to:** `F-13`, `F-14` · **Priority:** `P0`

> **As** Dr. Karim (or Rafi integrating Clinioo into a host EHR that already prints prescriptions),
> **I want** clean 1-click Copy-to-EHR, an isolated print path that never prints the host EHR chrome, and a structured print model for the host EHR's own Rx sheet,
> **So that** clinics never end up with two separate printouts or mismatched patient headers.

**Acceptance Criteria:**
1. **One-Click Copy-to-EHR:**
   - **Given** an encounter has populated sections (and optional Vitals),
   - **When** the clinician clicks **Copy Note**,
   - **Then** the clipboard receives clean formatted clinical text with only populated sections (`C/C:`, `Medical History:`, `O/E:`, `Investigation:`, `Diagnosis:`), numbered sentences, and **zero SNOMED codes**.
   - **Secondary action:** **Copy JSON** copies the structured encounter payload.
   - **Fallback:** If clipboard permission is denied, a clean selectable modal displays the text with `Ctrl/Cmd+C` focus.
2. **Host-Owned Print Integration (`getPrintModel()`):**
   - **Given** the host EHR prints its own unified Rx sheet,
   - **When** the host calls `workbench.getPrintModel()`,
   - **Then** the SDK returns a clean, code-free structured print payload (populated section headings, numbered plain-English sentences, formatted Vitals) ready to drop directly into the host EHR's prescription template.
3. **Isolated Hidden-Iframe A4 Print (When Standalone Print Is Used):**
   - **Given** a user triggers `Print & Preview` → `Print` (even inside an embedded host EHR page or Dark Mode),
   - **Then** Clinioo prints via an **isolated hidden print iframe** (never calling `window.print()` on the host document), rendering strictly `#FFFFFF` paper, `#000000` ink, **zero SNOMED codes**, and a client-side Code-128 vector barcode encoding the patient `MRN` string (omitted cleanly if `MRN` is blank).
4. **Locked Patient Fields in Embed Mode:**
   - **Given** the workbench runs in Embed Mode,
   - **Then** patient demographics (`name`, `ageSex`, `mrn`) are **read-only/locked by default** (driven by host EHR `patient` props) so printed/copied output can never drift from the host EHR record. In Standalone/Public Mode, patient and clinic header fields are editable inline (`localStorage` only, never saved server-side).

---

## Epic 2 — Pilot B2B Auth, Isolation & Embed SDK

### US-5: Pilot Tenant API Keys, Short-Lived Scoped JWTs & OpenAPI 3.1
**Maps to:** `F-25` · **Priority:** `P0`

> **As** Rafi integrating Clinioo into our Pilot EHR backend and browser frontend,
> **I want** server-side API keys that mint short-lived browser JWTs and an OpenAPI 3.1 spec,
> **So that** I can integrate securely in `< 1 day` without ever exposing a tenant secret in browser JavaScript.

**Acceptance Criteria:**
1. **Server-Side API Key Lifecycle:**
   - **Given** the Pilot EHR tenant is provisioned,
   - **When** an API key is created,
   - **Then** the plaintext key is displayed **once**, stored hashed at rest, supports zero-downtime rotation (multiple active keys), and immediately returns `401 Unauthorized` for new token exchanges upon revocation.
2. **Short-Lived Scoped JWT Exchange (`POST /api/auth/token`):**
   - **Given** the Pilot EHR backend calls `POST /api/auth/token` with its server-side `X-API-Key` and `{ doctorId, specialty, authorRole? }`,
   - **Then** Clinioo returns a signed JWT (`exp <= 15 minutes`, claims: `tenantId`, `doctorId`, `specialty`, optional `authorRole: clinician|assistant`).
   - **Security invariant:** Browser SDK endpoints **reject** raw server API keys and accept **only** short-lived scoped JWTs, preventing client-side `doctorId` spoofing.
   - **Revocation window:** Revoking an API key immediately blocks new token minting; previously minted JWTs expire within `<= 15 minutes` (or immediately if the key's `kid` is added to the short-TTL deny-list).
3. **OpenAPI 3.1 Specification:**
   - **Given** Rafi opens `/api/openapi.json`,
   - **Then** every Phase 1 endpoint, request/response schema, error code, and JWT exchange flow is accurately documented in OpenAPI 3.1.

*(Multi-tenant usage metering, rate-limit plans, and self-serve sandbox keys are deferred to Phase 2 `F-32`.)*

---

### US-6: Zero-Sync Opaque `doctorId` (`authorRole`) & Strict One-Way Isolation
**Maps to:** `F-18`, `F-20` · **Priority:** `P0`

> **As** Rafi running a clinic EHR with strict data-privacy obligations,
> **I want** per-doctor personalization to work automatically from our opaque `doctorId` inside the JWT, distinguish assistant entries from clinician entries, and guarantee zero cross-tenant leakage,
> **So that** we integrate with zero user-table sync and verifiable tenant isolation.

**Acceptance Criteria:**
1. **Lazy Auto-Provisioning (Pseudonymous, Zero PII):**
   - **Given** a valid scoped JWT arrives with a previously unseen `(tenantId, doctorId)`,
   - **When** `/api/search` or `/api/commit` executes,
   - **Then** Clinioo auto-initializes a pseudonymous overlay bucket for `(tenantId, doctorId)` with zero prior registration call and zero doctor PII.
2. **Assistant vs. Clinician Attribution (`authorRole`):**
   - **Given** a clinic assistant documents under a doctor's session with `authorRole: "assistant"`,
   - **When** `POST /api/commit` executes,
   - **Then** the commit respects tenant configuration (default: applies to doctor's overlay only if explicitly enabled, and tags telemetry with `authorRole` so assistant habits are distinguishable from direct doctor clicks).
3. **Strict Cross-Tenant & One-Way Isolation (Verified by Automated Test):**
   - **Given** Tenant A's `doc_1` commits concept `X` 100 times,
   - **When** Tenant B's `doc_1` (same `doctorId` string) searches `X`,
   - **Then** Tenant B receives **zero** usage boost from Tenant A.
   - **One-way guarantee:** B2B `POST /api/commit` writes exclusively to that tenant's isolated storage; `Global OPD Base` and shared `Specialty Packs` are strictly read-only to tenant traffic. Free-text items are **never** sent to `/api/commit` in Phase 1.
4. **Tenant Offboarding Purge (Accounting-Safe):**
   - **Given** a tenant requests offboarding,
   - **When** tenant purge runs,
   - **Then** all API keys and pseudonymous doctor overlays for that `tenantId` are permanently deleted without affecting any other tenant or shared packs, while non-PHI invoice-level accounting totals (if applicable) are retained separately.
5. **Explicit Non-Goal:** No Day-1 bulk historical warm-start upload endpoint exists (`X-01`).

---

### US-7: Embeddable Clinical Workbench SDK (Shadow DOM, Hydration, Circuit Breaker)
**Maps to:** `F-26` · **Priority:** `P0`

> **As** Rafi embedding Clinioo into our EHR encounter screen,
> **I want** an isolated Shadow DOM widget that hydrates existing encounters, fails fast to free-text mode if the network drops, and offers to map offline entries on reconnect,
> **So that** doctors can reopen past visits and never stall during a clinic internet outage.

**Acceptance Criteria:**
1. **Encapsulated Shadow DOM Mount & CSS Contract:**
   - **Given** the host EHR initializes `CliniooWorkbench.mount(containerEl, config)` with `{ token, onTokenRefresh, theme, mode, sections, initialEncounter, patient }`,
   - **Then** the workbench mounts inside a **Shadow DOM** root starting with `:host { all: initial; }` (and documents the lightweight host `@font-face` / CSS-variable contract), hides all showcase/marketing navigation (`Overview`, `Graph Explorer`, `Developers`), and **never renders the Clini mascot** in Embed Mode.
2. **Existing Encounter Hydration (`initialEncounter`):**
   - **Given** a doctor reopens a saved patient visit in the host EHR,
   - **When** the host passes `initialEncounter` (items across any of the 5 sections + Vitals),
   - **Then** all numbered sentences, guided attribute underlines, Vitals, and tab counts render accurately and remain editable via `Elaborate`/`Specify` and the micro-popover.
3. **Token Refresh & Typed Callbacks:**
   - **Given** the 15-minute JWT approaches expiry,
   - **Then** the SDK invokes `onTokenRefresh()` silently without interrupting typing. Every add/edit/remove fires `onEncounterChange(encounter)` and `onItemCommit(item)`.
4. **Circuit Breaker & Reconnect Remap:**
   - **Given** `POST /api/search` fails (network error, HTTP `5xx`, or timeout `> 1500 ms` — explicitly ignoring `AbortError` from fast typing and HTTP `4xx`) twice consecutively,
   - **Then** the SDK trips a **15-second circuit breaker** (no per-keystroke 1500 ms stalls), shows a quiet `"Offline — free-text mode"` pill, and allows **0 ms free-text entry**, Copy-to-EHR, and `getPrintModel()`.
   - **When** connectivity recovers and offline free-text items exist in the current encounter,
   - **Then** a non-blocking banner offers **`"Map offline items?"`** so the clinician can convert them to coded SNOMED entries in 1 click per item.

---

## Epic 3 — Standards, Privacy, Governance & Pilot Telemetry

### US-8: Validated HL7 FHIR R4 `collection` Export (Backend & Client Parity)
**Maps to:** `F-28` · **Priority:** `P0`

> **As** Rafi storing or exchanging structured clinical records,
> **I want** a backend endpoint (and matching public client preview) that emits an HL7 FHIR R4 `collection` Bundle passing the official HL7 FHIR R4 validator with `0 errors`,
> **So that** downstream EHRs ingest clinically safe, complete structured data including all C/C attributes.

**Acceptance Criteria:**
1. **Endpoint, Bundle Type & Required Patient Reference:**
   - **Given** an authenticated request to `POST /api/fhir/r4/bundle` with a Clinioo encounter payload and `patientReference` (if omitted, the backend emits a valid `urn:uuid` placeholder `Patient` entry inside the bundle so every clinical resource has a resolvable `subject` / `patient`),
   - **Then** the backend returns an HL7 FHIR R4 `Bundle` (`type: "collection"`) with `system: "http://snomed.info/sct"` on every coded concept.
   - *(Note: Backend FHIR export processes encounter data strictly in memory with zero persistence; covered by the Pilot EHR Data Processing Agreement.)*
2. **Official HL7 Validator Gate (Backend + Public Client Parity):**
   - **Given** golden test encounters covering all 5 sections, Vitals, guided slots, compound macros, and free-text items,
   - **When** validated against the **official HL7 FHIR R4 Validator (`validator_cli`)**,
   - **Then** **both** the backend endpoint output and the Public Mode client-side generator pass with **`0 errors`**.
3. **Clinically Safe & Lossless Section-to-Resource Mapping (Pinned):**
   - `C/C List` → **`Observation`** (`status: final`, `category: exam`; coded items use **`code: LOINC 8661-1`** *Chief complaint — Reported* + SNOMED `valueCodeableConcept`, while free-text items use **`code: LOINC 10154-3`** *Chief complaint Narrative — Reported* + `valueString`) with **`Observation.component`** preserving site, laterality (`272741003`), radiation/character, duration, onset, and severity — optionally referenced via `Encounter.reasonReference` if the host supplies `encounterReference` (**never** `Condition / encounter-diagnosis`).
   - `Medical History`:
     - Chronic → `Condition` (`category: problem-list-item`)
     - Surgical → `Procedure` (`status: completed`)
     - Allergy / NKDA → `AllergyIntolerance`
     - Family → `FamilyMemberHistory` (with `relationship` `RoleCode` from `US-3`)
     - Social → `Observation` (`category: social-history`)
   - `On Examination` + Vitals → `Observation` (`category: exam` / `vital-signs`)
   - `Investigation` → `ServiceRequest` (`status: active`, `intent: order`)
   - `Diagnosis` → `Condition` (`category: encounter-diagnosis`, `verificationStatus: provisional | confirmed` from `US-3`)
4. **Standard R4 Slot Encoding (Zero Unpublished Extensions):**
   - Guided slots map strictly to standard FHIR R4 fields (`Condition.bodySite` using lateralized SCTIDs where applicable, `Condition.severity`, `Condition.onsetString`, `Observation.component`, `note.text`) — zero custom unpublished `StructureDefinition` extensions.
5. **Compound Macro Expansion & Free-Text Honesty:**
   - Compound macros (`HTN + DM`) emit **two separate** `Condition` resources.
   - Free-text items emit a valid resource with `code.text` and **no fabricated SNOMED SCTID**.

---

### US-9: Public Zero-PHI Stateless Mode (Log-Safe Search, No Autocapture, Client FHIR)
**Maps to:** `F-27` · **Priority:** `P0`

> **As** a Public Visitor testing Clinioo on the web without an account,
> **I want** a verifiable guarantee that nothing I type, compose, or preview is stored or logged on Clinioo servers or third-party analytics,
> **So that** I can evaluate the tool safely without leaking sensitive clinical text.

**Acceptance Criteria:**
1. **Log-Safe Search Transport:**
   - **Given** a user is in Public Stateless Mode,
   - **When** they search,
   - **Then** the frontend calls `POST /api/search` (JSON body, **never** query text in URL query params), and ingress/proxy/APM/error-tracker configs explicitly **exclude request bodies and `q` parameters from logs**.
2. **Ban on Session-Replay & Keystroke Autocapture:**
   - **Given** any Clinioo workbench page loads in Public Mode,
   - **Then** no session-replay, DOM-recording, or keystroke/input-autocapture scripts (e.g., Hotjar, Microsoft Clarity, GA form autocapture) are loaded.
3. **Client-Side Only Encounter & FHIR Preview:**
   - **Given** a Public Visitor composes an encounter, opens the Inspector `JSON` tab, copies text, or prints A4,
   - **Then** the encounter stays 100% in browser memory; Inspector FHIR preview is assembled **client-side** (validated in CI against the same HL7 R4 validator as `US-8`), and no free-text or patient fields are persisted server-side.
4. **Clear Mode Indicator:**
   - **Given** Public Stateless Mode is active,
   - **Then** a subtle footer/status indicator displays `"Stateless Mode · Zero PHI Stored"` without cluttering clinical rows.

---

### US-10: Pack Upload, Active-SCTID & Inactivation Check, Explicit Pack Sign-Off & Hot-Reload
**Maps to:** `F-23` · **Priority:** `P0`

> **As** a Clinioo Admin rolling out Medicine, Neurology, or future specialty packs (or upgrading SNOMED GPS releases),
> **I want** automated active-SCTID and inactivation checks, explicit pack-level clinical sign-off, diff preview, and zero-downtime hot-reload/rollback,
> **So that** Clinioo's clinical coverage grows safely without broken codes or unreviewed clinical behavior.

**Acceptance Criteria:**
1. **Automated Validation Gate:**
   - **Given** an admin uploads a Draft Pack (`Global OPD Base` or a `Specialty Pack`),
   - **When** validation executes,
   - **Then** the system verifies:
     - Every `conceptId`, `slotConceptId`, and `nextHopConceptId` is `Active == 1` in the loaded `snomed_gps_baseline.tsv`.
     - No duplicate conflicting shorthands or broken mutually exclusive slot references.
   - If any check fails, publish is **blocked** with line-level error diagnostics.
2. **Explicit Pack-Level Clinical Sign-Off (Separate From Card Mapping):**
   - **Given** a Draft Pack passes technical validation,
   - **When** preparing to publish,
   - **Then** publish remains **blocked** until an explicit **pack-level clinical sign-off** is recorded (`clinicalReviewerName`, `clinicalReviewerCredential`, `reviewedAt`, `scope: GLOBAL | SPECIALTY`) covering priors, next-hops, and slot templates — distinct from individual card approvals in `US-11`.
3. **SNOMED Release Inactivation Check (`REPLACED BY` Lookup When Available):**
   - **Given** a newer SNOMED CT GPS baseline is loaded where previously active concepts are now inactive (`Active != 1`),
   - **When** the upgrade check runs against active packs and persisted doctor overlays,
   - **Then** it flags every inactive SCTID and proposes replacements using an optional uploaded RF2 historical-association lookup file (`REPLACED BY` / `SAME AS`), or queues them for explicit admin replacement if GPS alone does not include association refsets.
4. **Blast-Radius Transparency, Zero-Downtime Hot-Reload & Rollback:**
   - **Given** a signed-off pack is published,
   - **Then** the UI explicitly warns before publishing `Global OPD Base` (*"Affects all specialties"*) vs. a `Specialty Pack` (*"Affects only `<specialty>`"*), swaps the search index atomically with **zero server restart and zero dropped requests**, supports 1-click **Rollback** to the prior validated version, and audit-logs every action.

---

### US-11: Visual SNOMED Mapper — Doctor-Assisted Corpus Curation & Adjudication
**Maps to:** `F-30` · **Priority:** `P0`

> **As** a Clinioo Admin working with collaborating OPD doctors/advisors,
> **I want** a zero-jargon visual card-review tool to map authorized, de-identified specialty corpus phrases (C/C, O/E, History) into verified SNOMED synonyms, concept+slot pairs, or compound macros,
> **So that** we curate high-recall clinical packs in minutes instead of manually editing spreadsheets.

**Acceptance Criteria:**
1. **Authorized De-Identified Corpus Provenance & Top-3 Candidates:**
   - **Given** an admin imports a de-identified offline corpus batch (`CSV`/`JSON` with `phrase`, `uiContext`, `specialty`, `frequency`, plus `sourceAuthorizationRef` confirming written data-use permission — never silently sourced from B2B tenants),
   - **When** a review batch is created,
   - **Then** the backend pre-computes the top-3 active SNOMED CT candidates per phrase (plain clinical English + semantic tag + muted SCTID), flagging section mismatches (e.g., warning when a `Disorder` candidate appears for a `C/C List` phrase).
2. **4 Visual Mapping Modes + Manual Search Fallback:**
   - **Given** a reviewing doctor/advisor opens a card,
   - **Then** they can resolve it via 1 click or keyboard (`1`/`2`/`3`, `Enter`, `X`) using:
     - **Synonym** (bind phrase to verified active SCTID),
     - **Concept + Slot** (bind phrase to base SCTID + structured slot attribute, e.g., `Edema of foot` + `Grade: ++`),
     - **Split Compound Macro** (2+ verified active SCTIDs), or
     - **Dismiss / Unmappable** (exclude noise or park unmappable local terms without forcing bad codes),
     - plus inline SNOMED GPS search if none of the top-3 fit.
3. **Multi-Reviewer Conflict Adjudication:**
   - **Given** two reviewers map the same `(phrase, uiContext, specialty)` to different SNOMED concepts or mapping modes,
   - **When** preparing batch export,
   - **Then** the conflicting item is flagged as `Needs Adjudication` and blocked from Draft Pack export until resolved by a designated adjudicator.
4. **Draft Pack Export Only (No Auto Sign-Off, No Live Mutation):**
   - **Given** mapped cards are exported from a batch,
   - **Then** they merge into a **Draft Specialty Pack** (`status: Mapped / Pending Pack Sign-Off`) with reviewer attribution per card — never mutating live search directly and always requiring explicit pack-level sign-off + validation in `US-10`.

---

### US-12: PHI-Free Pilot Telemetry & Phase 2 Exit Criteria
**Maps to:** `F-31` · **Priority:** `P0`

> **As** the Clinioo founder and Pilot EHR lead evaluating whether Phase 1 actually beats handwriting speed in real OPD clinics,
> **I want** PHI-free workflow telemetry measuring documentation time, coding rate, and search quality,
> **So that** we have hard evidence to validate the `< 45 seconds` target and gate Phase 2 investment.

**Acceptance Criteria:**
1. **PHI-Free Telemetry Events (Zero Clinical Text or Patient Identifiers):**
   - **Given** an embedded pilot encounter is active,
   - **When** the clinician searches, selects, elaborates, or finishes an encounter,
   - **Then** Clinioo records strictly aggregate/numeric telemetry events containing **zero** patient IDs, **zero** query strings, and **zero** free-text phrases:
     - `time_first_to_last_commit_ms` (documentation duration per encounter)
     - `coded_vs_free_text_counts` (to compute `free_text_rate`)
     - `selected_rank` (to compute `top1_accept_rate` & `top3_accept_rate`)
     - `search_abandonment` (queries typed with no selection)
     - `authorRole` (`clinician` | `assistant`), `specialty`, `mode` (`PLAIN` | `GUIDED`)
2. **Pilot Exit Criteria (Gate to Phase 2):**
   - **Given** `>= 2 weeks` of live pilot usage across `>= 5` OPD clinicians (`>= 300` documented encounters),
   - **Then** the pilot summary report evaluates against concrete exit thresholds:
     - Median `time_first_to_last_commit` **`<= 45 seconds`**
     - `free_text_rate` **`<= 15%`** (coded rate `>= 85%`)
     - `top3_accept_rate` **`>= 80%`** on coded selections
     - Zero P0 clinical-safety or FHIR validation regressions.
