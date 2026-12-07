export type UiContext =
  | "CHIEF_COMPLAINT"
  | "MEDICAL_HISTORY"
  | "ON_EXAMINATION"
  | "INVESTIGATION"
  | "DIAGNOSIS";

export type HistoryCategory =
  | "ALL"
  | "CHRONIC"
  | "SURGICAL"
  | "ALLERGY"
  | "FAMILY"
  | "SOCIAL";

export type OeSystem =
  | "ALL"
  | "GENERAL"
  | "CARDIOVASCULAR"
  | "RESPIRATORY"
  | "ABDOMINAL"
  | "NEUROLOGICAL"
  | "LOCOMOTOR"
  | "UROGENITAL";

export type SearchMode = "PLAIN" | "GUIDED";
export type MatchTier = "EXACT" | "PREFIX" | "PHONETIC" | "FUZZY";

export interface ScoreBreakdown {
  mScore: number;
  refsetPrior: number;
  contextMultiplier: number;
  concisenessBoost: number;
  noiseFactor: number;
  staticPriorTerm: number;
  usageBoost: number;
  usageBoostTerm: number;
}

export interface SlotCode {
  role: string;
  conceptId: string;
  label: string;
  fsn: string | null;
}

export interface NextHop {
  targetSection: UiContext;
  tag: string;
  conceptId: string;
  displayLabel: string;
  fsn: string;
}

export interface QuickChip {
  conceptId: string;
  preferredTerm: string;
  displayLabel: string;
  semanticTag: string;
  fsn: string;
  hasGuidedSlots: boolean;
  pertinentNegative: boolean;
  historyCategory?: string | null;
  fhirResource?: string | null;
  sourceConceptId: string | null;
  sourceLabel: string | null;
}

export interface CompoundMacro {
  macroId: string;
  displayLabel: string;
  expandsTo: QuickChip[];
}

export interface MatchedConcept {
  conceptId: string;
  preferredTerm: string;
  displayLabel: string;
  fsn: string;
  semanticTag: string;
  matchTier: MatchTier;
  matchedSynonym: string | null;
  didYouMean: boolean;
  hasGuidedSlots: boolean;
  pertinentNegative: boolean;
  historyCategory?: string | null;
  fhirResource?: string | null;
  lateralitySctid?: string | null;
  secondarySctid?: string | null;
  secondaryRole?: string | null;
  secondaryFsn?: string | null;
  fhirTarget?: string | null;
  oeSystems?: string[];
  compoundExpandsTo: QuickChip[];
  l1Score: number;
  l2Score: number;
  usageBoost: number;
  scoreBreakdown: ScoreBreakdown | null;
}

export interface GuidedPromotionRule {
  site: string | null;
  cause: string | null;
  pairedConceptId: string;
  pairedLabel: string;
  pairedFsn: string;
}

export interface GuidedTemplate {
  rootConceptId: string;
  rootLabel: string;
  rootFsn: string;
  siteLabel: string;
  sitePrep: string;
  findingSite: string[];
  selectedSite: string | null;
  causeLabel: string;
  causePrep: string;
  possibleCauses: string[];
  selectedCause: string | null;
  hasBuiltInLaterality: boolean;
  laterality: string[];
  duration: string[];
  moreLabel: string;
  moreOptions: string[];
  promotions: GuidedPromotionRule[];
  nextHops: NextHop[];
  promotedConcept: MatchedConcept | null;
  partOfSpeechCodes: SlotCode[];
}

export interface GuidedCatalogResponse {
  templates: Record<string, GuidedTemplate>;
  slotSnomedCodes: Record<string, SlotCode[]>;
}

export interface SearchResponse {
  query: string;
  uiContext: UiContext;
  historyCategory?: HistoryCategory;
  oeSystem?: OeSystem;
  fhirResource?: string;
  mode: SearchMode;
  serverMs: number;
  l1Ms: number;
  l2Ms: number;
  totalL1Hits: number;
  l1CandidatesEvaluated: number;
  usedFuzzyFallback: boolean;
  matchedConcepts: MatchedConcept[];
  guidedTemplate: GuidedTemplate | null;
  nextSymptomChips: QuickChip[];
  crossSectionChips: QuickChip[];
  frequentChips: QuickChip[];
  pertinentNegativeChips: QuickChip[];
  compoundMacros: CompoundMacro[];
}

export interface CommitRequest {
  conceptId?: string | null;
  rootConceptId?: string | null;
  preferredTerm?: string | null;
  freeText?: string | null;
  selectedRank: number;
  uiContext: UiContext;
  historyCategory?: string | null;
  oeSystem?: string | null;
  lateralitySctid?: string | null;
  secondarySctid?: string | null;
  secondaryRole?: string | null;
  secondaryFsn?: string | null;
  fhirTarget?: string | null;
  site?: string | null;
  cause?: string | null;
  laterality?: string | null;
  duration?: string | null;
  severity?: string | null;
  status?: string | null;
  reaction?: string | null;
  relative?: string | null;
  procedureYear?: string | null;
}

export interface CommittedEncounterItem {
  id: string;
  conceptId: string | null;
  rootConceptId: string | null;
  rootLabel: string;
  preferredTerm: string;
  freeText: string | null;
  isFreeText: boolean;
  semanticTag: string | null;
  fsn: string | null;
  uiContext: UiContext;
  historyCategory?: string | null;
  oeSystem?: string | null;
  lateralitySctid?: string | null;
  secondarySctid?: string | null;
  secondaryRole?: string | null;
  secondaryFsn?: string | null;
  fhirResource?: string | null;
  site: string | null;
  cause: string | null;
  laterality: string | null;
  duration: string | null;
  severity: string | null;
  onset?: string | null;
  remarks?: string | null;
  status: string | null;
  reaction?: string | null;
  relative?: string | null;
  procedureYear?: string | null;
  controlStatus?: string | null;
  partOfSpeechCodes: SlotCode[];
  nextHops: NextHop[];
  selectedRank: number;
  usageBoost: number;
  committedAt: string;
}

export interface VitalsState {
  pulse: string;
  bp: string;
  temp: string;
  rr: string;
  wt: string;
  ht: string;
}
