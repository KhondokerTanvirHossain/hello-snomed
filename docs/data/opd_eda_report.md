# OPD Historical Prescription EDA Report (80% Mining Split)

> **Data Leakage & Privacy Safeguards**
> - All patient PII fields (`PatientId`, `PatientAge`, names, phones, emails, addresses) were stripped in memory before analysis.
> - Chronological 80/20 split performed per doctor on `PrescriptionDate`: **3,207 mining** vs. **802 held-out eval** prescriptions.
> - All statistics below are computed **strictly on the 80% Mining Split**. The newest 20% was exported PII-scrubbed to `seed/holdout_20pct_raw.jsonl` (gitignored).

## 1. Dataset Overview

- **Source file(s):** `prescriptionData.json`
- **Raw rows in export:** 4,013 (4 empty/null rows dropped -> **4,009 valid prescriptions**)
- **Doctors found in export:** 1
  - *Note:* The export query in `prescriptionData.json` filtered to a single `DoctorId` (Neurology OPD profile). Re-run `scripts/opd_eda.py` with Doctor 2's export included to populate cross-doctor overlap.

### Chronological Split per Doctor
| Doctor ID | Total Valid Rx | Date Range (All) | Mining Split (80%) | Mining Date Range | Holdout Split (20%) | Holdout Date Range |
|---|---:|---|---:|---|---:|---|
| `642decba-dbbf-492e-b14f-f40d9ab1af7e` | 4,009 | 2024-10-21 -> 2026-12-01 | 3,207 | 2024-10-21 -> 2026-09-12 | 802 | 2026-09-12 -> 2026-12-01 |

### Section Fill-Rates (80% Mining Split)
| eRx Section | Source Field | Filled Rx | Fill Rate (%) | Total Mentions | Avg Items / Filled Rx | Unique Normalized Phrases |
|---|---|---:|---:|---:|---:|---:|
| **C/C List** | `ChiefComplaints[].Term` | 2,962 / 3,207 | 92.4% | 7,166 | 2.42 | 2,987 |
| **Medical History** | `PreviousHistories[].Term` | 932 / 3,207 | 29.1% | 1,859 | 1.99 | 725 |
| **On Examination** | `ClinicalFindings` (newline-split) | 1,949 / 3,207 | 60.8% | 4,312 | 2.21 | 819 |
| **Investigation** | `Investigations[].Name` | 1,649 / 3,207 | 51.4% | 5,819 | 3.53 | 508 |
| **Diagnosis** | `Diagnoses[].DiagnosisName` | 2,614 / 3,207 | 81.5% | 5,069 | 1.94 | 944 |

*Vitals note (Mining Split):* Blood Pressure (`BpSystolic`/`BpDiastolic`) is recorded in **2,096 / 3,207 (65.4%)** prescriptions.

## 2. Pareto Vocabulary per Section

### Cumulative Coverage Summary
| Section | Total Mentions | Unique Phrases | Top 25 Cov. | Top 50 Cov. | Top 100 Cov. | Top 200 Cov. |
|---|---:|---:|---:|---:|---:|---:|
| **C/C List** | 7,166 | 2,987 | 31.9% | 39.6% | 47.5% | 55.1% |
| **Medical History** | 1,859 | 725 | 49.9% | 57.1% | 63.9% | 71.8% |
| **On Examination** | 4,312 | 819 | 69.4% | 75.3% | 81.1% | 85.6% |
| **Investigation** | 5,819 | 508 | 70.9% | 82.6% | 89.7% | 94.5% |
| **Diagnosis** | 5,069 | 944 | 54.3% | 63.9% | 72.4% | 80.5% |

### 2.1 C/C List — Top 40 Phrases

| Rank | Normalized Phrase | Count | Share % | Cum % | Raw Examples / Variants | Shorthand Flags |
|---:|---|---:|---:|---:|---|---|
| 1 | `headache` | 392 | 5.47% | 5.5% | `Headache` | — |
| 2 | `dizziness` | 226 | 3.15% | 8.6% | `Dizziness` / `dizziness` | — |
| 3 | `sleep disturbance` | 183 | 2.55% | 11.2% | `Sleep disturbance` | — |
| 4 | `neck pain` | 160 | 2.23% | 13.4% | `Neck pain` / `Neck Pain` *(+2 more)* | — |
| 5 | `sleep disturbed` | 155 | 2.16% | 15.6% | `Sleep disturbed` / `Sleep disturbed.` | — |
| 6 | `nausea` | 137 | 1.91% | 17.5% | `Nausea` / `Nausea.` | — |
| 7 | `low back pain` | 104 | 1.45% | 18.9% | `Low back pain` / `Low Back Pain` *(+2 more)* | — |
| 8 | `follow up - improved` | 85 | 1.19% | 20.1% | `Follow up - improved` / `Follow up - Improved` *(+1 more)* | — |
| 9 | `memory impairment` | 73 | 1.02% | 21.1% | `Memory impairment` | — |
| 10 | `headache intermittent` | 68 | 0.95% | 22.1% | `Headache intermittent` / `Headache intermittent.` *(+2 more)* | — |
| 11 | `anorexia` | 63 | 0.88% | 23.0% | `Anorexia` | — |
| 12 | `follow up` | 62 | 0.87% | 23.8% | `Follow up` / `Follow Up` | — |
| 13 | `known htn` | 59 | 0.82% | 24.7% | `Known HTN` / `Known  HTN` *(+4 more)* | DM/HTN |
| 14 | `vomiting` | 56 | 0.78% | 25.4% | `Vomiting` | — |
| 15 | `imbalance on standing and walking` | 52 | 0.73% | 26.2% | `Imbalance on standing and walking` | — |
| 16 | `no tinnitus` | 46 | 0.64% | 26.8% | `No tinnitus` / `No Tinnitus` | — |
| 17 | `no hearing loss` | 46 | 0.64% | 27.4% | `No hearing loss` / `No Hearing Loss` *(+1 more)* | — |
| 18 | `dizziness with imbalance during standing and walking` | 42 | 0.59% | 28.0% | `Dizziness with imbalance during standing and walking` / `Dizziness with imbalance during standing and walking,` *(+4 more)* | — |
| 19 | `weakness` | 41 | 0.57% | 28.6% | `Weakness` | — |
| 20 | `known dm, htn` | 41 | 0.57% | 29.2% | `Known DM, HTN,` / `Known DM, HTN` | DM/HTN |
| 21 | `generalized weakness` | 41 | 0.57% | 29.8% | `Generalized weakness` / `generalized weakness` | — |
| 22 | `chest pain` | 39 | 0.54% | 30.3% | `Chest pain` / `chest pain` | — |
| 23 | `vertigo` | 38 | 0.53% | 30.8% | `Vertigo` | — |
| 24 | `known dm` | 38 | 0.53% | 31.4% | `Known DM` / `Known  DM` | DM/HTN |
| 25 | `palpitations` | 37 | 0.52% | 31.9% | `Palpitations` | — |
| 26 | `hot head` | 34 | 0.47% | 32.3% | `Hot head` / `Hot Head` *(+1 more)* | — |
| 27 | `knee pain` | 34 | 0.47% | 32.8% | `Knee pain` | — |
| 28 | `imbalance` | 30 | 0.42% | 33.2% | `Imbalance` / `Imbalance ?` *(+1 more)* | — |
| 29 | `gas problem` | 28 | 0.39% | 33.6% | `Gas problem` / `Gas Problem` | — |
| 30 | `forgetfulness` | 28 | 0.39% | 34.0% | `Forgetfulness` | — |
| 31 | `memory impairment -` | 25 | 0.35% | 34.4% | `Memory impairment -` | — |
| 32 | `nausea, vomiting` | 25 | 0.35% | 34.7% | `Nausea, Vomiting` | — |
| 33 | `sleep well` | 24 | 0.33% | 35.1% | `Sleep well` / `Sleep well.` *(+1 more)* | — |
| 34 | `constipation` | 23 | 0.32% | 35.4% | `Constipation` | — |
| 35 | `claudication pain` | 23 | 0.32% | 35.7% | `Claudication pain` / `Claudication pain.` | — |
| 36 | `bodyache` | 22 | 0.31% | 36.0% | `Bodyache` | — |
| 37 | `abnormal behaviours` | 22 | 0.31% | 36.3% | `Abnormal behaviours` | — |
| 38 | `severe headache` | 22 | 0.31% | 36.6% | `Severe headache` | — |
| 39 | `neck pain - radiate along rt upper limb` | 22 | 0.31% | 36.9% | `Neck pain - radiate along Rt upper limb` / `Neck Pain - radiate along Rt upper limb` *(+1 more)* | bilat/B/L |
| 40 | `resp distress` | 21 | 0.29% | 37.2% | `Resp distress` | — |

