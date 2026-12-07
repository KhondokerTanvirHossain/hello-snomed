import type {
  CommittedEncounterItem,
  GuidedPromotionRule,
  GuidedTemplate,
  SlotCode,
  UiContext,
} from "../types/search";

export const DURATION_LABELS: Record<string, string> = {
  "2h": "2 hours",
  "1d": "1 day",
  "3d": "3 days",
  "5d": "5 days",
  "1w": "1 week",
  "1m": "1 month",
  "6m": "6 months",
  "1y": "1 year",
  "3y": "3 years",
  "5y": "5 years",
  "10y": "10 years",
};

export const DURATION_UNITS = ["Hours", "Days", "Weeks", "Months", "Year"] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

export const TIER2_ONSET_OPTS = ["Sudden", "Gradual", "Intermittent"] as const;
export const TIER2_SEVERITY_OPTS = ["Mild", "Moderate", "Severe"] as const;

export const DURATION_OPTS = ["2h", "1d", "3d", "1w", "1m"] as const;
export const CHRONIC_YEAR_OPTS = ["1y", "3y", "5y", "10y"] as const;
export const CHRONIC_STATUS_OPTS = ["Known", "Resolved"] as const;
export const CHRONIC_CONTROL_OPTS = ["Controlled", "Uncontrolled"] as const;
export const SURGICAL_YEAR_OPTS = ["2026", "2025", "2024", ">3y ago", ">5y ago"] as const;
export const ALLERGY_REACTION_OPTS = ["Rash", "Anaphylaxis", "Breathing difficulty", "Itching"] as const;
export const ALLERGY_SEVERITY_OPTS = ["Mild", "Moderate", "Severe"] as const;
export const FAMILY_RELATIVE_OPTS = ["Father", "Mother", "Sibling", "Grandparent"] as const;
export const SOCIAL_STATUS_OPTS = ["Current", "Ex", "Never"] as const;

export const LATERALITY_SCTIDS = new Set(["7771000", "24028007", "51440002"]);

export const OE_SYSTEM_LABELS: Record<string, string> = {
  GENERAL: "General",
  CARDIOVASCULAR: "Cardiovascular",
  RESPIRATORY: "Respiratory",
  ABDOMINAL: "Abdominal",
  NEUROLOGICAL: "Neurological",
  LOCOMOTOR: "Locomotor",
  UROGENITAL: "Urogenital",
};

export function formatDurationLabel(raw: string | null | undefined): string {
  if (!raw) return "";
  if (DURATION_LABELS[raw]) return DURATION_LABELS[raw];
  return raw;
}

export function formatDurationFromNumUnit(num: number, unit: DurationUnit): string {
  const n = Math.max(1, Math.min(99, Math.round(num)));
  const singular: Record<DurationUnit, string> = {
    Hours: "hour",
    Days: "day",
    Weeks: "week",
    Months: "month",
    Year: "year",
  };
  const plural: Record<DurationUnit, string> = {
    Hours: "hours",
    Days: "days",
    Weeks: "weeks",
    Months: "months",
    Year: "years",
  };
  return `${n} ${n === 1 ? singular[unit] : plural[unit]}`;
}

export function parseDurationNumUnit(raw: string | null | undefined): {
  num: number;
  unit: DurationUnit;
} {
  if (!raw) return { num: 3, unit: "Days" };
  const expanded = (DURATION_LABELS[raw] || raw).trim().toLowerCase();
  const match = expanded.match(/^(\d+)\s*([a-z]+)/);
  if (!match) return { num: 3, unit: "Days" };
  const num = Math.max(1, parseInt(match[1], 10) || 1);
  const u = match[2];
  if (u.startsWith("h")) return { num, unit: "Hours" };
  if (u.startsWith("w")) return { num, unit: "Weeks" };
  if (u.startsWith("m")) return { num, unit: "Months" };
  if (u.startsWith("y")) return { num, unit: "Year" };
  return { num, unit: "Days" };
}

/**
 * Mutually exclusive clinical slot guard:
 * "localized lumbar" cannot coexist with "radiating / radicular".
 */
