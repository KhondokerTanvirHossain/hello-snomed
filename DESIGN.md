# Clinioo Design System

> **Single Source of Truth** for Clinioo's brand identity, visual language, interaction physics, color tokens, typography, logo, mascot ("Clini"), and clinical UI components. Grounded in [PRODUCT.md](PRODUCT.md), **Apple's Human Interface Guidelines (HIG)**, and **Impeccable `Operate` Mode**.

---

## 1. Design Philosophy & Apple HIG Translation

Clinioo is a high-contrast clinical instrument built for practicing OPD doctors (including 45–65-year-old non-tech-savvy clinicians) seeing 60–100 patients/day on standard clinic monitors.

### 1.1 Core Pillars
- **High-Contrast Clarity:** Stark `#000000` ink on pure `#FFFFFF` surfaces in Light Mode (`21:1` contrast) and pure `#FFFFFF` ink on `#15181E` surfaces in Dark Mode (`17.9:1`), paired with crisp, visible `1px` borders (`#D0D5DD` / `#2C333F`). Zero washed-out gray haze.
- **Clinical Deference:** The patient's clinical record—numbered chief complaints, medical history, examination findings, investigations, and diagnoses—owns the screen. Zero SNOMED CT codes, server milliseconds, or engineering telemetry ever appear outside the collapsed PoC Inspector drawer.
- **Vibrant Brand Authority, Restrained Workspace:** Clinioo's signature **Apple Botanical Emerald → Sunlit Lime** gradient (`#007A3D → #16A34A → #A3E635`) gives the brand unmistakable vitality in the Logo, Mascot ("Clini"), and brand surfaces, while the active clinical workspace uses solid, high-contrast **Botanical Emerald (`#007A3D` light / `#22C55E` dark)** strictly for primary actions, active tabs, focus rings, and selected states.
- **Depth & Materials:** Solid, opaque cards for clinical content; translucent glass (`backdrop-filter: blur(20px) saturate(180%)`) strictly on floating functional layers (anchored micro-popovers, sticky Print Preview bar). Never apply blur inside clinical text containers.

### 1.2 Apple's Eight Design Principles Applied to Clinioo
1. **Purpose:** Every pixel serves a 3-minute OPD visit. Engineering telemetry lives exclusively in the collapsed PoC Inspector drawer.
2. **Agency & Forgiveness:** The left search pane is 100% uninterrupted and never hijacked by guided slots. Right-pane elaboration (`Elaborate` / `Specify`) is optional, single-open, and auto-collapses on defocus. Free-text escape hatch commits in 0 ms.
3. **Responsibility:** Never auto-promote symptoms to diagnoses inside `C/C List` (only 100% logically equivalent lexical pre-coordinations promote). Fuzzy typo matches carry an explicit amber *"Did you mean?"* badge and never silently auto-commit at rank `#1`.
4. **Familiarity:** Match real OPD mental models—5 eRx tabs, top-to-bottom / leading-to-trailing flow, Apple-style sliding segmented controls, numbered clinical sentences, and crisp white A4 printouts.
5. **Flexibility:** Full Light (White) and Dark Mode parity, `PLAIN` and `GUIDED` modes, keyboard-first navigation, and full `@media (prefers-reduced-motion)`, `(prefers-reduced-transparency)`, and `(prefers-contrast: more)` support.
6. **Simplicity (Not Minimalism):** Show the common path first (search + Frequent/Suggested chips + Tier 1 slots) and tuck secondary SNOMED attributes behind `+ More` progressive disclosure.
7. **Craft:** Concentric border radii (`R_outer = R_inner + padding`), `tabular-nums` on every numeral, instant `:active` pointer-down tactility (`scale(0.98)`), and palette-themed browser surfaces (`::selection`, `caret-color`, `:focus-visible`, scrollbars).
8. **Delight:** Earned through speed, contrast, and composure—instant sub-10ms search, zero-layout-shift inline token editing, and a clean A4 printout.

---

## 2. Brand Identity: Logo & Mascot ("Clini")

### 2.1 Logo — Interlocking Clinical Cross Loop (Official Mark)
- **Official Asset:** [docs/design/assets/clinioo-logo-mark.png](docs/design/assets/clinioo-logo-mark.png) (designed by Faria Azad; master `.svg` to replace raster once final vector export is ready).
- **Mark:** A continuous, interlocking emerald clinical cross loop — uniting **medical cross + connected clinical graph (SNOMED) + continuous care** in a single ownable silhouette.
- **Wordmark:** `Clinioo` in `SF Pro Display / Inter`, `700` Bold, `-0.025em` tracking, `#000000` (Light) / `#FFFFFF` (Dark).
- **Lockups & Clearspace:**
  - **Primary Light Lockup:** `28px` mark + `10px` gap + `20px` `#000000` wordmark (OPD header).
  - **Dark Mode Lockup:** High-luminance emerald variant (or placed on a crisp white/luminous squircle tile) beside `#FFFFFF` wordmark so contrast stays sharp on `#000000` / `#15181E` surfaces.
  - **App Squircle Icon:** Centered inside a crisp `#FFFFFF` Apple squircle (`rx = 22%`) with generous `16%` inner padding for favicons, dock icons, and EHR embed badges.
  - **Monochrome Print Mark:** Pure `#000000` flat mark for laser-safe paper stationery.
  - **Clearspace:** Minimum `0.5×` mark height on all sides.
