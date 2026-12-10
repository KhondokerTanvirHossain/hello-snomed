# Clinioo — Phase 1 MVP Architecture Specification (Option B: B2B Embed Pilot)

> **Status:** Locked v3.2 (Final — All Blockers, Contradictions, RLS Roles, OIDC Routing, Egress Network, and Honest Cost/SLA Numbers Verified)
> **Date:** 2026-12-11
> **Scope:** Single-EHR B2B Embed Pilot (`C/C List` → `Diagnosis`; host EHR owns `Rx`), Public Zero-PHI Showcase, Visual SNOMED Mapper, Pack Governance & Hot-Reload, Validated HL7 FHIR R4 `collection` Export, and PHI-Free Pilot Telemetry.
> **Deployment Profiles:** **Profile 1 (Active — Default: GCP `e2-standard-2` 8 GB RAM 1-yr CUD ~\$42–\$44/mo total incl. disk/egress, ~\$2–\$4/mo above \$40 GCP credit; Alt: Hetzner Singapore `CPX31` 4 shared vCPU / 8 GB ~\$32/mo; Portfolio Demo Only: Oracle Always-Free ARM 24 GB \$0/mo)** + **Profile 2 (Multi-Node Production Scale-Out)**.
> **Authoritative Inputs:** [MVP_FEATURE_MATRIX.md](MVP_FEATURE_MATRIX.md) (v3 Locked) · [MVP_USER_STORIES.md](MVP_USER_STORIES.md) (v3 Locked) · [PRODUCT.md](../PRODUCT.md) · [DESIGN.md](../DESIGN.md) · [SPEC.md](SPEC.md)

---

## 1. Architectural Decisions & Non-Negotiable Security Boundaries

### 1.1 Chosen Pattern: Single-L7 API Gateway + Clean Auth Split + Private Hexagonal Modular Monolith
Clinioo Phase 1 uses a **Private-Network Perimeter with Defense-in-Depth**: **Spring Cloud Gateway (WebFlux/Netty)** is the **sole** public L7 entrypoint behind Cloudflare, fronting a network-isolated **Hexagonal Modular Monolith (`Clinioo Core` on Java 25 LTS / Spring Boot 4.1.1)** enforced by **Spring Modulith**, **embedded Apache Lucene 10.6 (`MMapDirectory`)**, **PostgreSQL 17 with Row-Level Security (RLS)**, **Redis 7**, and **Keycloak 26**.

| Decision Area | Locked Phase 1 Choice (v3) | Rationale & Review Resolution |
| :--- | :--- | :--- |
| **Ingress, OIDC Login & Egress Isolation (`M5`, `M7`, `N4`)** | **Cloudflare (Free DNS/WAF/Turnstile) → Cloudflare Tunnel (`cloudflared`, zero open inbound VM ports) → Spring Cloud Gateway (sole L7 Gateway) → `Clinioo Core`**. Gateway exposes ONLY `/realms/clinioo/protocol/openid-connect/*` and `/realms/clinioo/.well-known/*` at `auth.clinioo.com` for Admin browser OIDC login (explicitly **DENYING `/admin/*` and `/realms/master/*`**). Outbound internet calls (Turnstile `siteverify`, `pgBackRest` → GCS, Telegram/email alerter) run over a separate **`egress_net`** with outbound allow-list; `private_net` (`internal: true`) has zero internet access. | Fixes `N4` (origin lock), Admin OIDC login path, and `internal: true` backup/alert/Turnstile egress without exposing private services. |
| **Clean Auth Split & Secret Isolation (`B1`, `M1`, `N1`, `N2`)** | **Issuer 1 — Keycloak 26 (stock image, zero custom SPI):** Human IdP for Clinioo Admins, Clinical Reviewers, and Clinical Adjudicators (`admin.clinioo.com` via `auth.clinioo.com`, OIDC + MFA + RBAC) and Phase 2 standalone doctors.<br>**Issuer 2 — `Clinioo Core` `auth` Module (`/api/auth/token`, behind Gateway on `private_net`):** Looks up Pilot EHR key by `key_prefix` via `SECURITY DEFINER` function owned by dedicated `clinioo_auth_lookup` role (`BYPASSRLS`, `SELECT` on 5 key columns only, pinned `SET search_path = pg_catalog, clinioo`), compares **`HMAC-SHA256(server_pepper, full_key)` in constant time (`MessageDigest.isEqual`)** with **zero key cache**, validates `doctorId` regex + 500-doctor cap, and signs a **15m RS256 JWT** (`iss: https://api.clinioo.com/auth`) using a Docker secret PEM owned by Core's **non-root UID (`0400`)**. | Fixes `N1` (no `key_prefix` cache bypass), `N2` (Gateway holds **zero** signing keys & **zero** DB creds), `FORCE RLS` lookup breakage, `search_path` hijack, and non-root secret permissions. |
| **Dual-Layer JWT Validation & Eviction-Safe Revocation (`B2`, `N3`)** | **Gateway:** Validates Admin/Mapper/Pack routes against **Keycloak 26**; validates B2B clinical routes via Core's public JWKS + **in-memory Gateway `revoked_before_epoch` map** (boot-loaded from Core's internal management port `8081` `/internal/revocations` — never publicly routed; Gateway **fails closed** on B2B routes at boot until loaded; updated via Redis Pub/Sub, 5 s poll fallback if Redis drops). Redis uses **`volatile-lru`** so TTL-less `revoked:*` keys are **never** evicted.<br>**`Clinioo Core`:** Independently verifies **both** issuers locally (`< 0.2 ms`, zero network call on hot path). | Fixes `N3` (no silent revocation eviction), boot-order race, and management-port exposure. |
| **Defense-in-Depth BOLA / IDOR + 4-Role Postgres RLS** | **Layer 1 (App):** `Clinioo Core` extracts `tenantId`, `doctorId`, `specialty`, `authorRole`, and `roles` **exclusively from verified JWT claims**.<br>**Layer 2 (DB — 4 Explicit Roles):** `clinioo_owner` (DDL only, sets `FORCE ROW LEVEL SECURITY`), `clinioo_auth_lookup` (`BYPASSRLS` + `SELECT` on `tenant_api_keys` columns only, owns `auth_lookup_api_key`), `clinioo_app` (non-owner runtime role with RLS enforced; async commit writer runs `TenantTransactionTemplate` with `autoCommit=false` + `SET LOCAL`), and `clinioo_batch` (`BYPASSRLS` with narrow table grants ONLY: `SELECT` on `doctor_overlays`, `UPSERT` on `daily_chip_snapshots`, `SELECT` on `pilot_telemetry_events`). | Guarantees strict tenant isolation while letting pre-tenant key lookup, async commits, and 03:00 AM batch jobs work cleanly under `FORCE RLS`. |
| **Single-Core Profile 1 & Multi-Replica Profile 2 (`B3`)** | **Profile 1 (1 VM):** Runs **1× `Clinioo Core`** (blue-green container swap on deploy; flushes coalesced commit buffer on `SIGTERM` so zero learning is dropped).<br>**Profile 2 (Multi-Node):** Enables feature-flagged custom **consistent-hash sticky routing on `(tenantId, doctorId)`** at Gateway + Redis Pub/Sub `overlay:inv` (with full Caffeine clear on Redis reconnect) + Postgres `daily_chip_snapshots` as single source of truth. | Removes wasted dual-index overhead on 1 VM and prevents deploy-time learning loss. |
| **CAPTCHA, CGNAT & Load-Based Public Shedding (`M2`, `H5`)** | **Public Stateless Mode:** Cloudflare Turnstile invisible challenge (`POST /api/public/session` → short-lived 30m signed **Bearer token** in JSON held in JS memory), rate-limited **per session (`10 req/s` burst, `180 req/min`)**, loose CGNAT IP guard (`600 req/min/IP`), hard public ceiling **`60 req/s`**, and **load-based shedding (`503`) whenever Core search P95 > `8 ms`**.<br>**B2B Embed Mode:** Zero CAPTCHA; per-`doctorId` (`15 req/s`, burst `30`) + per-`tenantId` (`250 req/s`). | Supports live demos/LinkedIn bursts (~8–12 concurrent public typists) while shedding load before B2B clinicians feel any latency impact. |
| **Host Separation (`M3`, `M2-SPA`)** | Both `app.clinioo.com` (Next.js 16.5 Public Showcase — zero body logs, zero analytics/replay) and `admin.clinioo.com` (Admin/Mapper Console behind Keycloak SSO + MFA + IP allowlist / Cloudflare Access) run as **pure static SPAs (`output: 'export'`) on Cloudflare Pages Free** (commercial use permitted), calling `https://api.clinioo.com` directly with no Next.js API proxy route. | Eliminates Vercel Hobby commercial ToS violation, avoids Next 16.5 SSR/Workers friction, and isolates Admin from Public Showcase. |
| **Decoupled Lucene GPS + `< 50 ms` Pack Overlay (`M6`, `H3`)** | **Base GPS Lucene Index (`193,232` docs, `MMapDirectory`, ~70 MB, `NumericDocValuesField("idx")`):** Immutable across pack publishes; only rebuilt on SNOMED GPS release upgrades (twice/year).<br>**Specialty Pack Overlay (tiny in-memory FST/Lucene RAM index of ~500–2,000 pack synonyms + `float[]` prior array indexed by `idx`):** Hot-reloads atomically via `AtomicReference<SearchRuntime>` in **`< 50 ms`** with near-zero CPU impact! | Solves `H3` (no multi-second 193K rebuild or CPU starvation when tweaking a Neurology synonym) and prevents raw `docID` instability. |
| **Module, Debounce & Circuit-Breaker Guardrails (`H1`, `M4`)** | Hexagonal packages enforced by **Spring Modulith** (`@ApplicationModuleTest`). SDK search uses **`80–100 ms` debounce** + `AbortController` + synchronous `0 ms` filtering of cached `Frequent` chips; `< 150 ms` E2E SLA is measured **post-debounce request-to-render**. Circuit breaker explicitly ignores `AbortError` and `4xx`. | Reconciles `200 req/s` load budget with `< 150 ms` post-debounce E2E SLA and prevents fast typing from tripping offline mode. |

