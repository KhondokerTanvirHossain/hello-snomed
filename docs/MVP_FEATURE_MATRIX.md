# Clinioo — MVP Feature Matrix (Option B: B2B Embed Pilot)

> **Status:** Locked v3 (Hardened for single-tenant B2B EHR Embed Pilot — all technical, FHIR, embed, privacy, and governance gaps resolved)
> **Date:** 2026-12-08
> **Product Framing:** **OPD Clinical Documentation Workbench & Terminology API** (`C/C List` → `Diagnosis`). Prescribing (`Rx`) remains owned by the host EHR (or manual write on A4) in Phase 1.
> **Pre-Pilot Non-Technical Gate:** Written IP ownership, data-processing agreement (DPA for in-transit FHIR export), and corpus data-use authorization must be signed before live pilot deployment.
> **References:** [PRODUCT.md](../PRODUCT.md) · [DESIGN.md](../DESIGN.md) · [docs/SPEC.md](SPEC.md) · [docs/USE_CASES.md](USE_CASES.md)

---

## Locked Phase 1 Product & Security Boundaries

1. **Single Wedge (Option B — Single-EHR B2B Embed Pilot):** Primary buyer is the Pilot EHR engineering team; primary end-user is the OPD clinician (or clinic assistant) documenting inside that host EHR. Multi-tenant billing/metering, self-serve sandbox, standalone web accounts, and live unmapped queues move to **Phase 2**.
2. **Scoped Short-Lived JWT Auth (Zero Secret Keys in Browser):** The Pilot EHR backend holds the server-side API key (hashed at rest) and calls `POST /api/auth/token` to mint short-lived scoped JWTs (`exp <= 15m`, claims: `tenantId`, `doctorId`, `specialty`, optional `authorRole: clinician|assistant`). Secret keys never ship to browsers; revocation takes effect immediately for new tokens and within `<= 15m` (or immediately via optional deny-list) for active tokens.
3. **Zero-Sync Opaque `doctorId`:** First valid JWT for `(tenantId, doctorId)` auto-provisions a pseudonymous overlay with zero PII/PHI.
4. **Strict One-Way Tenant Isolation:** Tenant `POST /commit` learning is 100% isolated per `tenantId` and **never** flows into Clinioo's shared `Global OPD Base` or shared `Specialty Packs`. Free-text items do **not** send raw text to `/api/commit` in Phase 1.
5. **Curated Global Base + Versioned Specialty Packs (Explicit Pack Sign-Off):** `Global OPD Base` (seeded from authorized, de-identified General Medicine corpora) affects **all** specialties and requires dedicated Global clinical sign-off. Specialty Packs (`Medicine`, `Neurology`) affect only their specialty and require explicit pack-level clinical sign-off separate from individual card mapping.
6. **Zero-PHI Public Stateless Mode:** Public showcase uses `POST /api/search` (no query text in URLs/logs), zero request-body logging, **no session-replay or keystroke-autocapture analytics**, and **client-side** FHIR preview validated against the same HL7 R4 test suite.
7. **Clinical Safety & FHIR Honesty:** Next-hop suggestions are framed strictly as *workflow recall suggestions* (not CDS). `C/C List` maps to FHIR **`Observation` (chief complaint)** with `Observation.component` (never `Condition / encounter-diagnosis`), preserving all guided slot data.
8. **No Day-1 Bulk Warm-Start Upload:** Explicitly excluded from MVP and product scope.

---

## Scope Summary

| Phase | Count | Focus |
| :--- | :---: | :--- |
| **Phase 1 MVP (P0)** | **24** | B2B Embed SDK (Shadow DOM, Hydration, Circuit Breaker, `getPrintModel()`), Scoped JWT Auth + OpenAPI 3.1, Medicine + Neurology Packs, 3-Layer Personalization, Validated FHIR R4 `collection` Export, Pack Validation/Hot-Reload, Visual SNOMED Mapper (Corpus), Pilot Telemetry, Live Showcase |
| **Phase 2 (Post-Pilot)** | **5** | Multi-Tenant Metering & Self-Serve Sandbox, Standalone Web Login, Personal Favorites/Macros, Opt-In Live Unmapped Queue (PHI scrub + `N >= 5` k-anonymity), Voice-to-Slot |
| **Deferred (v1.1+) / Out of Scope** | **6** | Day-1 Warm Start, Full CMS, Rx Module, Full ICD-10/11 Crosswalks, AI ASR, BI Analytics |

**Legend:**
- **PoC:** `Done` · `Partial` · `None`
- **Action:** `Keep` (carry over) · `Upgrade` (harden / make real) · `New` (build for Phase 1) · `Phase 2` · `Defer v1.1+` · `Out of Scope`

---

## A. Search, Terminology & Clinical Safety (Phase 1 MVP)