**Obvious Duplicate / Synonym Clusters Detected in Top 120 (C/C List):**
- `memory impairment` (73), `memory impairment -` (25)
- `vertigo` (38), `vertigo -` (9)
- `hot head` (34), `hot head -` (13)
- `tinnitus` (20), `tinnitus +` (12)
- `leg swelling` (15), `leg swelling -` (7)

### 2.2 Medical History — Top 40 Phrases

| Rank | Normalized Phrase | Count | Share % | Cum % | Raw Examples / Variants | Shorthand Flags |
|---:|---|---:|---:|---:|---|---|
| 1 | `hypertension` | 99 | 5.33% | 5.3% | `Hypertension` / `hypertension` | — |
| 2 | `htn + dm (known)` | 93 | 5.00% | 10.3% | `HTN + DM (known)` | DM/HTN |
| 3 | `diabetes mellitus` | 80 | 4.30% | 14.6% | `Diabetes Mellitus` / `Diabetes mellitus` | — |
| 4 | `htn (known)` | 68 | 3.66% | 18.3% | `HTN (known)` / `HTN (Known)` | DM/HTN |
| 5 | `known dm` | 62 | 3.34% | 21.6% | `Known DM` / `Known  DM` | DM/HTN |
| 6 | `ihd` | 60 | 3.23% | 24.9% | `IHD` | DM/HTN |
| 7 | `known htn` | 56 | 3.01% | 27.9% | `Known HTN` / `Known  HTN` *(+1 more)* | DM/HTN |
| 8 | `htn` | 48 | 2.58% | 30.4% | `HTN` | DM/HTN |
| 9 | `ckd` | 41 | 2.21% | 32.7% | `CKD` / `Ckd` | DM/HTN |
| 10 | `dyslipidemia` | 38 | 2.04% | 34.7% | `Dyslipidemia` / `dyslipidemia` | — |
| 11 | `dm+htn (known)` | 33 | 1.78% | 36.5% | `DM+HTN (known)` | DM/HTN |
| 12 | `dm+htn` | 29 | 1.56% | 38.0% | `DM+HTN` | DM/HTN |
| 13 | `dyslipidaemia` | 28 | 1.51% | 39.5% | `Dyslipidaemia` | — |
| 14 | `hypothyroid` | 21 | 1.13% | 40.7% | `Hypothyroid` | — |
| 15 | `dlp` | 20 | 1.08% | 41.7% | `DLP` | — |
| 16 | `known dm, htn` | 20 | 1.08% | 42.8% | `Known DM, HTN` / `Known DM, HTN,` | DM/HTN |
| 17 | `dm` | 18 | 0.97% | 43.8% | `DM` | DM/HTN |
| 18 | `hypothyroidism` | 18 | 0.97% | 44.8% | `Hypothyroidism` / `HYPOTHYROIDISM` | — |
| 19 | `h/o stroke` | 16 | 0.86% | 45.6% | `H/O Stroke` / `H/O stroke?` | H/O |
| 20 | `bep` | 16 | 0.86% | 46.5% | `BEP` | — |
| 21 | `smoker` | 15 | 0.81% | 47.3% | `Smoker` | — |
| 22 | `hypothyroid (known)` | 15 | 0.81% | 48.1% | `Hypothyroid (known)` | — |
| 23 | `dementia` | 13 | 0.70% | 48.8% | `Dementia` | — |
| 24 | `known hypothyroid` | 11 | 0.59% | 49.4% | `Known Hypothyroid` / `Known Hypothyroid.` | — |
| 25 | `htn + dm` | 9 | 0.48% | 49.9% | `HTN + DM` | DM/HTN |
| 26 | `dm (known)` | 9 | 0.48% | 50.3% | `DM (Known)` / `DM (known)` | DM/HTN |
| 27 | `pd` | 8 | 0.43% | 50.8% | `PD` / `PD?` | — |
| 28 | `gad` | 8 | 0.43% | 51.2% | `GAD` | — |
| 29 | `sleep disturbed` | 7 | 0.38% | 51.6% | `Sleep disturbed` | — |
| 30 | `known gtcs` | 7 | 0.38% | 52.0% | `Known GTCS` | — |
| 31 | `headache` | 7 | 0.38% | 52.3% | `Headache` | — |
| 32 | `known hypertensive` | 6 | 0.32% | 52.7% | `Known hypertensive` / `Known Hypertensive` | — |
| 33 | `stroke` | 6 | 0.32% | 53.0% | `Stroke` | — |
| 34 | `known pd` | 6 | 0.32% | 53.3% | `Known PD` | — |
| 35 | `h/o ischemic stroke` | 6 | 0.32% | 53.6% | `H/O Ischemic Stroke` / `H/O ischemic Stroke,` | H/O |
| 36 | `dpn` | 5 | 0.27% | 53.9% | `DPN` | — |
| 37 | `ischemic stroke` | 5 | 0.27% | 54.2% | `Ischemic Stroke` / `Ischemic stroke` | — |
| 38 | `htn known case` | 5 | 0.27% | 54.4% | `HTN known case` | DM/HTN |
| 39 | `ba` | 5 | 0.27% | 54.7% | `BA` | DM/HTN |
| 40 | `nausea, vomiting` | 5 | 0.27% | 55.0% | `Nausea, Vomiting` | — |