- **Pending Master SVG Polish Notes:** Smooth the gradient transition at the bottom-right crossing and optionally align the bottom loop to 4-way rotational symmetry before final `.svg` export.
- **Don'ts:** Never stretch or distort the loop proportions, never place the raw dark-forest mark directly on pure black without a luminous Dark Mode lift or white squircle, never add neon outer glow.

### 2.2 Mascot — "Clini" (Minimal Geometric Owl)
- **Form:** A clean Apple-style geometric vector owl built strictly from precise circles, arcs, and rounded capsules—botanical emerald body silhouette, sunlit-lime brow accent, crisp circular spectacle lenses, and calm, alert eyes symbolizing clinical wisdom and fast recall.
- **Strict Placement Rules:**
  - **Allowed:** Onboarding screens, empty-state illustrations (e.g., empty tab guidance), help/documentation, and brand/design-system pages.
  - **Forbidden:** Never place Clini inside the active 3-minute OPD header, search bar, clinical sentence rows, or A4 Print Sheet. The active consultation workspace stays 100% distraction-free.

---

## 3. Color System (High-Contrast Apple Botanical Emerald + Sunlit Lime)

**Zero Teal.** Every neutral surface and ink step is calibrated for high-contrast legibility by 45–65-year-old clinicians on standard clinic monitors.

### 3.1 Surface & Border Layers (High-Contrast Apple Crisp)

| Token | Light Mode | Dark Mode | Role |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#EBEEF2` | `#000000` | Page ground (crisp separation behind elevated workspace cards) |
| `--bg-surface` | `#FFFFFF` | `#15181E` | Primary clinical workspace card and content containers |
| `--bg-grouped` | `#F2F4F7` | `#1E232C` | Segmented track, chip fills, accordion panel, collapsed inspector |
| `--bg-hover` | `#E4E7EC` | `#282F3B` | Hover fill for interactive rows, chips, and secondary buttons |
| `--bg-elevated` | `rgba(255, 255, 255, 0.90)` | `rgba(28, 33, 42, 0.88)` | Floating translucent functional layer (`backdrop-filter: blur(20px) saturate(180%)`) |
| `--bg-scrim` | `rgba(0, 0, 0, 0.48)` | `rgba(0, 0, 0, 0.72)` | Modal backdrop scrim (A4 Print Preview only) |
| `--border-hairline` | `#D0D5DD` | `#2C333F` | Crisp visible `1px` borders on cards, tabs, rows, and chips |
| `--border-strong` | `#98A2B3` | `#475467` | Input borders, hover borders, high-emphasis control edges |
| `--border-glass-top` | `rgba(255, 255, 255, 0.85)` | `rgba(255, 255, 255, 0.14)` | Subtle top specular edge on translucent popovers |

### 3.2 Text & Icon Ink Hierarchy (WCAG AAA / AA+)

| Token | Light Mode | Contrast on Surface | Dark Mode | Contrast on Surface | Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `--ink-primary` | `#000000` | `21.0:1` (AAA) | `#FFFFFF` | `17.9:1` (AAA) | Clinical sentences, headings, patient name, active inputs |
| `--ink-secondary` | `#344054` | `10.3:1` (AAA) | `#D0D5DD` | `12.2:1` (AAA) | Patient demographics, inactive tabs, slot labels, helper text |
| `--ink-tertiary` | `#475467` | `7.3:1` (AAA) / `6.5:1` on grouped | `#98A2B3` | `6.8:1` (AA+) | Placeholders, row numbers, patient IDs, captions |

### 3.3 Primary Clinical Accent & Brand Gradient