| ID | Feature | PoC | Action | Priority | Phase 1 Scope / Boundary |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **F-01** | Natural clinical search (terms, South Asian English, shorthand) | Done | Keep | P0 | Server P95 `< 10 ms` at **`200 req/s`** pilot peak (30–50 concurrent typing users) over 193,232 active SNOMED GPS concepts; `POST /api/search` |
| **F-02** | Fuzzy typo warning (*"Did you mean?"*) & opposite-affix blocklist | Done | Keep | P0 | Never silently auto-commit fuzzy rank `#1`; preserve safety pairs |
| **F-03** | 0 ms free-text escape hatch | Done | Keep | P0 | Commits immediately in 0 ms; raw free text is **not** sent to `/api/commit` in Phase 1 |
| **F-04** | Compound shorthand split (`HTN + DM` → 2 items) | Done | Keep | P0 | Expands into separate clinical rows & separate FHIR resources |
| **F-05** | Muscle-memory-safe Frequent & Suggested quick chips | Done | Upgrade | P0 | Added chips stay in fixed slots (dimmed + `✓`, never removed/reflowed); top-6 `Frequent` order refreshes on **daily cadence only** |
| **F-06** | Strict lexical pre-coordination in `C/C List` | Done | Keep | P0 | Only 100% logically equivalent SNOMED promotions; never promote complaint to diagnosis |
| **F-07** | Mutually exclusive attribute guards | Done | Keep | P0 | Block contradictory slot pairs on the same sentence |
| **F-08** | Cross-section next-hop recall suggestions (`C/C` → `Investigation` & `Diagnosis`) | Done | Upgrade | P0 | Expanded across Medicine + Neurology packs; framed strictly as 1-click recall suggestions (not CDS) |

---

## B. OPD Clinical Documentation Workbench (`Operate` Mode · Phase 1 MVP)

| ID | Feature | PoC | Action | Priority | Phase 1 Scope / Boundary |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **F-09** | 5 clinical sections (`C/C`, `History`, `O/E`, `Investigation`, `Diagnosis`) | Done | Upgrade | P0 | Preserve sub-filters, NKDA, compact Vitals; add explicit UI selectors for `Diagnosis` status (`Provisional`/`Confirmed`) & `Family History` relationship |
| **F-10** | `PLAIN` vs `GUIDED` mode + single-open right-pane accordion | Done | Keep | P0 | Exact verbs (`Elaborate`/`Specify`/`Notes`), auto-collapse on defocus |
| **F-11** | Guided attributes, Duration bar & Tier 2 (`+ More`: Onset, Severity, Remarks) | Done | Upgrade | P0 | Expanded slot templates across General Medicine + Neurology packs (with lateralized body-site SCTIDs / laterality components) |
| **F-12** | Anchored micro-popover (inline word click-to-edit, 0px shift) | Done | Keep | P0 | Carry over as-is |
| **F-13** | One-click **Copy-to-EHR** (clean clinical text + structured JSON) | None | **New** | P0 | Clean text with zero codes + structured JSON; native clipboard inside Shadow DOM + selectable fallback modal |
| **F-14** | Embed-safe A4 Print (Hidden Iframe + `getPrintModel()`) & Patient Header | Partial | **Upgrade** | P0 | Patient fields **locked/read-only by default in embed mode** (editable in standalone); prints via **hidden print iframe** + exposes `getPrintModel()` for host EHR Rx layout; client-side `MRN` barcode |
| **F-16** | Light & Dark mode + WCAG 2.1 AA+ / AAA ink + Clini mascot rules | Done | Keep | P0 | Locked Apple HIG Botanical Emerald system; **Clini mascot strictly excluded from Embed Mode** |

---

## C. Personalization, Specialty Packs & Tenant Isolation (Phase 1 MVP)

| ID | Feature | PoC | Action | Priority | Phase 1 Scope / Boundary |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **F-17** | Curated **Global OPD Base** + **Medicine & Neurology Packs** + Fallback | Partial | **Upgrade** | P0 | Authorized de-identified Medicine corpus seeds Global Base + Medicine Pack; separate Global vs. Specialty clinical sign-off; unpacked specialties fall back to Global + 193K GPS |
| **F-18** | Zero-sync opaque `doctorId` auto-provisioning (JWT-bound + `authorRole`) | None | **New** | P0 | Auto-creates pseudonymous overlay on first valid JWT for `(tenantId, doctorId)`; supports optional `authorRole` (`clinician` \| `assistant`) |
| **F-19** | Persistent 3-layer ranking (`Global → Specialty → Doctor Overlay`) | Partial | **Upgrade** | P0 | Persisted weights with **30-day half-life**; exact lexical match always outranks personalized partial match |
| **F-20** | **Strict One-Way Tenant Isolation** | None | **New** | P0 | Zero cross-tenant read/write; B2B commits never mutate Global Base or shared packs; tenant purge deletes overlays/keys while retaining non-PHI invoice totals |

---

## D. B2B Pilot Platform, Standards, Governance & Telemetry (Phase 1 MVP)

