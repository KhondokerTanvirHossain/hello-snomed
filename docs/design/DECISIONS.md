# Clinioo UI/UX Prototype — Locked Visual Decisions Log

> Durable record of visually approved directions for `docs/design/clinioo-prototype.html` (and subsequent `frontend/` production build).

## Decision 1 — Graph Explorer Visual Style (`Experience` Mode) — **LOCKED**
- **Direction:** Full-Universe **Clean Matte-Bubble SNOMED CT Ontology Space** with Search-to-Dive Isolation.
- **Visual Spec:**
  - Deep slate/obsidian canvas (`#070A0D` Dark) with refined multi-domain jewel-toned **matte solid bubbles** (no radial neon glow, no floating light particles, no monochromatic green overload):
    - Ontology Root: Champagne Gold (`#E8D5A8`)
    - Chief Complaints: Dusty Rose (`#DF8CA2`)
    - Disorders & Diagnoses: Soft Violet (`#A28CE0`)
    - Investigations: Ice Blue (`#72B8D6`)
    - Attributes / Slots: Soft Mint (`#8CCFB8`)
    - Body Sites: Warm Amber (`#E5B673`)
  - Hair-thin clean connectors; subtle `1.2px` outer ring only on root, hovered, or focused concepts.
- **Interaction Spec:**
  - All domains + ~200+ concepts live on screen at rest (Overview).
  - Searching or clicking a concept smoothly dims non-matching nodes to quiet matte grey (`opacity ~0.14`, desaturated) and **spreads matched nodes generously apart** while flying the camera into that cluster so every label, verified SCTID, attribute, and Next-Hop `[Dx]`/`[Inv]` is 100% legible with zero overlap.
  - Floating bottom Command & Search Dock + quiet bottom-left Domain Legend + floating Clinical Insight card / slide-over with *"Send to Workbench →"*.
- **Notes:** Additional polish and live 193,232-concept backend neighborhood streaming (`GET /api/graph/neighborhood`) will follow after prototype approval.

## Decision 2 — Overview (Landing) Page (`Persuade` Mode) — **LOCKED**
- **Preserved Reference File:** `docs/design/landing-example.html`
- **Direction:** 4-Act Scroll-Choreographed **Single-Draw-Call GPU GLSL Three.js Optical Fiber** Landing (inspired by Qclay Pegasus, adapted to Clinioo's Botanical Emerald + Pearl palette).
- **Visual & Motion Spec:**
  - 320 3D strands × 96 segments (`61,440` vertices) rendered in one GPU `ShaderMaterial` draw call (`THREE.AdditiveBlending` in Dark Mode, crisp botanical green in Light Mode) with travelling Gaussian optical light pulses and subtle pointer 3D parallax.
  - **Act 1 (`Fan`):** Blazing white-hot left optical convergence fanning behind crisp editorial typography (`The Doctor-Native SNOMED CT Server.`) + pure white pill CTA (`Launch Live Workbench →`) + glass secondary pill (`Explore SNOMED Graph`).
  - **Act 2 (`Prism`):** Strands sweep into a vertical fluted glass refraction seam (`50vw`) framing **Raw Snowstorm vs. Clinioo**.
  - **Act 3 (`Beam`):** Razor-sharp diagonal laser beam convergence framing the interactive live clinical preview (`Low back pain`, `Mechanical LBP`, `loose motion`, `Nasal obstruction + pin`).
  - **Act 4 (`Twist`):** True 3D rotating hyperbolic ruled-surface twist lattice framing **Free Stateless (Zero-PHI)** vs. **Enterprise (HIPAA-Ready)**.
  - Kinetic scramble-decode headline reveals on chapter entry.

## Architecture Principle — 4 Separate Worlds — **LOCKED**
- Each top-nav route (`Overview`, `Workbench`, `Graph Explorer`, `Developers`) renders its own dedicated visual world with zero bleed between them, sharing only the sticky translucent Apple-glass navigation bar, Light/Dark toggle, and quiet `Stateless Demo · Zero PHI Stored` badge.

## Decision 3 — Workbench Studio View Split (`Operate ↔ Experience`) — **LOCKED (`3C`)**
- **Preserved Reference File:** `docs/design/choice-3-studio.html`
- **Direction:** **Stacked Full-Width 12-Column Workbench + Bottom Panoramic Studio Deck (`3C`)**.
  - Top: Full-width 12-column Clinician Workbench (`5/12` uninterrupted search + `7/12` clinical sentences) with zero horizontal cramping on 13–14" laptops.
  - Bottom (visible in `Studio View`): Wide panoramic deck pairing the live **matte-bubble SNOMED Universe** on the left with synchronized **`FHIR R4 & Cross-Map | Table | Ranking & 3-Layer Cache`** on the right.
  - In `Clinician View`: The panoramic deck is completely hidden; engineering telemetry stays strictly inside the collapsed bottom PoC Inspector drawer.