---

## 2. C4 Architecture Diagrams

### 2.1 C1 — System Context Diagram

```mermaid
flowchart TB
    CLIN["OPD Clinician / Clinic Assistant\n(Documents C/C -> Diagnosis inside Host EHR)"]
    INTEGRATOR["Pilot EHR Engineering Team\n(Integrates Embed SDK, Auth & FHIR)"]
    ADMIN["Clinioo Admin, Clinical Reviewers & Adjudicators\n(Curates Corpora, Signs Off & Publishes Packs)"]
    VISITOR["Public Showcase Visitor\n(Tests Zero-PHI Stateless Workbench)"]

    EHR["Pilot Host EHR\n(Backend + Browser UI · Owns Rx & Patient DB)"]
    CLINIOO["Clinioo Platform\n(OPD Terminology API, Shadow DOM Workbench SDK,\nFHIR R4 Export & Clinical Pack Governance)"]
    SNOMED["SNOMED CT Sources\n(GPS 2026-01-01 TSV + Optional RF2 Refsets)"]
    TURNSTILE["Cloudflare Turnstile\n(Public Mode CAPTCHA Verification)"]

    CLIN -->|"Documents OPD encounter"| EHR
    INTEGRATOR -->|"Integrates API Key, SDK & FHIR"| EHR
    EHR -->|"Auth Exchange, Search, Commit,\nFHIR R4 Export (HTTPS)"| CLINIOO
    ADMIN -->|"Corpus Mapping, Adjudication,\nPack Sign-Off & Hot-Reload (HTTPS)"| CLINIOO
    VISITOR -->|"Stateless Search, Graph Explorer &\nClient-Side FHIR Preview (HTTPS)"| CLINIOO
    SNOMED -->|"Offline Baseline & Release Upgrades"| CLINIOO
    CLINIOO -->|"Verifies Public Session CAPTCHA"| TURNSTILE
```

---

### 2.2 C2 — Container Diagram

```mermaid
flowchart TB
    subgraph PUBLIC_HOSTS["Public / Separate Frontend Hosts (Cloudflare Pages Free)"]
        PUB_FE["Public Showcase\napp.clinioo.com (Next.js 16.5)\nZero Body Logs · Zero Analytics/Replay"]
        ADM_FE["Admin & Mapper Console\nadmin.clinioo.com\nKeycloak SSO + MFA + IP Allowlist"]
    end

    subgraph HOST_EHR["Pilot Host EHR"]
        EHR_BE["Pilot EHR Backend\n(Holds Server-Side X-API-Key)"]
        EHR_FE["Host EHR Browser + Embed SDK\n(@clinioo/workbench-sdk · Shadow DOM)"]
    end

    CF["Cloudflare Free Edge\n(DNS · TLS 1.3 · WAF · Turnstile CAPTCHA)"]

    subgraph EDGE_NET["Edge Network (Sole Backend Entrypoint via Cloudflare Tunnel · 0 Open Inbound Ports)"]
        GW["API Gateway (Spring Cloud Gateway / Netty)\n- Zero Secrets & Zero DB Access\n- Zero-Query/Body Log Stripping\n- Redis Rate Limit + RAM revoked_before Check\n- Public 20 req/s Shedding & Turnstile Verify"]
    end

    subgraph PRIV_NET["Private Network (internal: true · Zero Direct External Access)"]
        CORE["Clinioo Core (Java 25 / Spring Boot 4.1.1 · Spring Modulith)\n- Core auth Module (/api/auth/token HMAC -> RS256 PEM)\n- Local Dual-Issuer JWKS Verify + BOLA Guard\n- Base GPS Lucene + <50ms Pack Overlay + Caffeine L2\n- HAPI FHIR R4, Governance, Mapper, Telemetry"]
        LUCENE[("Embedded Lucene 10.6\n(Local SSD MMapDirectory)\n193,232 Base GPS (Immutable)\n+ <50ms Pack Overlay RAM")]
        KC["Keycloak 26 (Stock Image)\nAdmin / Reviewer / Adjudicator\nOIDC + MFA + RBAC"]
        RD["Redis 7 (volatile-lru)\n- Rate-Limit Buckets (TTL)\n- revoked_before (No TTL)\n- Turnstile Sessions & Pub/Sub"]
        PG[("PostgreSQL 17\n- clinioo DB (3-Role RLS)\n- keycloak DB (isolated)")]
    end

    GCS[("Google Cloud Storage\nNightly Encrypted Backups\n(Profile 2: Prebuilt GPS Artifacts)")]

    PUB_FE -->|"POST /api/public/session & /api/search"| CF
    ADM_FE -->|"Admin / Mapper / Pack APIs"| CF
    EHR_BE -->|"POST /api/auth/token"| CF
    EHR_FE -->|"POST /api/search, /commit, /fhir/r4/bundle"| CF
    CF -->|"Cloudflare Tunnel (Outbound QUIC)"| GW

    GW -->|"Admin OIDC / RBAC Verify"| KC
    GW <-->|"Rate Limit, revoked_before,\nPublic Sessions"| RD
    GW -->|"Private Net Forward + JWKS Fetch"| CORE

    CORE -->|"JWKS Fetch (Startup/Rotation Only)"| KC
    CORE <-->|"OS Page Cache Reads"| LUCENE
    CORE <-->|"JDBC (3-Role RLS) · Max 20 Conns"| PG
    CORE <-->|"Overlay & Pack Pub/Sub"| RD
    KC <-->|"JDBC · Max 10 Conns"| PG
    PG -.->|"Nightly pgBackRest + Monthly Restore Drill"| GCS
```

---

### 2.3 C3 — Component Diagram 1: Backend Core (`API Gateway` + `Clinioo Core`)

```mermaid
flowchart LR
    subgraph GW_COMP["API Gateway (Spring Cloud Gateway)"]
        LOG_STRIP["Log-Strip Filter\n(Never logs req/res bodies or q)"]
        RATE_CAP["Turnstile & Rate-Limit Filter\n(Per-Session Public · Per-Doctor B2B)"]
        AUTH_ROUTE["B2B Auth Route (/api/auth/token)\n(Forwards to Core auth module;\nGateway holds ZERO keys/DB creds)"]
        AUTH_GATE["Dual-Issuer Auth & Revocation Filter\n(Keycloak for Admin · B2B JWKS +\nRedis revoked_before_epoch for Clinical)"]
        STICKY["Consistent-Hash Router\n(Pins tenantId:doctorId to Core Replica)"]
    end

    subgraph CORE_COMP["Clinioo Core (Spring Modulith Hexagonal Modules)"]
        SEC["Local Dual-JWKS & BOLA Guard\n(Verifies RS256 locally; sets\nTenantPrincipal + Postgres RLS context)"]
        SEARCH["Search & 3-Layer Ranker\n(L1 Lucene + L2 Bounded-Log Boost +\nMatchTier-First Exact-Match Sort)"]
        RELOAD["Index & Atomic Hot-Reload Manager\n(AtomicReference SearchRuntime +\nRedis Pub/Sub + 10s Poll Fallback)"]
        OVERLAY["Overlay & Daily Snapshot Module\n(Caffeine L2 + Redis Pub/Sub Invalidation\n+ 30d Decay + Nightly Top-6 Job)"]
        FHIR["HAPI FHIR R4 Bundle Module\n(Stateless Collection Bundle +\nC/C Observation Mapping)"]
        GOV["Pack Validator & Governance Module\n(Active-SCTID, RF2 REPLACED BY,\nGlobal vs Specialty Sign-Off)"]
        MAPPER["Visual Mapper & Adjudication Module\n(Corpus Provenance, Top-3 Candidates,\n2-Reviewer Conflict Lock)"]
        TELEM["PHI-Free Aggregate Telemetry Module\n(No patient IDs · No per-doctor surveillance)"]
    end

    PG[("PostgreSQL 17 (RLS)")]
    LUCENE[("Lucene MMapDirectory")]
    RD[("Redis 7")]

    LOG_STRIP --> RATE_CAP --> AUTH_GATE --> STICKY --> SEC
    RATE_CAP --> AUTH_ROUTE --> SEC
    SEC --> SEARCH
    SEC --> OVERLAY
    SEC --> FHIR
    SEC --> GOV
    SEC --> MAPPER
    SEC --> TELEM

    SEARCH --> RELOAD
    SEARCH --> OVERLAY
    RELOAD --> LUCENE
    RELOAD <--> RD
    RELOAD <--> PG
    OVERLAY <--> RD
    OVERLAY <--> PG
    GOV --> RELOAD
    GOV <--> PG
    MAPPER --> SEARCH
    MAPPER <--> PG
    TELEM --> PG
```