**Obvious Duplicate / Synonym Clusters Detected in Top 120 (Medical History):**
- `htn (known)` (68), `htn` (48)
- `hypertension` (99), `hypertension (ishtn)` (4)
- `htn + dm (known)` (93), `htn + dm` (9)
- `ihd` (60), `ihd(non critical cad)` (2)
- `dm+htn (known)` (33), `dm+htn` (29)
- `ckd` (41), `ckd (s.creatinine - mg/dl)` (3)
- `hypothyroid` (21), `hypothyroid (known)` (15)
- `dyslipidaemia` (28), `dyslipidaemia (known)` (5)

### 2.3 On Examination — Top 40 Phrases

| Rank | Normalized Phrase | Count | Share % | Cum % | Raw Examples / Variants | Shorthand Flags |
|---:|---|---:|---:|---:|---|---|
| 1 | `fundus: normal` | 806 | 18.69% | 18.7% | `Fundus: Normal` / `Fundus: Normal .` *(+1 more)* | — |
| 2 | `no definite (objective) neurological signs` | 628 | 14.56% | 33.3% | `No Definite (objective) neurological signs` / `No definite (objective) neurological signs` *(+2 more)* | — |
| 3 | `deep tendon reflex-normal` | 263 | 6.10% | 39.4% | `Deep Tendon Reflex-Normal` / `Deep Tendon Reflex-normal` | — |
| 4 | `plantar resp. flexor (bilat)` | 239 | 5.54% | 44.9% | `Plantar resp. Flexor (bilat)` | bilat/B/L |
| 5 | `no focal neurological signs` | 214 | 4.96% | 49.9% | `No focal neurological signs` | — |
| 6 | `no cerebellar sign` | 171 | 3.97% | 53.8% | `No cerebellar sign` / `No cerebellar sign.` *(+1 more)* | — |
| 7 | `no definit (objective) neurological signs` | 120 | 2.78% | 56.6% | `No Definit (objective) neurological signs` | — |
| 8 | `no sensory deficit` | 77 | 1.79% | 58.4% | `No sensory deficit` / `No Sensory Deficit` *(+2 more)* | — |
| 9 | `deep tendon reflex-diminished` | 60 | 1.39% | 59.8% | `Deep Tendon Reflex-diminished` / `Deep Tendon Reflex-diminished.` | — |
| 10 | `no motor deficit` | 52 | 1.21% | 61.0% | `No motor deficit` | — |
| 11 | `slr negative` | 48 | 1.11% | 62.1% | `SLR negative` | — |
| 12 | `higher psychic function - abnormal` | 39 | 0.90% | 63.0% | `Higher Psychic function - Abnormal` | — |
| 13 | `higher psychic function- normal` | 31 | 0.72% | 63.7% | `Higher Psychic function- Normal` | — |
| 14 | `recent memory loss` | 31 | 0.72% | 64.4% | `Recent Memory loss` / `Recent memory loss` | — |
| 15 | `deep tendon reflex-exaggerated- rt` | 29 | 0.67% | 65.1% | `Deep Tendon Reflex-exaggerated- Rt` / `Deep Tendon Reflex-exaggerated- RT` | bilat/B/L |
| 16 | `sensory diminished distally` | 27 | 0.63% | 65.7% | `Sensory diminished distally` | — |
| 17 | `deep tendon reflex-exaggerated- lt` | 20 | 0.46% | 66.2% | `Deep Tendon Reflex-exaggerated- LT` / `Deep Tendon Reflex-exaggerated- Lt` | bilat/B/L |
| 18 | `anaemia +` | 19 | 0.44% | 66.7% | `Anaemia +` | — |
| 19 | `no rigidity` | 19 | 0.44% | 67.1% | `No rigidity` | — |
| 20 | `deep tendon reflexes normal` | 19 | 0.44% | 67.5% | `Deep tendon reflexes normal` | — |
| 21 | `plantar flexor response` | 18 | 0.42% | 67.9% | `Plantar flexor response` | — |
| 22 | `anaemia: absent` | 17 | 0.39% | 68.3% | `Anaemia: absent` | — |
| 23 | `no neck rigidity` | 15 | 0.35% | 68.7% | `No neck rigidity` | — |
| 24 | `bradykinesia +ve` | 15 | 0.35% | 69.0% | `Bradykinesia +ve` | — |
| 25 | `no definit neurological signs` | 14 | 0.32% | 69.4% | `No definit neurological signs` / `NO definit neurological signs` | — |
| 26 | `tremor, resting - (+ve)` | 14 | 0.32% | 69.7% | `Tremor, Resting - (+ve)` | — |
| 27 | `no lymphadenopathy` | 14 | 0.32% | 70.0% | `No lymphadenopathy` | — |
| 28 | `no hepatosplenomegally` | 13 | 0.30% | 70.3% | `No hepatosplenomegally` | — |
| 29 | `rigidity: ++` | 12 | 0.28% | 70.6% | `Rigidity: ++` | — |
| 30 | `neck movement - restricted` | 12 | 0.28% | 70.9% | `Neck movement - Restricted` | — |
| 31 | `cog-wheel rigidity - present` | 12 | 0.28% | 71.2% | `Cog-wheel rigidity - present` | — |
| 32 | `heart + lung- nad` | 11 | 0.26% | 71.4% | `Heart + lung- NAD` | NAD/WNL |
| 33 | `heart+ lung- nad` | 11 | 0.26% | 71.7% | `Heart+ lung- NAD` | NAD/WNL |
| 34 | `heart - nad` | 10 | 0.23% | 71.9% | `Heart - NAD` | NAD/WNL |
| 35 | `plantar resp. extensor (rt)` | 10 | 0.23% | 72.1% | `Plantar resp. Extensor (rt)` | bilat/B/L |
| 36 | `cog-wheel rigidity +` | 10 | 0.23% | 72.4% | `Cog-wheel rigidity +` / `Cog-wheel rigidity +.` | — |
| 37 | `heart, lung, abdomen: nad` | 10 | 0.23% | 72.6% | `Heart, Lung, Abdomen: NAD` | NAD/WNL |
| 38 | `no bradykinesia` | 10 | 0.23% | 72.8% | `No bradykinesia` / `NO  bradykinesia` *(+1 more)* | — |
| 39 | `cranial nerve exam-normal` | 10 | 0.23% | 73.1% | `Cranial nerve exam-normal` | — |
| 40 | `cranial nerves including fundus normal` | 10 | 0.23% | 73.3% | `Cranial nerves including fundus normal` | — |

