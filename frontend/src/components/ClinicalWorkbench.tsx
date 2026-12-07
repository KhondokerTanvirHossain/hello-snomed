"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type {
  CommittedEncounterItem,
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
import { commitEncounterItem, searchTerminology } from "../lib/api";
import {
  ALLERGY_REACTION_OPTS,
  ALLERGY_SEVERITY_OPTS,
  applyMutuallyExclusiveSlotGuard,
  buildPartOfSpeechCodes,
  buildPlainSentence,
  CHRONIC_CONTROL_OPTS,
  CHRONIC_STATUS_OPTS,
  CHRONIC_YEAR_OPTS,
  DURATION_UNITS,
  type DurationUnit,
  FAMILY_RELATIVE_OPTS,
  formatDurationFromNumUnit,
  formatDurationLabel,
  parseDurationNumUnit,
  resolveLexicalPromotion,
  SOCIAL_STATUS_OPTS,
  SURGICAL_YEAR_OPTS,
  TIER2_ONSET_OPTS,
  TIER2_SEVERITY_OPTS,
} from "../lib/clinicalSentence";
import {
  type EncounterMap,
  parseVoiceTranscript,
  SCENARIO_PRESETS,
  VOICE_SAMPLE_SCRIPTS,
  type VoiceStagedDraft,
} from "../lib/presets";
import { CliniOwl } from "./CliniOwl";
import { InspectorDrawer } from "./InspectorDrawer";
import { PrintPreviewModal } from "./PrintPreviewModal";
import { SettledCodesTray } from "./SettledCodesTray";
import type { UniverseNode } from "./MatteBubbleUniverse";

const DynamicMatteBubbleUniverse = dynamic(
  () => import("./MatteBubbleUniverse").then((m) => m.MatteBubbleUniverse),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-[320px] items-center justify-center rounded-[12px] border text-xs"
        style={{
          background: "var(--bg-subtle)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-tertiary)",
        }}
      >
        Loading SNOMED CT Universe…
      </div>
    ),
  }
);

const TABS: { id: UiContext; label: string; actionLabel: string }[] = [
  { id: "CHIEF_COMPLAINT", label: "C/C List", actionLabel: "Elaborate" },
  { id: "MEDICAL_HISTORY", label: "Medical History", actionLabel: "Specify" },
  { id: "ON_EXAMINATION", label: "On Examination", actionLabel: "Specify" },
  { id: "INVESTIGATION", label: "Investigation", actionLabel: "Notes" },
  { id: "DIAGNOSIS", label: "Diagnosis", actionLabel: "Specify" },
];

const HISTORY_FILTERS: { id: HistoryCategory; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "CHRONIC", label: "Chronic" },
  { id: "SURGICAL", label: "Surgical" },
  { id: "ALLERGY", label: "Allergy" },
  { id: "FAMILY", label: "Family" },
  { id: "SOCIAL", label: "Social" },
];

const OE_FILTERS: { id: OeSystem; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "GENERAL", label: "General" },
  { id: "CARDIOVASCULAR", label: "Cardiovascular" },
  { id: "RESPIRATORY", label: "Respiratory" },
  { id: "ABDOMINAL", label: "Abdominal" },
  { id: "NEUROLOGICAL", label: "Neurological" },
  { id: "LOCOMOTOR", label: "Locomotor" },
  { id: "UROGENITAL", label: "Urogenital" },
];

interface MicroPopoverState {
  itemId: string;
  slot: "site" | "cause" | "laterality" | "duration";
  x: number;
  y: number;
}

interface ClinicalWorkbenchProps {
  encounter: EncounterMap;
  setEncounter: React.Dispatch<React.SetStateAction<EncounterMap>>;
  vitals: VitalsState;
  setVitals: React.Dispatch<React.SetStateAction<VitalsState>>;
  catalog: Record<string, GuidedTemplate>;
  slotCatalog: Record<string, SlotCode[]>;
  backendStatus: "online" | "offline" | "checking";
  onBackendStatusChange: (status: "online" | "offline") => void;
  theme: "light" | "dark";
  activeTab: UiContext;
  setActiveTab: (tab: UiContext) => void;
  onSelectUniverseNode?: (node: UniverseNode) => void;
}