---

### 2.4 C3 — Component Diagram 2: Embed SDK (`@clinioo/workbench-sdk`)

```mermaid
flowchart TB
    HOST["Host EHR Application\n(npm @clinioo/workbench-sdk@x.y.z or SRI CDN)\nNote: Angular hosts run mount() inside NgZone.runOutsideAngular()"]

    subgraph SDK["Clinioo Embed SDK (Vite Bundle <= 90 KB gz · Zero Next.js/Three.js)"]
        MOUNT["Shadow DOM Mount & Theme Bridge\n(:host all:initial + CSS Vars + Host @font-face\nNo Marketing Chrome · No Clini Mascot)"]
        TOKEN["Token Manager\n(Tracks JWT exp; silent onTokenRefresh\n60s before expiry)"]
        SEARCH_CLI["Search Client & 15s Circuit Breaker\n(POST /api/search, AbortController, 80-100ms debounce\nIgnores AbortError/4xx · 2x 5xx/timeout -> 15s Open)"]
        STORE["Encounter State & Hydration Store\n(initialEncounter Hydration, 5 Sections, Vitals,\nLocked Patient Props, PLAIN/GUIDED Mode)"]
        REMAP["Offline Remap Engine\n(Tags offline free-text items;\n'Map offline items?' 1-click banner on recover)"]
        PRINT["Print & Copy Engine\n(Hidden Print Iframe + Code-128 Barcode +\ngetPrintModel() + Copy-to-EHR Fallback Modal)"]
        TELEM["PHI-Free Telemetry Emitter\n(Batches aggregate timings/ranks;\nZero patient IDs or clinical text)"]
    end

    CF["Cloudflare -> Clinioo API Gateway"]

    HOST -->|"mount(el, config) / getPrintModel()"| MOUNT
    MOUNT --> STORE
    STORE -->|"onEncounterChange / onItemCommit"| HOST
    TOKEN -->|"onTokenRefresh()"| HOST
    STORE --> SEARCH_CLI
    SEARCH_CLI --> TOKEN
    SEARCH_CLI -->|"POST /api/search & /api/commit"| CF
    SEARCH_CLI <--> REMAP
    STORE --> REMAP
    STORE --> PRINT
    STORE --> TELEM
    TELEM -->|"POST /api/telemetry/events"| CF
```

---

## 3. Detailed Sequence Diagrams (8 Critical Vertical Slices)

### 3.1 Slice 1 — Auth & Embed Bootstrap (`Clinioo Core` `auth` Module B2B Minting + Silent Refresh)

```mermaid
sequenceDiagram
    autonumber
    participant EHR_BE as Pilot EHR Backend
    participant GW as API Gateway (Zero Secrets)
    participant CORE as Clinioo Core (auth Module)
    participant PG as PostgreSQL 17 (RLS)
    participant EHR_FE as Host EHR Browser
    participant SDK as Clinioo Embed SDK

    EHR_BE->>GW: POST /api/auth/token (X-API-Key + doctorId, specialty, authorRole)
    GW->>CORE: Rate-Limit Check -> Forward over private_net
    CORE->>PG: SECURITY DEFINER lookup by key_prefix + check tenant doctor cap (<= 500)
    CORE->>CORE: Constant-time HMAC-SHA256(pepper, key) verify (zero cache) + Sign 15m RS256 JWT (<0.1ms)
    Note over CORE: Keycloak is NOT on the clinician token refresh path (zero SPOF)
    CORE-->>GW: 200 OK { accessToken, expiresIn: 900 }
    GW-->>EHR_BE: 200 OK { accessToken, expiresIn: 900 }

    EHR_BE-->>EHR_FE: Render Encounter Page with JWT + initialEncounter + patient
    EHR_FE->>SDK: CliniooWorkbench.mount(el, { token, onTokenRefresh, initialEncounter, patient, theme })
    SDK->>SDK: Attach ShadowRoot (:host { all: initial; }), lock patient fields, exclude Clini mascot
    SDK->>SDK: Hydrate 5 sections + Vitals + attribute underlines from initialEncounter
    SDK->>GW: POST /api/search (q="", uiContext=CHIEF_COMPLAINT) [Bearer JWT]
    GW-->>SDK: 200 OK { frequentChips (frozen daily snapshot), guidedCatalogVersion }

    Note over SDK,EHR_FE: 60 seconds before JWT exp (t = 14m)
    SDK->>EHR_FE: Invoke onTokenRefresh() silently without interrupting typing
    EHR_FE->>EHR_BE: Request fresh scoped JWT
    EHR_BE->>GW: POST /api/auth/token
    GW-->>EHR_BE: 200 OK { newAccessToken }
    EHR_BE-->>EHR_FE: New JWT
    EHR_FE-->>SDK: Resolve Promise(newAccessToken)
```

---

### 3.2 Slice 2 — Sub-10ms 3-Layer Search & 15s Circuit Breaker *(Sticky Routing in Profile 2)*

```mermaid
sequenceDiagram
    autonumber
    participant DOC as Clinician
    participant SDK as Embed SDK (Circuit Breaker)
    participant GW as API Gateway
    participant RD as Redis 7
    participant CORE as Clinioo Core (Sticky Replica)

    DOC->>SDK: Types "hypotension" (80-100ms debounce + AbortController + 0ms local Frequent filter)
    SDK->>GW: POST /api/search { q, uiContext, mode, activeConcepts } [Bearer JWT]
    GW->>GW: Log-Strip (zero req/res body logged) + Verify B2B RS256 JWKS Signature
    GW->>RD: Check Rate Limit (doctorId/tenantId) + Check iat >= revoked_before_epoch(tenantId, doctorId)
    GW->>CORE: Consistent-Hash Route by (tenantId:doctorId) over private_net

    CORE->>CORE: Local JWKS Signature Verify (<0.2ms, zero network hop)
    CORE->>CORE: Bind TenantPrincipal (tenantId, doctorId, specialty) from JWT only (BOLA guard)
    CORE->>CORE: Acquire SearchRuntime (AtomicReference) -> L1 Lucene MMapDirectory (Top-250, ~2ms)
    CORE->>CORE: L2 Ranker: MatchTier-First Sort (EXACT > PREFIX/PHONETIC > FUZZY) + Bounded-Log Boost U
    CORE->>CORE: Guarantee: Exact "Hypotension" ALWAYS ranks #1 above personalized "Hypertension"
    CORE-->>GW: 200 OK { matchedConcepts[0..7], didYouMean, frequentChips } (~3.5ms)
    GW-->>SDK: 200 OK (Total Server P95 < 10ms)
    SDK-->>DOC: Render dropdown (< 150ms E2E from Dhaka)

    Note over SDK,GW: Network Outage / Timeout Scenario
    DOC->>SDK: Types next symptom
    SDK->>GW: POST /api/search (timeout > 1500ms #1)
    SDK->>GW: POST /api/search (timeout > 1500ms #2)
    SDK->>SDK: Trip 15s Circuit Breaker (OPEN) -> Show "Offline - free-text mode" pill
    DOC->>SDK: Presses Enter -> 0ms Free-Text Commit (tagged offlineUnmapped=true)
    Note over SDK: After 15s -> HALF-OPEN probe succeeds
    SDK-->>DOC: Show non-blocking banner: "Map offline items?" (1-click remap per item)
```

---

### 3.3 Slice 3 — Passive Learning Commit, Cross-Replica Invalidation & Daily Chip Stabilization