**Obvious Duplicate / Synonym Clusters Detected in Top 120 (On Examination):**
- `fundus: normal` (806), `fundus normal` (7), `fundus- normal` (3)
- `no definite (objective) neurological signs` (628), `no definite neurological signs` (7)
- `deep tendon reflex-normal` (263), `deep tendon reflex - normal` (7), `deep tendon reflex normal` (5)
- `plantar resp. flexor (bilat)` (239), `plantar resp. flexor (lt)` (3)
- `no definit (objective) neurological signs` (120), `no definit neurological signs` (14)
- `heart + lung- nad` (11), `heart+ lung- nad` (11)
- `anaemia: absent` (17), `anaemia absent` (3)
- `plantar resp. extensor (rt)` (10), `plantar resp. extensor (lt)` (6)

### 2.4 Investigation — Top 40 Phrases

| Rank | Normalized Phrase | Count | Share % | Cum % | Raw Examples / Variants | Shorthand Flags |
|---:|---|---:|---:|---:|---|---|
| 1 | `cbc with esr` | 605 | 10.40% | 10.4% | `CBC with ESR` | RBS/FBS/CBC |
| 2 | `creatinine` | 413 | 7.10% | 17.5% | `Creatinine` | — |
| 3 | `urine r/m/e` | 326 | 5.60% | 23.1% | `Urine R/M/E.` / `Urine R/M/E` *(+1 more)* | — |
| 4 | `random blood sugar (rbs)` | 266 | 4.57% | 27.7% | `Random blood sugar (RBS)` / `Random Blood Sugar (RBS)` *(+1 more)* | RBS/FBS/CBC |
| 5 | `blood sugar - random` | 252 | 4.33% | 32.0% | `Blood Sugar - Random` | — |
| 6 | `ecg (electrocardiogram)` | 221 | 3.80% | 35.8% | `ECG (Electrocardiogram)` / `ECG (electrocardiogram)` | RBS/FBS/CBC |
| 7 | `mri of brain` | 213 | 3.66% | 39.5% | `MRI of brain` / `MRI of Brain` *(+1 more)* | RBS/FBS/CBC |
| 8 | `mri brain` | 210 | 3.61% | 43.1% | `MRI BRAIN` / `MRI brain` | RBS/FBS/CBC |
| 9 | `serum tsh and ft4` | 174 | 2.99% | 46.1% | `Serum TSH and FT4` / `Serum tsh and FT4` | RBS/FBS/CBC |
| 10 | `chest x-ray p/a view` | 166 | 2.85% | 48.9% | `Chest X-Ray P/A view` / `Chest X-ray P/A view` | — |
| 11 | `x-ray chest (pa view)` | 164 | 2.82% | 51.7% | `X-Ray Chest (PA View)` | — |
| 12 | `ct scan of brain` | 163 | 2.80% | 54.5% | `CT scan of Brain` / `CT scan of brain` *(+1 more)* | RBS/FBS/CBC |
| 13 | `fasting serum lipid profile` | 118 | 2.03% | 56.6% | `Fasting serum lipid profile` / `Fasting Serum Lipid Profile` | — |
| 14 | `hba1c` | 114 | 1.96% | 58.5% | `HbA1C` / `HbA1c` | — |
| 15 | `serum electrolytes` | 94 | 1.62% | 60.1% | `Serum electrolytes` / `Serum Electrolytes` | — |
| 16 | `s. creatinine` | 83 | 1.43% | 61.6% | `S. Creatinine` | — |
| 17 | `echocardiogram (colour doppler)` | 78 | 1.34% | 62.9% | `Echocardiogram (Colour Doppler)` | — |
| 18 | `ct scan brain` | 76 | 1.31% | 64.2% | `CT Scan Brain` / `CT SCAN BRAIN` *(+3 more)* | RBS/FBS/CBC |
| 19 | `ecg` | 74 | 1.27% | 65.5% | `ECG` | RBS/FBS/CBC |
| 20 | `ecg (12-lead electrocardiogram)` | 59 | 1.01% | 66.5% | `ECG (12-Lead Electrocardiogram)` | RBS/FBS/CBC |
| 21 | `electrocardiogram (ecg)` | 57 | 0.98% | 67.5% | `Electrocardiogram (ECG)` | RBS/FBS/CBC |
| 22 | `tsh` | 55 | 0.95% | 68.4% | `TSH` / `Tsh` | RBS/FBS/CBC |
| 23 | `mri of brain with screening of cervical spine` | 48 | 0.82% | 69.2% | `MRI of brain with screening of cervical spine` / `MRI of Brain with screening of cervical spine` *(+1 more)* | RBS/FBS/CBC |
| 24 | `glycated hemoglobin` | 48 | 0.82% | 70.1% | `Glycated Hemoglobin` | — |
| 25 | `serum creatinine` | 47 | 0.81% | 70.9% | `Serum Creatinine` / `Serum creatinine` *(+2 more)* | — |
| 26 | `serum t4,tsh` | 46 | 0.79% | 71.7% | `Serum T4,TSH` | RBS/FBS/CBC |
| 27 | `ct scan brain (plain)` | 44 | 0.76% | 72.4% | `CT Scan Brain (Plain)` | RBS/FBS/CBC |
| 28 | `x-ray chest p/a view` | 44 | 0.76% | 73.2% | `X-Ray Chest P/A View` / `X-ray chest P/A view` *(+1 more)* | — |
| 29 | `mri of l/s spine` | 40 | 0.69% | 73.9% | `MRI of L/S spine` | RBS/FBS/CBC |
| 30 | `alt (sgpt)` | 38 | 0.65% | 74.5% | `ALT (SGPT)` | — |
| 31 | `x-ray cervical spine b/v` | 35 | 0.60% | 75.1% | `X-ray cervical spine B/V` / `X-Ray Cervical Spine B/V` *(+1 more)* | — |
| 32 | `mri of brain with screening of whole spine` | 34 | 0.58% | 75.7% | `MRI of brain with screening of whole spine` / `MRI of Brain with screening of whole spine` | RBS/FBS/CBC |
| 33 | `mri of l/s spine with screening of whole spine` | 32 | 0.55% | 76.3% | `MRI of L/S spine with screening of whole spine` | RBS/FBS/CBC |
| 34 | `usg of whole abdomen` | 31 | 0.53% | 76.8% | `USG of whole abdomen` / `USG of Whole Abdomen` | USG |
| 35 | `usg whole abdomen` | 31 | 0.53% | 77.3% | `USG Whole Abdomen` | USG |
| 36 | `peripheral blood film (pbf)` | 26 | 0.45% | 77.8% | `Peripheral Blood Film (PBF)` / `Peripheral blood film (PBF)` | — |
| 37 | `ncs of cross limbs` | 24 | 0.41% | 78.2% | `NCS of cross limbs` / `NCS of Cross limbs` *(+1 more)* | RBS/FBS/CBC |
| 38 | `c-reactive protein` | 23 | 0.40% | 78.6% | `C-Reactive Protein` | — |
| 39 | `ct brain` | 22 | 0.38% | 78.9% | `CT BRAIN` / `CT brain` | RBS/FBS/CBC |
| 40 | `cbc` | 22 | 0.38% | 79.3% | `CBC` | RBS/FBS/CBC |