| ID | Feature | PoC | Action | Priority | Phase 1 Scope / Boundary |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **F-23** | **Specialty Pack Upload, Active-SCTID Validation, Pack Sign-Off & Hot-Reload** | None | **New** | P0 | Bulk JSON/TSV upload → active SCTID check + explicit pack-level clinical sign-off + inactive-SCTID flagging (with optional RF2 `REPLACED BY` lookup) → diff preview → atomic hot-reload / rollback |
| **F-25** | **Pilot Tenant API Keys, Short-Lived Scoped JWTs & OpenAPI 3.1** | None | **New** | P0 | Server-side hashed API keys → `POST /api/auth/token` mints `<= 15m` scoped JWTs; OpenAPI 3.1 spec (metering & self-serve sandbox deferred to Phase 2 `F-32`) |
| **F-26** | **Embeddable Clinical Documentation Widget / JS SDK** | None | **New** | P0 | Shadow DOM (`:host { all: initial; }` + host `@font-face`), `initialEncounter` hydration, `getPrintModel()`, circuit breaker + `"Map offline items?"` reconnect prompt, zero marketing chrome |
| **F-27** | **Public Zero-PHI Stateless Mode** vs. **Authenticated Tenant Mode** | Partial | **Upgrade** | P0 | Public mode uses `POST /api/search`, zero body/query logging, bans session-replay/autocapture analytics, client-side FHIR preview; DPA covers in-transit tenant FHIR export |
| **F-28** | **Validated Backend HL7 FHIR R4 Export (`POST /api/fhir/r4/bundle`)** | Partial | **Upgrade** | P0 | `Bundle.type = "collection"`; required `patientReference` (or `urn:uuid` placeholder `Patient`); `C/C` → `Observation` (chief complaint) with `component`; `0 errors` on official HL7 R4 validator (both backend & client) |
| **F-29** | **Visual Showcase (`Overview`, `Graph Explorer`, `Developers` Playground, `Inspector`)** | Done | **Keep** | P0 | Live 4-world public showcase; `Developers` Playground wired to `POST /api/search`, OpenAPI 3.1 & Embed SDK snippets |
| **F-30** | **Visual SNOMED Mapper (Corpus Review Mode)** | None | **New** | P0 | Zero-jargon card-review UI for authorized de-identified corpora (`Synonym`, `Concept+Slot`, `Compound Macro`, `Dismiss`), 2-reviewer conflict adjudication, exports `Mapped` cards to Draft Pack (pack-level sign-off in `F-23`) |
| **F-31** | **PHI-Free Pilot Telemetry & Exit Criteria Tracking** | None | **New** | P0 | Captures `time_first_to_last_commit_ms`, `free_text_rate`, `top1_accept_rate`, and `search_abandonment_rate` to verify `< 45s` goal and gate Phase 2 |

---

## E. Phase 2 (Post-Pilot Fast-Follow)

| ID | Feature | Action | Reason Deferred from Phase 1 |
| :--- | :--- | :--- | :--- |
| **F-32** | Multi-Tenant Usage Metering, Rate-Limit Plans & Self-Serve Sandbox | **Phase 2** | Not needed for Pilot #1 (single known EHR tenant); built before onboarding Tenant #2 |
| **F-21** | Standalone web doctor login & specialty profile | **Phase 2** | Option B pilot runs inside host EHR; standalone web accounts come after embed validation |
| **F-22** | Custom doctor favorites & personal shorthand macros | **Phase 2** | Requires explicit UI management & personal-macro precedence rules |
| **F-24** | Opt-in Live Unmapped Free-Text Review Queue | **Phase 2** | Empty until live tenant traffic exists; requires opt-in contract clause, PHI scrubbing & `N >= 5` distinct-doctor k-anonymity floor |
| **F-15** | Browser voice-to-slot with confirm-before-add | **Phase 2** | Kept as experimental showcase only; not a Phase 1 EHR embed blocker |

---

## F. Explicitly Deferred (v1.1+) / Out of Scope

| ID | Feature | Decision | Reason |
| :--- | :--- | :--- | :--- |
| **X-01** | Day-1 Bulk Warm-Start Usage Upload | **Out of Scope** | Explicitly excluded; curated packs + passive learning cover ramp-up |
| **X-02** | Full Manual Terminology Authoring CMS | **Defer v1.1+** | Replaced by lean Pack Upload (`F-23`) + Visual Corpus Mapper (`F-30`) |
| **X-03** | Medications / `Rx` Prescribing Module | **Defer v1.1+** | Separate drug/DGDA/RxNorm domain; host EHR owns prescribing in Phase 1 |
| **X-04** | Full ICD-10 / ICD-11 Production Billing Crosswalks | **Defer v1.1+** | Post-V1 conditional mapping rules; SNOMED canonical hub first |
| **X-05** | Advanced AI Medical ASR / LLM Voice Parsing | **Defer v1.1+** | Post-V1 |
| **X-06** | Full Self-Serve BI Analytics Dashboard | **Defer v1.1+** | Lean PHI-free Pilot Telemetry (`F-31`) sufficient for Phase 1 |