```mermaid
sequenceDiagram
    autonumber
    participant SDK as Embed SDK
    participant GW as API Gateway
    participant CORE as Clinioo Core (Sticky Replica)
    participant RD as Redis 7
    participant PG as PostgreSQL 17 (RLS)

    Note over SDK: Free-text items NEVER call /api/commit in Phase 1
    SDK->>GW: POST /api/commit { conceptId, uiContext, selectedRank, slotSelections } [Bearer JWT]
    GW->>GW: Verify B2B JWT + Rate Limit + revoked_before_epoch -> Sticky Route
    GW->>CORE: Forward via private_net
    CORE->>CORE: Local JWKS Verify -> Bind (tenantId, doctorId, authorRole) from JWT + Set RLS tenant_id
    CORE->>CORE: Validate conceptId Active == 1 in ActiveSearchRuntime
    alt authorRole == "assistant" AND tenant.learnFromAssistant == false
        CORE-->>GW: 200 OK { overlayUpdated: false, authorRole: "assistant" }
    else Eligible for Doctor Overlay Learning
        CORE->>CORE: Position-Bias Delta (+0.2 rank #1; +1.0 ranks #2-#8) + 30-Day Half-Life Decay
        CORE->>CORE: Update local Caffeine L2 cache for (tenantId, doctorId)
        CORE->>PG: Async UPSERT doctor_overlays (RLS enforced on tenant_id)
        CORE->>RD: PUBLISH overlay:inv:{tenantId}:{doctorId} (evicts stale cache on any failover replica)
        Note over PG: Strict One-Way Isolation: NEVER mutates global/specialty packs
        CORE-->>GW: 200 OK { overlayUpdated: true }
    end
    GW-->>SDK: 200 OK
    SDK->>SDK: Keep clicked Frequent chip in fixed slot (dimmed + checkmark, zero reflow)

    Note over CORE,PG: Daily 03:00 Asia/Dhaka Batch Job (Single Source of Truth)
    CORE->>PG: Compute decayed top-6 per (tenant_id, doctor_id, ui_context)
    CORE->>PG: Atomic UPSERT into daily_chip_snapshots (frozen for 24h across all replicas)
```

---

### 3.4 Slice 4 — Validated HL7 FHIR R4 `collection` Export (Stateless, Zero Keycloak SPOF)

```mermaid
sequenceDiagram
    autonumber
    participant EHR as Host EHR / Embed SDK
    participant GW as API Gateway
    participant RD as Redis 7
    participant CORE as Clinioo Core (HAPI FHIR R4)

    EHR->>GW: POST /api/fhir/r4/bundle { patientReference?, encounterReference?, items[], vitals } [Bearer JWT]
    GW->>GW: Log-Strip (zero clinical payload in logs) + Verify B2B RS256 JWKS Signature
    GW->>RD: Rate Limit + Check iat >= revoked_before_epoch(tenantId)
    Note over GW: Stateless conversion — no live Keycloak call on clinical save path (fixes M1)
    GW->>CORE: Forward via private_net

    CORE->>CORE: Local JWKS Verify + BOLA Tenant Check
    CORE->>CORE: If patientReference omitted -> generate urn:uuid placeholder Patient resource
    CORE->>CORE: Map C/C List -> Observation (chief-complaint) + Observation.component (site, laterality, duration, onset, severity)
    CORE->>CORE: Map History (Condition / Procedure / AllergyIntolerance / FamilyMemberHistory RoleCode / Social Observation)
    CORE->>CORE: Map O/E & Vitals -> Observation; Investigation -> ServiceRequest; Diagnosis -> Condition (provisional/confirmed)
    CORE->>CORE: Expand compound macros (HTN + DM -> 2 separate Condition resources); Free-text -> code.text only
    CORE->>CORE: Serialize Bundle (type = "collection", zero unpublished extensions) via HAPI FHIR 8.10.2
    Note over CORE: Zero server-side persistence (in-memory transit only, covered by Pilot DPA)
    CORE-->>GW: 200 OK application/fhir+json
    GW-->>EHR: 200 OK Validated HL7 FHIR R4 Bundle
```

---

### 3.5 Slice 5 — Visual SNOMED Mapper → Pack Validation → Atomic Hot-Reload & Rollback

```mermaid
sequenceDiagram
    autonumber
    participant ADM as Admin / Reviewers (admin.clinioo.com)
    participant GW as API Gateway
    participant KC as Keycloak 26 (OIDC + MFA + RBAC)
    participant CORE as Clinioo Core (Mapper + Governance)
    participant PG as PostgreSQL 17
    participant RD as Redis 7 (Pub/Sub)

    ADM->>KC: Login via OIDC + MFA (IP Allowlisted admin.clinioo.com)
    KC-->>ADM: Admin/Reviewer/Adjudicator RS256 JWT
    ADM->>GW: POST /api/mapper/batches (de-identified CSV/JSON + sourceAuthorizationRef)
    GW->>KC: Verify Keycloak JWT + role: clinioo_admin
    GW->>CORE: Forward -> Local Keycloak JWKS + RBAC Check
    CORE->>CORE: Pre-compute Top-3 active SNOMED candidates + flag Disorder-in-C/C mismatches
    CORE->>PG: Persist mapper_batches & mapper_cards

    ADM->>GW: POST /api/mapper/cards/{id}/review (Reviewer 1 & Reviewer 2 mappings)
    GW->>CORE: Store mapper_reviews; if mismatch -> mark NEEDS_ADJUDICATION (block export)
    ADM->>GW: POST /api/mapper/cards/{id}/adjudicate (role: clinical_adjudicator) -> Mark MAPPED
    ADM->>GW: POST /api/mapper/batches/{id}/export-draft -> Creates Draft Pack in pack_versions

    ADM->>GW: POST /api/packs/{packVersionId}/validate (optional RF2 REPLACED BY file)
    CORE->>CORE: Verify every conceptId, slotConceptId, nextHopConceptId Active == 1; check conflicts
    CORE-->>ADM: Validation Report + Diff Preview

    ADM->>GW: POST /api/packs/{packVersionId}/sign-off (role: clinical_reviewer, scope: GLOBAL|SPECIALTY)
    CORE->>PG: Record immutable pack-level sign-off metadata

    ADM->>GW: POST /api/packs/{packVersionId}/publish (explicit Global vs Specialty blast-radius confirm)
    CORE->>PG: Set active_pack_version + Write audit_log
    CORE->>RD: PUBLISH pack:reloaded { version } (plus 10s Postgres poll fallback)
    CORE->>CORE: Build immutable index-v{N} off-thread (~1.5s) -> Warmup -> Swap AtomicReference
    Note over CORE,RD: 1-Click Rollback updates active_pack_version = prior_version -> triggers identical atomic swap
```

---

### 3.6 Slice 6 — Public Zero-PHI Stateless Request Path (CGNAT-Safe)

```mermaid
sequenceDiagram
    autonumber
    participant VIS as Public Browser (app.clinioo.com)
    participant TS as Cloudflare Turnstile
    participant GW as API Gateway
    participant RD as Redis 7
    participant CORE as Clinioo Core

    Note over VIS: Zero session-replay / autocapture scripts. Footer: "Stateless Mode - Zero PHI Stored"
    VIS->>TS: Execute invisible Turnstile widget
    TS-->>VIS: cf-turnstile-response token
    VIS->>GW: POST /api/public/session { turnstileToken }
    GW->>TS: Verify token server-side
    TS-->>GW: { success: true }
    GW->>RD: Store anonymous session ID (TTL 30m; per-session 10 req/s, 180/min; outer IP 600/min; global public cap 20 req/s)
    GW-->>VIS: 200 OK { publicToken (30m signed Bearer JWT held in JS memory — zero SameSite cookie issues) }

    VIS->>GW: POST /api/search { q, uiContext, mode } [Authorization: Bearer publicToken]
    GW->>GW: Log-Strip (zero body/query logging) + Verify public session + Per-Session Rate Limit
    GW->>CORE: Forward with PublicPrincipal (read-only Global + selected demo specialty pack)
    CORE->>CORE: L1 Lucene + L2 Global/Specialty Ranker (zero doctor overlay read/write, zero DB write)
    CORE-->>GW: 200 OK { matchedConcepts }
    GW-->>VIS: 200 OK

    VIS->>VIS: Compose encounter in browser memory -> Assemble FHIR R4 JSON client-side (CI parity-tested)
```

---

### 3.7 Slice 7 — Tenant Onboarding & Zero-Downtime Multi-Key Rotation