**Obvious Duplicate / Synonym Clusters Detected in Top 120 (Investigation):**
- `mri of brain` (213), `mri brain` (210), `mri brain (plain)` (5)
- `ecg (electrocardiogram)` (221), `ecg` (74), `ecg (12-lead electrocardiogram)` (59)
- `random blood sugar (rbs)` (266), `random blood sugar` (19)
- `ct scan of brain` (163), `ct scan brain` (76), `ct scan brain (plain)` (44)
- `echocardiogram (colour doppler)` (78), `echocardiogram (color doppler)` (4)
- `usg of whole abdomen` (31), `usg whole abdomen` (31), `usg of whole abdomen (সকালে খালি পেটে)` (15)
- `glycated hemoglobin` (48), `glycated hemoglobin (hba1c)` (18)
- `mri of brain with screening of cervical spine` (48), `mri brain with screening of cervical spine` (9)

### 2.5 Diagnosis — Top 40 Phrases

| Rank | Normalized Phrase | Count | Share % | Cum % | Raw Examples / Variants | Shorthand Flags |
|---:|---|---:|---:|---:|---|---|
| 1 | `htn + dm` | 372 | 7.34% | 7.3% | `HTN + DM` | DM/HTN |
| 2 | `htn (known)` | 356 | 7.02% | 14.4% | `HTN (known)` / `HTN (Known)` | DM/HTN |
| 3 | `headache under evaluation` | 256 | 5.05% | 19.4% | `Headache under evaluation.` / `Headache under evaluation` *(+3 more)* | — |
| 4 | `dyslipidaemia` | 194 | 3.83% | 23.2% | `Dyslipidaemia` | — |
| 5 | `dementia` | 122 | 2.41% | 25.6% | `Dementia` / `Dementia?` | — |
| 6 | `mixed type of headache` | 119 | 2.35% | 28.0% | `Mixed type of headache` / `Mixed type of Headache` | — |
| 7 | `dm (a1c- %)` | 105 | 2.07% | 30.1% | `DM (A1C- %)` | DM/HTN |
| 8 | `htn + dm (known)` | 101 | 1.99% | 32.1% | `HTN + DM (known)` | DM/HTN |
| 9 | `headache(mixed type)` | 98 | 1.93% | 34.0% | `Headache(mixed type)` | — |
| 10 | `gad` | 97 | 1.91% | 35.9% | `GAD` | — |
| 11 | `dizziness under evaluation` | 94 | 1.85% | 37.8% | `Dizziness under evaluation` | — |
| 12 | `hypothyroidism` | 92 | 1.81% | 39.6% | `Hypothyroidism` / `Hypothyroidism ?` | — |
| 13 | `low back pain- under evaluation` | 83 | 1.64% | 41.2% | `low back pain- under evaluation` / `Low back pain- under evaluation` | — |
| 14 | `dm+htn` | 80 | 1.58% | 42.8% | `DM+HTN` | DM/HTN |
| 15 | `htn` | 74 | 1.46% | 44.2% | `HTN` / `HTN ?` *(+1 more)* | DM/HTN |
| 16 | `ihd` | 73 | 1.44% | 45.7% | `IHD` / `IHD ?` | DM/HTN |
| 17 | `bep` | 59 | 1.16% | 46.9% | `BEP` | — |
| 18 | `parkinson disease` | 59 | 1.16% | 48.0% | `Parkinson Disease` / `Parkinson disease` *(+1 more)* | — |
| 19 | `stroke (ischaemic) (h/o)` | 58 | 1.14% | 49.2% | `Stroke (ischaemic) (H/O)` / `Stroke (ischaemic) (H/O) ?` | H/O |
| 20 | `seizure disorder` | 57 | 1.12% | 50.3% | `Seizure disorder` / `Seizure Disorder` | — |
| 21 | `vertigo under evaluation` | 48 | 0.95% | 51.2% | `Vertigo under evaluation` | — |
| 22 | `hypothyroid (known)` | 47 | 0.93% | 52.2% | `Hypothyroid (known)` | — |
| 23 | `ckd (s.creatinine - mg/dl)` | 45 | 0.89% | 53.0% | `CKD (S.creatinine - mg/dl)` / `CKD (S.Creatinine - mg/dl)` | DM/HTN |
| 24 | `gtcs` | 34 | 0.67% | 53.7% | `GTCS` / `GTCS ?` | — |
| 25 | `pd` | 32 | 0.63% | 54.3% | `PD` | — |
| 26 | `lumbosacralradiculopathy-rt` | 28 | 0.55% | 54.9% | `Lumbosacralradiculopathy-RT` | bilat/B/L |
| 27 | `early dementia` | 27 | 0.53% | 55.4% | `Early Dementia` / `Early dementia` | — |
| 28 | `early pd` | 27 | 0.53% | 56.0% | `Early PD` | — |
| 29 | `lumbosacralradiculopathy-lt` | 25 | 0.49% | 56.5% | `Lumbosacralradiculopathy-LT` | bilat/B/L |
| 30 | `loc under evaluation` | 25 | 0.49% | 57.0% | `LOC under Evaluation` / `LOC under evaluation` | — |
| 31 | `depressive illness` | 24 | 0.47% | 57.4% | `Depressive illness` / `Depressive Illness` | — |
| 32 | `cervical radiculopathy` | 23 | 0.45% | 57.9% | `Cervical radiculopathy` / `Cervical radiculopathy.` *(+1 more)* | — |
| 33 | `cervical radiculopathy (rt)` | 23 | 0.45% | 58.3% | `Cervical radiculopathy (Rt)` | bilat/B/L |
| 34 | `lumbosacralradiculopathy-bil` | 21 | 0.41% | 58.7% | `Lumbosacralradiculopathy-Bil` | — |
| 35 | `diabetic neuropathy` | 20 | 0.39% | 59.1% | `Diabetic neuropathy` / `Diabetic Neuropathy` | — |
| 36 | `cervical radiculopathy (lt)` | 18 | 0.36% | 59.5% | `Cervical radiculopathy (Lt)` | bilat/B/L |
| 37 | `hypertension (ishtn)` | 18 | 0.36% | 59.9% | `Hypertension (ISHTN)` | — |
| 38 | `stroke (ischaemic) with lhp` | 18 | 0.36% | 60.2% | `Stroke (ischaemic) with LHP` / `Stroke (ischaemic) with LHP.` | — |
| 39 | `h/o stroke- ischemic` | 18 | 0.36% | 60.6% | `H/O Stroke- Ischemic` / `H/O Stroke- ischemic` | H/O |
| 40 | `hypothyroidism (known)` | 18 | 0.36% | 60.9% | `Hypothyroidism (known)` | — |

