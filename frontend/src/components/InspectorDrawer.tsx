"use client";

import React, { useState } from "react";
import type {
  CommittedEncounterItem,
  GuidedTemplate,
  NextHop,
  SearchResponse,
  SlotCode,
  UiContext,
} from "../types/search";
import { SettledCodesTray } from "./SettledCodesTray";

interface InspectorDrawerProps {
  encounter: Record<UiContext, CommittedEncounterItem[]>;
  catalog: Record<string, GuidedTemplate>;
  slotCatalog: Record<string, SlotCode[]>;
  lastSearch: SearchResponse | null;
  lastE2eMs: number | null;
  activeTab: UiContext;
  backendStatus: "online" | "offline" | "checking";
  onAddNextHop?: (hop: NextHop) => void;
}

export function InspectorDrawer({
  encounter,
  catalog,
  slotCatalog,
  lastSearch,
  lastE2eMs,
  activeTab,
  backendStatus,
  onAddNextHop,
}: InspectorDrawerProps) {
  const [open, setOpen] = useState(false);

  const totalSettled = Object.values(encounter).reduce(
    (sum, list) => sum + list.filter((it) => !it.isFreeText).length,
    0
  );

  return (
    <section
      className="no-print mt-4 overflow-hidden rounded-[14px] border"
      style={{
        background: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors"
        style={{ background: open ? "var(--bg-subtle)" : "var(--bg-surface)" }}
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            className="font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            PoC Inspector
          </span>
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums"
            style={{
              background: "var(--accent-soft)",
              color: "var(--accent-primary)",
            }}
          >
            {totalSettled} SNOMED settled
          </span>
          {lastSearch && (
            <span
              className="font-mono text-[11px] tabular-nums"
              style={{ color: "var(--text-tertiary)" }}
            >
              server {lastSearch.serverMs.toFixed(1)} ms
              {lastE2eMs !== null ? ` · e2e ${lastE2eMs} ms` : ""}
            </span>
          )}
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
        <span
          className="text-xs font-medium"
          style={{ color: "var(--text-tertiary)" }}
        >
          {open ? "Collapse ▲" : "Inspect SNOMED / FHIR ▼"}
        </span>
      </button>

      {open && (
        <div
          className="border-t p-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <SettledCodesTray
            encounter={encounter}
            catalog={catalog}
            slotCatalog={slotCatalog}
            lastSearch={lastSearch}
            lastE2eMs={lastE2eMs}
            activeTab={activeTab}
            onAddNextHop={onAddNextHop}
          />
        </div>
      )}
    </section>
  );
}