export function applyMutuallyExclusiveSlotGuard(
  prevSite: string | null,
  prevCause: string | null,
  nextSite: string | null,
  nextCause: string | null
): { site: string | null; cause: string | null } {
  let site = nextSite;
  let cause = nextCause;

  const siteChanged = nextSite !== prevSite;
  const causeChanged = nextCause !== prevCause;

  const isLocalized = (val: string | null) =>
    Boolean(val && val.toLowerCase().includes("localized lumbar"));
  const isRadiating = (val: string | null) =>
    Boolean(
      val &&
        (val.toLowerCase().includes("radiat") ||
          val.toLowerCase().includes("radicular"))
    );

  if (siteChanged && isLocalized(site) && isRadiating(cause)) {
    cause = null;
  }
  if (causeChanged && isRadiating(cause) && isLocalized(site)) {
    site = null;
  }
  return { site, cause };
}

function oeLateralityLabel(sctid: string): string {
  if (sctid === "7771000") return "Left";
  if (sctid === "24028007") return "Right";
  if (sctid === "51440002") return "Bilateral";
  return sctid;
}

function oeLateralityFsn(sctid: string): string | null {
  if (sctid === "7771000") return "Left (qualifier value)";
  if (sctid === "24028007") return "Right (qualifier value)";
  if (sctid === "51440002") return "Right and left (qualifier value)";
  return null;
}

function stripFsnTag(fsn: string): string {
  const open = fsn.lastIndexOf("(");
  return open > 0 ? fsn.slice(0, open).trim() : fsn;
}

export function fhirTargetFor(
  secKey: UiContext,
  item?: Pick<CommittedEncounterItem, "fhirResource" | "historyCategory">
): string {
  if (item?.fhirResource) return item.fhirResource;
  if (secKey === "MEDICAL_HISTORY") {
    switch (item?.historyCategory) {
      case "SURGICAL":
        return "Procedure";
      case "ALLERGY":
        return "AllergyIntolerance";
      case "FAMILY":
        return "FamilyMemberHistory";
      case "SOCIAL":
        return "Observation";
      default:
        return "Condition";
    }
  }
  if (secKey === "INVESTIGATION") return "ServiceRequest";
  if (secKey === "ON_EXAMINATION") return "Observation";
  return "Condition";
}

export function resolveLexicalPromotion(
  tpl: GuidedTemplate | undefined,
  site: string | null,
  cause: string | null
): GuidedPromotionRule | null {
  if (!tpl || !tpl.promotions || tpl.promotions.length === 0) return null;
  const sLow = site?.trim().toLowerCase() || null;
  const cLow = cause?.trim().toLowerCase() || null;

  for (const p of tpl.promotions) {
    if (
      p.site &&
      p.cause &&
      sLow &&
      cLow &&
      p.site.toLowerCase() === sLow &&
      p.cause.toLowerCase() === cLow
    ) {
      return p;
    }
  }
  for (const p of tpl.promotions) {
    if (p.site && !p.cause && sLow && p.site.toLowerCase() === sLow) {
      return p;
    }
    if (!p.site && p.cause && cLow && p.cause.toLowerCase() === cLow) {
      return p;
    }
  }
  return null;
}

export function buildPartOfSpeechCodes(
  item: CommittedEncounterItem,
  slotCatalog: Record<string, SlotCode[]>
): SlotCode[] {
  if (item.isFreeText) return [];
  const list: SlotCode[] = [];
  const rootId = item.rootConceptId || item.conceptId;
  const rootLabel = item.rootLabel || item.preferredTerm;
  if (rootId) {
    list.push({
      role: "Root",
      conceptId: rootId,
      label: rootLabel,
      fsn: item.fsn,
    });
  }
  const append = (role: string, val: string | null | undefined) => {
    if (!val) return;
    const mapped = slotCatalog[val.trim().toLowerCase()];
    if (mapped) {
      for (const sc of mapped) {
        const resolvedRole = LATERALITY_SCTIDS.has(sc.conceptId)
          ? "Laterality"
          : role;
        list.push({
          role: resolvedRole,
          conceptId: sc.conceptId,
          label: sc.label,
          fsn: sc.fsn,
        });
      }
    }
  };
  append("Laterality", item.laterality);
  if (
    item.lateralitySctid &&
    !list.some((sc) => sc.conceptId === item.lateralitySctid)
  ) {
    list.push({
      role: "Laterality",
      conceptId: item.lateralitySctid,
      label: oeLateralityLabel(item.lateralitySctid),
      fsn: oeLateralityFsn(item.lateralitySctid),
    });
  }
  if (item.secondarySctid) {
    const secRoleLabel =
      item.secondaryRole === "finding_site"
        ? "Finding site"
        : item.secondaryRole === "qualifier"
        ? "Qualifier"
        : item.secondaryRole === "co_code"
        ? "Co-code"
        : "Secondary";
    list.push({
      role: secRoleLabel,
      conceptId: item.secondarySctid,
      label: item.secondaryFsn ? stripFsnTag(item.secondaryFsn) : item.secondarySctid,
      fsn: item.secondaryFsn || null,
    });
  }
  append("Site", item.site);
  append("Cause/Course", item.cause);
  append("Reaction", item.reaction);
  append("Relative", item.relative);
  append("Severity", item.severity);
  if (item.onset) {
    append("Onset", item.onset);
  }
  if (item.duration) {
    list.push({
      role: "Onset (FHIR)",
      conceptId: "onsetString",
      label: formatDurationLabel(item.duration),
      fsn: "FHIR R4 Condition.onsetString",
    });
  }
  if (item.procedureYear) {
    list.push({
      role: "Performed (FHIR)",
      conceptId: "performedString",
      label: item.procedureYear,
      fsn: "FHIR R4 Procedure.performedString",
    });
  }
  return list;
}