**Obvious Duplicate / Synonym Clusters Detected in Top 120 (Diagnosis):**
- `htn + dm` (372), `htn + dm (known)` (101)
- `htn (known)` (356), `htn` (74)
- `dyslipidaemia` (194), `dyslipidaemia (known)` (6)
- `dementia` (122), `dementia (mid)` (5)
- `dm (a1c- %)` (105), `dm (a1c- %) (known)` (11), `dm` (6)
- `hypothyroidism` (92), `hypothyroidism (known)` (18)
- `dm+htn` (80), `dm+htn (known)` (7)
- `ihd` (73), `ihd - (ef-%)` (8)

## 3. Intra-Section Co-Occurrence (`nextSymptomChips[]`)

*Pairs with support >= 5 in the 80% Mining Split, showing the stronger directional implication `A -> B` ranked by `P(B | A)`.*

### 3.1 C/C List — Top 20 Co-Occurring Pairs
| Rank | Anchor (`A`) | Co-Occurring (`B`) | Support | Count(`A`) | `P(B \| A)` | Lift |
|---:|---|---|---:|---:|---:|---:|
| 1 | `phonophobia` | `photophobia` | 11 | 13 | 84.6% | 180.91x |
| 2 | `no hearing loss` | `no tinnitus` | 35 | 46 | 76.1% | 53.05x |
| 3 | `vomiting` | `nausea` | 39 | 56 | 69.6% | 16.30x |
| 4 | `phonophobia` | `nausea` | 9 | 13 | 69.2% | 16.21x |
| 5 | `htn` | `known dm` | 6 | 9 | 66.7% | 56.26x |
| 6 | `hearing loss` | `tinnitus` | 9 | 14 | 64.3% | 103.08x |
| 7 | `no convulsion` | `no incontinence` | 8 | 13 | 61.5% | 123.35x |
| 8 | `photophobia` | `nausea` | 9 | 15 | 60.0% | 14.05x |
| 9 | `neckache` | `headache` | 8 | 14 | 57.1% | 4.67x |
| 10 | `heaviness in head` | `headache` | 10 | 19 | 52.6% | 4.31x |
| 11 | `eye pain` | `headache` | 5 | 10 | 50.0% | 4.09x |
| 12 | `no tongue bite` | `no incontinence` | 6 | 13 | 46.2% | 92.51x |
| 13 | `cough` | `headache` | 5 | 11 | 45.5% | 3.72x |
| 14 | `knee pain` | `low back pain` | 15 | 34 | 44.1% | 13.60x |
| 15 | `nausea, vomiting` | `sleep disturbed` | 11 | 25 | 44.0% | 9.10x |
| 16 | `anxiety` | `sleep disturbance` | 6 | 14 | 42.9% | 7.51x |
| 17 | `sleep well` | `nausea` | 10 | 24 | 41.7% | 9.75x |
| 18 | `head intermittent` | `nausea` | 5 | 12 | 41.7% | 9.75x |
| 19 | `neck pain` | `headache` | 62 | 160 | 38.8% | 3.17x |
| 20 | `no convulsion` | `no tongue bite` | 5 | 13 | 38.5% | 94.88x |

### 3.2 Investigation — Top 20 Co-Occurring Pairs
| Rank | Anchor (`A`) | Co-Occurring (`B`) | Support | Count(`A`) | `P(B \| A)` | Lift |
|---:|---|---|---:|---:|---:|---:|
| 1 | `c-reactive protein` | `cbc with esr` | 23 | 23 | 100.0% | 5.30x |
| 2 | `esr` | `cbc` | 19 | 19 | 100.0% | 145.77x |
| 3 | `urine r/e m/e` | `cbc with esr` | 11 | 11 | 100.0% | 5.30x |
| 4 | `serum amylase` | `usg of hepatobiliary system (hbs)` | 8 | 8 | 100.0% | 356.33x |
| 5 | `serum amylase` | `urine r/m/e` | 8 | 8 | 100.0% | 9.84x |
| 6 | `x-ray l/s spine b/v` | `cbc with esr` | 8 | 8 | 100.0% | 5.30x |
| 7 | `anti ccp` | `ra test` | 5 | 5 | 100.0% | 200.44x |
| 8 | `urine analysis` | `serum creatinine` | 5 | 5 | 100.0% | 68.23x |
| 9 | `random blood sugar` | `serum creatinine` | 18 | 19 | 94.7% | 64.64x |
| 10 | `c-reactive protien (crp)` | `cbc with esr` | 18 | 19 | 94.7% | 5.02x |
| 11 | `chest x-ray p/a view` | `cbc with esr` | 156 | 165 | 94.5% | 5.01x |
| 12 | `ra test` | `cbc with esr` | 15 | 16 | 93.8% | 4.97x |
| 13 | `peripheral blood film (pbf)` | `cbc with esr` | 24 | 26 | 92.3% | 4.89x |
| 14 | `urine r/m/e` | `cbc with esr` | 300 | 326 | 92.0% | 4.88x |
| 15 | `x-ray chest p/a view` | `cbc with esr` | 40 | 44 | 90.9% | 4.82x |
| 16 | `urine r/e m/e` | `blood sugar - random` | 10 | 11 | 90.9% | 11.57x |
| 17 | `usg of kub region + prostate + pvr (2d)` | `cbc with esr` | 10 | 11 | 90.9% | 4.82x |
| 18 | `usg whole abdomen` | `cbc with esr` | 28 | 31 | 90.3% | 4.79x |
| 19 | `x-ray chest (pa view)` | `cbc with esr` | 146 | 164 | 89.0% | 4.72x |
| 20 | `glycated hemoglobin (hba1c)` | `cbc with esr` | 16 | 18 | 88.9% | 4.71x |

## 4. Cross-Section Predictive Pairs (Tab Pre-Warm)

*Support >= 5 across the 80% Mining Split. Ranked by `P(target | CC)` with Lift shown to distinguish true clinical specificity from high-base-rate defaults.*