```mermaid
sequenceDiagram
    autonumber
    participant ADM as Clinioo Admin (admin.clinioo.com)
    participant GW as API Gateway
    participant KC as Keycloak 26
    participant CORE as Clinioo Core (Tenant Admin)
    participant PG as PostgreSQL 17
    participant RAFI as Pilot EHR Engineer

    ADM->>GW: POST /api/admin/tenants { slug, allowedCorsOrigin, maxActiveDoctors: 500 } [Keycloak JWT]
    GW->>KC: Verify Admin JWT + MFA + role: clinioo_admin
    GW->>CORE: Forward via private_net
    CORE->>CORE: Local Keycloak JWKS Verify + Generate 256-bit API key + HMAC-SHA256(pepper, key)
    CORE->>PG: INSERT tenants + tenant_api_keys (hash + key_prefix only, status: ACTIVE)
    CORE-->>GW: 201 Created { tenantId, plaintextApiKey (shown ONCE), keyPrefix }
    GW-->>ADM: 201 Created (Plaintext never stored or retrievable again)
    ADM->>RAFI: Deliver X-API-Key out-of-band to Pilot EHR Backend

    Note over ADM,RAFI: Zero-Downtime Key Rotation (2 Overlapping ACTIVE Keys)
    ADM->>GW: POST /api/admin/tenants/{tenantId}/keys/rotate
    CORE->>PG: Insert Key #2 (ACTIVE) alongside Key #1 (ACTIVE)
    RAFI->>RAFI: Swap Pilot EHR Backend env var to Key #2
    ADM->>GW: DELETE /api/admin/tenants/{tenantId}/keys/{key1Id} -> Mark Key #1 REVOKED
```

---

### 3.8 Slice 8 — Emergency Instant Key Revocation (`revoked_before_epoch`)

```mermaid
sequenceDiagram
    autonumber
    participant ADM as Clinioo Admin (admin.clinioo.com)
    participant GW as API Gateway (Zero DB Access)
    participant KC as Keycloak 26
    participant CORE as Clinioo Core (Tenant Admin)
    participant PG as PostgreSQL 17
    participant RD as Redis 7 (volatile-lru)
    participant ATK as Attacker (Stolen 15m JWT)

    ADM->>GW: POST /api/admin/tenants/{tenantId}/revoke [Keycloak MFA JWT]
    GW->>KC: Verify role: clinioo_admin
    GW->>CORE: Forward over private_net
    CORE->>PG: Mark compromised key REVOKED + SET tenants.revoked_before = NOW() (epoch T) + INSERT audit_logs
    CORE->>RD: SET revoked:tenant:{tenantId} = T (NO TTL) + PUBLISH revocation:updated
    RD-->>GW: Pub/Sub pushes T into Gateway RAM map immediately
    Note over RD: volatile-lru never evicts TTL-less revoked:* keys

    ATK->>GW: POST /api/search [Stolen JWT minted at T - 180s]
    GW->>GW: Verify RS256 JWKS Signature -> extract tenantId & iat
    GW->>GW: Check Gateway RAM revoked_before -> iat <= T -> REVOKED!
    GW-->>ATK: 401 Unauthorized (Blocked in < 1 second, zero 15m exposure window)
```

---

## 4. Logical Data Model (PostgreSQL 17 + Lucene + Redis)

### 4.1 PostgreSQL 17 Schema (`clinioo` Database · RLS Enforced)

> **Dual-Layer Isolation:** Every tenant-scoped table (`tenant_api_keys`, `doctor_overlays`, `daily_chip_snapshots`, `pilot_telemetry_events`) has **PostgreSQL Row-Level Security (`ENABLE ROW LEVEL SECURITY`)** bound to `SET LOCAL app.current_tenant_id = :jwtTenantId` inside every Spring transaction, in addition to explicit `WHERE tenant_id = :jwtTenantId` predicates. Keycloak uses a separate `keycloak` database on the same Postgres 17 instance with capped connection pools (`clinioo`: max `20`, `keycloak`: max `10`).

```mermaid
erDiagram
    TENANTS ||--o{ TENANT_API_KEYS : owns
    TENANTS ||--o{ TENANT_DOCTORS : tracks
    TENANTS ||--o{ DOCTOR_OVERLAYS : isolates
    TENANTS ||--o{ DAILY_CHIP_SNAPSHOTS : isolates
    TENANTS ||--o{ PILOT_TELEMETRY_EVENTS : emits
    PACK_DEFINITIONS ||--o{ PACK_VERSIONS : versions
    PACK_VERSIONS ||--o{ PACK_SIGN_OFFS : requires
    MAPPER_BATCHES ||--o{ MAPPER_CARDS : contains
    MAPPER_CARDS ||--o{ MAPPER_REVIEWS : receives

    TENANTS {
        uuid tenant_id PK
        varchar slug UK
        text_array allowed_cors_origins
        boolean learn_from_assistant
        int max_active_doctors
        timestamptz revoked_before
        varchar status
        timestamptz created_at
    }

    TENANT_API_KEYS {
        uuid key_id PK
        uuid tenant_id FK
        varchar key_prefix UK
        varchar key_hash_hmac
        varchar status "ACTIVE|REVOKED"
        timestamptz expires_at
        timestamptz revoked_at
    }

    TENANT_DOCTORS {
        uuid tenant_id PK
        varchar doctor_id PK
        timestamptz revoked_before
        timestamptz first_seen_at
    }

    DOCTOR_OVERLAYS {
        uuid tenant_id PK
        varchar doctor_id PK
        varchar ui_context PK
        varchar concept_id PK
        double decayed_weight
        timestamptz last_commit_at
        jsonb slot_weights_json
    }

    DAILY_CHIP_SNAPSHOTS {
        uuid tenant_id PK
        varchar doctor_id PK
        varchar ui_context PK
        date snapshot_date
        jsonb ordered_top6_concept_ids
    }

    AUDIT_LOGS {
        bigserial audit_id PK
        varchar actor_sub
        varchar action
        varchar target_type
        varchar target_id
        jsonb metadata_jsonb
        timestamptz recorded_at
    }

    PACK_DEFINITIONS {
        uuid pack_id PK
        varchar scope "GLOBAL or SPECIALTY"
        varchar specialty_code UK
        uuid active_version_id
    }

    PACK_VERSIONS {
        uuid pack_version_id PK
        uuid pack_id FK
        int version_number
        varchar status "DRAFT|VALIDATED|SIGNED_OFF|ACTIVE|ARCHIVED"
        varchar gps_release_tag
        jsonb pack_payload_jsonb
        jsonb validation_report_jsonb
        timestamptz created_at
    }

    PACK_SIGN_OFFS {
        uuid sign_off_id PK
        uuid pack_version_id FK
        varchar scope "GLOBAL or SPECIALTY"
        varchar reviewer_sub
        varchar reviewer_name
        varchar reviewer_credential
        timestamptz reviewed_at
    }

    MAPPER_BATCHES {
        uuid batch_id PK
        varchar specialty_code
        varchar source_authorization_ref
        varchar status
        timestamptz created_at
    }

    MAPPER_CARDS {
        uuid card_id PK
        uuid batch_id FK
        varchar phrase
        varchar ui_context
        int frequency
        jsonb top3_candidates_jsonb
        varchar status "PENDING|NEEDS_ADJUDICATION|MAPPED|DISMISSED"
        jsonb resolved_mapping_jsonb
        varchar adjudicator_sub
    }

    MAPPER_REVIEWS {
        uuid review_id PK
        uuid card_id FK
        varchar reviewer_sub
        varchar mapping_mode "SYNONYM|CONCEPT_SLOT|COMPOUND|DISMISS"
        jsonb proposed_mapping_jsonb
        timestamptz reviewed_at
    }

    PILOT_TELEMETRY_EVENTS {
        bigserial event_id PK
        uuid tenant_id FK
        varchar doctor_hash "salted per-pilot SHA-256; reported only for groups N >= 5"
        varchar specialty
        varchar author_role "clinician|assistant"
        varchar mode "PLAIN|GUIDED"
        int time_first_to_last_commit_ms
        int coded_item_count
        int free_text_item_count
        smallint selected_rank
        boolean search_abandoned
        timestamptz recorded_at
    }
```