export function ClinicalWorkbench({
  encounter,
  setEncounter,
  vitals,
  setVitals,
  catalog,
  slotCatalog,
  backendStatus,
  onBackendStatusChange,
  theme,
  activeTab,
  setActiveTab,
  onSelectUniverseNode,
}: ClinicalWorkbenchProps) {
  const [viewMode, setViewMode] = useState<"clinician" | "studio">("clinician");
  const [searchMode, setSearchMode] = useState<SearchMode>("GUIDED");
  const [historyCategory, setHistoryCategory] = useState<HistoryCategory>("ALL");
  const [oeSystem, setOeSystem] = useState<OeSystem>("ALL");
  const [activePresetId, setActivePresetId] = useState<string>("empty");

  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [searchRes, setSearchRes] = useState<SearchResponse | null>(null);
  const [lastE2eMs, setLastE2eMs] = useState<number | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [tier2OpenIds, setTier2OpenIds] = useState<Record<string, boolean>>({});
  const [microPopover, setMicroPopover] = useState<MicroPopoverState | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  // Voice-to-Slot staging
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceScriptsOpen, setVoiceScriptsOpen] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState<VoiceStagedDraft | null>(null);

  // Studio Universe selection
  const [studioSelectedNodeId, setStudioSelectedNodeId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeItems = useMemo(() => encounter[activeTab] || [], [encounter, activeTab]);
  const addedConceptIds = useMemo(() => {
    const s = new Set<string>();
    for (const it of activeItems) {
      if (it.conceptId) s.add(it.conceptId);
      if (it.rootConceptId) s.add(it.rootConceptId);
    }
    return s;
  }, [activeItems]);

  const allEncounterConceptIds = useMemo(() => {
    const ids: string[] = [];
    for (const list of Object.values(encounter)) {
      for (const it of list) {
        if (it.conceptId) ids.push(it.conceptId);
        if (it.rootConceptId && it.rootConceptId !== it.conceptId) {
          ids.push(it.rootConceptId);
        }
      }
    }
    return ids;
  }, [encounter]);

  const ccConceptIds = useMemo(
    () =>
      (encounter.CHIEF_COMPLAINT || [])
        .map((i) => i.rootConceptId || i.conceptId)
        .filter((x): x is string => Boolean(x)),
    [encounter.CHIEF_COMPLAINT]
  );

  // Live GET /api/search effect (both empty query for chips + typed query for results)
  useEffect(() => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const delay = query.trim().length === 0 ? 0 : 65;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await searchTerminology(
          {
            q: query,
            uiContext: activeTab,
            historyCategory,
            oeSystem,
            mode: searchMode,
            activeConcepts: allEncounterConceptIds,
            ccConcepts: ccConceptIds,
          },
          ctrl.signal
        );
        setSearchRes(res.data);
        setLastE2eMs(res.e2eMs);
        onBackendStatusChange("online");

        // Safety invariant: NEVER auto-highlight amber Did-You-Mean fuzzy guesses
        if (query.trim().length > 0) {
          if (res.data.usedFuzzyFallback) {
            setActiveIdx(-1);
          } else {
            setActiveIdx(res.data.matchedConcepts.length > 0 ? 0 : -1);
          }
        } else {
          setActiveIdx(-1);
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        onBackendStatusChange("offline");
      } finally {
        setIsSearching(false);
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [
    query,
    activeTab,
    historyCategory,
    oeSystem,
    searchMode,
    allEncounterConceptIds,
    ccConceptIds,
    onBackendStatusChange,
  ]);

  // Global defocus auto-collapse (outside click & Escape)
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.isConnected) return;
      if (target.closest("[data-clinioo-keep-open='true']")) return;
      if (target.closest("[data-clinioo-popover='true']")) return;
      setExpandedItemId(null);
      setMicroPopover(null);
      if (!target.closest("[data-clinioo-search-box='true']")) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setExpandedItemId(null);
        setMicroPopover(null);
        setDropdownOpen(false);
        setVoiceScriptsOpen(false);
      }
    };
    document.addEventListener("click", onDocClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const fireBackendCommit = useCallback(
    async (item: CommittedEncounterItem) => {
      try {
        await commitEncounterItem({
          conceptId: item.conceptId,
          rootConceptId: item.rootConceptId,
          preferredTerm: item.preferredTerm,
          freeText: item.freeText,
          selectedRank: item.selectedRank || 1,
          uiContext: item.uiContext,
          historyCategory: item.historyCategory,
          oeSystem: item.oeSystem,
          lateralitySctid: item.lateralitySctid,
          secondarySctid: item.secondarySctid,
          secondaryRole: item.secondaryRole,
          secondaryFsn: item.secondaryFsn,
          fhirTarget: item.fhirResource,
          site: item.site,
          cause: item.cause,
          laterality: item.laterality,
          duration: item.duration,
          severity: item.severity,
          status: item.status,
          reaction: item.reaction,
          relative: item.relative,
          procedureYear: item.procedureYear,
        });
        onBackendStatusChange("online");
      } catch {
        // Keep UI responsive even if backend is offline
      }
    },
    [onBackendStatusChange]
  );

  const addConceptToTab = useCallback(
    (
      concept: Pick<
        MatchedConcept,
        | "conceptId"
        | "preferredTerm"
        | "displayLabel"
        | "fsn"
        | "semanticTag"
        | "hasGuidedSlots"
        | "historyCategory"
        | "fhirResource"
        | "lateralitySctid"
        | "secondarySctid"
        | "secondaryRole"
        | "secondaryFsn"
      > & {
        uiContext?: UiContext;
        site?: string | null;
        cause?: string | null;
        laterality?: string | null;
        duration?: string | null;
        severity?: string | null;
        onset?: string | null;
        oeSystem?: string | null;
      },
      selectedRank = 1
    ) => {
      const targetTab = concept.uiContext || activeTab;
      const tpl = catalog[concept.conceptId];
      const newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const promo = resolveLexicalPromotion(
        tpl,
        concept.site ?? null,
        concept.cause ?? null
      );

      const newItem: CommittedEncounterItem = {
        id: newId,
        conceptId: promo ? promo.pairedConceptId : concept.conceptId,
        rootConceptId: concept.conceptId,
        rootLabel: concept.displayLabel || concept.preferredTerm,
        preferredTerm: promo ? promo.pairedLabel : concept.preferredTerm,
        freeText: null,
        isFreeText: false,
        semanticTag: concept.semanticTag || "finding",
        fsn: promo ? promo.pairedFsn : concept.fsn,
        uiContext: targetTab,
        historyCategory:
          concept.historyCategory ||
          (targetTab === "MEDICAL_HISTORY"
            ? historyCategory === "ALL"
              ? "CHRONIC"
              : historyCategory
            : null),
        oeSystem:
          concept.oeSystem ||
          (targetTab === "ON_EXAMINATION"
            ? oeSystem === "ALL"
              ? "GENERAL"
              : oeSystem
            : null),
        lateralitySctid: concept.lateralitySctid || null,
        secondarySctid: concept.secondarySctid || null,
        secondaryRole: concept.secondaryRole || null,
        secondaryFsn: concept.secondaryFsn || null,
        fhirResource: concept.fhirResource || null,
        site: concept.site ?? null,
        cause: concept.cause ?? null,
        laterality: concept.laterality ?? null,
        duration: concept.duration ?? null,
        severity: concept.severity ?? null,
        onset: concept.onset ?? null,
        remarks: null,
        status: targetTab === "DIAGNOSIS" ? "Provisional" : null,
        reaction: null,
        relative: null,
        procedureYear: null,
        controlStatus: null,
        partOfSpeechCodes: [],
        nextHops: tpl?.nextHops || [],
        selectedRank,
        usageBoost: 0,
        committedAt: new Date().toISOString(),
      };
      newItem.partOfSpeechCodes = buildPartOfSpeechCodes(newItem, slotCatalog);

      setEncounter((prev) => {
        const current = prev[targetTab] || [];
        if (current.some((x) => x.rootConceptId === newItem.rootConceptId && !x.isFreeText)) {
          return prev;
        }
        return {
          ...prev,
          [targetTab]: [...current, newItem],
        };
      });

      setQuery("");
      setDropdownOpen(false);
      setActiveIdx(-1);
      setMicroPopover(null);
      setStudioSelectedNodeId(newItem.conceptId);

      // GUIDED mode auto-expands the right-pane accordion
      if (searchMode === "GUIDED" && (tpl || concept.hasGuidedSlots || targetTab === "MEDICAL_HISTORY" || targetTab === "ON_EXAMINATION")) {
        setExpandedItemId(newId);
      } else {
        setExpandedItemId(null);
      }

      void fireBackendCommit(newItem);
    },
    [
      activeTab,
      catalog,
      slotCatalog,
      historyCategory,
      oeSystem,
      searchMode,
      setEncounter,
      fireBackendCommit,
    ]
  );

  const handleSelectMatchedConcept = useCallback(
    (concept: MatchedConcept, idx: number, e?: React.MouseEvent) => {
      e?.stopPropagation();
      // Compound macro expansion (e.g. HTN + DM -> 2 separate rows)
      if (concept.compoundExpandsTo && concept.compoundExpandsTo.length > 0) {
        concept.compoundExpandsTo.forEach((chip, cIdx) => {
          addConceptToTab(
            {
              conceptId: chip.conceptId,
              preferredTerm: chip.preferredTerm,
              displayLabel: chip.displayLabel,
              fsn: chip.fsn,
              semanticTag: chip.semanticTag,
              hasGuidedSlots: chip.hasGuidedSlots,
              historyCategory: chip.historyCategory,
              fhirResource: chip.fhirResource,
            },
            idx + 1 + cIdx
          );
        });
        setExpandedItemId(null);
        return;
      }
      addConceptToTab(concept, idx + 1);
    },
    [addConceptToTab]
  );

  const handleSelectChip = useCallback(
    (chip: QuickChip, e?: React.MouseEvent) => {
      e?.stopPropagation();
      addConceptToTab(
        {
          conceptId: chip.conceptId,
          preferredTerm: chip.preferredTerm,
          displayLabel: chip.displayLabel,
          fsn: chip.fsn,
          semanticTag: chip.semanticTag,
          hasGuidedSlots: chip.hasGuidedSlots,
          historyCategory: chip.historyCategory,
          fhirResource: chip.fhirResource,
        },
        1
      );
    },
    [addConceptToTab]
  );

  const addFreeText = useCallback(
    (text: string, e?: React.MouseEvent) => {
      e?.stopPropagation();
      const cleaned = text.trim();
      if (!cleaned) return;
      const newId = `free-${Date.now()}`;
      const freeItem: CommittedEncounterItem = {
        id: newId,
        conceptId: null,
        rootConceptId: null,
        rootLabel: cleaned,
        preferredTerm: cleaned,
        freeText: cleaned,
        isFreeText: true,
        semanticTag: null,
        fsn: null,
        uiContext: activeTab,
        site: null,
        cause: null,
        laterality: null,
        duration: null,
        severity: null,
        onset: null,
        remarks: null,
        status: null,
        partOfSpeechCodes: [],
        nextHops: [],
        selectedRank: 0,
        usageBoost: 0,
        committedAt: new Date().toISOString(),
      };
      setEncounter((prev) => ({
        ...prev,
        [activeTab]: [...(prev[activeTab] || []), freeItem],
      }));
      setQuery("");
      setDropdownOpen(false);
      setActiveIdx(-1);
      setExpandedItemId(null);
      void fireBackendCommit(freeItem);
    },
    [activeTab, setEncounter, fireBackendCommit]
  );

  const updateItem = useCallback(
    (
      itemId: string,
      patch: Partial<CommittedEncounterItem>,
      section: UiContext = activeTab
    ) => {
      let updatedSnapshot: CommittedEncounterItem | null = null;
      setEncounter((prev) => {
        const list = prev[section] || [];
        const nextList = list.map((it) => {
          if (it.id !== itemId) return it;
          const tpl = catalog[it.rootConceptId || it.conceptId || ""];
          const guarded = applyMutuallyExclusiveSlotGuard(
            it.site,
            it.cause,
            patch.site !== undefined ? patch.site : it.site,
            patch.cause !== undefined ? patch.cause : it.cause
          );
          const merged: CommittedEncounterItem = {
            ...it,
            ...patch,
            site: guarded.site,
            cause: guarded.cause,
          };

          // Strict lexical promotion check (never auto-promote correlated Dx)
          if (!merged.isFreeText && tpl) {
            const promo = resolveLexicalPromotion(tpl, merged.site, merged.cause);
            if (promo) {
              merged.conceptId = promo.pairedConceptId;
              merged.preferredTerm = promo.pairedLabel;
              merged.fsn = promo.pairedFsn;
            } else if (merged.rootConceptId) {
              merged.conceptId = merged.rootConceptId;
              merged.preferredTerm = tpl.rootLabel || merged.rootLabel;
              merged.fsn = tpl.rootFsn || merged.fsn;
            }
          }

          // Update laterality SCTID
          if (merged.laterality === "Left") merged.lateralitySctid = "7771000";
          else if (merged.laterality === "Right") merged.lateralitySctid = "24028007";
          else if (merged.laterality === "Bilateral") merged.lateralitySctid = "51440002";
          else merged.lateralitySctid = null;

          merged.partOfSpeechCodes = buildPartOfSpeechCodes(merged, slotCatalog);
          updatedSnapshot = merged;
          return merged;
        });
        return { ...prev, [section]: nextList };
      });

      if (updatedSnapshot) {
        void fireBackendCommit(updatedSnapshot);
      }
    },
    [activeTab, catalog, slotCatalog, setEncounter, fireBackendCommit]
  );

  const removeItem = useCallback(
    (itemId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setEncounter((prev) => ({
        ...prev,
        [activeTab]: (prev[activeTab] || []).filter((it) => it.id !== itemId),
      }));
      if (expandedItemId === itemId) setExpandedItemId(null);
      if (microPopover?.itemId === itemId) setMicroPopover(null);
    },
    [activeTab, expandedItemId, microPopover, setEncounter]
  );

  const clearTab = useCallback(() => {
    setEncounter((prev) => ({ ...prev, [activeTab]: [] }));
    setExpandedItemId(null);
    setMicroPopover(null);
  }, [activeTab, setEncounter]);

  const handleAddNextHop = useCallback(
    (hop: NextHop) => {
      addConceptToTab(
        {
          conceptId: hop.conceptId,
          preferredTerm: hop.displayLabel,
          displayLabel: hop.displayLabel,
          fsn: hop.fsn,
          semanticTag: hop.targetSection === "INVESTIGATION" ? "procedure" : "disorder",
          hasGuidedSlots: false,
          uiContext: hop.targetSection,
        },
        1
      );
    },
    [addConceptToTab]
  );

  const applyPreset = (presetId: string) => {
    const preset = SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    // Deep clone encounter arrays
    const cloned: EncounterMap = {
      CHIEF_COMPLAINT: preset.encounter.CHIEF_COMPLAINT.map((i) => ({
        ...i,
        partOfSpeechCodes: buildPartOfSpeechCodes(i, slotCatalog),
      })),
      MEDICAL_HISTORY: preset.encounter.MEDICAL_HISTORY.map((i) => ({
        ...i,
        partOfSpeechCodes: buildPartOfSpeechCodes(i, slotCatalog),
      })),
      ON_EXAMINATION: preset.encounter.ON_EXAMINATION.map((i) => ({
        ...i,
        partOfSpeechCodes: buildPartOfSpeechCodes(i, slotCatalog),
      })),
      INVESTIGATION: preset.encounter.INVESTIGATION.map((i) => ({
        ...i,
        partOfSpeechCodes: buildPartOfSpeechCodes(i, slotCatalog),
      })),
      DIAGNOSIS: preset.encounter.DIAGNOSIS.map((i) => ({
        ...i,
        partOfSpeechCodes: buildPartOfSpeechCodes(i, slotCatalog),
      })),
    };
    setEncounter(cloned);
    setVitals({ ...preset.vitals });
    setActiveTab(preset.targetTab);
    setExpandedItemId(null);
    setMicroPopover(null);
  };

  // Voice-to-Slot Web Speech API trigger
  const startVoiceDictation = (e: React.MouseEvent) => {
    e.stopPropagation();
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setVoiceScriptsOpen((v) => !v);
      return;
    }
    try {
      const rec = new Rec();
      rec.lang = "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setVoiceListening(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || "";
        if (transcript.trim()) {
          setVoiceDraft(parseVoiceTranscript(transcript, activeTab));
        }
      };
      rec.onerror = () => {
        setVoiceListening(false);
        setVoiceScriptsOpen(true);
      };
      rec.onend = () => setVoiceListening(false);
      rec.start();
    } catch {
      setVoiceListening(false);
      setVoiceScriptsOpen(true);
    }
  };

  const confirmVoiceDraft = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!voiceDraft) return;
    addConceptToTab(
      {
        conceptId: voiceDraft.rootConceptId,
        preferredTerm: voiceDraft.preferredTerm,
        displayLabel: voiceDraft.rootLabel,
        fsn: voiceDraft.fsn,
        semanticTag: voiceDraft.semanticTag,
        hasGuidedSlots: true,
        site: voiceDraft.site,
        cause: voiceDraft.cause,
        laterality: voiceDraft.laterality,
        duration: voiceDraft.duration,
        severity: voiceDraft.severity,
        onset: voiceDraft.onset,
        uiContext: voiceDraft.uiContext,
      },
      1
    );
    setVoiceDraft(null);
    setVoiceScriptsOpen(false);
  };

  // Search keyboard navigation (ArrowDown / ArrowUp / Enter)
  const matchedList = searchRes?.matchedConcepts || [];
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!dropdownOpen) setDropdownOpen(true);
      if (matchedList.length === 0) return;
      setActiveIdx((prev) => (prev + 1) % matchedList.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (matchedList.length === 0) return;
      setActiveIdx((prev) => (prev <= 0 ? matchedList.length - 1 : prev - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIdx >= 0 && activeIdx < matchedList.length) {
        handleSelectMatchedConcept(matchedList[activeIdx], activeIdx);
      } else if (!searchRes?.usedFuzzyFallback && query.trim()) {
        addFreeText(query);
      }
    }
  };

  // Filtered Suggested & Frequent chips (hide already added items)
  const suggestedChips = useMemo(() => {
    const raw = [
      ...(searchRes?.nextSymptomChips || []),
      ...(searchRes?.crossSectionChips || []),
    ];
    const seen = new Set<string>();
    return raw.filter((c) => {
      if (addedConceptIds.has(c.conceptId) || seen.has(c.conceptId)) return false;
      seen.add(c.conceptId);
      return true;
    });
  }, [searchRes, addedConceptIds]);

  const frequentChips = useMemo(() => {
    const raw = searchRes?.frequentChips || [];
    return raw.filter((c) => !addedConceptIds.has(c.conceptId));
  }, [searchRes, addedConceptIds]);

  const currentTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  const openMicroPopover = (
    e: React.MouseEvent,
    itemId: string,
    slot: MicroPopoverState["slot"]
  ) => {
    e.stopPropagation();
    // Disabled when row's accordion is open
    if (expandedItemId === itemId) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMicroPopover({
      itemId,
      slot,
      x: Math.min(window.innerWidth - 280, Math.max(16, rect.left)),
      y: Math.min(window.innerHeight - 220, rect.bottom + 6),
    });
  };

  const renderInteractiveSentence = (item: CommittedEncounterItem, tpl?: GuidedTemplate) => {
    const isRowExpanded = expandedItemId === item.id;
    const plain = buildPlainSentence(item, tpl);

    // If accordion is open or it's free text / History / O/E without clickable inline slots, render plain text
    if (isRowExpanded || item.isFreeText || (!item.site && !item.cause && !item.laterality && !item.duration)) {
      return <span>{plain}</span>;
    }

    // Highlight clickable slot tokens for 0px-shift Micro-Popover
    const tokens: { text: string; slot: MicroPopoverState["slot"] }[] = [];
    if (item.laterality) tokens.push({ text: item.laterality, slot: "laterality" });
    if (item.site) tokens.push({ text: item.site, slot: "site" });
    if (item.cause) tokens.push({ text: item.cause, slot: "cause" });
    if (item.duration) {
      tokens.push({ text: formatDurationLabel(item.duration), slot: "duration" });
    }

    let segments: React.ReactNode[] = [plain];
    tokens.forEach((tok) => {
      const next: React.ReactNode[] = [];
      segments.forEach((seg, sIdx) => {
        if (typeof seg !== "string") {
          next.push(seg);
          return;
        }
        const idx = seg.indexOf(tok.text);
        if (idx === -1) {
          next.push(seg);
          return;
        }
        if (idx > 0) next.push(seg.slice(0, idx));
        next.push(
          <button
            key={`${item.id}-${tok.slot}-${sIdx}`}
            type="button"
            onClick={(e) => openMicroPopover(e, item.id, tok.slot)}
            className="clinioo-slot-link inline font-inherit"
            title={`Quick edit ${tok.slot}`}
          >
            {tok.text}
          </button>
        );
        if (idx + tok.text.length < seg.length) {
          next.push(seg.slice(idx + tok.text.length));
        }
      });
      segments = next;
    });

    return <>{segments}</>;
  };

  const popoverItem = microPopover
    ? activeItems.find((i) => i.id === microPopover.itemId) || null
    : null;
  const popoverTpl = popoverItem
    ? catalog[popoverItem.rootConceptId || popoverItem.conceptId || ""]
    : undefined;

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 py-5 sm:px-6">
      {/* Top Workbench Control Strip: Clinician View | Studio View + Scenario Presets */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex rounded-[10px] border p-0.5"
          style={{
            background: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              ["clinician", "Clinician View"],
              ["studio", "Studio View"],
            ] as const
          ).map(([id, label]) => {
            const active = viewMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className="clinioo-pressable rounded-[8px] px-3 py-1.5 text-xs font-semibold"
                style={{
                  background: active ? "var(--bg-surface)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-tertiary)",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : "none",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className="mr-1 text-xs font-medium"
            style={{ color: "var(--text-tertiary)" }}
          >
            Scenario:
          </span>
          {SCENARIO_PRESETS.map((p) => {
            const active = activePresetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="clinioo-pressable clinioo-focus rounded-[8px] border px-2.5 py-1 text-xs font-medium"
                style={{
                  background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                  borderColor: active ? "var(--accent-primary)" : "var(--border-subtle)",
                  color: active ? "var(--accent-primary)" : "var(--text-secondary)",
                }}
              >
                {p.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Clinical Surface Container */}
      <div
        className="overflow-hidden rounded-[16px] border"
        style={{
          background: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* 2-Row Clinical Header */}
        <header
          className="border-b px-5 py-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {/* Row 1: Title + PLAIN | GUIDED */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h1
                className="text-lg font-semibold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                Clinioo Workbench
              </h1>
              <span
                className="text-xs"
                style={{ color: "var(--text-tertiary)" }}
              >
                OPD Consultation
              </span>
            </div>

            <div
              className="inline-flex rounded-[10px] border p-0.5"
              role="group"
              aria-label="Documentation mode"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {(["PLAIN", "GUIDED"] as SearchMode[]).map((m) => {
                const active = searchMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSearchMode(m)}
                    className="clinioo-pressable rounded-[8px] px-3 py-1 text-xs font-semibold tracking-wide"
                    style={{
                      background: active ? "var(--accent-primary)" : "transparent",
                      color: active ? "#FFFFFF" : "var(--text-tertiary)",
                    }}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Patient Demographics + Flush-Aligned Print & Preview */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
              style={{ color: "var(--text-secondary)" }}
            >
              <span
                className="font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                A. Rahman
              </span>
              <span>42Y · Male</span>
              <span className="tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                MRN CLN-2026-0418
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="clinioo-pressable clinioo-focus inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-xs font-semibold"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 9V2h12v7" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
              Print &amp; Preview
            </button>
          </div>
        </header>

        {/* 5 Clinical Section Tabs */}
        <nav
          aria-label="Clinical documentation sections"
          className="flex items-center gap-1 overflow-x-auto border-b px-4 pt-2"
          style={{
            borderColor: "var(--border-subtle)",
            background: "var(--bg-subtle)",
          }}
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            const count = (encounter[t.id] || []).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  setExpandedItemId(null);
                  setMicroPopover(null);
                  setQuery("");
                  setDropdownOpen(false);
                }}
                className="relative flex items-center gap-2 whitespace-nowrap rounded-t-[10px] px-3.5 py-2.5 text-xs font-semibold transition-colors"
                style={{
                  background: active ? "var(--bg-surface)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-tertiary)",
                  borderBottom: active
                    ? "2px solid var(--accent-primary)"
                    : "2px solid transparent",
                }}
              >
                <span>{t.label}</span>
                {count > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                    style={{
                      background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                      color: active ? "var(--accent-primary)" : "var(--text-secondary)",
                    }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sub-filters for Medical History / On Examination + Compact Vitals Strip */}
        {activeTab === "MEDICAL_HISTORY" && (
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {HISTORY_FILTERS.map((f) => {
                const active = historyCategory === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryCategory(f.id)}
                    className="clinioo-pressable rounded-full border px-2.5 py-1 text-xs font-medium"
                    style={{
                      background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                      borderColor: active ? "var(--accent-primary)" : "var(--border-subtle)",
                      color: active ? "var(--accent-primary)" : "var(--text-secondary)",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              data-clinioo-keep-open="true"
              onClick={(e) => {
                e.stopPropagation();
                addConceptToTab(
                  {
                    conceptId: "409137002",
                    preferredTerm: "No known drug allergy",
                    displayLabel: "No known drug allergy (NKDA)",
                    fsn: "No known drug allergy (situation)",
                    semanticTag: "situation",
                    hasGuidedSlots: false,
                    historyCategory: "ALLERGY",
                    fhirResource: "AllergyIntolerance",
                    uiContext: "MEDICAL_HISTORY",
                  },
                  1
                );
              }}
              className="clinioo-pressable rounded-[8px] border px-2.5 py-1 text-xs font-semibold"
              style={{
                background: "var(--accent-soft)",
                borderColor: "var(--accent-primary)",
                color: "var(--accent-primary)",
              }}
            >
              + NKDA
            </button>
          </div>
        )}

        {activeTab === "ON_EXAMINATION" && (
          <div
            className="space-y-2.5 border-b px-5 py-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {OE_FILTERS.map((f) => {
                const active = oeSystem === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOeSystem(f.id)}
                    className="clinioo-pressable rounded-full border px-2.5 py-1 text-xs font-medium"
                    style={{
                      background: active ? "var(--accent-soft)" : "var(--bg-surface)",
                      borderColor: active ? "var(--accent-primary)" : "var(--border-subtle)",
                      color: active ? "var(--accent-primary)" : "var(--text-secondary)",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Compact Tabular Vitals Strip */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {(
                [
                  ["pulse", "Pulse", "/min"],
                  ["bp", "BP", "mmHg"],
                  ["temp", "Temp", "°F"],
                  ["rr", "RR", "/min"],
                  ["wt", "Wt", "kg"],
                  ["ht", "Ht", "cm"],
                ] as [keyof VitalsState, string, string][]
              ).map(([field, label, unit]) => (
                <label
                  key={field}
                  className="flex items-center justify-between gap-1 rounded-[8px] border px-2.5 py-1.5 text-xs"
                  style={{
                    background: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {label}
                  </span>
                  <input
                    type="text"
                    value={vitals[field]}
                    onChange={(e) =>
                      setVitals((v) => ({ ...v, [field]: e.target.value }))
                    }
                    placeholder={unit}
                    className="w-16 bg-transparent text-right font-medium tabular-nums outline-none"
                    style={{ color: "var(--text-primary)" }}
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Asymmetric 12-Column Clinical Split (5/12 Left Search | 7/12 Right Encounter) */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT PANE (5/12) */}
          <div
            className="border-b p-5 lg:col-span-5 lg:border-r lg:border-b-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {/* Uninterrupted Search Input + Voice Mic */}
            <div className="relative" data-clinioo-search-box="true">
              <div
                className="flex items-center gap-2 rounded-[12px] border px-3 py-2.5 transition-shadow focus-within:ring-2"
                style={{
                  background: "var(--bg-surface)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  style={{ color: "var(--text-tertiary)" }}
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDropdownOpen(true);
                    setExpandedItemId(null);
                    setMicroPopover(null);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={`Search ${currentTabMeta.label.toLowerCase()}… (e.g. low back pain, loose motion, nemonia)`}
                  aria-label={`Search ${currentTabMeta.label}`}
                  className="w-full bg-transparent text-sm outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="text-xs font-medium"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={startVoiceDictation}
                  aria-label="Voice dictation to clinical slots"
                  title="Voice-to-Slot dictation"
                  className="clinioo-pressable flex h-7 w-7 shrink-0 items-center justify-center rounded-full border"
                  style={{
                    background: voiceListening
                      ? "var(--accent-primary)"
                      : "var(--bg-subtle)",
                    borderColor: voiceListening
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                    color: voiceListening ? "#FFFFFF" : "var(--text-secondary)",
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" x2="12" y1="19" y2="22" />
                  </svg>
                </button>
              </div>

              {/* 1-Click Voice Sample Scripts Toggle */}
              <div className="mt-2 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setVoiceScriptsOpen((v) => !v);
                  }}
                  className="font-medium hover:underline"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  {voiceScriptsOpen
                    ? "Hide sample voice scripts"
                    : "Try 1-click voice scripts"}
                </button>
                {isSearching && (
                  <span style={{ color: "var(--text-tertiary)" }}>Searching…</span>
                )}
              </div>

              {voiceScriptsOpen && (
                <div
                  className="clinioo-pop mt-2 flex flex-wrap gap-1.5 rounded-[10px] border p-2.5"
                  style={{
                    background: "var(--bg-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {VOICE_SAMPLE_SCRIPTS.map((sc) => (
                    <button
                      key={sc.label}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setVoiceDraft(parseVoiceTranscript(sc.text, activeTab));
                      }}
                      className="clinioo-pressable rounded-[8px] border px-2.5 py-1 text-xs font-medium"
                      style={{
                        background: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Voice-to-Slot Staging Bar (Zero SNOMED codes shown) */}
              {voiceDraft && (
                <div
                  data-clinioo-keep-open="true"
                  className="clinioo-pop mt-2.5 rounded-[12px] border p-3"
                  style={{
                    background: "var(--accent-soft)",
                    borderColor: "var(--accent-primary)",
                  }}
                >
                  <div className="text-xs font-semibold" style={{ color: "var(--accent-primary)" }}>
                    Staged from Voice
                  </div>
                  <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                    &ldquo;{voiceDraft.transcript}&rdquo;
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                    <span
                      className="rounded-full px-2 py-0.5 font-medium"
                      style={{
                        background: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Finding: {voiceDraft.rootLabel}
                    </span>
                    {voiceDraft.site && (
                      <span
                        className="rounded-full px-2 py-0.5 font-medium"
                        style={{
                          background: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Site: {voiceDraft.site}
                      </span>
                    )}
                    {voiceDraft.cause && (
                      <span
                        className="rounded-full px-2 py-0.5 font-medium"
                        style={{
                          background: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Course: {voiceDraft.cause}
                      </span>
                    )}
                    {voiceDraft.duration && (
                      <span
                        className="rounded-full px-2 py-0.5 font-medium"
                        style={{
                          background: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Duration: {voiceDraft.duration}
                      </span>
                    )}
                    {voiceDraft.severity && (
                      <span
                        className="rounded-full px-2 py-0.5 font-medium"
                        style={{
                          background: "var(--bg-surface)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Severity: {voiceDraft.severity}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      data-clinioo-keep-open="true"
                      onClick={confirmVoiceDraft}
                      className="clinioo-pressable rounded-[8px] px-3 py-1 text-xs font-semibold text-white"
                      style={{ background: "var(--accent-primary)" }}
                    >
                      Confirm &amp; Add
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoiceDraft(null)}
                      className="rounded-[8px] px-2.5 py-1 text-xs font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Search Dropdown (Zero Finding/Disorder tags, Zero SNOMED codes) */}
              {dropdownOpen && query.trim().length > 0 && (
                <div
                  className="clinioo-pop absolute right-0 left-0 z-30 mt-1.5 max-h-[340px] overflow-y-auto rounded-[12px] border p-1.5"
                  style={{
                    background: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  {searchRes?.usedFuzzyFallback && matchedList.length > 0 && (
                    <div
                      className="mb-1.5 rounded-[8px] border px-3 py-2 text-xs font-medium"
                      style={{
                        background: "var(--status-warning-bg)",
                        borderColor: "var(--status-warning-border)",
                        color: "var(--status-warning)",
                      }}
                    >
                      Did you mean one of these? Press ↓ or click to confirm.
                    </div>
                  )}

                  {matchedList.map((c, idx) => {
                    const isFocused = idx === activeIdx;
                    const isCompound =
                      c.compoundExpandsTo && c.compoundExpandsTo.length > 0;
                    return (
                      <button
                        key={`${c.conceptId}-${idx}`}
                        type="button"
                        data-clinioo-keep-open="true"
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={(e) => handleSelectMatchedConcept(c, idx, e)}
                        className="flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left text-sm transition-colors"
                        style={{
                          background: isFocused
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: "var(--text-primary)",
                        }}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {c.displayLabel}
                          </div>
                          {isCompound ? (
                            <div
                              className="text-xs"
                              style={{ color: "var(--accent-primary)" }}
                            >
                              Expands to {c.compoundExpandsTo.length} separate history entries
                            </div>
                          ) : c.matchedSynonym &&
                            c.matchedSynonym.toLowerCase() !==
                              c.displayLabel.toLowerCase() ? (
                            <div
                              className="truncate text-xs"
                              style={{ color: "var(--text-tertiary)" }}
                            >
                              Matches &ldquo;{c.matchedSynonym}&rdquo;
                            </div>
                          ) : null}
                        </div>
                        {c.didYouMean && (
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium"
                            style={{
                              background: "var(--status-warning-bg)",
                              color: "var(--status-warning)",
                            }}
                          >
                            Did you mean?
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* 0ms Free-Text Escape Hatch */}
                  <button
                    type="button"
                    data-clinioo-keep-open="true"
                    onClick={(e) => addFreeText(query, e)}
                    className="mt-1 flex w-full items-center justify-between rounded-[8px] border-t px-3 py-2 text-left text-xs font-medium"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span>Add &ldquo;{query.trim()}&rdquo; as free text</span>
                    <span style={{ color: "var(--text-tertiary)" }}>0 ms</span>
                  </button>
                </div>
              )}
            </div>

            {/* Suggested Chips */}
            {suggestedChips.length > 0 && (
              <div className="mt-5">
                <div
                  className="mb-2 text-xs font-semibold"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Suggested
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedChips.slice(0, 8).map((chip) => (
                    <button
                      key={`sug-${chip.conceptId}`}
                      type="button"
                      data-clinioo-keep-open="true"
                      onClick={(e) => handleSelectChip(chip, e)}
                      className="clinioo-pressable clinioo-focus rounded-[8px] border px-2.5 py-1.5 text-xs font-medium"
                      style={{
                        background: "var(--accent-soft)",
                        borderColor: "transparent",
                        color: "var(--accent-primary)",
                      }}
                    >
                      + {chip.displayLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Frequent Chips */}
            {frequentChips.length > 0 && (
              <div className="mt-5">
                <div
                  className="mb-2 text-xs font-semibold"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Frequent
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {frequentChips.slice(0, 12).map((chip) => (
                    <button
                      key={`freq-${chip.conceptId}`}
                      type="button"
                      data-clinioo-keep-open="true"
                      onClick={(e) => handleSelectChip(chip, e)}
                      className="clinioo-pressable clinioo-focus rounded-[8px] border px-2.5 py-1.5 text-xs font-medium"
                      style={{
                        background: "var(--bg-subtle)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {chip.displayLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANE (7/12): Numbered Clinical Sentences */}
          <div className="flex flex-col p-5 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2
                className="text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {currentTabMeta.label}
              </h2>
              {activeItems.length > 0 && (
                <button
                  type="button"
                  onClick={clearTab}
                  className="text-xs font-medium hover:underline"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Clear
                </button>
              )}
            </div>

            {activeItems.length === 0 ? (
              <div
                className="flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed px-6 py-12 text-center"
                style={{
                  borderColor: "var(--border-subtle)",
                  background: "var(--bg-subtle)",
                }}
              >
                <CliniOwl size={52} />
                <p
                  className="mt-3 text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  No {currentTabMeta.label.toLowerCase()} entries yet
                </p>
                <p
                  className="mt-1 max-w-xs text-xs leading-relaxed"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Search on the left, tap a frequent finding, or use voice dictation.
                  Structured coding settles quietly in the background.
                </p>
              </div>
            ) : (
              <ol className="space-y-2">
                {activeItems.map((item, idx) => {
                  const tpl = catalog[item.rootConceptId || item.conceptId || ""];
                  const isOpen = expandedItemId === item.id;
                  const parsedDur = parseDurationNumUnit(item.duration);
                  const tier2Open = Boolean(tier2OpenIds[item.id]);

                  return (
                    <li
                      key={item.id}
                      data-clinioo-keep-open="true"
                      className="rounded-[12px] border transition-colors"
                      style={{
                        background: isOpen ? "var(--bg-subtle)" : "var(--bg-surface)",
                        borderColor: isOpen
                          ? "var(--accent-primary)"
                          : "var(--border-subtle)",
                      }}
                    >
                      {/* Sentence Row */}
                      <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-baseline gap-2.5 text-[14.5px] leading-relaxed">
                          <span
                            className="shrink-0 text-xs font-semibold tabular-nums"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            {idx + 1}.
                          </span>
                          <div
                            className="min-w-0 font-medium"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {renderInteractiveSentence(item, tpl)}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            data-clinioo-keep-open="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMicroPopover(null);
                              setExpandedItemId(isOpen ? null : item.id);
                            }}
                            className="clinioo-pressable rounded-[8px] border px-2.5 py-1 text-xs font-medium"
                            style={{
                              background: isOpen
                                ? "var(--accent-primary)"
                                : "var(--bg-surface)",
                              borderColor: isOpen
                                ? "var(--accent-primary)"
                                : "var(--border-subtle)",
                              color: isOpen ? "#FFFFFF" : "var(--text-secondary)",
                            }}
                          >
                            {isOpen
                              ? "Done"
                              : item.isFreeText
                              ? "Notes"
                              : currentTabMeta.actionLabel}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => removeItem(item.id, e)}
                            aria-label={`Remove ${item.rootLabel}`}
                            className="clinioo-pressable flex h-7 w-7 items-center justify-center rounded-[8px] text-sm"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            ×
                          </button>
                        </div>
                      </div>

                      {/* Single-Open Progressive Accordion */}
                      {isOpen && (
                        <div
                          className="clinioo-pop space-y-3 border-t px-4 py-3.5 text-xs"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          {/* Guided Template Slots (Site, Cause/Course, Laterality) */}
                          {tpl && tpl.findingSite.length > 0 && (
                            <div>
                              <div
                                className="mb-1.5 font-semibold"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {tpl.siteLabel || "Site"}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {tpl.findingSite.map((opt) => {
                                  const selected = item.site === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, {
                                          site: selected ? null : opt,
                                        })
                                      }
                                      className="clinioo-pressable rounded-[8px] border px-2.5 py-1 font-medium"
                                      style={{
                                        background: selected
                                          ? "var(--accent-primary)"
                                          : "var(--bg-surface)",
                                        borderColor: selected
                                          ? "var(--accent-primary)"
                                          : "var(--border-subtle)",
                                        color: selected
                                          ? "#FFFFFF"
                                          : "var(--text-primary)",
                                      }}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {tpl && tpl.possibleCauses.length > 0 && (
                            <div>
                              <div
                                className="mb-1.5 font-semibold"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {tpl.causeLabel || "Course / Cause"}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {tpl.possibleCauses.map((opt) => {
                                  const selected = item.cause === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, {
                                          cause: selected ? null : opt,
                                        })
                                      }
                                      className="clinioo-pressable rounded-[8px] border px-2.5 py-1 font-medium"
                                      style={{
                                        background: selected
                                          ? "var(--accent-primary)"
                                          : "var(--bg-surface)",
                                        borderColor: selected
                                          ? "var(--accent-primary)"
                                          : "var(--border-subtle)",
                                        color: selected
                                          ? "#FFFFFF"
                                          : "var(--text-primary)",
                                      }}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {tpl && tpl.laterality.length > 0 && (
                            <div>
                              <div
                                className="mb-1.5 font-semibold"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Laterality
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {tpl.laterality.map((opt) => {
                                  const selected = item.laterality === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, {
                                          laterality: selected ? null : opt,
                                        })
                                      }
                                      className="clinioo-pressable rounded-[8px] border px-2.5 py-1 font-medium"
                                      style={{
                                        background: selected
                                          ? "var(--accent-primary)"
                                          : "var(--bg-surface)",
                                        borderColor: selected
                                          ? "var(--accent-primary)"
                                          : "var(--border-subtle)",
                                        color: selected
                                          ? "#FFFFFF"
                                          : "var(--text-primary)",
                                      }}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Medical History Specific Slots */}
                          {activeTab === "MEDICAL_HISTORY" && !item.isFreeText && (
                            <div className="space-y-2.5">
                              {(item.historyCategory || "CHRONIC") === "CHRONIC" && (
                                <>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className="mr-1 font-semibold"
                                      style={{ color: "var(--text-secondary)" }}
                                    >
                                      Status:
                                    </span>
                                    {CHRONIC_STATUS_OPTS.map((s) => (
                                      <button
                                        key={s}
                                        type="button"
                                        onClick={() =>
                                          updateItem(item.id, {
                                            status: item.status === s ? null : s,
                                          })
                                        }
                                        className="rounded-[8px] border px-2.5 py-1 font-medium"
                                        style={{
                                          background:
                                            item.status === s
                                              ? "var(--accent-primary)"
                                              : "var(--bg-surface)",
                                          borderColor:
                                            item.status === s
                                              ? "var(--accent-primary)"
                                              : "var(--border-subtle)",
                                          color:
                                            item.status === s
                                              ? "#FFFFFF"
                                              : "var(--text-primary)",
                                        }}
                                      >
                                        {s}
                                      </button>
                                    ))}
                                    {CHRONIC_CONTROL_OPTS.map((c) => (
                                      <button
                                        key={c}
                                        type="button"
                                        onClick={() =>
                                          updateItem(item.id, {
                                            controlStatus:
                                              item.controlStatus === c ? null : c,
                                          })
                                        }
                                        className="rounded-[8px] border px-2.5 py-1 font-medium"
                                        style={{
                                          background:
                                            item.controlStatus === c
                                              ? "var(--accent-primary)"
                                              : "var(--bg-surface)",
                                          borderColor:
                                            item.controlStatus === c
                                              ? "var(--accent-primary)"
                                              : "var(--border-subtle)",
                                          color:
                                            item.controlStatus === c
                                              ? "#FFFFFF"
                                              : "var(--text-primary)",
                                        }}
                                      >
                                        {c}
                                      </button>
                                    ))}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className="mr-1 font-semibold"
                                      style={{ color: "var(--text-secondary)" }}
                                    >
                                      Duration:
                                    </span>
                                    {CHRONIC_YEAR_OPTS.map((y) => (
                                      <button
                                        key={y}
                                        type="button"
                                        onClick={() =>
                                          updateItem(item.id, {
                                            duration: item.duration === y ? null : y,
                                          })
                                        }
                                        className="rounded-[8px] border px-2.5 py-1 font-medium tabular-nums"
                                        style={{
                                          background:
                                            item.duration === y
                                              ? "var(--accent-primary)"
                                              : "var(--bg-surface)",
                                          borderColor:
                                            item.duration === y
                                              ? "var(--accent-primary)"
                                              : "var(--border-subtle)",
                                          color:
                                            item.duration === y
                                              ? "#FFFFFF"
                                              : "var(--text-primary)",
                                        }}
                                      >
                                        {formatDurationLabel(y)}
                                      </button>
                                    ))}
                                  </div>
                                </>
                              )}

                              {item.historyCategory === "SURGICAL" && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="mr-1 font-semibold"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    Year:
                                  </span>
                                  {SURGICAL_YEAR_OPTS.map((y) => (
                                    <button
                                      key={y}
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, {
                                          procedureYear:
                                            item.procedureYear === y ? null : y,
                                        })
                                      }
                                      className="rounded-[8px] border px-2.5 py-1 font-medium tabular-nums"
                                      style={{
                                        background:
                                          item.procedureYear === y
                                            ? "var(--accent-primary)"
                                            : "var(--bg-surface)",
                                        borderColor:
                                          item.procedureYear === y
                                            ? "var(--accent-primary)"
                                            : "var(--border-subtle)",
                                        color:
                                          item.procedureYear === y
                                            ? "#FFFFFF"
                                            : "var(--text-primary)",
                                      }}
                                    >
                                      {y}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {item.historyCategory === "ALLERGY" &&
                                item.conceptId !== "409137002" && (
                                  <div className="space-y-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className="mr-1 font-semibold"
                                        style={{ color: "var(--text-secondary)" }}
                                      >
                                        Reaction:
                                      </span>
                                      {ALLERGY_REACTION_OPTS.map((r) => (
                                        <button
                                          key={r}
                                          type="button"
                                          onClick={() =>
                                            updateItem(item.id, {
                                              reaction:
                                                item.reaction === r ? null : r,
                                            })
                                          }
                                          className="rounded-[8px] border px-2.5 py-1 font-medium"
                                          style={{
                                            background:
                                              item.reaction === r
                                                ? "var(--accent-primary)"
                                                : "var(--bg-surface)",
                                            borderColor:
                                              item.reaction === r
                                                ? "var(--accent-primary)"
                                                : "var(--border-subtle)",
                                            color:
                                              item.reaction === r
                                                ? "#FFFFFF"
                                                : "var(--text-primary)",
                                          }}
                                        >
                                          {r}
                                        </button>
                                      ))}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className="mr-1 font-semibold"
                                        style={{ color: "var(--text-secondary)" }}
                                      >
                                        Severity:
                                      </span>
                                      {ALLERGY_SEVERITY_OPTS.map((s) => (
                                        <button
                                          key={s}
                                          type="button"
                                          onClick={() =>
                                            updateItem(item.id, {
                                              severity:
                                                item.severity === s ? null : s,
                                            })
                                          }
                                          className="rounded-[8px] border px-2.5 py-1 font-medium"
                                          style={{
                                            background:
                                              item.severity === s
                                                ? "var(--accent-primary)"
                                                : "var(--bg-surface)",
                                            borderColor:
                                              item.severity === s
                                                ? "var(--accent-primary)"
                                                : "var(--border-subtle)",
                                            color:
                                              item.severity === s
                                                ? "#FFFFFF"
                                                : "var(--text-primary)",
                                          }}
                                        >
                                          {s}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                              {item.historyCategory === "FAMILY" && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="mr-1 font-semibold"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    Relative:
                                  </span>
                                  {FAMILY_RELATIVE_OPTS.map((r) => (
                                    <button
                                      key={r}
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, {
                                          relative: item.relative === r ? null : r,
                                        })
                                      }
                                      className="rounded-[8px] border px-2.5 py-1 font-medium"
                                      style={{
                                        background:
                                          item.relative === r
                                            ? "var(--accent-primary)"
                                            : "var(--bg-surface)",
                                        borderColor:
                                          item.relative === r
                                            ? "var(--accent-primary)"
                                            : "var(--border-subtle)",
                                        color:
                                          item.relative === r
                                            ? "#FFFFFF"
                                            : "var(--text-primary)",
                                      }}
                                    >
                                      {r}
                                    </button>
                                  ))}
                                </div>
                              )}

                              {item.historyCategory === "SOCIAL" && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="mr-1 font-semibold"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    Status:
                                  </span>
                                  {SOCIAL_STATUS_OPTS.map((s) => (
                                    <button
                                      key={s}
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, {
                                          status: item.status === s ? null : s,
                                        })
                                      }
                                      className="rounded-[8px] border px-2.5 py-1 font-medium"
                                      style={{
                                        background:
                                          item.status === s
                                            ? "var(--accent-primary)"
                                            : "var(--bg-surface)",
                                        borderColor:
                                          item.status === s
                                            ? "var(--accent-primary)"
                                            : "var(--border-subtle)",
                                        color:
                                          item.status === s
                                            ? "#FFFFFF"
                                            : "var(--text-primary)",
                                      }}
                                    >
                                      {s}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Diagnosis Certainty */}
                          {activeTab === "DIAGNOSIS" && !item.isFreeText && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="mr-1 font-semibold"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                Certainty:
                              </span>
                              {["Provisional", "Confirmed", "Differential"].map(
                                (st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      updateItem(item.id, {
                                        status: item.status === st ? null : st,
                                      })
                                    }
                                    className="rounded-[8px] border px-2.5 py-1 font-medium"
                                    style={{
                                      background:
                                        item.status === st
                                          ? "var(--accent-primary)"
                                          : "var(--bg-surface)",
                                      borderColor:
                                        item.status === st
                                          ? "var(--accent-primary)"
                                          : "var(--border-subtle)",
                                      color:
                                        item.status === st
                                          ? "#FFFFFF"
                                          : "var(--text-primary)",
                                    }}
                                  >
                                    {st}
                                  </button>
                                )
                              )}
                            </div>
                          )}

                          {/* Explicit Hours | Days | Weeks | Months | Year Duration Bar */}
                          {(activeTab === "CHIEF_COMPLAINT" ||
                            activeTab === "DIAGNOSIS") &&
                            !item.isFreeText && (
                              <div>
                                <div
                                  className="mb-1.5 font-semibold"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  Duration
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="number"
                                    min={1}
                                    max={99}
                                    value={parsedDur.num}
                                    onChange={(e) => {
                                      const n = Math.max(
                                        1,
                                        parseInt(e.target.value, 10) || 1
                                      );
                                      updateItem(item.id, {
                                        duration: formatDurationFromNumUnit(
                                          n,
                                          parsedDur.unit
                                        ),
                                      });
                                    }}
                                    aria-label="Duration amount"
                                    className="w-14 rounded-[8px] border px-2 py-1 text-center font-semibold tabular-nums outline-none"
                                    style={{
                                      background: "var(--bg-surface)",
                                      borderColor: "var(--border-strong)",
                                      color: "var(--text-primary)",
                                    }}
                                  />
                                  {DURATION_UNITS.map((unit: DurationUnit) => {
                                    const activeUnit =
                                      Boolean(item.duration) &&
                                      parsedDur.unit === unit;
                                    return (
                                      <button
                                        key={unit}
                                        type="button"
                                        onClick={() =>
                                          updateItem(item.id, {
                                            duration: formatDurationFromNumUnit(
                                              parsedDur.num,
                                              unit
                                            ),
                                          })
                                        }
                                        className="clinioo-pressable rounded-[8px] border px-2.5 py-1 font-medium"
                                        style={{
                                          background: activeUnit
                                            ? "var(--accent-primary)"
                                            : "var(--bg-surface)",
                                          borderColor: activeUnit
                                            ? "var(--accent-primary)"
                                            : "var(--border-subtle)",
                                          color: activeUnit
                                            ? "#FFFFFF"
                                            : "var(--text-primary)",
                                        }}
                                      >
                                        {unit}
                                      </button>
                                    );
                                  })}
                                  {item.duration && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, { duration: null })
                                      }
                                      className="px-1.5 py-1 text-[11px] hover:underline"
                                      style={{ color: "var(--text-tertiary)" }}
                                    >
                                      Clear
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}

                          {/* Tier 2 Progressive Disclosure: + More (Onset, Severity, Remarks) */}
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setTier2OpenIds((prev) => ({
                                  ...prev,
                                  [item.id]: !prev[item.id],
                                }))
                              }
                              className="font-semibold hover:underline"
                              style={{ color: "var(--accent-primary)" }}
                            >
                              {tier2Open
                                ? "− Hide extra qualifiers"
                                : "+ More (Onset, Severity, Remarks)"}
                            </button>

                            {tier2Open && (
                              <div className="mt-2.5 space-y-2.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="mr-1 font-semibold"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    Onset:
                                  </span>
                                  {TIER2_ONSET_OPTS.map((o) => (
                                    <button
                                      key={o}
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, {
                                          onset: item.onset === o ? null : o,
                                        })
                                      }
                                      className="rounded-[8px] border px-2.5 py-1 font-medium"
                                      style={{
                                        background:
                                          item.onset === o
                                            ? "var(--accent-primary)"
                                            : "var(--bg-surface)",
                                        borderColor:
                                          item.onset === o
                                            ? "var(--accent-primary)"
                                            : "var(--border-subtle)",
                                        color:
                                          item.onset === o
                                            ? "#FFFFFF"
                                            : "var(--text-primary)",
                                      }}
                                    >
                                      {o}
                                    </button>
                                  ))}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className="mr-1 font-semibold"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    Severity:
                                  </span>
                                  {TIER2_SEVERITY_OPTS.map((s) => (
                                    <button
                                      key={s}
                                      type="button"
                                      onClick={() =>
                                        updateItem(item.id, {
                                          severity:
                                            item.severity === s ? null : s,
                                        })
                                      }
                                      className="rounded-[8px] border px-2.5 py-1 font-medium"
                                      style={{
                                        background:
                                          item.severity === s
                                            ? "var(--accent-primary)"
                                            : "var(--bg-surface)",
                                        borderColor:
                                          item.severity === s
                                            ? "var(--accent-primary)"
                                            : "var(--border-subtle)",
                                        color:
                                          item.severity === s
                                            ? "#FFFFFF"
                                            : "var(--text-primary)",
                                      }}
                                    >
                                      {s}
                                    </button>
                                  ))}
                                </div>

                                <div>
                                  <input
                                    type="text"
                                    value={item.remarks || ""}
                                    onChange={(e) =>
                                      updateItem(item.id, {
                                        remarks: e.target.value || null,
                                      })
                                    }
                                    placeholder="Clinical remarks / notes…"
                                    className="w-full rounded-[8px] border px-2.5 py-1.5 text-xs outline-none"
                                    style={{
                                      background: "var(--bg-surface)",
                                      borderColor: "var(--border-strong)",
                                      color: "var(--text-primary)",
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      </div>

      {/* Zero-Layout-Shift Anchored Micro-Popover */}
      {microPopover && popoverItem && (
        <div
          data-clinioo-popover="true"
          className="clinioo-pop fixed z-40 w-[260px] rounded-[12px] border p-3 text-xs"
          style={{
            left: microPopover.x,
            top: microPopover.y,
            background: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span
              className="font-semibold capitalize"
              style={{ color: "var(--text-primary)" }}
            >
              Edit {microPopover.slot}
            </span>
            <button
              type="button"
              onClick={() => setMicroPopover(null)}
              style={{ color: "var(--text-tertiary)" }}
            >
              ×
            </button>
          </div>

          {microPopover.slot === "site" && popoverTpl && (
            <div className="flex flex-wrap gap-1.5">
              {popoverTpl.findingSite.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    updateItem(popoverItem.id, {
                      site: popoverItem.site === opt ? null : opt,
                    });
                    setMicroPopover(null);
                  }}
                  className="rounded-[8px] border px-2 py-1 font-medium"
                  style={{
                    background:
                      popoverItem.site === opt
                        ? "var(--accent-primary)"
                        : "var(--bg-subtle)",
                    borderColor:
                      popoverItem.site === opt
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                    color:
                      popoverItem.site === opt ? "#FFFFFF" : "var(--text-primary)",
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          {microPopover.slot === "cause" && popoverTpl && (
            <div className="flex flex-wrap gap-1.5">
              {popoverTpl.possibleCauses.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    updateItem(popoverItem.id, {
                      cause: popoverItem.cause === opt ? null : opt,
                    });
                    setMicroPopover(null);
                  }}
                  className="rounded-[8px] border px-2 py-1 font-medium"
                  style={{
                    background:
                      popoverItem.cause === opt
                        ? "var(--accent-primary)"
                        : "var(--bg-subtle)",
                    borderColor:
                      popoverItem.cause === opt
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                    color:
                      popoverItem.cause === opt
                        ? "#FFFFFF"
                        : "var(--text-primary)",
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          {microPopover.slot === "laterality" && popoverTpl && (
            <div className="flex flex-wrap gap-1.5">
              {popoverTpl.laterality.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    updateItem(popoverItem.id, {
                      laterality: popoverItem.laterality === opt ? null : opt,
                    });
                    setMicroPopover(null);
                  }}
                  className="rounded-[8px] border px-2 py-1 font-medium"
                  style={{
                    background:
                      popoverItem.laterality === opt
                        ? "var(--accent-primary)"
                        : "var(--bg-subtle)",
                    borderColor:
                      popoverItem.laterality === opt
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                    color:
                      popoverItem.laterality === opt
                        ? "#FFFFFF"
                        : "var(--text-primary)",
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          {microPopover.slot === "duration" && (
            <div className="flex flex-wrap gap-1.5">
              {["2 hours", "1 day", "3 days", "1 week", "2 weeks", "1 month"].map(
                (d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      updateItem(popoverItem.id, { duration: d });
                      setMicroPopover(null);
                    }}
                    className="rounded-[8px] border px-2 py-1 font-medium"
                    style={{
                      background:
                        formatDurationLabel(popoverItem.duration) === d
                          ? "var(--accent-primary)"
                          : "var(--bg-subtle)",
                      borderColor:
                        formatDurationLabel(popoverItem.duration) === d
                          ? "var(--accent-primary)"
                          : "var(--border-subtle)",
                      color:
                        formatDurationLabel(popoverItem.duration) === d
                          ? "#FFFFFF"
                          : "var(--text-primary)",
                    }}
                  >
                    {d}
                  </button>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Bottom Area: Clinician View -> Collapsed PoC Inspector | Studio View -> Decision 3C Panoramic Studio Deck */}
      {viewMode === "clinician" ? (
        <InspectorDrawer
          encounter={encounter}
          catalog={catalog}
          slotCatalog={slotCatalog}
          lastSearch={searchRes}
          lastE2eMs={lastE2eMs}
          activeTab={activeTab}
          backendStatus={backendStatus}
          onAddNextHop={handleAddNextHop}
        />
      ) : (
        <section
          className="no-print mt-5 overflow-hidden rounded-[16px] border"
          style={{
            background: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3"
            style={{
              borderColor: "var(--border-subtle)",
              background: "var(--bg-subtle)",
            }}
          >
            <div className="flex items-center gap-2.5 text-xs">
              <span
                className="font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Panoramic Studio Deck
              </span>
              <span style={{ color: "var(--text-tertiary)" }}>
                Live SNOMED CT Universe + FHIR R4 Settlement
              </span>
            </div>
            {backendStatus === "offline" && (
              <span
                className="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                style={{
                  background: "var(--status-warning-bg)",
                  borderColor: "var(--status-warning-border)",
                  color: "var(--status-warning)",
                }}
              >
                Backend offline (localhost:8080)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <DynamicMatteBubbleUniverse
                selectedId={studioSelectedNodeId}
                highlightedIds={allEncounterConceptIds}
                onSelectNode={(node) => {
                  setStudioSelectedNodeId(node.id);
                  onSelectUniverseNode?.(node);
                }}
                heightClass="h-[320px]"
                theme={theme}
              />
            </div>
            <div className="lg:col-span-7">
              <SettledCodesTray
                encounter={encounter}
                catalog={catalog}
                slotCatalog={slotCatalog}
                lastSearch={searchRes}
                lastE2eMs={lastE2eMs}
                activeTab={activeTab}
                onAddNextHop={handleAddNextHop}
                compact
              />
            </div>
          </div>
        </section>
      )}

      {/* Theme-Invariant A4 Print Preview Modal */}
      <PrintPreviewModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        encounter={encounter}
        vitals={vitals}
        catalog={catalog}
      />
    </div>
  );
}