### 4.1 C/C List -> Investigation (Top 20 by `P(target | CC)`)
| Rank | Chief Complaint (`CC`) | Target | Support | Count(`CC`) | `P(target \| CC)` | Lift |
|---:|---|---|---:|---:|---:|---:|
| 1 | `rt upper abdominal pain` | `serum amylase` | 5 | 5 | 100.0% | 400.88x |
| 2 | `rt upper abdominal pain` | `usg of hepatobiliary system (hbs)` | 5 | 5 | 100.0% | 356.33x |
| 3 | `rt upper abdominal pain` | `urine r/m/e` | 5 | 5 | 100.0% | 9.84x |
| 4 | `fever` | `cbc with esr` | 9 | 10 | 90.0% | 4.77x |
| 5 | `low back pain - bil radiation lt>rt` | `cbc with esr` | 7 | 8 | 87.5% | 4.64x |
| 6 | `abdominal pain` | `cbc with esr` | 6 | 8 | 75.0% | 3.98x |
| 7 | `speech disturbance` | `cbc with esr` | 8 | 11 | 72.7% | 3.86x |
| 8 | `leg swelling -` | `creatinine` | 5 | 7 | 71.4% | 5.55x |
| 9 | `leg swelling -` | `cbc with esr` | 5 | 7 | 71.4% | 3.79x |
| 10 | `hallucinations` | `serum tsh and ft4` | 6 | 9 | 66.7% | 12.29x |
| 11 | `vertigo -` | `cbc with esr` | 6 | 9 | 66.7% | 3.53x |
| 12 | `low back pain - bil radiation lt>rt` | `mri of l/s spine with screening of whole spine` | 5 | 8 | 62.5% | 62.64x |
| 13 | `low back pain - bil radiation lt>rt` | `creatinine` | 5 | 8 | 62.5% | 4.85x |
| 14 | `bodyache` | `cbc with esr` | 13 | 22 | 59.1% | 3.13x |
| 15 | `loss of consciousness` | `mri brain` | 7 | 12 | 58.3% | 8.91x |
| 16 | `cough` | `cbc with esr` | 6 | 11 | 54.5% | 2.89x |
| 17 | `no convulsion` | `mri brain` | 7 | 13 | 53.8% | 8.22x |
| 18 | `memory impairment - gradually progressive` | `mri of brain` | 8 | 15 | 53.3% | 8.03x |
| 19 | `no incontinence` | `mri brain` | 8 | 16 | 50.0% | 7.64x |
| 20 | `fever` | `random blood sugar (rbs)` | 5 | 10 | 50.0% | 6.03x |

### 4.1 C/C List -> Investigation (Top 10 Highest-Lift Specific Pairs)
| Rank | Chief Complaint (`CC`) | Target | Support | `P(target \| CC)` | Lift |
|---:|---|---|---:|---:|---:|
| 1 | `rt upper abdominal pain` | `serum amylase` | 5 | 100.0% | 400.88x |
| 2 | `rt upper abdominal pain` | `usg of hepatobiliary system (hbs)` | 5 | 100.0% | 356.33x |
| 3 | `low back pain - bil radiation lt>rt` | `mri of l/s spine with screening of whole spine` | 5 | 62.5% | 62.64x |
| 4 | `claudication pain` | `mri of l/s spine` | 10 | 43.5% | 34.86x |
| 5 | `no convulsion` | `echocardiogram (colour doppler)` | 5 | 38.5% | 15.81x |
| 6 | `no incontinence` | `echocardiogram (colour doppler)` | 5 | 31.2% | 12.85x |
| 7 | `hallucinations` | `serum tsh and ft4` | 6 | 66.7% | 12.29x |
| 8 | `memory impairment - gradually progressive` | `serum electrolytes` | 5 | 33.3% | 11.37x |
| 9 | `rt upper abdominal pain` | `urine r/m/e` | 5 | 100.0% | 9.84x |
| 10 | `severe headache` | `ct scan brain` | 5 | 22.7% | 9.59x |

### 4.2 C/C List -> Diagnosis (Top 20 by `P(target | CC)`)
| Rank | Chief Complaint (`CC`) | Target | Support | Count(`CC`) | `P(target \| CC)` | Lift |
|---:|---|---|---:|---:|---:|---:|
| 1 | `rt upper abdominal pain` | `a.cholecystitis` | 5 | 5 | 100.0% | 400.88x |
| 2 | `uncontrolled dm` | `htn + dm` | 6 | 7 | 85.7% | 7.39x |
| 3 | `low back pain - radiate to lt lower limb` | `lumbosacralradiculopathy-lt` | 8 | 12 | 66.7% | 85.52x |
| 4 | `memory impairment - gradually progressive` | `dementia` | 10 | 15 | 66.7% | 17.52x |
| 5 | `htn` | `htn + dm` | 6 | 9 | 66.7% | 5.75x |
| 6 | `dry mouth` | `htn + dm` | 5 | 9 | 55.6% | 4.79x |
| 7 | `low back pain radiating to right lower limb` | `lumbosacralradiculopathy-rt` | 6 | 11 | 54.5% | 62.47x |
| 8 | `tremor body` | `dyslipidaemia` | 6 | 11 | 54.5% | 9.02x |
| 9 | `neck pain - radiate along lt upper limb` | `cervical radiculopathy (lt)` | 10 | 19 | 52.6% | 93.77x |
| 10 | `known htn` | `htn (known)` | 30 | 59 | 50.8% | 4.58x |
| 11 | `low back pain - radiate to rt lower limb` | `lumbosacralradiculopathy-rt` | 9 | 18 | 50.0% | 57.27x |
| 12 | `low back pain without radiation` | `low back pain- under evaluation` | 5 | 10 | 50.0% | 19.32x |
| 13 | `known dm` | `dm (a1c- %)` | 19 | 38 | 50.0% | 15.27x |
| 14 | `known dm, htn` | `htn + dm` | 20 | 41 | 48.8% | 4.21x |
| 15 | `headache severe` | `headache under evaluation` | 7 | 15 | 46.7% | 5.85x |
| 16 | `forgetfulness` | `dementia` | 13 | 28 | 46.4% | 12.20x |
| 17 | `anxiety` | `gad` | 6 | 14 | 42.9% | 14.17x |
| 18 | `headache intermittent` | `headache under evaluation` | 29 | 68 | 42.6% | 5.34x |
| 19 | `sleep well` | `headache under evaluation` | 10 | 24 | 41.7% | 5.22x |
| 20 | `leg swelling` | `htn (known)` | 6 | 15 | 40.0% | 3.60x |

### 4.2 C/C List -> Diagnosis (Top 10 Highest-Lift Specific Pairs)
| Rank | Chief Complaint (`CC`) | Target | Support | `P(target \| CC)` | Lift |
|---:|---|---|---:|---:|---:|
| 1 | `rt upper abdominal pain` | `a.cholecystitis` | 5 | 100.0% | 400.88x |
| 2 | `neck pain - radiate along lt upper limb` | `cervical radiculopathy (lt)` | 10 | 52.6% | 93.77x |
| 3 | `low back pain - radiate to lt lower limb` | `lumbosacralradiculopathy-lt` | 8 | 66.7% | 85.52x |
| 4 | `low back pain radiating to right lower limb` | `lumbosacralradiculopathy-rt` | 6 | 54.5% | 62.47x |
| 5 | `low back pain - radiate to rt lower limb` | `lumbosacralradiculopathy-rt` | 9 | 50.0% | 57.27x |
| 6 | `neck pain - radiate along rt upper limb` | `cervical radiculopathy (rt)` | 5 | 22.7% | 31.69x |
| 7 | `no tinnitus` | `vertigo- under evaluation` | 6 | 13.0% | 23.24x |
| 8 | `forgetfulness` | `early dementia` | 5 | 17.9% | 21.21x |
| 9 | `no hearing loss` | `vertigo- under evaluation` | 5 | 10.9% | 19.37x |
| 10 | `low back pain without radiation` | `low back pain- under evaluation` | 5 | 50.0% | 19.32x |