| Token | Light Mode | Dark Mode | Role |
| :--- | :--- | :--- | :--- |
| `--accent` | `#007038` | `#22C55E` | Primary CTA (`Print & Preview`), active tab indicator, selected slot chip, focus ring |
| `--accent-hover` | `#005C2E` | `#4ADE80` | Hover state for primary buttons |
| `--accent-ink` | `#FFFFFF` (`6.0:1`) | `#052E16` (`8.7:1`) | Text/icon inside `--accent` fill |
| `--accent-tint` | `rgba(0, 112, 56, 0.10)` | `rgba(34, 197, 94, 0.16)` | Selected chip highlight, active token hover, cross-section Suggested pills |
| `--accent-ring` | `rgba(0, 112, 56, 0.28)` | `rgba(34, 197, 94, 0.34)` | `3px` focus halo on inputs and controls |
| `--brand-lime` | `#84CC16` | `#BEF264` | Sunlit Lime spark (Logo node, Mascot accent, brand gradient endpoint ONLY) |
| `--brand-gradient` | `linear-gradient(135deg, #007038 0%, #16A34A 52%, #A3E635 100%)` | `linear-gradient(135deg, #16A34A 0%, #22C55E 50%, #BEF264 100%)` | Reserved for Logo squircle, Mascot accents, and brand hero moments—never inside clinical rows |

### 3.4 Strictly Reserved Clinical Semantics

| Semantic Role | Token | Light Mode | Dark Mode | Permitted Usage ONLY |
| :--- | :--- | :--- | :--- | :--- |
| **Severe / Error** | `--sem-danger` / `--sem-danger-tint` | `#B42318` / `rgba(180, 35, 24, 0.10)` | `#F97066` / `rgba(249, 112, 102, 0.16)` | Severe clinical alerts, destructive `Clear` / remove hover, errors |
| **Warning / Fuzzy** | `--sem-warning` / `--sem-warning-tint` | `#B54708` / `rgba(181, 71, 8, 0.11)` | `#FDB022` / `rgba(253, 176, 34, 0.16)` | *"Did you mean?"* fuzzy search badge, unmapped/caution indicators |
| **Verified / Coded** | `--sem-verified` / `--sem-verified-tint` | `#007038` / `rgba(0, 112, 56, 0.10)` | `#4ADE80` / `rgba(74, 222, 128, 0.16)` | Confirmed match state, coded status (PoC Inspector only) |

### 3.5 A4 Print Sheet (Theme-Invariant)
Always crisp `#FFFFFF` paper, `#000000` primary ink, `#344054` secondary ink, `#CBD5E1` rules, and **zero SNOMED CT codes**—even when the workspace is in Dark Mode.

---

## 4. Typography Scale (SF Pro / Inter · Fixed `rem`)

```css
--font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", system-ui, sans-serif;
--font-mono: ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace;
```

| Role | Size | Weight | Line-Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Wordmark** | `1.25rem` (20px) | `700` Bold | `1.2` | `-0.025em` | `Clinioo` header wordmark |
| **Section Heading** | `0.75rem` (12px) | `700` Bold | `1.3` | `+0.05em` | Uppercase right-pane header (`CHIEF COMPLAINTS`) |
| **Clinical Sentence (Body)** | `0.9375rem` (15px) | `400` / `500` | `1.55` | `-0.005em` | Numbered clinical sentences, search input, dropdown primary term |
| **UI Control / Tab / Chip** | `0.8125rem` (13px) | `500`–`600` | `1.3` | `0em` | Tabs, Quick/Suggested chips, `Elaborate` / `Specify`, segmented control |
| **Metadata / Helper** | `0.75rem` (12px) | `500`–`600` | `1.4` | `+0.01em` | Patient demographics, slot labels, *"Did you mean?"* badge, `Clear` |
| **Monospace Identifier** | `0.75rem` (12px) | `500` Medium | `1.4` | `0em` | Patient ID (`PT-20260728-4907`), PoC Inspector SCTIDs & FHIR JSON |

- **Zero light weights (`< 400`):** Never render `300` Light on clinic monitors.
- **Tabular numerals (`font-variant-numeric: tabular-nums`):** Mandatory on row numbers (`1.`, `2.`), durations (`3 days`), vitals (`BP 120/80`), patient age/IDs, and inspector timers.
- **Editable attribute tokens:** `border-bottom: 1.5px dashed var(--accent)` (or `--border-strong` at rest shifting to `--accent` + `--accent-tint` on hover/focus) with `padding: 0 3px 1px`.

---

## 5. Spacing, Concentric Geometry & Motion

### 5.1 Apple Precision Concentric Radii (`R_outer = R_inner + padding`)
- **Workspace Card:** `16px` outer radius (`--radius-xl`), `20px` pane padding, `1px solid var(--border-hairline)`.
- **Anchored Micro-Popover:** `14px` outer radius (`--radius-lg`), `12px` padding → `8px` inner chips.
- **Segmented Control (`PLAIN | GUIDED`):** `10px` outer track (`--radius-md`), `2px` inset padding → `8px` sliding thumb (`--radius-sm`).
- **Search Input & Results List:** `10px` radius (`--radius-md`), `1px solid var(--border-strong)`.
- **Quick Chips & Attribute Pills:** `8px` radius (`--radius-sm`), `1px solid var(--border-hairline)`, crisp hover lift.
- **Primary / Secondary Buttons:** `9px` radius (`--radius-btn`).

