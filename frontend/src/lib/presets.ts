import type {
  CommittedEncounterItem,
  UiContext,
  VitalsState,
} from "../types/search";

export type EncounterMap = Record<UiContext, CommittedEncounterItem[]>;

export interface ScenarioPreset {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  targetTab: UiContext;
  encounter: EncounterMap;
  vitals: VitalsState;
}

export interface VoiceStagedDraft {
  transcript: string;
  uiContext: UiContext;
  conceptId: string;
  rootConceptId: string;
  rootLabel: string;
  preferredTerm: string;
  fsn: string;
  semanticTag: string;
  site?: string | null;
  cause?: string | null;
  laterality?: string | null;
  duration?: string | null;
  severity?: string | null;
  onset?: string | null;
  historyCategory?: string | null;
  oeSystem?: string | null;
}

export const EMPTY_VITALS: VitalsState = {
  pulse: "",
  bp: "",
  temp: "",
  rr: "",
  wt: "",
  ht: "",
};

export function createEmptyEncounter(): EncounterMap {
  return {
    CHIEF_COMPLAINT: [],
    MEDICAL_HISTORY: [],
    ON_EXAMINATION: [],
    INVESTIGATION: [],
    DIAGNOSIS: [],
  };
}

function makeItem(
  partial: Partial<CommittedEncounterItem> & {
    id: string;
    conceptId: string | null;
    rootLabel: string;
    preferredTerm: string;
    uiContext: UiContext;
  }
): CommittedEncounterItem {
  return {
    rootConceptId: partial.rootConceptId ?? partial.conceptId,
    freeText: partial.freeText ?? null,
    isFreeText: partial.isFreeText ?? false,
    semanticTag: partial.semanticTag ?? "finding",
    fsn: partial.fsn ?? `${partial.preferredTerm} (finding)`,
    historyCategory: partial.historyCategory ?? null,
    oeSystem: partial.oeSystem ?? null,
    lateralitySctid: partial.lateralitySctid ?? null,
    secondarySctid: partial.secondarySctid ?? null,
    secondaryRole: partial.secondaryRole ?? null,
    secondaryFsn: partial.secondaryFsn ?? null,
    fhirResource: partial.fhirResource ?? null,
    site: partial.site ?? null,
    cause: partial.cause ?? null,
    laterality: partial.laterality ?? null,
    duration: partial.duration ?? null,
    severity: partial.severity ?? null,
    onset: partial.onset ?? null,
    remarks: partial.remarks ?? null,
    status: partial.status ?? null,
    reaction: partial.reaction ?? null,
    relative: partial.relative ?? null,
    procedureYear: partial.procedureYear ?? null,
    controlStatus: partial.controlStatus ?? null,
    partOfSpeechCodes: partial.partOfSpeechCodes ?? [],
    nextHops: partial.nextHops ?? [],
    selectedRank: partial.selectedRank ?? 1,
    usageBoost: partial.usageBoost ?? 0,
    committedAt: partial.committedAt ?? new Date().toISOString(),
    ...partial,
  };
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: "empty",
    label: "Empty Visit",
    shortLabel: "Empty Visit",
    description: "Clean blank consultation ready for live entry.",
    targetTab: "CHIEF_COMPLAINT",
    encounter: createEmptyEncounter(),
    vitals: { ...EMPTY_VITALS },
  },
  {
    id: "uc1",
    label: "UC-1 · Low Back Pain",
    shortLabel: "UC-1 · Low Back Pain",
    description: "Mechanical low back pain lexical promotion + lumbar MRI + radiculopathy.",
    targetTab: "CHIEF_COMPLAINT",
    encounter: {
      ...createEmptyEncounter(),
      CHIEF_COMPLAINT: [
        makeItem({
          id: "preset-uc1-lbp",
          conceptId: "279040009",
          rootConceptId: "279039007",
          rootLabel: "Low back pain",
          preferredTerm: "Mechanical low back pain",
          fsn: "Mechanical low back pain (finding)",
          semanticTag: "finding",
          uiContext: "CHIEF_COMPLAINT",
          site: "localized lumbar",
          cause: "mechanical",
          duration: "2 weeks",
          severity: "Moderate",
          nextHops: [
            {
              targetSection: "DIAGNOSIS",
              tag: "[Dx]",
              conceptId: "2415007",
              displayLabel: "Lumbosacral radiculopathy",
              fsn: "Lumbosacral radiculopathy (disorder)",
            },
            {
              targetSection: "INVESTIGATION",
              tag: "[Inv]",
              conceptId: "241648005",
              displayLabel: "MRI of lumbar spine",
              fsn: "Magnetic resonance imaging of lumbar spine (procedure)",
            },
          ],
        }),
      ],
      INVESTIGATION: [
        makeItem({
          id: "preset-uc1-mri",
          conceptId: "241648005",
          rootLabel: "MRI of lumbar spine",
          preferredTerm: "MRI of lumbar spine",
          fsn: "Magnetic resonance imaging of lumbar spine (procedure)",
          semanticTag: "procedure",
          uiContext: "INVESTIGATION",
          fhirResource: "ServiceRequest",
        }),
      ],
    },
    vitals: { pulse: "78", bp: "124/80", temp: "98.4", rr: "16", wt: "72", ht: "174" },
  },
  {
    id: "uc2",
    label: "UC-2 · Foreign Body",
    shortLabel: "UC-2 · Foreign Body",
    description: "Pediatric nasal obstruction promoted to Foreign body in nose.",
    targetTab: "CHIEF_COMPLAINT",
    encounter: {
      ...createEmptyEncounter(),
      CHIEF_COMPLAINT: [
        makeItem({
          id: "preset-uc2-nose",
          conceptId: "74699008",
          rootConceptId: "232209000",
          rootLabel: "Nasal obstruction",
          preferredTerm: "Foreign body in nose",
          fsn: "Foreign body in nose (disorder)",
          semanticTag: "disorder",
          uiContext: "CHIEF_COMPLAINT",
          site: "nose",
          cause: "foreign body",
          laterality: "Right",
          lateralitySctid: "24028007",
          duration: "2 hours",
        }),
      ],
    },
    vitals: { pulse: "102", bp: "100/66", temp: "98.6", rr: "20", wt: "18", ht: "108" },
  },
  {
    id: "uc3",
    label: "UC-3 · Headache → MRI",
    shortLabel: "UC-3 · Headache → MRI",
    description: "Headache stays unpromoted in C/C; Migraine in Dx + MRI of brain (816077007) in Inv.",
    targetTab: "CHIEF_COMPLAINT",
    encounter: {
      ...createEmptyEncounter(),
      CHIEF_COMPLAINT: [
        makeItem({
          id: "preset-uc3-ha",
          conceptId: "25064002",
          rootConceptId: "25064002",
          rootLabel: "Headache",
          preferredTerm: "Headache",
          fsn: "Headache (finding)",
          semanticTag: "finding",
          uiContext: "CHIEF_COMPLAINT",
          site: "frontal",
          duration: "3 days",
          severity: "Moderate",
          nextHops: [
            {
              targetSection: "DIAGNOSIS",
              tag: "[Dx]",
              conceptId: "37796009",
              displayLabel: "Migraine",
              fsn: "Migraine (disorder)",
            },
            {
              targetSection: "INVESTIGATION",
              tag: "[Inv]",
              conceptId: "816077007",
              displayLabel: "MRI of brain",
              fsn: "Magnetic resonance imaging of brain (procedure)",
            },
          ],
        }),
      ],
      INVESTIGATION: [
        makeItem({
          id: "preset-uc3-mri-brain",
          conceptId: "816077007",
          rootLabel: "MRI of brain",
          preferredTerm: "MRI of brain",
          fsn: "Magnetic resonance imaging of brain (procedure)",
          semanticTag: "procedure",
          uiContext: "INVESTIGATION",
          fhirResource: "ServiceRequest",
        }),
      ],
      DIAGNOSIS: [
        makeItem({
          id: "preset-uc3-migraine",
          conceptId: "37796009",
          rootLabel: "Migraine",
          preferredTerm: "Migraine",
          fsn: "Migraine (disorder)",
          semanticTag: "disorder",
          uiContext: "DIAGNOSIS",
          status: "Provisional",
          fhirResource: "Condition",
        }),
      ],
    },
    vitals: { pulse: "74", bp: "118/76", temp: "98.2", rr: "16", wt: "64", ht: "168" },
  },
  {
    id: "uc4",
    label: "UC-4 · HTN + DM + NKDA",
    shortLabel: "UC-4 · HTN + DM + NKDA",
    description: "Compound HTN + DM expansion + History of stroke (275526006) + NKDA.",
    targetTab: "MEDICAL_HISTORY",
    encounter: {
      ...createEmptyEncounter(),
      MEDICAL_HISTORY: [
        makeItem({
          id: "preset-uc4-htn",
          conceptId: "38341003",
          rootLabel: "Hypertension",
          preferredTerm: "Hypertension",
          fsn: "Hypertensive disorder, systemic arterial (disorder)",
          semanticTag: "disorder",
          uiContext: "MEDICAL_HISTORY",
          historyCategory: "CHRONIC",
          status: "Known",
          duration: "5 years",
          controlStatus: "Controlled",
          fhirResource: "Condition",
        }),
        makeItem({
          id: "preset-uc4-dm",
          conceptId: "73211009",
          rootLabel: "Diabetes mellitus",
          preferredTerm: "Diabetes mellitus",
          fsn: "Diabetes mellitus (disorder)",
          semanticTag: "disorder",
          uiContext: "MEDICAL_HISTORY",
          historyCategory: "CHRONIC",
          status: "Known",
          duration: "3 years",
          controlStatus: "Controlled",
          fhirResource: "Condition",
        }),
        makeItem({
          id: "preset-uc4-stroke",
          conceptId: "275526006",
          rootLabel: "History of stroke",
          preferredTerm: "History of cerebrovascular accident",
          fsn: "History of cerebrovascular accident (situation)",
          semanticTag: "situation",
          uiContext: "MEDICAL_HISTORY",
          historyCategory: "CHRONIC",
          fhirResource: "Condition",
        }),
        makeItem({
          id: "preset-uc4-nkda",
          conceptId: "409137002",
          rootLabel: "No known drug allergy (NKDA)",
          preferredTerm: "No known drug allergy",
          fsn: "No known drug allergy (situation)",
          semanticTag: "situation",
          uiContext: "MEDICAL_HISTORY",
          historyCategory: "ALLERGY",
          fhirResource: "AllergyIntolerance",
        }),
      ],
    },
    vitals: { pulse: "82", bp: "138/86", temp: "98.4", rr: "16", wt: "76", ht: "171" },
  },
  {
    id: "uc5",
    label: "UC-5 · Exam + Vitals",
    shortLabel: "UC-5 · Exam + Vitals",
    description: "General & Systemic On-Examination (Pallor 398979000 + Bilateral pedal edema) + Vitals.",
    targetTab: "ON_EXAMINATION",
    encounter: {
      ...createEmptyEncounter(),
      ON_EXAMINATION: [
        makeItem({
          id: "preset-uc5-pallor",
          conceptId: "398979000",
          rootLabel: "Pallor",
          preferredTerm: "Pale complexion",
          fsn: "Pale complexion (finding)",
          semanticTag: "finding",
          uiContext: "ON_EXAMINATION",
          oeSystem: "GENERAL",
          site: "mild (+)",
          fhirResource: "Observation",
        }),
        makeItem({
          id: "preset-uc5-edema",
          conceptId: "267038008",
          rootLabel: "Pedal edema",
          preferredTerm: "Edema of lower extremity",
          fsn: "Edema of lower extremity (finding)",
          semanticTag: "finding",
          uiContext: "ON_EXAMINATION",
          oeSystem: "CARDIOVASCULAR",
          laterality: "Bilateral",
          lateralitySctid: "51440002",
          fhirResource: "Observation",
        }),
      ],
    },
    vitals: { pulse: "92", bp: "132/84", temp: "99.1", rr: "18", wt: "68", ht: "169" },
  },
];