## 5. Data-Driven `GUIDED` Slot Discovery

- **Total C/C entries (Mining Split):** 7,166
- **Qualified C/C entries** (`>= 4 words`, modifier/laterality/site/duration keyword, or structured `Duration`/`Onset`/`Progression`/`Remarks` populated): **2,926 (40.8%)**
- **Entries using structured metadata fields** (`Duration`/`Onset`/`Progression`/`Remarks`): **376**

### Top 15 Clinical Roots Requiring `GUIDED` Slot Templates
| Rank | Clinical Root | Total C/C | Qualified | Qual. % | Structured Meta | Dominant Modifier Slots | Representative Raw Examples |
|---:|---|---:|---:|---:|---:|---|---|
| 1 | **joint / limb / body pain** | 567 | 370 | 65.3% | 38 | site/region (279), laterality (225), duration/course (21), radiation (13) | `Cramp in lower limbs`; `Rt upper limb pain`; `Lt shoulder pain` |
| 2 | **headache** | 830 | 351 | 42.3% | 72 | duration/course (168), severity/quality (73), laterality (57), site/region (49) | `Headache intermittent`; `Severe headache`; `Headache severe` |
| 3 | **dizziness / vertigo** | 554 | 216 | 39.0% | 32 | duration/course (140), site/region (13), laterality (9), onset/progression (3) | `Imbalance on standing and walking`; `Dizziness with imbalance during standing and walking`; `Vertigo [remarks=Episodic]` |
| 4 | **low back pain** | 315 | 202 | 64.1% | 18 | site/region (198), laterality (123), radiation (90), duration/course (12) | `Low back pain - radiate to Rt lower limb`; `Low back pain - radiate to Lt lower limb`; `Low back pain radiating to right lower limb` |
| 5 | **seizure / convulsion** | 198 | 156 | 78.8% | 15 | duration/course (40), site/region (14), laterality (5), severity/quality (1) | `Repeated convulsion with LOC`; `Convulsion recurrent persisted for 1 hour`; `Convulsions repeated with LOC` |
| 6 | **weakness** | 244 | 133 | 54.5% | 17 | laterality (95), site/region (61), duration/course (50), onset/progression (6) | `Lower limb weakness`; `Rt sided weakness`; `Lt sided weakness` |
| 7 | **tingling / paresthesia** | 128 | 124 | 96.9% | 7 | site/region (97), laterality (69), severity/quality (49), duration/course (5) | `Tingling & numbness in extremities`; `Paresthesia over distal upper extremities`; `Paresthesia over distal lower extremities` |
| 8 | **neck pain** | 266 | 102 | 38.3% | 12 | site/region (102), laterality (70), radiation (18), duration/course (5) | `Neck pain - radiate along Rt upper limb`; `Neck pain - radiate along Lt upper limb`; `Neck pain [remarks=Radiate along Lt upper limb]` |
| 9 | **memory / cognitive** | 184 | 58 | 31.5% | 16 | duration/course (25), onset/progression (9) | `Memory impairment - gradually progressive.`; `Memory impairment [progression=Gradually progressive]`; `Memory impairment [remarks=-]` |
| 10 | **tinnitus / hearing** | 210 | 54 | 25.7% | 10 | laterality (27), site/region (6), duration/course (3), onset/progression (1) | `Tinnitus [remarks=+]`; `No hearing loss, No tinnitus`; `Hearing loss + LT` |
| 11 | **burning sensation** | 83 | 54 | 65.1% | 1 | severity/quality (54), site/region (43), laterality (22), duration/course (1) | `Burning sensation whole body`; `Burning lower extremities below knee`; `No improvement of burning  lt side` |
| 12 | **tremor / shaking** | 123 | 52 | 42.3% | 10 | site/region (40), laterality (13), duration/course (6) | `Tremor head, Hands , Fingers`; `Hand tremor [remarks=Fingers]`; `Tremor hands , Fingers  - improved` |
| 13 | **bowel / bladder** | 103 | 39 | 37.9% | 1 | duration/course (1) | `No Incontinence of bowel and bladder`; `Incontinence of bowel and bladder`; `Freq./urgency of micturition` |
| 14 | **gait / walking difficulty** | 86 | 32 | 37.2% | 6 | site/region (13), duration/course (8), laterality (4), severity/quality (2) | `H/O Accedental Fall but no trauma on the head`; `H/O fall December/24`; `Claudication pain - affecting rt lower limb` |
| 15 | **speech / swallowing** | 63 | 27 | 42.9% | 11 | duration/course (14), onset/progression (4), laterality (1), site/region (1) | `Speech difficulty - 3 days`; `Slurred speech [remarks=As before meal sequelae of old stroke]`; `Voice change - for 1and 1/2 months, Gradually improving.( H/O delayed mile stone mainly speech.)-` |

## 6. 2-Doctor Overlap vs. Personal Habit Check

> [!NOTE]
> The current export (`prescriptionData.json`) contains **1 doctor** (`642decba-dbbf-492e-b14f-f40d9ab1af7e`). Doctor 1 vs. Doctor 2 overlap will populate automatically once Doctor 2's prescriptions are added and `scripts/opd_eda.py` is re-run.
> As an interim personal-habit stability check, the table below compares **Early 50% vs. Late 50%** of this doctor's mining split:
> - Group A: Early 50% (2024-10-21 to 2026-03-16, n=1603)
> - Group B: Late 50% (2026-03-16 to 2026-09-12, n=1604)

| Section | Vocab A | Vocab B | Shared Vocab | Jaccard Similarity | Top-50 Shared | Top-50 Overlap % |
|---|---:|---:|---:|---:|---:|---:|
| **C/C List** | 1,630 | 1,683 | 326 | 10.9% | 38 / 50 | 76.0% |
| **Medical History** | 380 | 427 | 82 | 11.3% | 29 / 50 | 58.0% |
| **On Examination** | 329 | 600 | 110 | 13.4% | 30 / 50 | 60.0% |
| **Investigation** | 242 | 399 | 133 | 26.2% | 39 / 50 | 78.0% |
| **Diagnosis** | 567 | 618 | 241 | 25.5% | 38 / 50 | 76.0% |
