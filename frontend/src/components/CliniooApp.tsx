"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  CommittedEncounterItem,
  GuidedTemplate,
  SlotCode,
  UiContext,
  VitalsState,
} from "../types/search";
import { commitEncounterItem, fetchGuidedCatalog } from "../lib/api";
import { buildPartOfSpeechCodes } from "../lib/clinicalSentence";
import {
  createEmptyEncounter,
  EMPTY_VITALS,
  type EncounterMap,
} from "../lib/presets";
import { ClinicalWorkbench } from "./ClinicalWorkbench";
import { OverviewWorld } from "./OverviewWorld";
import { GraphExplorerWorld } from "./GraphExplorerWorld";
import { DevelopersWorld } from "./DevelopersWorld";
import type { UniverseNode } from "./MatteBubbleUniverse";

type WorldId = "overview" | "workbench" | "graph" | "developers";

const WORLDS: { id: WorldId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "workbench", label: "Workbench" },
  { id: "graph", label: "Graph Explorer" },
  { id: "developers", label: "Developers" },
];

export function CliniooApp() {
  const [world, setWorld] = useState<WorldId>("overview");
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [backendStatus, setBackendStatus] = useState<
    "online" | "offline" | "checking"
  >("checking");

  const [catalog, setCatalog] = useState<Record<string, GuidedTemplate>>({});
  const [slotCatalog, setSlotCatalog] = useState<Record<string, SlotCode[]>>({});

  // Shared clinical state across Workbench & Graph Explorer
  const [encounter, setEncounter] = useState<EncounterMap>(createEmptyEncounter);
  const [vitals, setVitals] = useState<VitalsState>(EMPTY_VITALS);
  const [activeTab, setActiveTab] = useState<UiContext>("CHIEF_COMPLAINT");

  // Sync theme from DOM attribute & URL hash after mount (zero hydration mismatch)
  useEffect(() => {
    const syncFromBrowser = () => {
      const current = document.documentElement.getAttribute("data-theme");
      if (current === "dark" || current === "light") {
        setTheme(current);
      }
      const hash = window.location.hash.replace("#", "") as WorldId;
      if (["overview", "workbench", "graph", "developers"].includes(hash)) {
        setWorld(hash);
      }
    };
    const raf = window.requestAnimationFrame(syncFromBrowser);
    window.addEventListener("hashchange", syncFromBrowser);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("hashchange", syncFromBrowser);
    };
  }, []);

  // Load live Guided Catalog from GET /api/guided/catalog
  useEffect(() => {
    const ctrl = new AbortController();
    fetchGuidedCatalog(ctrl.signal)
      .then((res) => {
        setCatalog(res.data.templates || {});
        setSlotCatalog(res.data.slotSnomedCodes || {});
        setBackendStatus("online");
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setBackendStatus("offline");
      });
    return () => ctrl.abort();
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("clinioo-theme", next);
    } catch {
      // ignore
    }
  };

  const navigateWorld = useCallback((next: WorldId) => {
    setWorld(next);
    if (typeof window !== "undefined") {
      document.documentElement.setAttribute("data-route", next);
      window.history.replaceState(null, "", `#${next}`);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-route", world);
  }, [world]);

  const handleBackendStatusChange = useCallback(
    (status: "online" | "offline") => {
      setBackendStatus(status);
    },
    []
  );

  const handleSendToWorkbench = useCallback(
    (node: UniverseNode) => {
      const targetTab = node.section;
      const tpl = catalog[node.id];
      const newItem: CommittedEncounterItem = {
        id: `graph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        conceptId: node.id,
        rootConceptId: node.id,
        rootLabel: node.label,
        preferredTerm: node.label,
        freeText: null,
        isFreeText: false,
        semanticTag: node.domain,
        fsn: node.fsn,
        uiContext: targetTab,
        site: null,
        cause: null,
        laterality: null,
        duration: null,
        severity: null,
        onset: null,
        remarks: null,
        status: targetTab === "DIAGNOSIS" ? "Provisional" : null,
        partOfSpeechCodes: [],
        nextHops: tpl?.nextHops || [],
        selectedRank: 1,
        usageBoost: 0,
        committedAt: new Date().toISOString(),
      };
      newItem.partOfSpeechCodes = buildPartOfSpeechCodes(newItem, slotCatalog);

      setEncounter((prev) => {
        const list = prev[targetTab] || [];
        if (list.some((it) => it.conceptId === node.id)) return prev;
        return { ...prev, [targetTab]: [...list, newItem] };
      });
      setActiveTab(targetTab);
      navigateWorld("workbench");

      void commitEncounterItem({
        conceptId: node.id,
        rootConceptId: node.id,
        preferredTerm: node.label,
        selectedRank: 1,
        uiContext: targetTab,
      }).catch(() => {});
    },
    [catalog, slotCatalog, navigateWorld]
  );

  return (
    <div className="flex min-h-screen flex-col">
      {/* Sticky Translucent Apple-Glass Top Navigation Bar */}
      <header className="no-print clinioo-glass sticky top-0 z-40 border-b">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Official Clinioo Brand Lockup */}
          <button
            type="button"
            onClick={() => navigateWorld("overview")}
            className="flex items-center gap-2.5 text-left"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/clinioo-logo-mark.png"
              alt="Clinioo logo"
              width={26}
              height={26}
              className="logo-mark-adaptive h-[26px] w-[26px] object-contain"
            />
            <span
              className="text-[15px] font-bold tracking-tight"
              style={{ color: "var(--text-primary)" }}
            >
              Clinioo
            </span>
          </button>

          {/* 4 Separate Worlds Navigation */}
          <nav
            aria-label="Primary worlds"
            className="flex items-center gap-1 overflow-x-auto"
          >
            {WORLDS.map((w) => {
              const active = world === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => navigateWorld(w.id)}
                  aria-current={active ? "page" : undefined}
                  className="clinioo-pressable whitespace-nowrap rounded-[8px] px-3 py-1.5 text-xs font-semibold"
                  style={{
                    background: active ? "var(--accent-soft)" : "transparent",
                    color: active
                      ? "var(--accent-primary)"
                      : "var(--text-secondary)",
                  }}
                >
                  {w.label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Stateless Badge + Theme Toggle */}
          <div className="flex items-center gap-2.5">
            <span
              className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium md:inline-flex"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  background:
                    backendStatus === "offline"
                      ? "var(--status-warning)"
                      : "var(--accent-primary)",
                }}
              />
              Stateless Demo · Zero PHI Stored
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              className="clinioo-pressable clinioo-focus flex h-8 w-8 items-center justify-center rounded-[8px] border"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {theme === "light" ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Active World */}
      <main className="flex-1">
        {world === "overview" && (
          <OverviewWorld
            theme={theme}
            onNavigate={navigateWorld}
            onBackendStatusChange={handleBackendStatusChange}
          />
        )}

        {world === "workbench" && (
          <ClinicalWorkbench
            encounter={encounter}
            setEncounter={setEncounter}
            vitals={vitals}
            setVitals={setVitals}
            catalog={catalog}
            slotCatalog={slotCatalog}
            backendStatus={backendStatus}
            onBackendStatusChange={handleBackendStatusChange}
            theme={theme}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
          />
        )}

        {world === "graph" && (
          <GraphExplorerWorld
            theme={theme}
            onSendToWorkbench={handleSendToWorkbench}
            onBackendStatusChange={handleBackendStatusChange}
          />
        )}

        {world === "developers" && (
          <DevelopersWorld
            backendStatus={backendStatus}
            onBackendStatusChange={handleBackendStatusChange}
          />
        )}
      </main>
    </div>
  );
}