export const VOICE_SAMPLE_SCRIPTS: { label: string; text: string }[] = [
  {
    label: "Low back pain · 2 wks",
    text: "Severe localized lumbar low back pain mechanical for 2 weeks",
  },
  {
    label: "Headache · 3 days",
    text: "Moderate frontal headache sudden onset for 3 days",
  },
  {
    label: "Chest pain · 2 hrs",
    text: "Severe retrosternal chest pain sudden onset for 2 hours",
  },
  {
    label: "Loose motion · 3 days",
    text: "Loose motion watery for 3 days",
  },
];

/**
 * Deterministic voice-to-slot parser for staging bar.
 * Never displays SNOMED codes to the clinician; only parses clean clinical slots.
 */
export function parseVoiceTranscript(
  rawText: string,
  activeContext: UiContext
): VoiceStagedDraft {
  const t = rawText.trim();
  const low = t.toLowerCase();

  let duration: string | null = null;
  const durMatch = low.match(
    /(\d+)\s*(hours?|hrs?|days?|weeks?|wks?|months?|mos?|years?|yrs?)/
  );
  if (durMatch) {
    const n = parseInt(durMatch[1], 10);
    const u = durMatch[2];
    if (u.startsWith("h")) duration = `${n} ${n === 1 ? "hour" : "hours"}`;
    else if (u.startsWith("d")) duration = `${n} ${n === 1 ? "day" : "days"}`;
    else if (u.startsWith("w")) duration = `${n} ${n === 1 ? "week" : "weeks"}`;
    else if (u.startsWith("m")) duration = `${n} ${n === 1 ? "month" : "months"}`;
    else if (u.startsWith("y")) duration = `${n} ${n === 1 ? "year" : "years"}`;
  }

  let severity: string | null = null;
  if (low.includes("severe")) severity = "Severe";
  else if (low.includes("moderate")) severity = "Moderate";
  else if (low.includes("mild")) severity = "Mild";

  let onset: string | null = null;
  if (low.includes("sudden")) onset = "Sudden";
  else if (low.includes("gradual")) onset = "Gradual";
  else if (low.includes("intermittent")) onset = "Intermittent";

  let laterality: string | null = null;
  if (low.includes("bilateral") || low.includes("both")) laterality = "Bilateral";
  else if (low.includes("left")) laterality = "Left";
  else if (low.includes("right")) laterality = "Right";

  if (low.includes("back pain") || low.includes("lumbar")) {
    const site = low.includes("localized") || low.includes("lumbar") ? "localized lumbar" : null;
    const cause = low.includes("mechanical")
      ? "mechanical"
      : low.includes("radiat")
      ? "radiating / radicular"
      : null;
    return {
      transcript: t,
      uiContext: activeContext,
      conceptId: site === "localized lumbar" && cause === "mechanical" ? "279040009" : "279039007",
      rootConceptId: "279039007",
      rootLabel: "Low back pain",
      preferredTerm:
        site === "localized lumbar" && cause === "mechanical"
          ? "Mechanical low back pain"
          : "Low back pain",
      fsn:
        site === "localized lumbar" && cause === "mechanical"
          ? "Mechanical low back pain (finding)"
          : "Low back pain (finding)",
      semanticTag: "finding",
      site,
      cause: site === "localized lumbar" && cause === "radiating / radicular" ? null : cause,
      laterality,
      duration,
      severity,
      onset,
    };
  }

  if (low.includes("headache")) {
    return {
      transcript: t,
      uiContext: activeContext,
      conceptId: "25064002",
      rootConceptId: "25064002",
      rootLabel: "Headache",
      preferredTerm: "Headache",
      fsn: "Headache (finding)",
      semanticTag: "finding",
      site: low.includes("frontal") ? "frontal" : low.includes("temporal") ? "temporal" : null,
      laterality,
      duration,
      severity,
      onset,
    };
  }

  if (low.includes("chest pain")) {
    return {
      transcript: t,
      uiContext: activeContext,
      conceptId: "29857009",
      rootConceptId: "29857009",
      rootLabel: "Chest pain",
      preferredTerm: "Chest pain",
      fsn: "Chest pain (finding)",
      semanticTag: "finding",
      site: low.includes("retrosternal") ? "retrosternal" : null,
      laterality,
      duration,
      severity,
      onset,
    };
  }

  if (low.includes("loose motion") || low.includes("diarr")) {
    return {
      transcript: t,
      uiContext: activeContext,
      conceptId: "62315008",
      rootConceptId: "62315008",
      rootLabel: "Diarrhea",
      preferredTerm: "Diarrhea",
      fsn: "Diarrhea (finding)",
      semanticTag: "finding",
      site: low.includes("watery") ? "watery" : null,
      duration,
      severity,
      onset,
    };
  }

  return {
    transcript: t,
    uiContext: activeContext,
    conceptId: "279039007",
    rootConceptId: "279039007",
    rootLabel: t.slice(0, 64),
    preferredTerm: t.slice(0, 64),
    fsn: `${t.slice(0, 64)} (finding)`,
    semanticTag: "finding",
    laterality,
    duration,
    severity,
    onset,
  };
}
