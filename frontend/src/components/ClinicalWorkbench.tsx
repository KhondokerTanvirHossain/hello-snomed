"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CommitRequest,
  CommittedEncounterItem,
  CompoundMacro,
  GuidedCatalogResponse,
  GuidedTemplate,
  HistoryCategory,
  MatchedConcept,
  NextHop,
  OeSystem,
  QuickChip,
  SearchMode,
  SearchResponse,
  SlotCode,
  UiContext,
  VitalsState,
} from "../types/search";
import {
  ALLERGY_REACTION_OPTS,
  ALLERGY_SEVERITY_OPTS,
  CHRONIC_CONTROL_OPTS,
  CHRONIC_STATUS_OPTS,
  CHRONIC_YEAR_OPTS,
  DURATION_LABELS,
  DURATION_OPTS,
  FAMILY_RELATIVE_OPTS,
  SOCIAL_STATUS_OPTS,
  SURGICAL_YEAR_OPTS,
  buildPartOfSpeechCodes,
  resolveLexicalPromotion,
} from "../lib/clinicalSentence";
import { InspectorDrawer } from "./InspectorDrawer";
import { SettledCodesTray } from "./SettledCodesTray";
import { PrintPreviewModal } from "./PrintPreviewModal";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080";

interface TryDemo {
  q: string;
  label: string;
  mode?: SearchMode;
}

interface SectionConfig {
  key: UiContext;
  label: string;
  listTitle: string;
  placeholder: string;
  emptyMsg: string;
  tries: TryDemo[];
}

const SECTIONS: SectionConfig[] = [
  {
    key: "CHIEF_COMPLAINT",
    label: "C/C List",
    listTitle: "C/C LIST",
    placeholder:
      "Search complaint (low back pain, nasal obstruction, headache, loose motion)...",
    emptyMsg: "No complaint added yet",
    tries: [
      { q: "Low back pain", label: "low back pain (GUIDED)", mode: "GUIDED" },
      { q: "Fever", label: "fever (GUIDED)", mode: "GUIDED" },
      { q: "Nasal obstruction", label: "nasal obstruction (GUIDED)", mode: "GUIDED" },
      { q: "Headache", label: "headache (GUIDED)", mode: "GUIDED" },
      { q: "fevr", label: "fevr (fuzzy safety)" },
    ],
  },
  {
    key: "MEDICAL_HISTORY",
    label: "Medical History",
    listTitle: "HISTORY LIST",
    placeholder: "Search history (HTN + DM, K/C/O HTN, H/O RTA, H/O Stroke)...",
    emptyMsg: "No history added yet",
    tries: [
      { q: "HTN + DM", label: "HTN + DM (2-code macro)" },
      { q: "H/O RTA", label: "H/O RTA" },
      { q: "K/C/O HTN", label: "K/C/O HTN" },
      { q: "H/O Stroke", label: "H/O Stroke" },
    ],
  },
  {
    key: "ON_EXAMINATION",
    label: "On Examination",
    listTitle: "PHYSICAL FINDINGS",
    placeholder: "Search O/E sign (jaundice, trachea, stony dull, flanks full, I(Olfactory))...",
    emptyMsg: "No finding added yet",
    tries: [
      { q: "jaundice", label: "jaundice (grade)", mode: "GUIDED" },
      { q: "trachea", label: "trachea (position)", mode: "GUIDED" },
      { q: "stony dull", label: "stony dull" },
      { q: "flanks full", label: "flanks full (+site)" },
      { q: "I(Olfactory)", label: "I(Olfactory)", mode: "GUIDED" },
    ],
  },
  {
    key: "INVESTIGATION",
    label: "Investigation",
    listTitle: "INVESTIGATION LIST",
    placeholder: "Search investigation (CBC, MRI L/S spine, MRI brain, RBS, ECG)...",
    emptyMsg: "No investigation added yet",
    tries: [
      { q: "CBC", label: "CBC" },
      { q: "mri brain", label: "mri brain" },
      { q: "blood sugar - random", label: "blood sugar - random" },
      { q: "Urine R/M/E", label: "Urine R/M/E" },
    ],
  },
  {
    key: "DIAGNOSIS",
    label: "Diagnosis",
    listTitle: "DIAGNOSIS LIST",
    placeholder: "Search diagnosis (lumbosacral radiculopathy, migraine, faryng, nemonia)...",
    emptyMsg: "No diagnosis added yet",
    tries: [
      { q: "neumonia", label: "neumonia (phonetic)" },
      { q: "nemonia", label: "nemonia (fuzzy safety)" },
      { q: "faryng", label: "faryng (phonetic)" },
      { q: "HTN + DM", label: "HTN + DM (macro)" },
    ],
  },
];

const INITIAL_COMMITTED: Record<UiContext, CommittedEncounterItem[]> = {
  CHIEF_COMPLAINT: [],
  MEDICAL_HISTORY: [],
  ON_EXAMINATION: [],
  INVESTIGATION: [],
  DIAGNOSIS: [],
};

const HISTORY_CATEGORY_TABS: { id: HistoryCategory; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "CHRONIC", label: "Chronic" },
  { id: "SURGICAL", label: "Surgical" },
  { id: "ALLERGY", label: "Allergy" },
  { id: "FAMILY", label: "Family" },
  { id: "SOCIAL", label: "Social" },
];

const OE_SYSTEM_TABS: { id: OeSystem; label: string }[] = [
  { id: "ALL", label: "All O/E" },
  { id: "GENERAL", label: "General" },
  { id: "CARDIOVASCULAR", label: "CVS" },
  { id: "RESPIRATORY", label: "Respiratory" },
  { id: "ABDOMINAL", label: "Abdominal" },
  { id: "NEUROLOGICAL", label: "Neuro" },
  { id: "LOCOMOTOR", label: "Locomotor" },
  { id: "UROGENITAL", label: "Urogenital" },
];

const DX_STATUSES = ["Provisional", "Confirmed"] as const;