### 5.2 Motion & Tactility
- **Instant Pointer-Down (`:active`):** `transform: scale(0.98)` in `80ms ease-out` on buttons, chips, and segmented options.
- **Critically Damped Springs (`cubic-bezier(0.22, 1, 0.36, 1)`):**
  - Sliding `PLAIN | GUIDED` thumb: `200ms`.
  - Single-open `[Elaborate]` / `[Hide]` accordion: `220ms` CSS Grid `0fr → 1fr` + opacity fade.
  - Anchored Micro-Popover: `160ms` `scale(0.96 → 1)` + opacity from trigger `transform-origin`; **0px layout shift** on inline edits.
- **Accessibility Media Queries:** Full support for `prefers-reduced-motion: reduce`, `prefers-reduced-transparency: reduce`, and `prefers-contrast: more`.

---

## 6. Component Specifications & Do/Don't Rules

### 6.1 Two-Row Header
- **Row 1:** `Clinioo` logo squircle (`28px`) + wordmark on left; Theme Toggle (`34×34px`) + sliding `PLAIN | GUIDED` segmented control (`164px`) on right.
- **Row 2:** Patient Name (`#000000`/`#FFFFFF`, `600`) · `35 yrs, Male` · `PT-20260728-4907` (mono) on left; solid `--accent` `Print & Preview` CTA (`164px`, flush-aligned with segmented control above) on right.
- **Zero telemetry** in the header.

### 6.2 Five-Section Tabs & Sub-Filters
- Tabs: `C/C List`, `Medical History`, `On Examination`, `Investigation`, `Diagnosis`.
- Active tab: `600` weight, `--ink-primary`, `2.5px` `--accent` bottom bar, crisp count badge (`tabular-nums`).
- Sub-filters appear cleanly at the top of the left pane on `Medical History` and `On Examination` only.

### 6.3 Left Pane — Uninterrupted Search & Quick Chips (5/12 cols)
- High-contrast `1px solid var(--border-strong)` search well (`#FFFFFF` / `#15181E`), `15px` input, emerald focus ring.
- Results list shows clean clinical term + optional `via "<synonym>"` hint + amber `Did you mean?` badge on fuzzy matches + 0 ms `Add "<query>" as free text ↵` escape hatch.
- Empty state shows `Suggested` (emerald-tinted cross-section/co-occurrence chips) and `Frequent` (crisp `1px`-bordered neutral chips). Never hijacked by guided slots.

### 6.4 Right Pane — Numbered Clinical Sentences, Micro-Popover & Single-Open Accordion (7/12 cols)
- Header: uppercase section title + quiet tab-wise `Clear` (hover `--sem-danger`).
- Rows: `tabular-nums` index (`1.`, `2.`) + natural clinical sentence (`15px`, `#000000`/`#FFFFFF`) with underlined editable tokens + exact section verb (`Elaborate` on `C/C List`; `Specify` on `Medical History`, `On Examination`, `Diagnosis`; `Notes` on `Investigation`) + quiet remove `×`.
- Clicking any underlined word (including non-empty remarks) opens the translucent **Anchored Micro-Popover** with **0px layout shift**.
- Clicking `Elaborate` / `Specify` opens the **Single-Open Accordion** in **both `GUIDED` and `PLAIN` modes** (`GUIDED` vs. `PLAIN` controls only whether adding a guided item auto-expands its accordion). Auto-collapses on outside click, search focus, or tab switch.
  - **Tier 1 (Default):** Primary clinically verified slots + Duration (`Hours`, `Days`, `Weeks`, `Months`, `Year`).
  - **Tier 2 (`+ More`):** `Onset`, `Severity`, and a `Remarks` text input (`placeholder="Add any remarks..."`).
- Empty state may display a small, calm **Clini** geometric owl guide with a 1-line prompt.

### 6.5 A4 Print Preview & Collapsed PoC Inspector Drawer
- **A4 Print Sheet:** Always crisp white `#FFFFFF` paper, `#000000` ink, vector barcode, 2-column clinical layout (`5/12` left clinical summary + `7/12` `Rx`), **zero SNOMED codes**.
- **PoC Inspector Drawer:** Collapsed by default below the workspace card; expands to show server ms, coded rate %, a **3-way segmented toggle (`SNOMED Graph | Table | JSON`)** preserving the interactive SVG SNOMED Graph in `frontend/`, settled SCTIDs table, and live HL7 FHIR R4 JSON.