#### Key Indexes, Concurrency Safety (`H4`), Privacy & Offboarding Purge
- `idx_doctor_overlays_lookup`: `(tenant_id, doctor_id, ui_context)` — warm load into Caffeine L2 cache.
- **Race-Free Async Commit Coalescing (`H4`):** Dirty `(tenantId, doctorId, conceptId)` keys are coalesced in memory (flushing latest state every 1–2 s) or computed atomically inside Postgres `ON CONFLICT DO UPDATE`; all DB writes execute via a dedicated `TenantTransactionTemplate` enforcing `autoCommit = false` + `SET LOCAL app.current_tenant_id` so HikariCP connections can never leak tenant context.
- **Single-Row `daily_chip_snapshots` + ShedLock (`H4`):** PK is `(tenant_id, doctor_id, ui_context)` (single upserted row per context carrying `snapshot_date`, preventing unbounded table growth). The 03:00 AM `DailyChipSnapshotJob` uses **ShedLock** so multi-replica Profile 2 runs it exactly once.
- `idx_telemetry_aggregate`: `(tenant_id, recorded_at DESC, specialty)` — uses salted per-pilot `doctor_hash` (never raw `doctor_id`) and reports strictly for groups of `N >= 5` clinicians (`US-12`), with zero patient IDs or clinical text.
- **Tenant Offboarding Purge (`US-6` AC #4):** Single transaction deletes `tenant_api_keys`, `tenant_doctors`, `doctor_overlays`, and `daily_chip_snapshots`, sets `tenants.revoked_before = now()`, writes `audit_logs`, and publishes immediate Redis revocation; non-PHI billing totals remain untouched in `tenant_billing_ledger`.

### 4.2 Ranking Math, 30-Day Half-Life Decay & Exact-Match Precedence (`B4` Fixed)
- **Caffeine L2 Cache (per `Clinioo Core` instance):**
  - Key: `(tenantId, doctorId)` → `DoctorOverlayState` (decayed weights keyed strictly by **SCTID**, never Lucene `idx`, + current-day `dailyTop6Chips` tagged by `snapshot_date`).
  - Capacity: `maximumSize = 20_000` doctors (~25 MB heap), `expireAfterAccess = 6h`. In **Profile 2 (Multi-Node)**, invalidated across replicas via Redis Pub/Sub `overlay:inv:{tenantId}:{doctorId}` on every commit (and cleared on Redis reconnect).
- **Lazy 30-Day Half-Life Decay (`US-2` AC #3):**
  $$w_{\text{eff}} = w_{\text{stored}} \times 0.5^{\frac{\Delta\text{days}}{30.0}}$$
- **Fixed Bounded-Log Usage Boost (`B4`):**
  $$U = 1.0 + 0.5 \times \min\!\left(1.0,\; \frac{\ln(1 + 5.0 \cdot w_{\text{doctor}} + 2.5 \cdot w_{\text{specialty}} + 1.0 \cdot w_{\text{global}})}{\ln(1001)}\right)$$
  - *Verification:* Never saturates after 2 commits (`w=2` → `U=1.173`; `w=5` [60d ago] → `U=1.236`; `w=8` [today] → `U=1.269`; `w=200` → `U=1.500`).
- **Lexicographic Match-Tier Safety Rule (`B4`):**
  - Results sort **first by `MatchTier` group** (`EXACT` > `PREFIX`/`PHONETIC` > `FUZZY`), and **second by `L2Score` (with `U`) strictly within the same tier**.
  - Guarantees exact `"hypotension"` (`EXACT`) **always** beats personalized `"hypertension"` (`PREFIX`/`FUZZY`) regardless of commit history. Enforced by automated CI test (`ExactMatchBeatsPersonalizedPartialTest`).

### 4.3 Decoupled Lucene GPS Index, `< 50 ms` Pack Overlay & Redis 7 Keyspace
- **Base GPS Lucene Index (`MMapDirectory`, ~70 MB, Immutable Across Pack Publishes):** Indexes `193,232` active SNOMED GPS concepts (`NumericDocValuesField("idx")`, `concept_id`, `preferred_term_edge/std`, `synonyms_edge/std`, `shorthand`, `phonetic_edge/folded`, `FeatureField("prior")`) with **no `pack_scope` field**. Built at container boot and rebuilt only on semi-annual SNOMED GPS release upgrades (no GCS artifact pipeline needed in Profile 2).
- **Specialty Pack Overlay (`AtomicReference<SearchRuntime>`, `< 50 ms` Hot-Reload):** Tiny in-memory FST/Lucene RAM overlay (~500–2,000 pack synonyms/shorthand) + per-specialty `float[]` prior array + immutable `GlobalCatalog` / `SpecialtyPackCatalog` maps (all persisted packs/overlays keyed strictly by **SCTID**, never `idx`).
- **Redis 7 Keyspace (`volatile-lru` policy — TTL-less keys never evicted):**
  - `rl:pub:sess:{sessionId}` / `rl:pub:ip:{ip}` / `rl:pub:global` / `rl:b2b:{tenantId}:{doctorId}` — Token bucket counters (`TTL <= 60s`).
  - `revoked:tenant:{tenantId}` & `revoked:doc:{tenantId}:{doctorId}` — Unix epoch seconds (`revoked_before`, **NO TTL** — protected from eviction by `volatile-lru` and mirrored in Gateway RAM).
  - `pub:sess:{sessionId}` — Verified Turnstile anonymous public session (`TTL = 30m`).
  - Pub/Sub channels: `pack:reloaded`, `overlay:inv` (Profile 2), `revocation:updated`. *(API keys are NEVER cached in Redis; verified via constant-time `HMAC-SHA256` inside Core `auth` module.)*

### 4.4 Complete 10-Layer Storage, Cache, Map & Array Lifecycle Matrix

| # | Layer / Store | Location · Speed · Size | Hit on Search? | Exact Data Stored | PUSH (Write) & UPDATE | POP / Evict / TTL & Crash Behavior |
| :-: | :--- | :--- | :-: | :--- | :--- | :--- |
| **01** | **Browser Memory (Embed SDK State)** | Browser RAM · `0 ms` · `~2 MB` | **YES** | Active 5-section items + Vitals, `offlineUnmapped` flags, 15m JWT (JS RAM only — never `localStorage`), memoized `q=""` chips | **Push:** `initialEncounter` hydration, doctor clicks, `onTokenRefresh()`. **Update:** Live on every edit; silent JWT swap at `t = 14m`. | **Pop:** `unmount()`, tab close, or section `Clear`. **Crash:** Host EHR recovers saved state via `onEncounterChange()`. |
| **02** | **Browser Guided Slot Catalog Cache** | Browser RAM · `0 ms` · `~150 KB` | No | Active specialty's `GuidedTemplate` map (Tier 1/2 slots, mutual-exclusion rules, lexical promo rules) keyed by `catalogVersion` | **Push:** Once at mount (`GET /api/guided/catalog`). **Update:** Silent refresh only when search returns newer `catalogVersion`. | **Pop:** Tab close / `unmount()`. **Crash:** Re-fetched automatically on next mount (`~50 ms`). |
| **03** | **Browser `localStorage` (Public ONLY)** | Browser Disk · `< 1 ms` · `< 5 KB` | No | Editable sample clinic/patient print header in Public Mode only (**strictly unused** in B2B Embed Mode) | **Push / Update:** Public visitor edits header inline. Never sent to server. | **Pop:** User clears site data / Reset. **Crash:** Survives local refresh; zero PHI server exposure. |
| **04** | **Gateway RAM (`JWKS` + `revoked_before` Mirror + Fallback)** | Gateway JVM Heap · `< 0.1 ms` · `~10 MB` | **YES** | Cached public JWKS (Core + Keycloak), in-memory `revoked_before_epoch` map, emergency local rate buckets (**zero** private keys, **zero** DB creds) | **Push:** Loaded at boot from Core management port `8081` `/internal/revocations` (B2B fails closed until loaded). **Update:** Pub/Sub live push (or 5s poll if Redis drops); JWKS refresh 15m. | **Pop:** Container stop; fallback buckets expire every 60s. **Crash:** Reloads cleanly in `< 1 s`. |
| **05** | **Redis 7 (`volatile-lru` Edge State & Pub/Sub)** | Private RAM · `~0.5 ms` · `~150 MB` | **YES** | `rl:*` token buckets (TTL 60s), `pub:sess:*` (TTL 30m), `revoked:tenant:*` / `revoked:doc:*` (**NO TTL**, never evicted), Pub/Sub (`pack:reloaded`, `overlay:inv`, `revocation:updated`) | **Push / Update:** Rate-limit decrement per req, Turnstile bootstrap, Admin revoke, `/api/commit` invalidation (Profile 2), Pack publish. | **Pop:** `volatile-lru` evicts only TTL keys (`maxmemory 128mb`); `revoked:*` re-hydrated from Postgres on restart. **Crash:** Gateway uses 5s-polled RAM revocations + local B2B buckets; Public fails closed. |
| **06** | **Base GPS Lucene 10.6 `MMapDirectory`** | Linux OS Page Cache (outside GC) · `~2.0 ms` · `~70 MB` | **YES** | 193,232 immutable SNOMED GPS docs (`NumericDocValuesField("idx")`, `concept_id`, `preferred_term_*`, `synonyms_*`, `shorthand`, `phonetic_*`, `FeatureField("prior")`; **no `pack_scope`**) | **Push:** Built at container boot (or semi-annual SNOMED GPS upgrade) + 10 warmup queries. **Update:** **NEVER rebuilt on Specialty Pack publish; NEVER touched by `/api/commit`!** | **Pop:** Replaced only on GPS release upgrade (5s drain grace). **Crash:** Rebuilt from baked-in GPS TSV at boot. |
| **07** | **Core Pack Overlay, Arrays, Maps & Auth Signer** | Core JVM Heap · `0.01 ms` · `~60 MB` | **YES** | Inside `AtomicReference<SearchRuntime>`: `ConceptRecord[193232]`, `< 50 ms` Specialty Pack FST/RAM synonym overlay, `float[]` priors, `slotTemplates`, `compoundMacros`, `nextHops` + non-root `0400` RS256 PEM & telemetry salt secrets | **Push / Update:** Pack Overlay rebuilt in **`< 50 ms`** on Pack Publish and swapped atomically via `activeRuntime.set(newRuntime)` in `1 ns`. | **Pop:** Old overlay garbage-collected once in-flight reads finish. **Crash:** Rebuilt at boot from Postgres. |
| **08** | **Caffeine L2 Overlay Cache (+ Coalesced Commit Buffer)** | Core JVM Heap · `0.01 ms` · `~25 MB` | **YES** | `(tenantId, doctorId)` → `DoctorOverlayState` (30d decayed weights keyed by **SCTID**, `slotWeights`, today's frozen `dailyTop6Chips`) + 1–2 s coalesced async Postgres flush buffer | **Push:** Cold miss from Postgres (`~2 ms`) or instant RAM write on `/api/commit` (`0.1 ms`). **Update:** Flushed on `SIGTERM` during deploy; Profile 2 replicas evicted via Redis `overlay:inv` (+ full clear on reconnect). | **Pop:** W-TinyLFU at `maximumSize=20_000`, `expireAfterAccess=6h`, instant evict on purge. **Crash:** Reloads lazily from Postgres. |
| **09** | **PostgreSQL 17 (4-Role RLS + `keycloak` DB)** | Private SSD Vault · `2–8 ms` · `~400 MB RAM` | **NEVER** | Master Source of Truth: `clinioo` tables (`FORCE ROW LEVEL SECURITY` on `tenant_id`; `clinioo_auth_lookup` for `HMAC-SHA256` lookup; narrow-grant `clinioo_batch` for 03:00 AM job; salted `doctor_hash` in telemetry) + isolated `keycloak` DB | **Push / Update:** Onboarding, Mapper, Pack publish, coalesced `/api/commit` UPSERT (`TenantTransactionTemplate` `autoCommit=false` + `SET LOCAL`), 03:00 AM ShedLock chip freeze, telemetry, `revoked_before = NOW()`. | **Pop:** Hard `DELETE` in 1 transaction on Tenant Purge (`tenant_api_keys`, `tenant_doctors`, `doctor_overlays`, `daily_chip_snapshots`; billing untouched). **Crash:** ACID WAL + GCS PITR + monthly restore drill. |
| **10** | **Google Cloud Storage (GCS Backups via `egress_net`)** | Off-VM Cloud · Nightly / 5-min WAL · `< $0.10/mo` | **NEVER** | Encrypted `pgBackRest` / `pg_dump` backups + 5-min WAL archives (PITR). Alert fires if backup age `> 26 h`. | **Push:** `pgBackRest` sidecar on `egress_net` uploads nightly + 5-min WAL stream. **Update:** Append-only immutable objects. | **Pop:** GCS lifecycle auto-deletes backups older than 30 days. **Crash:** Multi-zone GCP durability (`11 nines`). |

---

## 5. Embed SDK Architecture & Host Contract (`@clinioo/workbench-sdk`)

### 5.1 Packaging, Supply-Chain Security (`M4`) & Bundle Budget
- **Monorepo Extract:** Pure clinical workbench UI (`ClinicalWorkbench`, `clinicalSentence`, `SettledCodesTray`, client-side FHIR R4 generator, Code-128 SVG barcode) extracted into `packages/workbench-core`.
- **Vite Library Build (`packages/embed-sdk`):**
  - **Primary Distribution (Recommended for Host EHRs):** Exact immutable SemVer package on npm (`@clinioo/workbench-sdk@1.0.0`) bundled by the host EHR.
  - **Optional CDN Distribution:** Immutable versioned URL only (`/sdk/1.0.0/clinioo-workbench.esm.js` — **never** floating `/sdk/v1/`), paired with mandatory **Subresource Integrity (`integrity="sha384-..."`)** hash.
  - **Bundle Budget (`M1`):** **`<= 130 KB` gzipped** with real React 19 (single runtime parity across Next.js and SDK), OR **`<= 90 KB` gzipped** via `preact/compat` alias with the full component test suite executed against **both** React 19 and Preact in CI.
- **CORS, CSP, Circuit Breaker & Angular Integration:**
  - **CORS:** Strict per-tenant origin allowlist stored in `tenants.allowed_cors_origins` and synced dynamically to Gateway on tenant update (never `*` on authenticated routes).
  - **Circuit Breaker (`M4`):** Only network errors, HTTP `5xx`, and `> 1500 ms` timeouts increment the 2-failure counter; `AbortError` (from fast typing) and `4xx` **never** trip the breaker.
  - **FHIR R4 Chief Complaint Pin (`L1`):** Coded `C/C List` `Observation` uses `category = exam`, **`code = LOINC 8661-1`** (*Chief complaint — Reported*), `valueCodeableConcept = <symptom SCTID>`, and `Observation.component` for site, laterality (`272741003`), radiation/character, duration, onset, and severity. Free-text `C/C List` `Observation` uses **`code = LOINC 10154-3`** (*Chief complaint Narrative — Reported*) with **`valueString`**.
  - **Host CSP Requirement:** Documented `connect-src https://api.clinioo.com;` (and `style-src 'unsafe-inline'` only if host CSP blocks adopted stylesheets; SDK prefers `CSSStyleSheet` / `adoptedStyleSheets` inside Shadow DOM).
  - **Angular Host Note:** Document `ngZone.runOutsideAngular(() => CliniooWorkbench.mount(...))` so SDK keystroke timers and fetch promises do not trigger unnecessary Angular change-detection cycles.

### 5.2 Shadow DOM Isolation, Locked Patient Fields & Print/Copy Mechanics
- Attaches open `ShadowRoot` starting with `:host { all: initial; display: block; color-scheme: light dark; }`. Defaults to Apple HIG system fonts and documents an optional 5-line host `@font-face` snippet if `Inter` is desired.
- **Embed Mode Invariants (`US-4`, `US-7`):** Zero showcase/marketing chrome, **Clini mascot strictly excluded**, patient fields (`name`, `ageSex`, `mrn`) **locked/read-only by default**.
- **Host-Owned Print (`getPrintModel()`):** Returns `{ sections: [{ heading, numberedSentences[] }], vitalsSummary }` with **zero SNOMED codes** for the host EHR's own Rx prescription sheet.
- **Standalone A4 Print (`printStandaloneA4()`):** Injects theme-invariant `#FFFFFF` paper / `#000000` ink + client-side SVG Code-128 MRN barcode into a **hidden `<iframe>`** and calls `iframe.contentWindow.print()`.
- **Copy-to-EHR:** Native `navigator.clipboard.writeText()` inside Shadow DOM with selectable `Ctrl/Cmd+C` fallback modal if clipboard permissions are blocked.

```ts
export interface CliniooEncounterPayload {
  schemaVersion: 1; // Mandatory for forward-compatible initialEncounter hydration (M3)
  sections: Record<string, CommittedEncounterItem[]>;
  vitals?: VitalsPayload;
}

export interface CliniooMountConfig {
  token: string;
  onTokenRefresh: () => Promise<string>;
  apiBaseUrl: string; // Points strictly to Clinioo API Gateway
  theme?: 'light' | 'dark';
  mode?: 'PLAIN' | 'GUIDED';
  sections?: Array<'CHIEF_COMPLAINT' | 'MEDICAL_HISTORY' | 'ON_EXAMINATION' | 'INVESTIGATION' | 'DIAGNOSIS'>;
  patient: { name: string; ageSex: string; mrn?: string }; // Read-only in embed mode
  initialEncounter?: CliniooEncounterPayload;
  onEncounterChange?: (encounter: CliniooEncounterPayload) => void;
  onItemCommit?: (item: CommittedEncounterItem) => void;
}
```

---

## 6. Deployment, Network Allow-List, Observability & Failure-Mode Matrix

### 6.1 Dual Deployment Profiles (Same Containers · Zero Code Changes)

#### Profile 1 — Active Portfolio & Pilot #1 (8 GB RAM VM — Zero OOM With Gateway + Keycloak Intact)
- **Edge & Frontend (\$0/mo):** Cloudflare Free (DNS, TLS 1.3, WAF, Turnstile, **Cloudflare Tunnel `cloudflared`** — zero open inbound ports) + **Cloudflare Pages Free** (`app.clinioo.com` Showcase + `admin.clinioo.com` Admin/Mapper built with Next.js `output: 'export'`).
- **Compute (8 GB RAM VM — `~3.4 GB` steady-state RSS / `~4.6 GB` blue-green deploy peak = zero OOM):**
  - **Default (GCP Credit):** 1× GCP **`e2-standard-2`** (2 vCPU, **8 GB RAM**, 30 GB disk, `asia-southeast1`) on **1-year CUD** (~$\$38$/mo VM + ~$\$4\text{–}\$6$/mo disk & egress ≈ **~\$42–\$44/mo**, ~\$2–\$4/mo above \$40 GCP credit; note 12-month commitment).
  - **Alternative (No Commitment):** **Hetzner Singapore `CPX31`** (4 **shared** AMD EPYC vCPUs, **8 GB RAM**, 0.5 TB traffic, **~\$32/mo**).
  - **Portfolio Demo Only (Never Live Clinic Pilot):** **Oracle Always-Free ARM** (`ap-singapore-1`, 4 OCPU, 24 GB RAM, \$0/mo — unsuitable for live clinicians due to idle VM reclamation & ARM capacity limits).
  - **Container Footprint (Real RSS):** OS + Docker + `cloudflared` (~400 MB) + `Spring Cloud Gateway` (~450 MB RSS, zero secrets/DB) + **1× `Clinioo Core`** (~1.2 GB RSS; blue-green swap peak `+1.2 GB`, flushes commit buffer on `SIGTERM`) + `Keycloak 26` (~750 MB RSS) + `PostgreSQL 17` + `Redis 7` (`volatile-lru`) (~550 MB RSS).
- **Backups & Alerting (< \$0.10/mo via `egress_net`):** `pgBackRest` sidecar uploads encrypted nightly snapshots + 5-min WAL to **GCS (`asia-southeast1`)**; automated alert fires if backup age `> 26 h`, paired with a **monthly restore drill**.

#### Profile 2 — Multi-Node Production Scale-Out (Post-Pilot Tenant #2+)
- Promote identical containers to: `Cloudflare (IP-locked + Authenticated Origin Pulls) → GCP L4 NLB → 2× Gateway VMs (custom consistent-hash filter enabled) → 2+ Core VMs` + **Cloud SQL PostgreSQL 17 (Multi-AZ HA + PITR)** + **Memorystore Redis**. *(Base GPS Lucene builds at boot from baked-in TSV; `< 50 ms` pack overlays sync via Redis Pub/Sub — no GCS Lucene artifact pipeline needed.)*

### 6.2 Explicit Network Allow-List (`edge_net` · `private_net` · `egress_net`)

| Source | Allowed Destination(s) | Protocol / Port | Purpose |
| :--- | :--- | :--- | :--- |
| **Cloudflare Edge** | `cloudflared` (outbound tunnel) → `Spring Cloud Gateway` | Outbound QUIC/TLS `443` | **Zero** open inbound VM ports (`N4` origin lock) |
| **Gateway (`auth.clinioo.com`)** | `Keycloak 26` (`/realms/clinioo/protocol/openid-connect/*` & `/.well-known/*` ONLY) | Private TCP (`8443`) | Admin OIDC browser login; **`/admin/*` and `/realms/master/*` explicitly DENIED** |
| **Spring Cloud Gateway** | `Clinioo Core` (`8080` API; `8081` internal `/internal/revocations` & JWKS only), `Redis 7`, Cloudflare Turnstile (via `egress_net`) | Private TCP (`8080`, `8081`, `6379`) + Egress `443` | Routing, rate limit, revocation, Turnstile verify (**zero DB access, zero private keys**) |
| **Clinioo Core (`private_net`)** | `PostgreSQL 17` (4-role RLS), `Redis 7`, `Keycloak 26` (JWKS only) | Private TCP (`5432`, `6379`, `8443`) | `HMAC-SHA256` auth minting, RLS persistence, Pub/Sub, JWKS fetch |
| **`pgBackRest` & Alerter (`egress_net`)** | GCS API, Telegram/SMTP Alert API (outbound allow-list only) | Outbound HTTPS `443` | Encrypted backups + `> 26 h` backup-age & uptime alerts |
| **Keycloak 26 (`private_net`)** | `PostgreSQL 17` (`keycloak` DB only) | Private TCP (`5432`) | Admin/Reviewer/Adjudicator IdP persistence |
| **External Internet** | **ALL VM Ports (`0` public ports open)** | **DENY ALL** | Enforced by Cloudflare Tunnel + Docker `internal: true` + GCP VPC Firewall |

### 6.3 SLO, Operational Governance, Load-Test & CI Gates
- **Pilot Clinic-Hours SLO:** **`99.5%`** (~2 hrs/mo error budget) for Profile 1 single-VM during Bangladesh OPD hours (`08:00–22:00 Asia/Dhaka`); **`99.9%`** for Profile 2 Multi-AZ. Primary on-call: Clinioo founder (automated uptime + backup-age `> 26 h` alerts + monthly PITR restore drill).
- **Cross-Border Residency Gate:** Pre-pilot DPA explicitly covers `asia-southeast1` (Singapore) processing for pseudonymous overlays and in-transit (zero-storage) FHIR R4 conversion.
- **`200 req/s` Load-Test Budget (k6):** Gateway (`<= 2.0 ms`) + Core (`<= 5.0 ms`) = **`< 10.0 ms` Server P95** under `200 req/s` sustained + simultaneous `< 50 ms` pack overlay hot-reload. Publish **both** Dhaka → Singapore latency figures: **post-debounce request-to-render P95 `< 150 ms`** and **wall-clock keystroke-to-render P95 `~230–250 ms`** (including `80–100 ms` debounce + `0 ms` local `Frequent` chip filter).
- **Zero-PHI Logging & Privacy-Safe Telemetry:** Reverse proxy, Gateway, and Core disable request/response body logging and strip `q` from all logs/stack traces. `pilot_telemetry_events` uses a `doctor_hash` salted with a **`0400` Docker secret** and reports ONLY groups of `N >= 5` doctors.
- **Mandatory CI Quality Gates:**
  1. `SpringModulithArchitectureTest` (hexagonal module boundaries).
  2. `SeedGpsIntegrityTest` (100% active SCTIDs against 193,232 GPS baseline).
  3. `ExactMatchBeatsPersonalizedPartialTest` (`B4` lexical safety + 30-day decay curve).
  4. `BolaAndRlsIsolationTest` (cross-tenant & forged-claim isolation across all 3 Postgres roles + `FORCE ROW LEVEL SECURITY`).
  5. **HL7 FHIR R4 `validator_cli` + Canonical Parity Gate:** Both backend `POST /api/fhir/r4/bundle` and Public Mode client-side generator pass golden encounters with **`0 errors`** AND pass a **canonicalized JSON diff test** (normalizing key order and ignoring generated UUIDs/timestamps).

### 6.4 Failure-Mode & Mitigation Matrix

| Severity | Failure Scenario | Blast Radius | Detection | Automated Mitigation |
| :---: | :--- | :--- | :--- | :--- |
| **Critical** | **Clinic Wi-Fi drop or Clinioo outage mid-visit** | Active OPD clinicians | SDK detects 2× failures / `> 1500 ms` timeouts | SDK trips **15 s circuit breaker**, enters 0 ms free-text mode, preserves Copy-to-EHR & `getPrintModel()`, offers `"Map offline items?"` on reconnect. |
| **Critical** | **Compromised Pilot EHR API key or revoked doctor** | Single tenant / doctor | Admin revokes in Console / DB | Updates `revoked_before_epoch` in Postgres + Redis (`volatile-lru`, no TTL) + Gateway RAM via Pub/Sub → Gateway rejects active JWTs (`iat < revoked_before`) immediately with `401`. |
| **High** | **Keycloak 26 downtime / restart** | Admin & Mapper Console only (`admin.clinioo.com`) | Gateway health probe | **Zero impact on clinicians:** Core `/api/auth/token`, search, commit, and FHIR export continue uninterrupted; Admin routes fail closed (`503`). |
| **High** | **Bad Specialty or Global Pack published** | Specialty or all specialties | Admin/clinician spots regression | 1-click **Rollback** reverts `active_pack_version` → Redis Pub/Sub triggers atomic `AtomicReference<SearchRuntime>` swap with zero dropped requests. |
| **High** | **Redis unavailable or brief reconnect** | Edge rate-limit, revocation & Pub/Sub | Gateway / Core Redis health probe | Gateway serves `revoked_before` from RAM (5s poll to Core `/internal/revocations` — no Postgres flood!) + local B2B rate buckets; Public Mode fails closed. On reconnect (Profile 2), Core clears Caffeine L2 to prevent stale overlays. |
| **Medium** | **PostgreSQL brief restart / write stall** | Overlay persistence & Admin writes | HikariCP timeout metric | `POST /api/search` stays **100% unaffected** (local `MMapDirectory` + Caffeine L2); `/api/commit` buffers learning writes in a bounded in-memory retry queue *(acceptable to drop learning signals on hard crash; clinical records live in host EHR)*. |
| **Medium** | **Public showcase burst competing for 2 vCPUs** | Public Stateless Mode | Gateway `429` / `503` + Core latency metric | Per-Turnstile-session limits (`10 req/s` burst, `180/min`) + loose CGNAT IP guard (`600/min`) + **global `20 req/s` public cap** shedding public traffic first to protect B2B clinicians. |
