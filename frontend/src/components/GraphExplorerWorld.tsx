"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { searchTerminology } from "../lib/api";
import {
  ALL_UNIVERSE_DOMAINS,
  DOMAIN_LABELS,
  DOMAIN_MATTE_COLORS,
  SNOMED_UNIVERSE_NODES,
  type UniverseDomain,
  type UniverseNode,
} from "./MatteBubbleUniverse";

const DynamicMatteBubbleUniverse = dynamic(
  () => import("./MatteBubbleUniverse").then((m) => m.MatteBubbleUniverse),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-full w-full items-center justify-center rounded-[12px] border text-sm"
        style={{
          background: "var(--bg-subtle)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-tertiary)",
        }}
      >
        Initializing SNOMED CT Universe…
      </div>
    ),
  }
);

interface GraphHistoryEntry {
  id: number;
  label: string;
  selectedIds: string[];
  activeDetailId: string | null;
}

interface GraphExplorerWorldProps {
  theme: "light" | "dark";
  onSendToWorkbench: (node: UniverseNode) => void;
  onBackendStatusChange: (status: "online" | "offline") => void;
}

const MAX_HISTORY = 50;

export function GraphExplorerWorld({
  theme,
  onSendToWorkbench,
  onBackendStatusChange,
}: GraphExplorerWorldProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [deselectMode, setDeselectMode] = useState(false);

  // 3 Docked & Independently Hideable Panels + 2D/3D Viewer Mode
  const [viewerMode, setViewerMode] = useState<"2d" | "3d">("2d");
  const [showSearchPanel, setShowSearchPanel] = useState(true);
  const [showDetailsPanel, setShowDetailsPanel] = useState(true);
  const [showTypesPanel, setShowTypesPanel] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);

  // 14 SNOMED CT Root Concept Type Visibility Filter
  const [visibleDomains, setVisibleDomains] = useState<Set<UniverseDomain>>(
    () => new Set(ALL_UNIVERSE_DOMAINS)
  );

  // Photoshop-style History Stack (selectedIds + activeDetailId snapshots)
  const [historyState, setHistoryState] = useState<{
    entries: GraphHistoryEntry[];
    index: number;
    seq: number;
  }>({
    entries: [
      {
        id: 1,
        label: "Open · Low back pain",
        selectedIds: ["279039007"],
        activeDetailId: "279039007",
      },
    ],
    index: 0,
    seq: 2,
  });

  const [liveMatchedIds, setLiveMatchedIds] = useState<string[]>([]);
  const [liveServerMs, setLiveServerMs] = useState<number | null>(null);

  const currentSnapshot = historyState.entries[historyState.index];
  const selectedIds = currentSnapshot.selectedIds;
  const activeDetailId = currentSnapshot.activeDetailId;
  const canUndo = historyState.index > 0;
  const canRedo = historyState.index < historyState.entries.length - 1;

  const toggleDomain = useCallback((domain: UniverseDomain) => {
    setVisibleDomains((prev) => {
      const next = new Set(prev);
      if (next.has(domain)) next.delete(domain);
      else next.add(domain);
      return next;
    });
  }, []);

  const pushHistory = useCallback(
    (
      label: string,
      computeNext: (cur: GraphHistoryEntry) => {
        selectedIds: string[];
        activeDetailId: string | null;
      } | null
    ) => {
      setHistoryState((prev) => {
        const cur = prev.entries[prev.index];
        const next = computeNext(cur);
        if (!next) return prev;

        const sameIds =
          next.selectedIds.length === cur.selectedIds.length &&
          next.selectedIds.every((id, i) => id === cur.selectedIds[i]);
        if (sameIds && next.activeDetailId === cur.activeDetailId) {
          return prev;
        }

        const trimmed = prev.entries.slice(0, prev.index + 1);
        const appended: GraphHistoryEntry = {
          id: prev.seq,
          label,
          selectedIds: next.selectedIds,
          activeDetailId: next.activeDetailId,
        };
        const entries = [...trimmed, appended].slice(-MAX_HISTORY);
        return {
          entries,
          index: entries.length - 1,
          seq: prev.seq + 1,
        };
      });
    },
    []
  );

  const undo = useCallback(() => {
    setHistoryState((prev) =>
      prev.index > 0 ? { ...prev, index: prev.index - 1 } : prev
    );
  }, []);

  const redo = useCallback(() => {
    setHistoryState((prev) =>
      prev.index < prev.entries.length - 1
        ? { ...prev, index: prev.index + 1 }
        : prev
    );
  }, []);

  const jumpToHistory = useCallback((idx: number) => {
    setHistoryState((prev) =>
      idx >= 0 && idx < prev.entries.length ? { ...prev, index: idx } : prev
    );
  }, []);

  // Global Cmd+Z / Ctrl+Z (Undo) and Cmd+Shift+Z / Ctrl+Shift+Z (Redo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isTextInput) return;

      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();

      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || (key === "y" && e.ctrlKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  const activeNode = useMemo(
    () =>
      activeDetailId
        ? SNOMED_UNIVERSE_NODES.find((n) => n.id === activeDetailId) || null
        : null,
    [activeDetailId]
  );

  const selectedNodes = useMemo(
    () =>
      selectedIds
        .map((id) => SNOMED_UNIVERSE_NODES.find((n) => n.id === id))
        .filter((x): x is UniverseNode => Boolean(x)),
    [selectedIds]
  );

  const handleNodeInteraction = useCallback(
    (node: UniverseNode, modifiers?: { altKey: boolean }) => {
      const shouldDeselect = Boolean(modifiers?.altKey) || deselectMode;

      if (shouldDeselect) {
        pushHistory(`Deselect · ${node.label}`, (cur) => {
          if (!cur.selectedIds.includes(node.id)) return null;
          const next = cur.selectedIds.filter((id) => id !== node.id);
          return {
            selectedIds: next,
            activeDetailId:
              cur.activeDetailId === node.id
                ? next[next.length - 1] ?? null
                : cur.activeDetailId,
          };
        });
        return;
      }

      pushHistory(`Select · ${node.label}`, (cur) => ({
        selectedIds: cur.selectedIds.includes(node.id)
          ? cur.selectedIds
          : [...cur.selectedIds, node.id],
        activeDetailId: node.id,
      }));
      setShowDetailsPanel(true);
    },
    [deselectMode, pushHistory]
  );

  const deselectOne = useCallback(
    (id: string) => {
      const node = SNOMED_UNIVERSE_NODES.find((n) => n.id === id);
      pushHistory(`Deselect · ${node?.label || id}`, (cur) => {
        if (!cur.selectedIds.includes(id)) return null;
        const next = cur.selectedIds.filter((x) => x !== id);
        return {
          selectedIds: next,
          activeDetailId:
            cur.activeDetailId === id
              ? next[next.length - 1] ?? null
              : cur.activeDetailId,
        };
      });
    },
    [pushHistory]
  );

  const clearAllSelections = useCallback(() => {
    pushHistory("Clear selection", (cur) =>
      cur.selectedIds.length === 0 && cur.activeDetailId === null
        ? null
        : { selectedIds: [], activeDetailId: null }
    );
  }, [pushHistory]);

  const focusDetailChip = useCallback(
    (node: UniverseNode) => {
      pushHistory(`Inspect · ${node.label}`, (cur) => ({
        selectedIds: cur.selectedIds,
        activeDetailId: node.id,
      }));
      setShowDetailsPanel(true);
    },
    [pushHistory]
  );

  // Search-to-dive wired live to GET /api/search with local substring fallback
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return;

    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      const localIds = SNOMED_UNIVERSE_NODES.filter(
        (n) =>
          n.label.toLowerCase().includes(q.toLowerCase()) ||
          n.id.includes(q) ||
          n.fsn.toLowerCase().includes(q.toLowerCase())
      ).map((n) => n.id);

      try {
        const res = await searchTerminology(
          { q, uiContext: "CHIEF_COMPLAINT", mode: "GUIDED" },
          ctrl.signal
        );
        setLiveServerMs(res.data.serverMs);
        onBackendStatusChange("online");

        const apiIds = res.data.matchedConcepts
          .map((c) => c.conceptId)
          .filter((id) => SNOMED_UNIVERSE_NODES.some((n) => n.id === id));

        const merged = Array.from(new Set([...apiIds, ...localIds]));
        setLiveMatchedIds(merged);
        if (merged.length > 0) {
          const first = SNOMED_UNIVERSE_NODES.find((n) => n.id === merged[0]);
          if (first) {
            pushHistory(`Search · ${first.label}`, (cur) => ({
              selectedIds: cur.selectedIds.includes(first.id)
                ? cur.selectedIds
                : [...cur.selectedIds, first.id],
              activeDetailId: first.id,
            }));
          }
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        onBackendStatusChange("offline");
        setLiveMatchedIds(localIds);
        if (localIds.length > 0) {
          const first = SNOMED_UNIVERSE_NODES.find((n) => n.id === localIds[0]);
          if (first) {
            pushHistory(`Search · ${first.label}`, (cur) => ({
              selectedIds: cur.selectedIds.includes(first.id)
                ? cur.selectedIds
                : [...cur.selectedIds, first.id],
              activeDetailId: first.id,
            }));
          }
        }
      }
    }, 100);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [searchQuery, onBackendStatusChange, pushHistory]);

  const neighborNodes = useMemo(() => {
    if (!activeNode) return [];
    return activeNode.neighbors
      .map((id) => SNOMED_UNIVERSE_NODES.find((n) => n.id === id))
      .filter((x): x is UniverseNode => Boolean(x));
  }, [activeNode]);

  return (
    <div
      className="flex w-full flex-col gap-2.5 overflow-hidden p-3"
      style={{ height: "calc(100vh - 56px)" }}
    >
      {/* Slim Panel Visibility Toolbar (Toggle Upper Search, Right Details, Lower Concept Types) */}
      <div
        className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[10px] border px-3 py-1.5 text-xs"
        style={{
          background: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            SNOMED CT Graph Explorer
          </span>
          <span
            className="text-[11px] tabular-nums"
            style={{ color: "var(--text-tertiary)" }}
          >
            {selectedNodes.length} selected · {visibleDomains.size}/14 types visible
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Toggle workspace panels">
          {/* 2D | 3D Viewer Mode Toggle */}
          <div
            className="mr-1 inline-flex rounded-[8px] border p-0.5"
            role="group"
            aria-label="Graph viewer dimension"
            style={{
              background: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(["2d", "3d"] as const).map((m) => {
              const active = viewerMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewerMode(m)}
                  aria-pressed={active}
                  className="clinioo-pressable rounded-[6px] px-2.5 py-0.5 text-[11px] font-bold uppercase"
                  style={{
                    background: active ? "var(--accent-primary)" : "transparent",
                    color: active ? "#FFFFFF" : "var(--text-secondary)",
                  }}
                >
                  {m}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowSearchPanel((v) => !v)}
            aria-pressed={showSearchPanel}
            className="clinioo-pressable rounded-[7px] border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              background: showSearchPanel ? "var(--accent-soft)" : "var(--bg-subtle)",
              borderColor: showSearchPanel ? "var(--accent-primary)" : "var(--border-subtle)",
              color: showSearchPanel ? "var(--accent-primary)" : "var(--text-secondary)",
            }}
          >
            {showSearchPanel ? "▾ Search Bar" : "▸ Search Bar"}
          </button>

          <button
            type="button"
            onClick={() => setShowDetailsPanel((v) => !v)}
            aria-pressed={showDetailsPanel}
            className="clinioo-pressable rounded-[7px] border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              background: showDetailsPanel ? "var(--accent-soft)" : "var(--bg-subtle)",
              borderColor: showDetailsPanel ? "var(--accent-primary)" : "var(--border-subtle)",
              color: showDetailsPanel ? "var(--accent-primary)" : "var(--text-secondary)",
            }}
          >
            {showDetailsPanel ? "▾ Details Panel" : "▸ Details Panel"}
          </button>

          <button
            type="button"
            onClick={() => setShowTypesPanel((v) => !v)}
            aria-pressed={showTypesPanel}
            className="clinioo-pressable rounded-[7px] border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              background: showTypesPanel ? "var(--accent-soft)" : "var(--bg-subtle)",
              borderColor: showTypesPanel ? "var(--accent-primary)" : "var(--border-subtle)",
              color: showTypesPanel ? "var(--accent-primary)" : "var(--text-secondary)",
            }}
          >
            {showTypesPanel ? "▾ Concept Types (14)" : "▸ Concept Types (14)"}
          </button>
        </div>
      </div>

      {/* PANEL 1 (UPPER, HIDEABLE): Search, Deselect Mode, Undo/Redo, History & Active Chips */}
      {showSearchPanel && (
        <section
          aria-label="Graph search and selection controls"
          className="shrink-0 rounded-[12px] border px-3.5 py-2.5"
          style={{
            background: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {/* Search input */}
            <div
              className="flex min-w-[240px] flex-1 items-center gap-2 rounded-[9px] border px-3 py-1.5"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--border-strong)",
              }}
            >
              <svg
                width="15"
                height="15"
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
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (!val.trim()) {
                    setLiveMatchedIds([]);
                    setLiveServerMs(null);
                  }
                }}
                placeholder="Search SNOMED CT (e.g. headache, 279039007, MRI)…"
                aria-label="Search SNOMED CT Universe"
                className="min-w-0 flex-1 bg-transparent text-xs outline-none"
                style={{ color: "var(--text-primary)" }}
              />
              {liveServerMs !== null && (
                <span
                  className="font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--accent-primary)" }}
                >
                  {liveServerMs.toFixed(1)} ms
                </span>
              )}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setLiveMatchedIds([]);
                    setLiveServerMs(null);
                  }}
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Reset
                </button>
              )}
            </div>

            {/* Deselect Mode + Undo/Redo + History */}
            <button
              type="button"
              onClick={() => setDeselectMode((v) => !v)}
              aria-pressed={deselectMode}
              title="Toggle Deselect Mode (or hold Alt + Click any node)"
              className="clinioo-pressable rounded-[8px] border px-2.5 py-1.5 text-[11px] font-semibold"
              style={{
                background: deselectMode
                  ? "var(--status-danger-bg)"
                  : "var(--bg-subtle)",
                borderColor: deselectMode
                  ? "var(--status-danger)"
                  : "var(--border-subtle)",
                color: deselectMode
                  ? "var(--status-danger)"
                  : "var(--text-secondary)",
              }}
            >
              {deselectMode ? "Deselect Mode: ON" : "Alt+Click to deselect"}
            </button>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={undo}
                disabled={!canUndo}
                aria-label="Undo (Cmd+Z)"
                title="Undo (⌘Z)"
                className="clinioo-pressable rounded-[7px] border px-2 py-1.5 font-mono text-[10.5px] font-semibold disabled:opacity-35"
                style={{
                  background: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                ↶ ⌘Z
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!canRedo}
                aria-label="Redo (Cmd+Shift+Z)"
                title="Redo (⇧⌘Z)"
                className="clinioo-pressable rounded-[7px] border px-2 py-1.5 font-mono text-[10.5px] font-semibold disabled:opacity-35"
                style={{
                  background: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                ↷ ⇧⌘Z
              </button>
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                aria-expanded={historyOpen}
                className="clinioo-pressable rounded-[7px] border px-2.5 py-1.5 text-[11px] font-medium tabular-nums"
                style={{
                  background: historyOpen
                    ? "var(--accent-soft)"
                    : "var(--bg-subtle)",
                  borderColor: historyOpen
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
                  color: historyOpen
                    ? "var(--accent-primary)"
                    : "var(--text-secondary)",
                }}
              >
                History ({historyState.index + 1}/{historyState.entries.length})
              </button>
            </div>

            {selectedNodes.length > 0 && (
              <button
                type="button"
                onClick={clearAllSelections}
                className="text-[11px] font-medium hover:underline"
                style={{ color: "var(--text-tertiary)" }}
              >
                Clear ({selectedNodes.length})
              </button>
            )}
          </div>

          {/* Selected Node Chips Row */}
          {selectedNodes.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              {selectedNodes.map((n) => (
                <span
                  key={n.id}
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium"
                  style={{
                    background:
                      activeDetailId === n.id
                        ? "var(--accent-soft)"
                        : "var(--bg-subtle)",
                    borderColor:
                      activeDetailId === n.id
                        ? DOMAIN_MATTE_COLORS[n.domain]
                        : "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => focusDetailChip(n)}
                    className="hover:underline"
                  >
                    {n.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => deselectOne(n.id)}
                    aria-label={`Deselect ${n.label}`}
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Expandable Photoshop History Stack Strip */}
          {historyOpen && (
            <div
              className="mt-2 max-h-[130px] overflow-y-auto rounded-[9px] border p-1.5 text-xs"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
              }}
              role="region"
              aria-label="Graph selection history"
            >
              <ol className="flex flex-wrap gap-1">
                {historyState.entries.map((entry, idx) => {
                  const isCurrent = idx === historyState.index;
                  const isFuture = idx > historyState.index;
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => jumpToHistory(idx)}
                        className="rounded-[6px] border px-2 py-1 text-[11px] transition-colors"
                        style={{
                          background: isCurrent
                            ? "var(--accent-soft)"
                            : "var(--bg-surface)",
                          borderColor: isCurrent
                            ? "var(--accent-primary)"
                            : "var(--border-subtle)",
                          color: isCurrent
                            ? "var(--accent-primary)"
                            : "var(--text-primary)",
                          opacity: isFuture ? 0.45 : 1,
                          fontWeight: isCurrent ? 600 : 400,
                        }}
                      >
                        {idx + 1}. {entry.label}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </section>
      )}

      {/* MIDDLE ROW: Full-Space Unobstructed 3D Viewer + Collapsible Right Details Side Panel */}
      <div className="flex min-h-0 flex-1 gap-2.5" style={{ minHeight: 0 }}>
        {/* MAIN 3D VIEWER (100% unobstructed canvas space) */}
        <div className="relative h-full min-h-0 min-w-0 flex-1">
          <DynamicMatteBubbleUniverse
            selectedIds={selectedIds}
            highlightedIds={liveMatchedIds}
            visibleDomains={visibleDomains}
            showFilterDock={false}
            viewMode={viewerMode}
            onSelectNode={handleNodeInteraction}
            heightClass="h-full"
            theme={theme}
          />
        </div>

        {/* PANEL 2 (RIGHT SIDE PANEL, HIDEABLE): Concept Details Inspector */}
        {showDetailsPanel && (
          <aside
            aria-label="Concept details panel"
            className="flex h-full shrink-0 flex-col overflow-y-auto rounded-[12px] border p-4"
            style={{
              width: "320px",
              background: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: "var(--border-subtle)" }}>
              <span
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-tertiary)" }}
              >
                Concept Details
              </span>
              <button
                type="button"
                onClick={() => setShowDetailsPanel(false)}
                aria-label="Hide details panel"
                title="Hide details panel"
                className="rounded-[6px] px-1.5 py-0.5 text-xs"
                style={{ color: "var(--text-tertiary)" }}
              >
                Hide ×
              </button>
            </div>

            {activeNode ? (
              <div className="mt-3 flex flex-1 flex-col">
                <div>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                    style={{
                      backgroundColor: DOMAIN_MATTE_COLORS[activeNode.domain],
                    }}
                  >
                    {DOMAIN_LABELS[activeNode.domain]}
                  </span>
                  <h2
                    className="mt-2 text-lg font-bold tracking-tight"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {activeNode.label}
                  </h2>
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span style={{ color: "var(--text-tertiary)" }}>SCTID</span>
                    <span
                      className="font-mono font-semibold tabular-nums"
                      style={{ color: "var(--accent-primary)" }}
                    >
                      {activeNode.id}
                    </span>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-tertiary)" }}>
                      Fully Specified Name
                    </div>
                    <div
                      className="mt-0.5 font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {activeNode.fsn}
                    </div>
                  </div>
                </div>

                {neighborNodes.length > 0 && (
                  <div className="mt-4">
                    <div
                      className="mb-1.5 text-[11px] font-semibold"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      Level-1 Connected Nodes ({neighborNodes.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {neighborNodes.map((nb) => {
                        const isPinned = selectedIds.includes(nb.id);
                        return (
                          <button
                            key={nb.id}
                            type="button"
                            onClick={(e) =>
                              handleNodeInteraction(nb, { altKey: e.altKey })
                            }
                            className="clinioo-pressable rounded-[8px] border px-2 py-1 text-[11px] font-medium"
                            style={{
                              background: isPinned
                                ? "var(--accent-soft)"
                                : "var(--bg-subtle)",
                              borderColor: isPinned
                                ? DOMAIN_MATTE_COLORS[nb.domain]
                                : "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }}
                          >
                            {nb.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mt-auto flex items-center gap-2 pt-5">
                  <button
                    type="button"
                    onClick={() => onSendToWorkbench(activeNode)}
                    className="clinioo-pressable clinioo-focus flex-1 rounded-[10px] px-3 py-2 text-xs font-semibold text-white"
                    style={{ background: "var(--accent-primary)" }}
                  >
                    Send to Workbench →
                  </button>
                  <button
                    type="button"
                    onClick={() => deselectOne(activeNode.id)}
                    title="Deselect this node"
                    className="clinioo-pressable rounded-[10px] border px-3 py-2 text-xs font-medium"
                    style={{
                      background: "var(--bg-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    Deselect
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="flex flex-1 items-center justify-center text-center text-xs"
                style={{ color: "var(--text-tertiary)" }}
              >
                Click any node in the viewer to inspect its SNOMED CT details and
                Level-1 connections.
              </div>
            )}
          </aside>
        )}
      </div>

      {/* PANEL 3 (LOWER, HIDEABLE): 14 SNOMED CT Root Concept Type Visibility Filter */}
      {showTypesPanel && (
        <section
          aria-label="Filter 14 SNOMED CT root concept types"
          className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-[12px] border px-3 py-2 text-[11px]"
          style={{
            background: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() =>
              setVisibleDomains(
                visibleDomains.size === ALL_UNIVERSE_DOMAINS.length
                  ? new Set()
                  : new Set(ALL_UNIVERSE_DOMAINS)
              )
            }
            className="clinioo-pressable mr-1 rounded-[6px] border px-2 py-0.5 text-[10px] font-semibold"
            style={{
              background: "var(--bg-subtle)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
          >
            {visibleDomains.size === ALL_UNIVERSE_DOMAINS.length
              ? "Hide all"
              : "Show all (14)"}
          </button>

          {ALL_UNIVERSE_DOMAINS.map((d) => {
            const active = visibleDomains.has(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleDomain(d)}
                aria-pressed={active}
                title={
                  active
                    ? `Hide ${DOMAIN_LABELS[d]} nodes`
                    : `Show ${DOMAIN_LABELS[d]} nodes`
                }
                className="clinioo-pressable inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-opacity"
                style={{
                  background: active ? "var(--bg-subtle)" : "transparent",
                  borderColor: active
                    ? DOMAIN_MATTE_COLORS[d]
                    : "var(--border-subtle)",
                  color: active ? "var(--text-primary)" : "var(--text-tertiary)",
                  opacity: active ? 1 : 0.45,
                  textDecoration: active ? "none" : "line-through",
                }}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active
                      ? DOMAIN_MATTE_COLORS[d]
                      : "var(--text-tertiary)",
                  }}
                />
                {DOMAIN_LABELS[d]}
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
}
