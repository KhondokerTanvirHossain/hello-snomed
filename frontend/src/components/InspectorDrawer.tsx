"use client";

import type {
  CommittedEncounterItem,
  SearchResponse,
  UiContext,
  VitalsState,
} from "../types/search";

interface InspectorDrawerProps {
  open: boolean;
  onToggle: () => void;
  activeContext: UiContext;
  lastResponse: SearchResponse | null;
  committedBySection: Record<UiContext, CommittedEncounterItem[]>;
  vitals: VitalsState;
}

export function InspectorDrawer({
  open,
  onToggle,
  activeContext,
  lastResponse,
  committedBySection,
  vitals,
}: InspectorDrawerProps) {
  const nonEmptySections = Object.fromEntries(
    Object.entries(committedBySection)
      .filter(([, list]) => list.length > 0)
      .map(([sec, list]) => [
        sec,
        list.map((item) => ({
          conceptId: item.conceptId,
          preferredTerm: item.preferredTerm,
          fsn: item.fsn,
          semanticTag: item.semanticTag,
          isFreeText: item.isFreeText,
          laterality: item.laterality,
          duration: item.duration,
          status: item.status,
          selectedRank: item.selectedRank,
          usageBoost: item.usageBoost,
        })),
      ])
  );

  const hasCommitted = Object.keys(nonEmptySections).length > 0;
  const hasSearchHits = Boolean(lastResponse && lastResponse.matchedConcepts.length > 0);

  return (
    <div className="rounded-xl bg-[var(--card)] border border-[var(--border)] overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
      >
        <span>
          {open ? "▾" : "▸"} Clinical Code &amp; L1/L2 Score Inspector (hidden from doctor by default)
        </span>
        <span className="font-mono tabular-nums">
          193,232 Active Clinical GPS Concepts
        </span>
      </button>

      {open && (
        <div className="border-t border-[var(--border)] p-4 text-xs font-mono space-y-4">
          {hasSearchHits && lastResponse && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 font-sans text-xs font-semibold text-[var(--foreground)]">
                <span>
                  Live Search ({activeContext} · {lastResponse.mode})
                </span>
                <span className="font-mono font-normal text-[11px] text-[var(--muted-foreground)] tabular-nums">
                  q=&quot;{lastResponse.query}&quot; · L1 {lastResponse.l1Ms.toFixed(2)} ms + L2{" "}
                  {lastResponse.l2Ms.toFixed(2)} ms = {lastResponse.serverMs.toFixed(2)} ms ·{" "}
                  {lastResponse.totalL1Hits.toLocaleString()} L1 hits
                  {lastResponse.usedFuzzyFallback ? " · FUZZY FALLBACK" : ""}
                </span>
              </div>

              <div className="divide-y divide-[var(--border)]/60">
                {lastResponse.matchedConcepts.map((hit, idx) => {
                  const b = hit.scoreBreakdown;
                  return (
                    <div
                      key={hit.conceptId}
                      className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums"
                    >
                      <span className="text-[var(--foreground)]">
                        #{idx + 1}{" "}
                        <strong className="text-[var(--primary)]">{hit.conceptId}</strong> |{" "}
                        {hit.fsn}{" "}
                        <span
                          className={
                            hit.matchTier === "FUZZY"
                              ? "text-[var(--warning)] font-semibold"
                              : "text-[var(--muted-foreground)]"
                          }
                        >
                          [{hit.matchTier}]
                        </span>
                        {hit.matchedSynonym ? (
                          <span className="text-[var(--muted-foreground)]">
                            {" "}
                            syn=&quot;{hit.matchedSynonym}&quot;
                          </span>
                        ) : null}
                      </span>
                      <span className="text-[var(--muted-foreground)]">
                        L1={hit.l1Score.toFixed(2)} · L2={hit.l2Score.toFixed(1)}
                        {b
                          ? ` (M=${b.mScore} × ref=${b.refsetPrior} × C=${b.contextMultiplier} × L=${b.concisenessBoost.toFixed(2)} + p=${b.staticPriorTerm.toFixed(1)}${
                              b.usageBoost > 0 ? ` + U=${b.usageBoostTerm.toFixed(1)}` : ""
                            })`
                          : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {hasCommitted && (
            <div className="space-y-1.5">
              <div className="font-sans text-xs font-semibold text-[var(--foreground)]">
                Structured Encounter Payload (5 Left-Side Sections)
              </div>
              <pre className="p-3 rounded-lg bg-[var(--content)] border border-[var(--border)] overflow-x-auto text-[11px] text-[var(--foreground)] max-h-64">
                {JSON.stringify(
                  {
                    sections: nonEmptySections,
                    vitals,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          )}

          {!hasSearchHits && !hasCommitted && (
            <div className="text-[var(--muted-foreground)] font-sans">
              Type a query or add items to inspect SNOMED SCTIDs, FSNs, and L1/L2 ranking scores.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