export function buildPlainSentence(
  item: CommittedEncounterItem,
  tpl?: GuidedTemplate
): string {
  if (item.isFreeText) {
    return item.remarks ? `${item.preferredTerm} (${item.remarks})` : item.preferredTerm;
  }
  const rootLabel = item.rootLabel || item.preferredTerm;

  if (item.uiContext === "MEDICAL_HISTORY") {
    const cat = item.historyCategory || "CHRONIC";
    if (cat === "SURGICAL") {
      return `S/P ${rootLabel}${item.procedureYear ? ` (${item.procedureYear})` : ""}`;
    }
    if (cat === "ALLERGY") {
      if (item.conceptId === "409137002") {
        return rootLabel;
      }
      const parts = [`Allergy to ${rootLabel}`];
      if (item.reaction) parts.push(`— ${item.reaction.toLowerCase()}`);
      if (item.severity) parts.push(`(${item.severity.toLowerCase()})`);
      return parts.join(" ");
    }
    if (cat === "FAMILY") {
      const prefix = rootLabel.toLowerCase().startsWith("family history")
        ? rootLabel
        : `Family history of ${rootLabel}`;
      return `${prefix}${item.relative ? ` (${item.relative})` : ""}`;
    }
    if (cat === "SOCIAL") {
      const status = item.status ? `${item.status} ` : "";
      return `${status}${rootLabel}`;
    }
    const parts: string[] = [];
    if (item.status) parts.push(item.status);
    parts.push(rootLabel);
    if (item.duration) {
      parts.push(`for ${formatDurationLabel(item.duration)}`);
    }
    if (item.controlStatus) {
      parts.push(`(${item.controlStatus.toLowerCase()})`);
    }
    if (item.remarks) {
      parts.push(`— ${item.remarks}`);
    }
    return parts.join(" ");
  }

  if (item.uiContext === "ON_EXAMINATION") {
    const parts: string[] = [rootLabel];
    if (item.site) parts.push(`— ${item.site}`);
    if (item.cause) {
      const causePrefix = tpl?.causeLabel ? `${tpl.causeLabel}: ` : "";
      parts.push(`· ${causePrefix}${item.cause}`);
    }
    if (item.laterality) parts.push(`(${item.laterality})`);
    if (item.remarks) parts.push(`— ${item.remarks}`);
    return parts.join(" ");
  }

  const parts: string[] = [];
  if (tpl && !tpl.hasBuiltInLaterality && item.laterality) {
    parts.push(item.laterality);
  }
  const rootText =
    parts.length > 0
      ? rootLabel.charAt(0).toLowerCase() + rootLabel.slice(1)
      : rootLabel;
  parts.push(rootText);

  if (tpl && item.site) {
    const prep =
      item.site.toLowerCase().startsWith("localized") ? "—" : tpl.sitePrep || "";
    if (prep) parts.push(prep);
    parts.push(item.site);
  }

  if (tpl && item.cause) {
    const prep = tpl.causePrep || "";
    parts.push(prep ? `${prep} ${item.cause}` : `· ${item.cause}`);
  }

  if (item.onset) {
    parts.push(`· ${item.onset.toLowerCase()} onset`);
  }

  if (item.severity) {
    parts.push(`· ${item.severity}`);
  }

  if (item.duration) {
    parts.push(`for ${formatDurationLabel(item.duration)}`);
  }

  if (item.status && item.uiContext === "DIAGNOSIS") {
    parts.push(`(${item.status})`);
  }

  if (item.remarks) {
    parts.push(`— ${item.remarks}`);
  }

  return parts.join(" ");
}