function renderHighlightedTerm(term: string, query: string): React.ReactNode {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return term;

  const parts = term.split(/(\s+)/);
  return parts.map((part, idx) => {
    if (/^\s+$/.test(part)) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    const lowerPart = part.toLowerCase();
    const matchedToken = tokens.find((tok) => lowerPart.startsWith(tok));
    if (matchedToken) {
      return (
        <React.Fragment key={idx}>
          <span className="font-semibold text-[var(--foreground)]">
            {part.slice(0, matchedToken.length)}
          </span>
          <span>{part.slice(matchedToken.length)}</span>
        </React.Fragment>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface GuidedSessionState {
  rootConceptId: string;
  rootLabel: string;
  selectedRank: number;
  template: GuidedTemplate;
  site: string | null;
  cause: string | null;
  laterality: string | null;
  duration: string | null;
  severity: string | null;
  showMore: boolean;
  oeSystem?: string | null;
  lateralitySctid?: string | null;
  secondarySctid?: string | null;
  secondaryRole?: string | null;
  secondaryFsn?: string | null;
  fhirTarget?: string | null;
}

type PopoverField =
  | "site"
  | "cause"
  | "laterality"
  | "duration"
  | "severity"
  | "status"
  | "controlStatus"
  | "procedureYear"
  | "reaction"
  | "relative"
  | "code";

interface OpenPopoverState {
  itemId: string;
  field: PopoverField;
}

interface EmptyQueryCacheEntry {
  nextSymptomChips: QuickChip[];
  crossSectionChips: QuickChip[];
  frequentChips: QuickChip[];
  pertinentNegativeChips: QuickChip[];
  compoundMacros: CompoundMacro[];
}

export function ClinicalWorkbench() {
  const [activeKey, setActiveKey] = useState<UiContext>("CHIEF_COMPLAINT");
  const [historyCategory, setHistoryCategory] = useState<HistoryCategory>("ALL");
  const [oeSystem, setOeSystem] = useState<OeSystem>("ALL");
  const [mode, setMode] = useState<SearchMode>("GUIDED");
  const [query, setQuery] = useState("");
  const [committedBySection, setCommittedBySection] =
    useState<Record<UiContext, CommittedEncounterItem[]>>(INITIAL_COMMITTED);
  const [templates, setTemplates] = useState<Record<string, GuidedTemplate>>({});
  const [slotCatalog, setSlotCatalog] = useState<Record<string, SlotCode[]>>({});
  const [searchResponse, setSearchResponse] = useState<SearchResponse | null>(null);
  const [nextSymptomChips, setNextSymptomChips] = useState<QuickChip[]>([]);
  const [crossSectionChips, setCrossSectionChips] = useState<QuickChip[]>([]);
  const [frequentChips, setFrequentChips] = useState<QuickChip[]>([]);
  const [pertinentNegativeChips, setPertinentNegativeChips] = useState<QuickChip[]>([]);
  const [compoundMacros, setCompoundMacros] = useState<CompoundMacro[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [fuzzyWarning, setFuzzyWarning] = useState(false);
  const [latency, setLatency] = useState<{ serverMs: number; e2eMs: number } | null>(null);
  const [guidedSession, setGuidedSession] = useState<GuidedSessionState | null>(null);
  const [openPopover, setOpenPopover] = useState<OpenPopoverState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [vitals, setVitals] = useState<VitalsState>({
    pulse: "78",
    bp: "",
    temp: "98.4",
    rr: "16",
    wt: "62",
    ht: "",
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const emptyCacheRef = useRef<Map<string, EmptyQueryCacheEntry>>(new Map());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3500);
  }, []);

  // Hydrate guided templates + part-of-speech SNOMED catalog directly from backend on mount
  useEffect(() => {
    fetch(`${API_BASE}/api/guided/catalog`)
      .then((res) => (res.ok ? (res.json() as Promise<GuidedCatalogResponse>) : null))
      .then((data) => {
        if (data) {
          setTemplates(data.templates || {});
          setSlotCatalog(data.slotSnomedCodes || {});
        }
      })
      .catch(() => {
        // Error banner handled by search calls
      });
  }, []);

  const currentSection = useMemo(
    () => SECTIONS.find((s) => s.key === activeKey) ?? SECTIONS[0],
    [activeKey]
  );
  const currentIdx = useMemo(
    () => SECTIONS.findIndex((s) => s.key === activeKey),
    [activeKey]
  );
  const nextSection = SECTIONS[(currentIdx + 1) % SECTIONS.length];

  const currentItems = committedBySection[activeKey];
  const currentActiveIds = useMemo(
    () =>
      currentItems
        .map((item) => item.conceptId)
        .filter((id): id is string => Boolean(id)),
    [currentItems]
  );
  const activeConceptsKey = useMemo(
    () => currentActiveIds.join(","),
    [currentActiveIds]
  );
  const committedIdSet = useMemo(
    () => new Set(currentActiveIds),
    [currentActiveIds]
  );

  // Committed Chief Complaint rootConceptIds drive cross-section pre-warming in Investigation & Diagnosis
  const ccConceptsKey = useMemo(
    () =>
      committedBySection.CHIEF_COMPLAINT
        .map((item) => item.rootConceptId || item.conceptId)
        .filter((id): id is string => Boolean(id))
        .join(","),
    [committedBySection.CHIEF_COMPLAINT]
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const timerText = useMemo(() => {
    const m = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
    const s = String(elapsedSeconds % 60).padStart(2, "0");
    return `${m}:${s} / 07:00`;
  }, [elapsedSeconds]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Fetch & memoize q="" chips per (section, historyCategory, oeSystem, activeConcepts, ccConcepts) for 0ms render
  useEffect(() => {
    const histKey = activeKey === "MEDICAL_HISTORY" ? historyCategory : "ALL";
    const oeKey = activeKey === "ON_EXAMINATION" ? oeSystem : "ALL";
    const cacheKey = `${activeKey}::${histKey}::${oeKey}::${activeConceptsKey}::${ccConceptsKey}`;
    const cached = emptyCacheRef.current.get(cacheKey);
    if (cached) {
      setNextSymptomChips(cached.nextSymptomChips);
      setCrossSectionChips(cached.crossSectionChips);
      setFrequentChips(cached.frequentChips);
      setPertinentNegativeChips(cached.pertinentNegativeChips);
      setCompoundMacros(cached.compoundMacros);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams({
      q: "",
      uiContext: activeKey,
      mode,
    });
    if (activeKey === "MEDICAL_HISTORY") {
      params.set("historyCategory", historyCategory);
    }
    if (activeKey === "ON_EXAMINATION") {
      params.set("oeSystem", oeSystem);
    }
    if (activeConceptsKey) params.set("activeConcepts", activeConceptsKey);
    if (ccConceptsKey) params.set("ccConcepts", ccConceptsKey);

    fetch(`${API_BASE}/api/search?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<SearchResponse>;
      })
      .then((data) => {
        const entry: EmptyQueryCacheEntry = {
          nextSymptomChips: data.nextSymptomChips,
          crossSectionChips: data.crossSectionChips,
          frequentChips: data.frequentChips,
          pertinentNegativeChips: data.pertinentNegativeChips,
          compoundMacros: data.compoundMacros,
        };
        emptyCacheRef.current.set(cacheKey, entry);
        setNextSymptomChips(data.nextSymptomChips);
        setCrossSectionChips(data.crossSectionChips);
        setFrequentChips(data.frequentChips);
        setPertinentNegativeChips(data.pertinentNegativeChips);
        setCompoundMacros(data.compoundMacros);
        setApiError(null);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setApiError("Backend search engine unreachable on localhost:8080");
      });

    return () => controller.abort();
  }, [activeKey, historyCategory, oeSystem, activeConceptsKey, ccConceptsKey, mode]);

  // Direct 0ms-debounce search with AbortController
  const executeSearch = useCallback(
    async (
      nextQuery: string,
      nextContext: UiContext,
      nextHistCat: HistoryCategory,
      nextOeSys: OeSystem,
      nextMode: SearchMode,
      activeKeyCsv: string,
      ccKeyCsv: string
    ) => {
      abortRef.current?.abort();

      if (nextQuery.trim().length === 0) {
        setSearchResponse(null);
        setActiveIndex(-1);
        setFuzzyWarning(false);
        const histKey = nextContext === "MEDICAL_HISTORY" ? nextHistCat : "ALL";
        const oeKey = nextContext === "ON_EXAMINATION" ? nextOeSys : "ALL";
        const cacheKey = `${nextContext}::${histKey}::${oeKey}::${activeKeyCsv}::${ccKeyCsv}`;
        const cached = emptyCacheRef.current.get(cacheKey);
        if (cached) {
          setNextSymptomChips(cached.nextSymptomChips);
          setCrossSectionChips(cached.crossSectionChips);
          setFrequentChips(cached.frequentChips);
          setPertinentNegativeChips(cached.pertinentNegativeChips);
          setCompoundMacros(cached.compoundMacros);
        }
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;

      const params = new URLSearchParams({
        q: nextQuery,
        uiContext: nextContext,
        mode: nextMode,
      });
      if (nextContext === "MEDICAL_HISTORY") {
        params.set("historyCategory", nextHistCat);
      }
      if (nextContext === "ON_EXAMINATION") {
        params.set("oeSystem", nextOeSys);
      }
      if (activeKeyCsv) params.set("activeConcepts", activeKeyCsv);
      if (ccKeyCsv) params.set("ccConcepts", ccKeyCsv);

      const t0 = performance.now();
      try {
        const res = await fetch(`${API_BASE}/api/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as SearchResponse;
        const e2eMs = performance.now() - t0;

        setSearchResponse(data);
        setLatency({ serverMs: data.serverMs, e2eMs });
        setApiError(null);
        setFuzzyWarning(false);

        if (data.matchedConcepts.length > 0) {
          setActiveIndex(data.matchedConcepts[0].didYouMean ? -1 : 0);
        } else {
          setActiveIndex(-1);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setApiError("Backend search engine unreachable on localhost:8080");
      }
    },
    []
  );

  useEffect(() => {
    executeSearch(
      query,
      activeKey,
      historyCategory,
      oeSystem,
      mode,
      activeConceptsKey,
      ccConceptsKey
    );
  }, [
    query,
    activeKey,
    historyCategory,
    oeSystem,
    mode,
    activeConceptsKey,
    ccConceptsKey,
    executeSearch,
  ]);

  useEffect(() => {
    if (mode === "PLAIN" && guidedSession) {
      setGuidedSession(null);
    }
  }, [mode, guidedSession]);

  const switchSection = useCallback((nextSec: UiContext) => {
    setActiveKey(nextSec);
    setQuery("");
    setSearchResponse(null);
    setActiveIndex(-1);
    setGuidedSession(null);
    setOpenPopover(null);
    setFuzzyWarning(false);
    inputRef.current?.focus();
  }, []);

  const commitItem = useCallback(async (payload: CommitRequest) => {
    try {
      const res = await fetch(`${API_BASE}/api/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Commit failed (${res.status})`);
      const saved = (await res.json()) as CommittedEncounterItem;
      // Default clean leading status for Chronic ("Known") and Social ("Current")
      if (saved.uiContext === "MEDICAL_HISTORY" && !saved.isFreeText && !saved.status) {
        if (!saved.historyCategory || saved.historyCategory === "CHRONIC") {
          saved.status = "Known";
        } else if (saved.historyCategory === "SOCIAL") {
          saved.status = saved.conceptId === "8517006" ? "Ex" : "Current";
        }
      }
      setCommittedBySection((prev) => ({
        ...prev,
        [payload.uiContext]: [...prev[payload.uiContext], saved],
      }));
      setQuery("");
      setSearchResponse(null);
      setActiveIndex(-1);
      setGuidedSession(null);
      setOpenPopover(null);
      setFuzzyWarning(false);
      setApiError(null);
      inputRef.current?.focus();
    } catch {
      setApiError("Could not commit item to backend on localhost:8080");
    }
  }, []);

  // Accept clickable dashed Next-Hop node from the SNOMED Graph directly into Diagnosis / Investigation
  const handleAcceptNextHop = useCallback(
    async (hop: NextHop) => {
      if (
        committedBySection[hop.targetSection].some(
          (x) => x.conceptId === hop.conceptId
        )
      ) {
        return;
      }
      await commitItem({
        conceptId: hop.conceptId,
        rootConceptId: hop.conceptId,
        preferredTerm: hop.displayLabel,
        freeText: null,
        selectedRank: 1,
        uiContext: hop.targetSection,
      });
      const targetLabel =
        SECTIONS.find((s) => s.key === hop.targetSection)?.label ??
        hop.targetSection;
      showToast(
        `✓ Doctor accepted ${hop.displayLabel} (${hop.conceptId}) into ${targetLabel}`
      );
    },
    [committedBySection, commitItem, showToast]
  );

  // 1-click compound macro expansion
  const commitCompoundMacro = useCallback(
    async (chips: QuickChip[], rank: number) => {
      const existing = new Set(
        committedBySection[activeKey]
          .map((i) => i.conceptId)
          .filter((id): id is string => Boolean(id))
      );
      const toAdd = chips.filter((c) => !existing.has(c.conceptId));
      if (toAdd.length === 0) {
        setQuery("");
        setSearchResponse(null);
        inputRef.current?.focus();
        return;
      }

      try {
        const savedItems: CommittedEncounterItem[] = [];
        for (const chip of toAdd) {
          const res = await fetch(`${API_BASE}/api/commit`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              conceptId: chip.conceptId,
              rootConceptId: chip.conceptId,
              preferredTerm: chip.displayLabel || chip.preferredTerm,
              freeText: null,
              selectedRank: rank,
              uiContext: activeKey,
            } satisfies CommitRequest),
          });
          if (!res.ok) throw new Error(`Commit failed (${res.status})`);
          savedItems.push((await res.json()) as CommittedEncounterItem);
        }

        setCommittedBySection((prev) => ({
          ...prev,
          [activeKey]: [...prev[activeKey], ...savedItems],
        }));
        setQuery("");
        setSearchResponse(null);
        setActiveIndex(-1);
        setGuidedSession(null);
        setFuzzyWarning(false);
        setApiError(null);
        inputRef.current?.focus();
      } catch {
        setApiError("Could not expand compound macro on localhost:8080");
      }
    },
    [activeKey, committedBySection]
  );

  const openGuidedStrip = useCallback(
    async (
      concept: {
        conceptId: string;
        preferredTerm: string;
        displayLabel?: string;
        oeSystems?: string[];
        lateralitySctid?: string | null;
        secondarySctid?: string | null;
        secondaryRole?: string | null;
        secondaryFsn?: string | null;
        fhirTarget?: string | null;
      },
      rank: number
    ) => {
      const resolvedOeSys =
        activeKey === "ON_EXAMINATION"
          ? oeSystem !== "ALL"
            ? oeSystem
            : concept.oeSystems?.[0] || "GENERAL"
          : null;
      const existingTpl = templates[concept.conceptId];
      if (existingTpl) {
        setGuidedSession({
          rootConceptId: concept.conceptId,
          rootLabel: concept.displayLabel || concept.preferredTerm,
          selectedRank: rank,
          template: existingTpl,
          site: null,
          cause: null,
          laterality: null,
          duration: null,
          severity: null,
          showMore: false,
          oeSystem: resolvedOeSys,
          lateralitySctid: concept.lateralitySctid ?? null,
          secondarySctid: concept.secondarySctid ?? null,
          secondaryRole: concept.secondaryRole ?? null,
          secondaryFsn: concept.secondaryFsn ?? null,
          fhirTarget: concept.fhirTarget ?? null,
        });
        setQuery("");
        setSearchResponse(null);
        setActiveIndex(-1);
        inputRef.current?.focus();
        return;
      }

      const params = new URLSearchParams({
        q: concept.displayLabel || concept.preferredTerm,
        uiContext: activeKey,
        mode: "GUIDED",
        rootConceptId: concept.conceptId,
      });
      if (activeKey === "ON_EXAMINATION") {
        params.set("oeSystem", oeSystem);
      }
      const t0 = performance.now();
      try {
        const res = await fetch(`${API_BASE}/api/search?${params.toString()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as SearchResponse;
        setLatency({ serverMs: data.serverMs, e2eMs: performance.now() - t0 });

        if (data.guidedTemplate) {
          const tplWithLabel: GuidedTemplate = {
            ...data.guidedTemplate,
            rootLabel: concept.displayLabel || data.guidedTemplate.rootLabel,
          };
          setTemplates((prev) =>
            prev[concept.conceptId] ? prev : { ...prev, [concept.conceptId]: tplWithLabel }
          );
          setGuidedSession({
            rootConceptId: concept.conceptId,
            rootLabel: concept.displayLabel || concept.preferredTerm,
            selectedRank: rank,
            template: tplWithLabel,
            site: null,
            cause: null,
            laterality: null,
            duration: null,
            severity: null,
            showMore: false,
            oeSystem: resolvedOeSys,
            lateralitySctid: concept.lateralitySctid ?? null,
            secondarySctid: concept.secondarySctid ?? null,
            secondaryRole: concept.secondaryRole ?? null,
            secondaryFsn: concept.secondaryFsn ?? null,
            fhirTarget: concept.fhirTarget ?? null,
          });
          setQuery("");
          setSearchResponse(null);
          setActiveIndex(-1);
          inputRef.current?.focus();
          return;
        }
      } catch {
        // Fallback to direct commit
      }

      commitItem({
        conceptId: concept.conceptId,
        rootConceptId: concept.conceptId,
        preferredTerm: concept.displayLabel || concept.preferredTerm,
        freeText: null,
        selectedRank: rank,
        uiContext: activeKey,
        oeSystem: resolvedOeSys,
        lateralitySctid: concept.lateralitySctid ?? null,
        secondarySctid: concept.secondarySctid ?? null,
        secondaryRole: concept.secondaryRole ?? null,
        secondaryFsn: concept.secondaryFsn ?? null,
        fhirTarget: concept.fhirTarget ?? null,
      });
    },
    [activeKey, oeSystem, commitItem, templates]
  );

  const updateGuidedField = useCallback(
    (
      field: "site" | "cause" | "laterality" | "duration" | "severity",
      value: string
    ) => {
      setGuidedSession((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          [field]: prev[field] === value ? null : value,
        };
      });
      inputRef.current?.focus();
    },
    []
  );

  const commitGuidedSession = useCallback(() => {
    if (!guidedSession) return;
    const promo = resolveLexicalPromotion(
      guidedSession.template,
      guidedSession.site,
      guidedSession.cause
    );
    commitItem({
      conceptId: promo ? promo.pairedConceptId : guidedSession.rootConceptId,
      rootConceptId: guidedSession.rootConceptId,
      preferredTerm: promo ? promo.pairedLabel : guidedSession.rootLabel,
      freeText: null,
      selectedRank: guidedSession.selectedRank,
      uiContext: activeKey,
      oeSystem: guidedSession.oeSystem ?? null,
      lateralitySctid: guidedSession.lateralitySctid ?? null,
      secondarySctid: guidedSession.secondarySctid ?? null,
      secondaryRole: guidedSession.secondaryRole ?? null,
      secondaryFsn: guidedSession.secondaryFsn ?? null,
      fhirTarget: guidedSession.fhirTarget ?? null,
      site: guidedSession.site,
      cause: guidedSession.cause,
      laterality: guidedSession.template.hasBuiltInLaterality
        ? null
        : guidedSession.laterality,
      duration: guidedSession.duration,
      severity: guidedSession.severity,
    });
  }, [guidedSession, commitItem, activeKey]);

  const handleSelectConcept = useCallback(
    (concept: MatchedConcept, rank: number) => {
      if (concept.compoundExpandsTo && concept.compoundExpandsTo.length >= 2) {
        commitCompoundMacro(concept.compoundExpandsTo, rank);
        return;
      }
      if (mode === "GUIDED" && concept.hasGuidedSlots) {
        openGuidedStrip(concept, rank);
        return;
      }
      const resolvedHistCat =
        activeKey === "MEDICAL_HISTORY"
          ? historyCategory !== "ALL"
            ? historyCategory
            : concept.historyCategory || "CHRONIC"
          : null;
      const resolvedOeSys =
        activeKey === "ON_EXAMINATION"
          ? oeSystem !== "ALL"
            ? oeSystem
            : concept.oeSystems?.[0] || "GENERAL"
          : null;
      commitItem({
        conceptId: concept.conceptId,
        rootConceptId: concept.conceptId,
        preferredTerm: concept.displayLabel || concept.preferredTerm,
        freeText: null,
        selectedRank: rank,
        uiContext: activeKey,
        historyCategory: resolvedHistCat,
        oeSystem: resolvedOeSys,
        lateralitySctid: concept.lateralitySctid ?? null,
        secondarySctid: concept.secondarySctid ?? null,
        secondaryRole: concept.secondaryRole ?? null,
        secondaryFsn: concept.secondaryFsn ?? null,
        fhirTarget: concept.fhirTarget ?? null,
      });
    },
    [mode, commitCompoundMacro, openGuidedStrip, commitItem, activeKey, historyCategory, oeSystem]
  );

  const handleQuickAddChip = useCallback(
    (chip: QuickChip) => {
      if (
        mode === "GUIDED" &&
        chip.hasGuidedSlots &&
        (activeKey === "CHIEF_COMPLAINT" ||
          (activeKey === "ON_EXAMINATION" && !chip.pertinentNegative))
      ) {
        openGuidedStrip(chip, 1);
        return;
      }
      const resolvedHistCat =
        activeKey === "MEDICAL_HISTORY"
          ? historyCategory !== "ALL"
            ? historyCategory
            : chip.historyCategory || "CHRONIC"
          : null;
      const isPlantarBl = activeKey === "ON_EXAMINATION" && chip.conceptId === "366565002";
      const isNeuroPertNeg =
        activeKey === "ON_EXAMINATION" &&
        (chip.conceptId === "301961009" ||
          chip.conceptId === "164716009" ||
          chip.conceptId === "49051001" ||
          chip.conceptId === "366565002");
      commitItem({
        conceptId: chip.conceptId,
        rootConceptId: chip.conceptId,
        preferredTerm: chip.displayLabel || chip.preferredTerm,
        freeText: null,
        selectedRank: 1,
        uiContext: activeKey,
        historyCategory: resolvedHistCat,
        oeSystem:
          activeKey === "ON_EXAMINATION"
            ? isNeuroPertNeg
              ? "NEUROLOGICAL"
              : oeSystem !== "ALL"
              ? oeSystem
              : "GENERAL"
            : null,
        lateralitySctid: isPlantarBl ? "51440002" : null,
      });
    },
    [mode, activeKey, historyCategory, oeSystem, openGuidedStrip, commitItem]
  );

  const handleCommitFreeText = useCallback(() => {
    const clean = query.trim();
    if (!clean) return;
    commitItem({
      conceptId: null,
      rootConceptId: null,
      preferredTerm: clean,
      freeText: clean,
      selectedRank: 0,
      uiContext: activeKey,
    });
  }, [query, commitItem, activeKey]);

  // Live inline slot update on a committed item (recomputes lexical promotion + part-of-speech SCTIDs!)
  const updateCommittedSlot = useCallback(
    (
      itemId: string,
      field:
        | "site"
        | "cause"
        | "laterality"
        | "duration"
        | "severity"
        | "status"
        | "controlStatus"
        | "procedureYear"
        | "reaction"
        | "relative",
      nextVal: string | null
    ) => {
      setCommittedBySection((prev) => {
        const updatedList = prev[activeKey].map((item) => {
          if (item.id !== itemId) return item;
          const nextItem: CommittedEncounterItem = {
            ...item,
            [field]: nextVal,
          };

          const rootId = nextItem.rootConceptId || nextItem.conceptId;
          const tpl = rootId ? templates[rootId] : undefined;

          if (tpl && !nextItem.isFreeText) {
            const prevCodeId = nextItem.conceptId;
            const promo = resolveLexicalPromotion(tpl, nextItem.site, nextItem.cause);
            if (promo) {
              nextItem.conceptId = promo.pairedConceptId;
              nextItem.preferredTerm = promo.pairedLabel;
              nextItem.fsn = promo.pairedFsn;
            } else {
              nextItem.conceptId = tpl.rootConceptId;
              nextItem.preferredTerm = tpl.rootLabel;
              nextItem.fsn = tpl.rootFsn;
            }
            if (prevCodeId && prevCodeId !== nextItem.conceptId) {
              showToast(
                `↻ SNOMED CT auto-updated: ${prevCodeId} → ${nextItem.conceptId} | ${nextItem.preferredTerm}`
              );
            }
          }

          nextItem.partOfSpeechCodes = buildPartOfSpeechCodes(nextItem, slotCatalog);
          return nextItem;
        });
        return {
          ...prev,
          [activeKey]: updatedList,
        };
      });
      setOpenPopover(null);
    },
    [activeKey, templates, slotCatalog, showToast]
  );

  const removeItem = useCallback(
    (itemId: string) => {
      setCommittedBySection((prev) => ({
        ...prev,
        [activeKey]: prev[activeKey].filter((item) => item.id !== itemId),
      }));
      setOpenPopover(null);
      inputRef.current?.focus();
    },
    [activeKey]
  );

  const results = searchResponse?.matchedConcepts ?? [];
  const hasQuery = query.trim().length > 0;
  const showResults = hasQuery && !guidedSession;

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      switchSection(nextSection.key);
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      if (openPopover) {
        setOpenPopover(null);
      } else if (guidedSession) {
        setGuidedSession(null);
      } else {
        setQuery("");
        setSearchResponse(null);
        setActiveIndex(-1);
        setFuzzyWarning(false);
      }
      return;
    }

    if (e.key === "ArrowDown" && showResults && results.length > 0) {
      e.preventDefault();
      setFuzzyWarning(false);
      setActiveIndex((prev) => (prev < 0 ? 0 : (prev + 1) % results.length));
      return;
    }

    if (e.key === "ArrowUp" && showResults && results.length > 0) {
      e.preventDefault();
      setFuzzyWarning(false);
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (guidedSession) {
        commitGuidedSession();
        return;
      }
      if (!hasQuery) return;
      if (activeIndex >= 0 && results[activeIndex]) {
        handleSelectConcept(results[activeIndex], activeIndex + 1);
      } else if (results.length > 0 && results[0].didYouMean) {
        setFuzzyWarning(true);
      } else {
        handleCommitFreeText();
      }
    }
  };

  const allCommitted = useMemo(
    () => Object.values(committedBySection).flat(),
    [committedBySection]
  );
  const codedCount = useMemo(
    () => allCommitted.filter((i) => !i.isFreeText).length,
    [allCommitted]
  );
  const codingRateText = allCommitted.length
    ? `Coded: ${Math.round((codedCount / allCommitted.length) * 100)}% (${codedCount}/${allCommitted.length})`
    : "";

  const e2eSlow = latency !== null && latency.e2eMs > 150;
  const coOccurrenceSourceLabel = nextSymptomChips[0]?.sourceLabel ?? null;

  // Live lexical promotion preview inside left-pane Guided Strip
  const guidedPromoPreview = useMemo(() => {
    if (!guidedSession) return null;
    return resolveLexicalPromotion(
      guidedSession.template,
      guidedSession.site,
      guidedSession.cause
    );
  }, [guidedSession]);

  const guidedPreviewSentence = useMemo(() => {
    if (!guidedSession) return "";
    const tpl = guidedSession.template;
    if (activeKey === "ON_EXAMINATION") {
      const parts = [
        guidedSession.rootLabel,
        guidedSession.site ? `— ${guidedSession.site}` : null,
        guidedSession.cause
          ? `· ${tpl.causeLabel ? `${tpl.causeLabel}: ` : ""}${guidedSession.cause}`
          : null,
        !tpl.hasBuiltInLaterality && guidedSession.laterality
          ? `(${guidedSession.laterality})`
          : null,
      ].filter(Boolean);
      return parts.join(" ");
    }
    const parts = [
      !tpl.hasBuiltInLaterality && guidedSession.laterality
        ? guidedSession.laterality
        : null,
      guidedSession.rootLabel,
      guidedSession.site
        ? `${
            guidedSession.site.toLowerCase().startsWith("localized")
              ? "—"
              : tpl.sitePrep || ""
          } ${guidedSession.site}`.trim()
        : null,
      guidedSession.cause
        ? `${tpl.causePrep || "·"} ${guidedSession.cause}`.trim()
        : null,
      guidedSession.severity ? `· ${guidedSession.severity}` : null,
      guidedSession.duration
        ? `for ${DURATION_LABELS[guidedSession.duration] || guidedSession.duration}`
        : null,
    ].filter(Boolean);
    return parts.join(" ");
  }, [guidedSession, activeKey]);

  const togglePopover = (itemId: string, field: PopoverField) => {
    setOpenPopover((prev) =>
      prev && prev.itemId === itemId && prev.field === field
        ? null
        : { itemId, field }
    );
  };

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)] antialiased">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 space-y-4">
        {/* Main Clinical Documentation Workbench Card */}
        <section className="rounded-xl bg-[var(--card)] border border-[var(--border)] overflow-visible shadow-sm">
          {/* Unified Header */}
          <header className="px-4 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-sm text-[var(--foreground)]">
                Clinical Documentation
              </span>
              <span className="text-[var(--muted-foreground)]">
                Tan · 35y · Male ·{" "}
                <span className="font-mono">PT-20260728-4907</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* PLAIN / GUIDED */}
              <div
                role="group"
                aria-label="Search mode"
                className="flex items-center p-0.5 rounded-lg bg-[var(--content)] border border-[var(--border)]"
              >
                {(["PLAIN", "GUIDED"] as const).map((m) => {
                  const active = mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMode(m);
                        inputRef.current?.focus();
                      }}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>

              {/* Latency */}
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono tabular-nums ${
                  e2eSlow
                    ? "bg-[var(--warning-bg)] border-[var(--warning)]/40 text-[var(--warning)]"
                    : "bg-[var(--content)] border-[var(--border)] text-[var(--muted-foreground)]"
                }`}
                title="Backend Lucene+L2 server time and browser end-to-end round-trip"
              >
                <span
                  className="pulse-dot"
                  style={e2eSlow ? { background: "var(--warning)" } : undefined}
                />
                <span>
                  {latency
                    ? `Server ${latency.serverMs.toFixed(1)} ms · E2E ${Math.round(latency.e2eMs)} ms`
                    : "Ready · 193k"}
                </span>
              </div>

              {/* 7-Minute Encounter Timer */}
              <span className="hidden sm:inline font-mono tabular-nums text-[var(--muted-foreground)]">
                {timerText}
              </span>

              {/* Preview & Print Button */}
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-medium hover:opacity-90 transition-opacity flex items-center gap-1.5 cursor-pointer"
              >
                <span>Preview &amp; Print</span>
              </button>
            </div>
          </header>

          {/* 5 Left-Side eRx Tabs */}
          <nav
            role="tablist"
            aria-label="eRx clinical documentation sections"
            className="px-3 pt-2 flex items-center gap-1 overflow-x-auto whitespace-nowrap border-b border-[var(--border)] bg-[var(--content)]/40"
          >
            {SECTIONS.map((sec) => {
              const active = sec.key === activeKey;
              const cnt = committedBySection[sec.key].length;
              return (
                <button
                  key={sec.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchSection(sec.key)}
                  className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? "border-[var(--primary)] text-[var(--foreground)] bg-[var(--card)] rounded-t-md"
                      : "border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <span>{sec.label}</span>
                  {cnt > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--primary)]/15 text-[var(--primary)] font-mono text-[11px] leading-none">
                      {cnt}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Main Split-Pane (Left 5 cols = Search + Chips, Right 7 cols = Inline Natural Sentences) */}
          <div className="grid grid-cols-1 md:grid-cols-12 min-h-[440px]">
            {/* LEFT PANE */}
            <div className="md:col-span-5 p-4 md:border-r border-[var(--border)] flex flex-col gap-3">
              {/* Medical History 5 Sub-Category Filter Pills + 1-Click NKDA */}
              {activeKey === "MEDICAL_HISTORY" && (
                <div className="space-y-2">
                  <div
                    role="group"
                    aria-label="Medical history sub-category"
                    className="flex flex-wrap items-center gap-1"
                  >
                    {HISTORY_CATEGORY_TABS.map((cat) => {
                      const active = historyCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setHistoryCategory(cat.id);
                            inputRef.current?.focus();
                          }}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                              : "bg-[var(--content)] text-[var(--muted-foreground)] border-[var(--border)] hover:border-[var(--primary)] hover:text-[var(--foreground)]"
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  {(historyCategory === "ALLERGY" || historyCategory === "ALL") && (
                    <div className="flex items-center">
                      <button
                        type="button"
                        disabled={committedIdSet.has("409137002")}
                        onClick={() =>
                          commitItem({
                            conceptId: "409137002",
                            rootConceptId: "409137002",
                            preferredTerm: "No known drug allergy (NKDA)",
                            freeText: null,
                            selectedRank: 1,
                            uiContext: "MEDICAL_HISTORY",
                            historyCategory: "ALLERGY",
                          })
                        }
                        className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                          committedIdSet.has("409137002")
                            ? "border-[var(--border)] bg-[var(--content)] text-[var(--muted-foreground)] opacity-50 line-through cursor-default"
                            : "border-[var(--success)]/40 bg-[var(--accent)] text-[var(--success)] hover:border-[var(--success)] font-medium cursor-pointer"
                        }`}
                      >
                        ✓ NKDA (No Known Drug Allergy)
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* On Examination System Filter Pills */}
              {activeKey === "ON_EXAMINATION" && (
                <div
                  role="group"
                  aria-label="On examination system filter"
                  className="flex flex-wrap items-center gap-1"
                >
                  {OE_SYSTEM_TABS.map((sys) => {
                    const active = oeSystem === sys.id;
                    return (
                      <button
                        key={sys.id}
                        type="button"
                        onClick={() => {
                          setOeSystem(sys.id);
                          inputRef.current?.focus();
                        }}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                            : "bg-[var(--content)] text-[var(--muted-foreground)] border-[var(--border)] hover:border-[var(--primary)] hover:text-[var(--foreground)]"
                        }`}
                      >
                        {sys.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Search Bar + Voice Placeholder */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 flex items-center rounded-lg border border-[var(--primary)] bg-[var(--card)] px-3 py-2 focus-within:ring-2 focus-within:ring-[var(--primary)]/20">
                  <svg
                    className="w-4 h-4 text-[var(--muted-foreground)] shrink-0 mr-2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.35-4.35" />
                  </svg>
                  <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => {
                      if (guidedSession) setGuidedSession(null);
                      setQuery(e.target.value);
                    }}
                    onKeyDown={handleInputKeyDown}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={
                      guidedSession
                        ? "Press Enter to commit, or pick slots below..."
                        : currentSection.placeholder
                    }
                    aria-label={currentSection.placeholder}
                    className="w-full bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--placeholder)] focus:outline-none"
                  />
                  {hasQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setSearchResponse(null);
                        setActiveIndex(-1);
                        inputRef.current?.focus();
                      }}
                      className="text-xs px-1.5 py-0.5 rounded border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] ml-1 cursor-pointer"
                    >
                      Esc
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  title="Voice fallback (when OPD is quiet)"
                  aria-label="Voice input"
                  className="p-2 rounded-lg border border-[var(--border)] bg-[var(--content)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] shrink-0 cursor-pointer"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" x2="12" y1="19" y2="22" />
                  </svg>
                </button>
              </div>

              {apiError && (
                <div className="px-3 py-2 rounded-lg bg-[var(--warning-bg)] border border-[var(--warning)]/30 text-xs text-[var(--warning)]">
                  {apiError}
                </div>
              )}

              {/* 2-Tier Inline Guided Slot Strip (with + More SNOMED attributes) */}
              {guidedSession && mode === "GUIDED" && (
                <div className="p-3 rounded-lg bg-[var(--content)] border border-[var(--primary)]/40 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--foreground)]">
                      {guidedPreviewSentence}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={commitGuidedSession}
                        className="px-2.5 py-1 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)] font-medium hover:opacity-90 cursor-pointer"
                      >
                        Add ↵
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGuidedSession(null);
                          inputRef.current?.focus();
                        }}
                        className="px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                      >
                        Skip
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {/* Primary Slot 1: Site / Radiation / Pattern */}
                    {guidedSession.template.findingSite.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-[var(--muted-foreground)] w-16 shrink-0">
                          {guidedSession.template.siteLabel}:
                        </span>
                        {guidedSession.template.findingSite.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => updateGuidedField("site", opt)}
                            className={`px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                              guidedSession.site === opt
                                ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                                : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)]"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Primary Slot 2: Cause / Course / Quality */}
                    {guidedSession.template.possibleCauses.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-[var(--muted-foreground)] w-16 shrink-0">
                          {guidedSession.template.causeLabel}:
                        </span>
                        {guidedSession.template.possibleCauses.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => updateGuidedField("cause", opt)}
                            className={`px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                              guidedSession.cause === opt
                                ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                                : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)]"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Side row ONLY when template does not embed laterality in site */}
                    {!guidedSession.template.hasBuiltInLaterality &&
                      guidedSession.template.laterality.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="text-[var(--muted-foreground)] w-16 shrink-0">
                            Side:
                          </span>
                          {guidedSession.template.laterality.map((lat) => (
                            <button
                              key={lat}
                              type="button"
                              onClick={() => updateGuidedField("laterality", lat)}
                              className={`px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                                guidedSession.laterality === lat
                                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                                  : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)]"
                              }`}
                            >
                              {lat}
                            </button>
                          ))}
                        </div>
                      )}

                    {/* Duration Row (hidden for On Examination) */}
                    {activeKey !== "ON_EXAMINATION" && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-[var(--muted-foreground)] w-16 shrink-0">
                          Duration:
                        </span>
                        {(guidedSession.template.duration.length > 0
                          ? guidedSession.template.duration
                          : [...DURATION_OPTS]
                        ).map((dur) => (
                          <button
                            key={dur}
                            type="button"
                            onClick={() => updateGuidedField("duration", dur)}
                            className={`px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                              guidedSession.duration === dur
                                ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                                : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)]"
                            }`}
                          >
                            {DURATION_LABELS[dur] || dur}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Tier 2 Progressive Disclosure: + More SNOMED attributes (Severity — hidden for On Examination) */}
                    {activeKey !== "ON_EXAMINATION" &&
                      (guidedSession.showMore ? (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="text-[var(--muted-foreground)] w-16 shrink-0">
                            {guidedSession.template.moreLabel || "Severity"}:
                          </span>
                          {(guidedSession.template.moreOptions.length > 0
                            ? guidedSession.template.moreOptions
                            : ["mild", "moderate", "severe"]
                          ).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => updateGuidedField("severity", opt)}
                              className={`px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                                guidedSession.severity === opt
                                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                                  : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)]"
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setGuidedSession((prev) =>
                              prev ? { ...prev, showMore: true } : null
                            )
                          }
                          className="text-xs text-[var(--primary)] hover:underline cursor-pointer"
                        >
                          + More SNOMED attributes (
                          {guidedSession.template.moreLabel || "Severity"})
                        </button>
                      ))}
                  </div>

                  {/* Strict Lexical Canonical Promotion Banner */}
                  {guidedPromoPreview && (
                    <div className="text-xs text-[var(--success)] font-medium pt-1 border-t border-[var(--border)]">
                      ✓ Canonical SNOMED: {guidedPromoPreview.pairedLabel} (
                      <span className="font-mono">
                        {guidedPromoPreview.pairedConceptId}
                      </span>
                      )
                    </div>
                  )}
                </div>
              )}

              {/* Live Top-8 Autocomplete Dropdown */}
              {showResults && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] overflow-hidden">
                  {fuzzyWarning && (
                    <div className="px-3 py-1.5 bg-[var(--warning-bg)] border-b border-[var(--warning)]/30 text-xs text-[var(--warning)]">
                      Fuzzy match requires explicit confirmation — press{" "}
                      <span className="kbd">↓</span> or click a suggestion.
                    </div>
                  )}
                  <ul
                    className="divide-y divide-[var(--border)]"
                    role="listbox"
                    aria-label="SNOMED CT search results"
                  >
                    {results.length > 0 ? (
                      results.map((hit, idx) => {
                        const selected = idx === activeIndex;
                        const label = hit.displayLabel || hit.preferredTerm;
                        const isMacro =
                          hit.compoundExpandsTo && hit.compoundExpandsTo.length >= 2;
                        return (
                          <li
                            key={hit.conceptId}
                            role="option"
                            aria-selected={selected}
                            onMouseEnter={() => {
                              setActiveIndex(idx);
                              setFuzzyWarning(false);
                            }}
                            onClick={() => handleSelectConcept(hit, idx + 1)}
                            className={`cursor-pointer px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                              selected
                                ? "bg-[var(--accent)]"
                                : "hover:bg-[var(--content)]/60"
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span
                                className={`text-sm ${
                                  selected ? "font-semibold" : "font-medium"
                                }`}
                              >
                                {renderHighlightedTerm(label, query)}
                              </span>
                              {isMacro && (
                                <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-[var(--primary)] font-medium">
                                  Expands →{" "}
                                  {hit.compoundExpandsTo
                                    .map((c) => c.displayLabel)
                                    .join(" + ")}
                                </span>
                              )}
                              {!isMacro && hit.matchedSynonym && (
                                <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--content)] border border-[var(--border)] text-[var(--muted-foreground)]">
                                  via &ldquo;{hit.matchedSynonym}&rdquo;
                                </span>
                              )}
                              {!isMacro && hit.matchTier === "PHONETIC" && (
                                <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--content)] border border-[var(--border)] text-[var(--muted-foreground)]">
                                  phonetic
                                </span>
                              )}
                              {hit.didYouMean && (
                                <span className="text-xs px-1.5 py-0.5 rounded bg-[var(--warning-bg)] border border-[var(--warning)]/40 text-[var(--warning)] font-medium">
                                  Did you mean?
                                </span>
                              )}
                              {mode === "GUIDED" && hit.hasGuidedSlots && (
                                <span className="text-xs text-[var(--primary)] font-medium">
                                  Guided →
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-[var(--muted-foreground)] capitalize shrink-0">
                              {isMacro ? "2 codes" : hit.semanticTag}
                            </span>
                          </li>
                        );
                      })
                    ) : (
                      <li className="px-3 py-2.5 text-xs text-[var(--muted-foreground)]">
                        No SNOMED match — press Enter to save as free text.
                      </li>
                    )}
                  </ul>

                  <button
                    type="button"
                    onClick={handleCommitFreeText}
                    className="w-full text-left px-3 py-2 bg-[var(--content)] border-t border-[var(--border)] hover:bg-[var(--accent)] text-xs flex items-center justify-between cursor-pointer"
                  >
                    <span>
                      <span className="kbd mr-1">↵</span> Save{" "}
                      <strong>&ldquo;{query.trim()}&rdquo;</strong> as free text
                    </span>
                    <span className="text-[var(--muted-foreground)]">0 ms</span>
                  </button>
                </div>
              )}

              {/* Empty State Smart Chips */}
              {!hasQuery && !guidedSession && (
                <div className="space-y-3">
                  {/* Cross-Section Pre-Warm Chips (Diagnosis / Investigation from C/C — doctor decides!) */}
                  {crossSectionChips.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-[var(--primary)]">
                        Suggested from C/C List (doctor decides — never auto-promoted):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {crossSectionChips.map((chip) => (
                          <button
                            key={chip.conceptId}
                            type="button"
                            onClick={() => handleQuickAddChip(chip)}
                            className="text-xs px-2.5 py-1 rounded-full bg-[var(--primary)]/10 border border-[var(--primary)]/40 text-[var(--foreground)] hover:border-[var(--primary)] font-medium cursor-pointer"
                          >
                            + {chip.displayLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Intra-Section Co-Occurrence Chips */}
                  {nextSymptomChips.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-[var(--primary)]">
                        Often paired with {coOccurrenceSourceLabel}:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {nextSymptomChips.map((chip) => (
                          <button
                            key={chip.conceptId}
                            type="button"
                            onClick={() => handleQuickAddChip(chip)}
                            className="text-xs px-2.5 py-1 rounded-full bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-[var(--foreground)] hover:border-[var(--primary)] font-medium cursor-pointer"
                          >
                            + {chip.displayLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Compound Macro 1-Click Chips */}
                  {compoundMacros.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-[var(--muted-foreground)]">
                        1-Click Compound Macros (expands to separate codes):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {compoundMacros.map((macro) => {
                          const allAdded = macro.expandsTo.every((c) =>
                            committedIdSet.has(c.conceptId)
                          );
                          return (
                            <button
                              key={macro.macroId}
                              type="button"
                              disabled={allAdded}
                              onClick={() =>
                                commitCompoundMacro(macro.expandsTo, 1)
                              }
                              className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                                allAdded
                                  ? "border-[var(--border)] bg-[var(--content)] text-[var(--muted-foreground)] opacity-50 line-through cursor-default"
                                  : "border-[var(--primary)]/40 bg-[var(--accent)] text-[var(--primary)] hover:border-[var(--primary)] font-medium cursor-pointer"
                              }`}
                            >
                              + {macro.displayLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Frequent Section Chips */}
                  <div className="space-y-1.5">
                    <div className="text-xs text-[var(--muted-foreground)]">
                      Frequent (click to add):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {frequentChips.map((chip) => {
                        const added = committedIdSet.has(chip.conceptId);
                        return (
                          <button
                            key={chip.conceptId}
                            type="button"
                            disabled={added}
                            onClick={() => handleQuickAddChip(chip)}
                            className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                              added
                                ? "border-[var(--border)] bg-[var(--content)] text-[var(--muted-foreground)] opacity-50 line-through cursor-default"
                                : "border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] text-[var(--foreground)] cursor-pointer"
                            }`}
                          >
                            {chip.displayLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Pertinent Negatives */}
                  {pertinentNegativeChips.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-[var(--muted-foreground)]">
                        Pertinent Negatives (normal / absent):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {pertinentNegativeChips.map((chip) => {
                          const added = committedIdSet.has(chip.conceptId);
                          return (
                            <button
                              key={chip.conceptId}
                              type="button"
                              disabled={added}
                              onClick={() => handleQuickAddChip(chip)}
                              className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                                added
                                  ? "border-[var(--border)] bg-[var(--content)] text-[var(--muted-foreground)] opacity-50 line-through cursor-default"
                                  : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] text-[var(--foreground)] cursor-pointer"
                              }`}
                            >
                              {chip.displayLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Try Guided or Fuzzy Search */}
                  <div className="pt-3 border-t border-[var(--border)] space-y-1.5">
                    <div className="text-xs text-[var(--muted-foreground)]">
                      Try guided or fuzzy search:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentSection.tries.map((t) => (
                        <button
                          key={t.label}
                          type="button"
                          onClick={() => {
                            if (t.mode) setMode(t.mode);
                            setGuidedSession(null);
                            setQuery(t.q);
                            inputRef.current?.focus();
                          }}
                          className="text-xs px-2.5 py-1 rounded-md border border-dashed border-[var(--border)] text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--foreground)] cursor-pointer"
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT PANE: Pure Natural-English Inline Clinical Sentences (Zero Codes on Rx) */}
            <div className="md:col-span-7 p-4 flex flex-col justify-between gap-4 bg-[var(--content)]/20">
              <div className="space-y-3">
                {/* Vitals Grid (On Examination only) */}
                {activeKey === "ON_EXAMINATION" && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Vitals
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                      <label className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]">
                        <span className="font-medium text-[var(--muted-foreground)]">
                          P.
                        </span>
                        <input
                          type="text"
                          value={vitals.pulse}
                          onChange={(e) =>
                            setVitals((v) => ({ ...v, pulse: e.target.value }))
                          }
                          className="w-12 bg-transparent text-right font-mono focus:outline-none"
                        />
                        <span className="text-[var(--muted-foreground)]">bpm</span>
                      </label>
                      <label className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]">
                        <span className="font-medium text-[var(--muted-foreground)]">
                          BP.
                        </span>
                        <input
                          type="text"
                          placeholder="120/80"
                          value={vitals.bp}
                          onChange={(e) =>
                            setVitals((v) => ({ ...v, bp: e.target.value }))
                          }
                          className="w-16 bg-transparent text-right font-mono focus:outline-none"
                        />
                        <span className="text-[var(--muted-foreground)]">mmHg</span>
                      </label>
                      <label className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]">
                        <span className="font-medium text-[var(--muted-foreground)]">
                          T.
                        </span>
                        <input
                          type="text"
                          value={vitals.temp}
                          onChange={(e) =>
                            setVitals((v) => ({ ...v, temp: e.target.value }))
                          }
                          className="w-12 bg-transparent text-right font-mono focus:outline-none"
                        />
                        <span className="text-[var(--muted-foreground)]">°F</span>
                      </label>
                      <label className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]">
                        <span className="font-medium text-[var(--muted-foreground)]">
                          RR.
                        </span>
                        <input
                          type="text"
                          value={vitals.rr}
                          onChange={(e) =>
                            setVitals((v) => ({ ...v, rr: e.target.value }))
                          }
                          className="w-12 bg-transparent text-right font-mono focus:outline-none"
                        />
                        <span className="text-[var(--muted-foreground)]">/min</span>
                      </label>
                      <label className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]">
                        <span className="font-medium text-[var(--muted-foreground)]">
                          Wt.
                        </span>
                        <input
                          type="text"
                          value={vitals.wt}
                          onChange={(e) =>
                            setVitals((v) => ({ ...v, wt: e.target.value }))
                          }
                          className="w-12 bg-transparent text-right font-mono focus:outline-none"
                        />
                        <span className="text-[var(--muted-foreground)]">kg</span>
                      </label>
                      <label className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--border)]">
                        <span className="font-medium text-[var(--muted-foreground)]">
                          Ht.
                        </span>
                        <input
                          type="text"
                          placeholder="5'7"
                          value={vitals.ht}
                          onChange={(e) =>
                            setVitals((v) => ({ ...v, ht: e.target.value }))
                          }
                          className="w-12 bg-transparent text-right font-mono focus:outline-none"
                        />
                        <span className="text-[var(--muted-foreground)]">ft</span>
                      </label>
                    </div>
                  </div>
                )}

                {/* Right Pane Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      {currentSection.listTitle}
                    </span>
                    <span className="text-xs text-[var(--muted-foreground)]">
                      · Click any{" "}
                      <span className="slot-token">underlined word</span> to edit live
                    </span>
                  </div>
                  {codingRateText && (
                    <span className="text-xs font-mono text-[var(--muted-foreground)] tabular-nums">
                      {codingRateText}
                    </span>
                  )}
                </div>

                {/* Live SNOMED Auto-Update Toast */}
                {toastMsg && (
                  <div className="px-3 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--success)]/50 text-xs flex items-center justify-between gap-2">
                    <span className="text-[var(--success)] font-medium">
                      {toastMsg}
                    </span>
                  </div>
                )}

                {/* Clean Single-Line Natural Clinical Sentences */}
                {currentItems.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--border)] py-10 text-center text-xs text-[var(--muted-foreground)]">
                    {currentSection.emptyMsg}
                  </div>
                ) : (
                  <div className="space-y-2 relative">
                    {currentItems.map((item) => {
                      const rootId = item.rootConceptId || item.conceptId;
                      const tpl = rootId ? templates[rootId] : undefined;
                      const rootLabel = item.rootLabel || item.preferredTerm;
                      const hasLeadingLat = Boolean(
                        tpl && !tpl.hasBuiltInLaterality && item.laterality
                      );
                      const rootText = hasLeadingLat
                        ? rootLabel.charAt(0).toLowerCase() + rootLabel.slice(1)
                        : rootLabel;
                      const isPopOpen = openPopover?.itemId === item.id;
                      const popField = isPopOpen ? openPopover.field : null;

                      return (
                        <div
                          key={item.id}
                          className={`rounded-lg bg-[var(--card)] border px-3.5 py-2.5 transition-colors ${
                            item.isFreeText
                              ? "border-dashed border-[var(--border)]"
                              : "border-[var(--border)]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              {/* Green Coded Dot (click to inspect code inline) */}
                              <button
                                type="button"
                                onClick={() => togglePopover(item.id, "code")}
                                title={`Click to inspect SNOMED CT code (${item.conceptId || "uncoded"})`}
                                className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 transition-transform hover:scale-125 cursor-pointer ${
                                  item.isFreeText
                                    ? "bg-[var(--muted-foreground)]/40"
                                    : "bg-[var(--success)]"
                                }`}
                              />

                              {/* Pure Natural-English Sentence with Clickable Inline Slot Tokens */}
                              <div className="min-w-0 flex-1">
                                {item.isFreeText ? (
                                  <span className="text-sm text-[var(--foreground)]">
                                    {item.preferredTerm}{" "}
                                    <span className="text-xs text-[var(--muted-foreground)]">
                                      (free text)
                                    </span>
                                  </span>
                                ) : activeKey === "MEDICAL_HISTORY" ? (
                                  (() => {
                                    const hCat = item.historyCategory || "CHRONIC";
                                    if (hCat === "SURGICAL") {
                                      return (
                                        <span className="text-sm leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                          <span className="text-[var(--muted-foreground)] font-medium">
                                            S/P
                                          </span>
                                          <span className="font-semibold text-[var(--foreground)]">
                                            {rootLabel}
                                          </span>
                                          {item.procedureYear ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                togglePopover(item.id, "procedureYear")
                                              }
                                              className="slot-token font-medium"
                                              title="Click to change procedure year"
                                            >
                                              ({item.procedureYear})
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                togglePopover(item.id, "procedureYear")
                                              }
                                              className="ghost-token ml-1"
                                            >
                                              + year
                                            </button>
                                          )}
                                        </span>
                                      );
                                    }
                                    if (hCat === "ALLERGY") {
                                      if (item.conceptId === "409137002") {
                                        return (
                                          <span className="text-sm font-semibold text-[var(--foreground)]">
                                            {rootLabel}
                                          </span>
                                        );
                                      }
                                      return (
                                        <span className="text-sm leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                          <span className="text-[var(--muted-foreground)]">
                                            Allergy to
                                          </span>
                                          <span className="font-semibold text-[var(--foreground)]">
                                            {rootLabel}
                                          </span>
                                          {item.reaction ? (
                                            <>
                                              <span className="text-[var(--muted-foreground)]">
                                                —
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  togglePopover(item.id, "reaction")
                                                }
                                                className="slot-token font-medium"
                                                title="Click to change reaction"
                                              >
                                                {item.reaction.toLowerCase()}
                                              </button>
                                            </>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                togglePopover(item.id, "reaction")
                                              }
                                              className="ghost-token ml-1"
                                            >
                                              + reaction
                                            </button>
                                          )}
                                          {item.severity ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                togglePopover(item.id, "severity")
                                              }
                                              className="slot-token font-medium"
                                              title="Click to change severity"
                                            >
                                              ({item.severity.toLowerCase()})
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                togglePopover(item.id, "severity")
                                              }
                                              className="ghost-token ml-1"
                                            >
                                              + severity
                                            </button>
                                          )}
                                        </span>
                                      );
                                    }
                                    if (hCat === "FAMILY") {
                                      const hasPrefix = rootLabel
                                        .toLowerCase()
                                        .startsWith("family history");
                                      return (
                                        <span className="text-sm leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                          {!hasPrefix && (
                                            <span className="text-[var(--muted-foreground)]">
                                              Family history of
                                            </span>
                                          )}
                                          <span className="font-semibold text-[var(--foreground)]">
                                            {rootLabel}
                                          </span>
                                          {item.relative ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                togglePopover(item.id, "relative")
                                              }
                                              className="slot-token font-medium"
                                              title="Click to change relative"
                                            >
                                              ({item.relative})
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                togglePopover(item.id, "relative")
                                              }
                                              className="ghost-token ml-1"
                                            >
                                              + relative
                                            </button>
                                          )}
                                        </span>
                                      );
                                    }
                                    if (hCat === "SOCIAL") {
                                      return (
                                        <span className="text-sm leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              togglePopover(item.id, "status")
                                            }
                                            className="slot-token font-medium"
                                            title="Click to change status (Current / Ex / Never)"
                                          >
                                            {item.status || "Current"}
                                          </button>
                                          <span className="font-semibold text-[var(--foreground)]">
                                            {rootLabel}
                                          </span>
                                        </span>
                                      );
                                    }
                                    // CHRONIC
                                    return (
                                      <span className="text-sm leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "status")
                                          }
                                          className="slot-token font-medium"
                                          title="Click to toggle Known / Resolved"
                                        >
                                          {item.status || "Known"}
                                        </button>
                                        <span className="font-semibold text-[var(--foreground)]">
                                          {rootLabel}
                                        </span>
                                        {item.duration ? (
                                          <>
                                            <span className="text-[var(--muted-foreground)]">
                                              for
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                togglePopover(item.id, "duration")
                                              }
                                              className="slot-token font-medium"
                                              title="Click to change years"
                                            >
                                              {DURATION_LABELS[item.duration] ||
                                                item.duration}
                                            </button>
                                          </>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              togglePopover(item.id, "duration")
                                            }
                                            className="ghost-token ml-1"
                                          >
                                            + years
                                          </button>
                                        )}
                                        {item.controlStatus ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              togglePopover(
                                                item.id,
                                                "controlStatus"
                                              )
                                            }
                                            className="slot-token font-medium"
                                            title="Click to change control status"
                                          >
                                            ({item.controlStatus.toLowerCase()})
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              togglePopover(
                                                item.id,
                                                "controlStatus"
                                              )
                                            }
                                            className="ghost-token ml-1"
                                          >
                                            + status
                                          </button>
                                        )}
                                      </span>
                                    );
                                  })()
                                ) : activeKey === "ON_EXAMINATION" ? (
                                  <span className="text-sm leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                    <span className="font-semibold text-[var(--foreground)]">
                                      {rootLabel}
                                    </span>

                                    {item.site ? (
                                      <>
                                        <span className="text-[var(--muted-foreground)]">
                                          —
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "site")
                                          }
                                          className="slot-token font-medium"
                                          title={`Click to change ${(tpl?.siteLabel || "finding").toLowerCase()}`}
                                        >
                                          {item.site}
                                        </button>
                                      </>
                                    ) : (
                                      tpl &&
                                      tpl.findingSite.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "site")
                                          }
                                          className="ghost-token ml-1"
                                        >
                                          + {tpl.siteLabel.toLowerCase()}
                                        </button>
                                      )
                                    )}

                                    {item.cause ? (
                                      <>
                                        <span className="text-[var(--muted-foreground)]">
                                          · {tpl?.causeLabel ? `${tpl.causeLabel}:` : ""}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "cause")
                                          }
                                          className="slot-token font-medium"
                                          title={`Click to change ${(tpl?.causeLabel || "attribute").toLowerCase()}`}
                                        >
                                          {item.cause}
                                        </button>
                                      </>
                                    ) : (
                                      tpl &&
                                      tpl.possibleCauses.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "cause")
                                          }
                                          className="ghost-token ml-1"
                                        >
                                          + {tpl.causeLabel.toLowerCase()}
                                        </button>
                                      )
                                    )}

                                    {item.laterality ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          togglePopover(item.id, "laterality")
                                        }
                                        className="slot-token font-medium"
                                        title="Click to change laterality"
                                      >
                                        ({item.laterality})
                                      </button>
                                    ) : (
                                      tpl &&
                                      !tpl.hasBuiltInLaterality &&
                                      tpl.laterality.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "laterality")
                                          }
                                          className="ghost-token ml-1"
                                        >
                                          + side
                                        </button>
                                      )
                                    )}
                                  </span>
                                ) : (
                                  <span className="text-sm leading-relaxed flex flex-wrap items-center gap-x-1.5 gap-y-1">
                                    {hasLeadingLat && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          togglePopover(item.id, "laterality")
                                        }
                                        className="slot-token font-medium"
                                        title="Click to change laterality"
                                      >
                                        {item.laterality}
                                      </button>
                                    )}

                                    <span className="font-semibold text-[var(--foreground)]">
                                      {rootText}
                                    </span>

                                    {tpl && item.site && (
                                      <>
                                        {(item.site.toLowerCase().startsWith("localized")
                                          ? "—"
                                          : tpl.sitePrep) && (
                                          <span className="text-[var(--muted-foreground)]">
                                            {item.site.toLowerCase().startsWith("localized")
                                              ? "—"
                                              : tpl.sitePrep}
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "site")
                                          }
                                          className="slot-token font-medium"
                                          title={`Click to change ${tpl.siteLabel.toLowerCase()}`}
                                        >
                                          {item.site}
                                        </button>
                                      </>
                                    )}

                                    {tpl && item.cause && (
                                      <>
                                        <span className="text-[var(--muted-foreground)]">
                                          {tpl.causePrep || "·"}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "cause")
                                          }
                                          className="slot-token font-medium"
                                          title={`Click to change ${tpl.causeLabel.toLowerCase()}`}
                                        >
                                          {item.cause}
                                        </button>
                                      </>
                                    )}

                                    {item.severity && (
                                      <>
                                        <span className="text-[var(--muted-foreground)]">
                                          ·
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "severity")
                                          }
                                          className="slot-token font-medium"
                                          title="Click to change severity"
                                        >
                                          {item.severity}
                                        </button>
                                      </>
                                    )}

                                    {item.duration ? (
                                      <>
                                        <span className="text-[var(--muted-foreground)]">
                                          for
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "duration")
                                          }
                                          className="slot-token font-medium"
                                          title="Click to change duration"
                                        >
                                          {DURATION_LABELS[item.duration] ||
                                            item.duration}
                                        </button>
                                      </>
                                    ) : (
                                      activeKey === "CHIEF_COMPLAINT" && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "duration")
                                          }
                                          className="ghost-token ml-1"
                                        >
                                          + duration
                                        </button>
                                      )
                                    )}

                                    {tpl && !item.site && !item.cause && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          togglePopover(item.id, "site")
                                        }
                                        className="ghost-token ml-1"
                                      >
                                        + {tpl.siteLabel.toLowerCase()}
                                      </button>
                                    )}

                                    {activeKey === "DIAGNOSIS" && (
                                      item.status ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "status")
                                          }
                                          className="slot-token text-xs text-[var(--muted-foreground)] ml-1"
                                          title="Click to toggle Provisional / Confirmed"
                                        >
                                          {item.status}
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            togglePopover(item.id, "status")
                                          }
                                          className="ghost-token ml-1"
                                        >
                                          + status
                                        </button>
                                      )
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              aria-label={`Remove ${item.preferredTerm}`}
                              className="text-xs px-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)] shrink-0 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>

                          {/* Inline Chip Popover */}
                          {isPopOpen && popField === "code" && (
                            <div className="mt-2 p-3 rounded-lg bg-[var(--content)] border border-[var(--border)] text-xs space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-[var(--success)]">
                                  {item.isFreeText
                                    ? "Uncoded Free Text"
                                    : "✓ SNOMED CT Coded"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setOpenPopover(null)}
                                  className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                                >
                                  Close ×
                                </button>
                              </div>
                              {!item.isFreeText && (
                                <>
                                  <div className="font-mono">
                                    <span className="text-[var(--muted-foreground)]">
                                      Primary:
                                    </span>{" "}
                                    <strong>{item.conceptId}</strong> | {item.fsn}
                                  </div>
                                  {item.lateralitySctid && (
                                    <div className="font-mono">
                                      <span className="text-[var(--muted-foreground)]">
                                        Laterality (272741003):
                                      </span>{" "}
                                      <strong>{item.lateralitySctid}</strong>
                                    </div>
                                  )}
                                  {item.secondarySctid && (
                                    <div className="font-mono">
                                      <span className="text-[var(--muted-foreground)]">
                                        Secondary ({item.secondaryRole || "related"}):
                                      </span>{" "}
                                      <strong>{item.secondarySctid}</strong>
                                      {item.secondaryFsn ? ` | ${item.secondaryFsn}` : ""}
                                    </div>
                                  )}
                                  {item.fhirResource && (
                                    <div className="font-mono">
                                      <span className="text-[var(--muted-foreground)]">
                                        FHIR Target:
                                      </span>{" "}
                                      <strong>{item.fhirResource}</strong>
                                    </div>
                                  )}
                                  {item.rootConceptId &&
                                    item.conceptId !== item.rootConceptId && (
                                      <div className="font-mono">
                                        <span className="text-[var(--muted-foreground)]">
                                          Root:
                                        </span>{" "}
                                        {item.rootConceptId} | {item.rootLabel}{" "}
                                        (lexically promoted from slots)
                                      </div>
                                    )}
                                </>
                              )}
                            </div>
                          )}

                          {isPopOpen && popField && popField !== "code" && (
                            <div className="mt-2 p-2.5 rounded-lg bg-[var(--content)] border border-[var(--primary)]/40 text-xs flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-[var(--muted-foreground)]">
                                  Change{" "}
                                  {popField === "site"
                                    ? tpl?.siteLabel || "Site"
                                    : popField === "cause"
                                    ? tpl?.causeLabel || "Cause"
                                    : popField === "laterality"
                                    ? "Laterality"
                                    : popField === "severity"
                                    ? tpl?.moreLabel || "Severity"
                                    : popField === "status"
                                    ? "Status"
                                    : popField === "controlStatus"
                                    ? "Control"
                                    : popField === "procedureYear"
                                    ? "Year"
                                    : popField === "reaction"
                                    ? "Reaction"
                                    : popField === "relative"
                                    ? "Relative"
                                    : activeKey === "MEDICAL_HISTORY"
                                    ? "Years"
                                    : "Duration"}
                                  :
                                </span>

                                {(popField === "site"
                                  ? tpl?.findingSite || []
                                  : popField === "cause"
                                  ? tpl?.possibleCauses || []
                                  : popField === "laterality"
                                  ? tpl?.laterality || ["Left", "Right", "Bilateral"]
                                  : popField === "severity"
                                  ? activeKey === "MEDICAL_HISTORY"
                                    ? [...ALLERGY_SEVERITY_OPTS]
                                    : tpl?.moreOptions || ["mild", "moderate", "severe"]
                                  : popField === "status"
                                  ? activeKey === "MEDICAL_HISTORY"
                                    ? item.historyCategory === "SOCIAL"
                                      ? [...SOCIAL_STATUS_OPTS]
                                      : [...CHRONIC_STATUS_OPTS]
                                    : [...DX_STATUSES]
                                  : popField === "controlStatus"
                                  ? [...CHRONIC_CONTROL_OPTS]
                                  : popField === "procedureYear"
                                  ? [...SURGICAL_YEAR_OPTS]
                                  : popField === "reaction"
                                  ? [...ALLERGY_REACTION_OPTS]
                                  : popField === "relative"
                                  ? [...FAMILY_RELATIVE_OPTS]
                                  : activeKey === "MEDICAL_HISTORY"
                                  ? [...CHRONIC_YEAR_OPTS]
                                  : [...DURATION_OPTS]
                                ).map((opt) => {
                                  const currentVal = item[popField] ?? null;
                                  const active = currentVal === opt;
                                  const disp =
                                    popField === "duration"
                                      ? DURATION_LABELS[opt] || opt
                                      : opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        updateCommittedSlot(item.id, popField, opt)
                                      }
                                      className={`px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                                        active
                                          ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                                          : "bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)]"
                                      }`}
                                    >
                                      {disp}
                                    </button>
                                  );
                                })}

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCommittedSlot(item.id, popField, null)
                                  }
                                  className="px-2 py-0.5 rounded-full border border-dashed border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                                >
                                  Clear
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => setOpenPopover(null)}
                                className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                              >
                                Done
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--muted-foreground)]">
                  Prescription stays clean English — settled SNOMED CT codes appear in the tray below.
                </span>
                <button
                  type="button"
                  onClick={() => switchSection(nextSection.key)}
                  className="px-3.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {currentIdx === SECTIONS.length - 1
                    ? "Done ✓"
                    : `Next: ${nextSection.label} →`}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Dedicated Always-Visible PoC Demo Tray: Settled SNOMED CT Codes (Table | SNOMED Graph) */}
        <SettledCodesTray
          sections={SECTIONS.map((s) => ({ key: s.key, label: s.label }))}
          committedBySection={committedBySection}
          templates={templates}
          slotCatalog={slotCatalog}
          onAcceptNextHop={handleAcceptNextHop}
        />

        {/* Collapsible Raw JSON / L1-L2 Score Math Inspector (collapsed by default) */}
        <InspectorDrawer
          open={inspectorOpen}
          onToggle={() => setInspectorOpen((prev) => !prev)}
          activeContext={activeKey}
          lastResponse={searchResponse}
          committedBySection={committedBySection}
          vitals={vitals}
        />
      </div>

      {/* A4 Prescription Print / PDF Preview Modal */}
      <PrintPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        committedBySection={committedBySection}
        templates={templates}
        vitals={vitals}
      />
    </div>
  );
}
