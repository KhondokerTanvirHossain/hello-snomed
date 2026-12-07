"use client";

import React, { useMemo, useState } from "react";
import type {
  CommittedEncounterItem,
  GuidedTemplate,
  NextHop,
  SearchResponse,
  SlotCode,
  UiContext,
} from "../types/search";
import {
  buildPartOfSpeechCodes,
  buildPlainSentence,
  fhirTargetFor,
} from "../lib/clinicalSentence";

interface SettledCodesTrayProps {
  encounter: Record<UiContext, CommittedEncounterItem[]>;
  catalog: Record<string, GuidedTemplate>;
  slotCatalog: Record<string, SlotCode[]>;
  lastSearch: SearchResponse | null;
  lastE2eMs: number | null;
  activeTab: UiContext;
  onAddNextHop?: (hop: NextHop) => void;
  compact?: boolean;
}

type InspectorTab = "graph" | "table" | "fhir" | "ranking";

const SECTION_LABELS: Record<UiContext, string> = {
  CHIEF_COMPLAINT: "C/C List",
  MEDICAL_HISTORY: "Medical History",
  ON_EXAMINATION: "On Examination",
  INVESTIGATION: "Investigation",
  DIAGNOSIS: "Diagnosis",
};

const ICD10_CROSS_MAP: Record<string, { code: string; display: string }> = {
  "279039007": { code: "M54.5", display: "Low back pain" },
  "279040009": { code: "M54.50", display: "Low back pain, mechanical" },
  "2415007": { code: "M54.17", display: "Radiculopathy, lumbosacral region" },
  "25064002": { code: "R51.9", display: "Headache, unspecified" },
  "37796009": { code: "G43.909", display: "Migraine, unspecified" },
  "38341003": { code: "I10", display: "Essential (primary) hypertension" },
  "73211009": { code: "E11.9", display: "Type 2 diabetes mellitus without complications" },
  "275526006": { code: "Z86.73", display: "Personal history of TIA and cerebral infarction" },
  "407153006": { code: "V89.2", display: "Person injured in unspecified motor-vehicle accident" },
  "62315008": { code: "R19.7", display: "Diarrhea, unspecified" },
  "29857009": { code: "R07.9", display: "Chest pain, unspecified" },
  "74699008": { code: "T17.1XXA", display: "Foreign body in nostril" },
  "398979000": { code: "R23.1", display: "Pallor" },
  "267038008": { code: "R60.0", display: "Localized edema" },
  "409137002": { code: "Z88.9", display: "No known drug allergy status" },
};

function snomedAttributeForRole(role: string): { id: string; label: string } {
  const r = role.toLowerCase();
  if (r.includes("laterality")) return { id: "272741003", label: "Laterality" };
  if (r.includes("site")) return { id: "363698007", label: "Finding site" };
  if (r.includes("cause")) return { id: "42752001", label: "Due to" };
  if (r.includes("severity")) return { id: "246112005", label: "Severity" };
  if (r.includes("onset")) return { id: "263502005", label: "Clinical course" };
  if (r.includes("reaction")) return { id: "246075003", label: "Causative agent" };
  if (r.includes("relative")) return { id: "246090004", label: "Associated finding" };
  return { id: "246090004", label: role };
}

export function SettledCodesTray({
  encounter,
  catalog,
  slotCatalog,
  lastSearch,
  lastE2eMs,
  activeTab,
  onAddNextHop,
  compact = false,
}: SettledCodesTrayProps) {
  const [tab, setTab] = useState<InspectorTab>("graph");
  const [copiedFhir, setCopiedFhir] = useState(false);

  const allItems = useMemo(() => {
    const order: UiContext[] = [
      "CHIEF_COMPLAINT",
      "MEDICAL_HISTORY",
      "ON_EXAMINATION",
      "INVESTIGATION",
      "DIAGNOSIS",
    ];
    return order.flatMap((sec) => encounter[sec] || []);
  }, [encounter]);

  const fhirBundle = useMemo(() => {
    const entries = allItems
      .filter((it) => !it.isFreeText && it.conceptId)
      .map((it) => {
        const resourceType = fhirTargetFor(it.uiContext, it);
        const tpl = catalog[it.rootConceptId || it.conceptId || ""];
        const sentence = buildPlainSentence(it, tpl);
        const icd = it.conceptId ? ICD10_CROSS_MAP[it.conceptId] : undefined;
        const coding: Record<string, string>[] = [
          {
            system: "http://snomed.info/sct",
            code: it.conceptId || "",
            display: it.preferredTerm,
          },
        ];
        if (icd) {
          coding.push({
            system: "http://hl7.org/fhir/sid/icd-10-cm",
            code: icd.code,
            display: icd.display,
          });
        }
        return {
          resource: {
            resourceType,
            id: it.id,
            code: {
              coding,
              text: sentence,
            },
            ...(it.duration ? { onsetString: it.duration } : {}),
            ...(it.procedureYear ? { performedString: it.procedureYear } : {}),
            ...(it.lateralitySctid
              ? {
                  bodySite: [
                    {
                      coding: [
                        {
                          system: "http://snomed.info/sct",
                          code: it.lateralitySctid,
                          display: it.laterality || it.lateralitySctid,
                        },
                      ],
                    },
                  ],
                }
              : {}),
          },
        };
      });

    return {
      resourceType: "Bundle",
      type: "collection",
      total: entries.length,
      entry: entries,
    };
  }, [allItems, catalog]);

  const fhirJson = useMemo(() => JSON.stringify(fhirBundle, null, 2), [fhirBundle]);

  const copyFhir = async () => {
    try {
      await navigator.clipboard.writeText(fhirJson);
      setCopiedFhir(true);
      setTimeout(() => setCopiedFhir(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Segmented sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-[10px] border p-0.5"
          style={{
            background: "var(--bg-subtle)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              ["graph", "SNOMED Graph"],
              ["table", `Table (${allItems.length})`],
              ["fhir", "FHIR R4 & Cross-Map"],
              ["ranking", "Ranking & Cache"],
            ] as [InspectorTab, string][]
          ).map(([id, label]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="clinioo-pressable rounded-[8px] px-2.5 py-1 text-xs font-medium"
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

        <div
          className="flex items-center gap-3 text-xs tabular-nums"
          style={{ color: "var(--text-tertiary)" }}
        >
          {lastSearch && (
            <>
              <span>
                Server{" "}
                <strong style={{ color: "var(--accent-primary)" }}>
                  {lastSearch.serverMs.toFixed(1)} ms
                </strong>
              </span>
              {lastE2eMs !== null && (
                <span>
                  E2E <strong style={{ color: "var(--text-primary)" }}>{lastE2eMs} ms</strong>
                </span>
              )}
              <span>
                L1{" "}
                <strong style={{ color: "var(--text-secondary)" }}>
                  {lastSearch.totalL1Hits}
                </strong>
              </span>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: Official SNOMED CT Diagramming Guideline SVG Graph */}
      {tab === "graph" && (
        <div
          className={`space-y-3 overflow-y-auto ${compact ? "max-h-[260px]" : "max-h-[340px]"} pr-1`}
        >
          {allItems.length === 0 ? (
            <div
              className="rounded-[12px] border border-dashed px-4 py-6 text-center text-xs"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-tertiary)",
              }}
            >
              Add any clinical finding in the Workbench to inspect its live SNOMED CT
              Diagramming Guideline graph, Laterality (272741003), and Next-Hop arrows.
            </div>
          ) : (
            allItems.map((item) => {
              const tpl = catalog[item.rootConceptId || item.conceptId || ""];
              const isPromoted =
                !item.isFreeText &&
                Boolean(
                  item.rootConceptId &&
                    item.conceptId &&
                    item.rootConceptId !== item.conceptId
                );
              const posCodes = buildPartOfSpeechCodes(item, slotCatalog).filter(
                (sc) => sc.role !== "Root" && sc.conceptId !== "onsetString" && sc.conceptId !== "performedString"
              );
              const hops =
                item.nextHops && item.nextHops.length > 0
                  ? item.nextHops
                  : tpl?.nextHops || [];

              return (
                <div
                  key={item.id}
                  className="rounded-[12px] border p-3"
                  style={{
                    background: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="rounded-[6px] px-1.5 py-0.5 text-[11px] font-semibold"
                        style={{
                          background: "var(--bg-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {SECTION_LABELS[item.uiContext]}
                      </span>
                      <span
                        className="font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {buildPlainSentence(item, tpl)}
                      </span>
                    </div>
                    <span
                      className="font-mono text-[11px]"
                      style={{ color: "var(--accent-primary)" }}
                    >
                      {item.isFreeText
                        ? "Free-text (0ms escape)"
                        : `${fhirTargetFor(item.uiContext, item)} · SCTID ${item.conceptId}`}
                    </span>
                  </div>

                  {!item.isFreeText && (
                    <div className="flex flex-wrap items-center gap-2.5 overflow-x-auto py-1">
                      {/* Root / Promoted Official SNOMED Box */}
                      <div
                        className="rounded-[8px] px-3 py-1.5 text-xs"
                        style={{
                          background: isPromoted
                            ? "var(--accent-soft)"
                            : "var(--bg-subtle)",
                          border: isPromoted
                            ? "2px double var(--accent-primary)"
                            : "1.5px solid var(--accent-primary)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <div
                          className="font-mono text-[11px]"
                          style={{ color: "var(--accent-primary)" }}
                        >
                          {item.conceptId}
                          {isPromoted ? " · Promoted" : ""}
                        </div>
                        <div className="font-semibold">{item.preferredTerm}</div>
                      </div>

                      {/* Attribute Arrows + Qualifier Nodes */}
                      {posCodes.map((sc, idx) => {
                        const attr = snomedAttributeForRole(sc.role);
                        return (
                          <div
                            key={`${sc.conceptId}-${idx}`}
                            className="flex items-center gap-2"
                          >
                            <div className="flex items-center gap-1 text-[11px]">
                              <span style={{ color: "var(--border-strong)" }}>──</span>
                              <span
                                className="rounded-full border px-2 py-0.5 font-mono text-[10px]"
                                style={{
                                  background: "var(--bg-subtle)",
                                  borderColor: "var(--border-strong)",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                {attr.id} | {attr.label}
                              </span>
                              <span style={{ color: "var(--accent-primary)" }}>→</span>
                            </div>
                            <div
                              className="rounded-[8px] border px-2.5 py-1 text-xs"
                              style={{
                                background: "var(--bg-surface)",
                                borderColor: "var(--border-strong)",
                                color: "var(--text-primary)",
                              }}
                            >
                              <div
                                className="font-mono text-[10px]"
                                style={{ color: "var(--text-tertiary)" }}
                              >
                                {sc.conceptId}
                              </div>
                              <div className="font-medium">{sc.label}</div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Clickable Dashed Next-Hop Arrows */}
                      {hops.map((hop) => (
                        <div
                          key={`${hop.targetSection}-${hop.conceptId}`}
                          className="flex items-center gap-1.5"
                        >
                          <span
                            className="font-mono text-[11px]"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            ╌╌{hop.tag}→
                          </span>
                          <button
                            type="button"
                            onClick={() => onAddNextHop?.(hop)}
                            title={`Add ${hop.displayLabel} to ${SECTION_LABELS[hop.targetSection]}`}
                            className="clinioo-pressable rounded-[8px] border border-dashed px-2.5 py-1 text-left text-xs"
                            style={{
                              borderColor: "var(--accent-primary)",
                              background: "var(--accent-soft)",
                              color: "var(--text-primary)",
                            }}
                          >
                            <div
                              className="font-mono text-[10px]"
                              style={{ color: "var(--accent-primary)" }}
                            >
                              {hop.conceptId} · + Add
                            </div>
                            <div className="font-medium">{hop.displayLabel}</div>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: Settled Table */}
      {tab === "table" && (
        <div
          className={`overflow-x-auto overflow-y-auto rounded-[12px] border ${
            compact ? "max-h-[260px]" : "max-h-[340px]"
          }`}
          style={{
            borderColor: "var(--border-subtle)",
            background: "var(--bg-surface)",
          }}
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: "var(--border-subtle)",
                  background: "var(--bg-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <th className="px-3 py-2 font-semibold">Section</th>
                <th className="px-3 py-2 font-semibold">Clinical Text</th>
                <th className="px-3 py-2 font-semibold">SCTID</th>
                <th className="px-3 py-2 font-semibold">ICD-10-CM</th>
                <th className="px-3 py-2 font-semibold">FHIR R4</th>
              </tr>
            </thead>
            <tbody>
              {allItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-6 text-center"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    No settled concepts yet.
                  </td>
                </tr>
              ) : (
                allItems.map((it) => {
                  const tpl = catalog[it.rootConceptId || it.conceptId || ""];
                  const icd = it.conceptId ? ICD10_CROSS_MAP[it.conceptId] : undefined;
                  return (
                    <tr
                      key={it.id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <td
                        className="px-3 py-2 whitespace-nowrap"
                        style={{ color: "var(--text-tertiary)" }}
                      >
                        {SECTION_LABELS[it.uiContext]}
                      </td>
                      <td
                        className="px-3 py-2 font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {buildPlainSentence(it, tpl)}
                      </td>
                      <td
                        className="px-3 py-2 font-mono tabular-nums"
                        style={{ color: "var(--accent-primary)" }}
                      >
                        {it.isFreeText ? "—" : it.conceptId}
                      </td>
                      <td
                        className="px-3 py-2 font-mono tabular-nums"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {icd ? icd.code : "—"}
                      </td>
                      <td
                        className="px-3 py-2 font-mono"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {it.isFreeText ? "Unstructured" : fhirTargetFor(it.uiContext, it)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: FHIR R4 & Cross-Map */}
      {tab === "fhir" && (
        <div
          className="rounded-[12px] border"
          style={{
            borderColor: "var(--border-subtle)",
            background: "var(--bg-surface)",
          }}
        >
          <div
            className="flex items-center justify-between border-b px-3 py-2 text-xs"
            style={{
              borderColor: "var(--border-subtle)",
              background: "var(--bg-subtle)",
            }}
          >
            <span style={{ color: "var(--text-secondary)" }}>
              FHIR R4 Bundle · {fhirBundle.total} coded resource
              {fhirBundle.total === 1 ? "" : "s"}
            </span>
            <button
              type="button"
              onClick={copyFhir}
              className="clinioo-pressable rounded-[6px] border px-2 py-0.5 text-[11px] font-medium"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              {copiedFhir ? "Copied JSON" : "Copy Bundle"}
            </button>
          </div>
          <pre
            className={`overflow-auto p-3 font-mono text-[11px] leading-relaxed ${
              compact ? "max-h-[220px]" : "max-h-[300px]"
            }`}
            style={{ color: "var(--text-primary)" }}
          >
            {fhirJson}
          </pre>
        </div>
      )}

      {/* TAB 4: Ranking & Cache Telemetry */}
      {tab === "ranking" && (
        <div
          className={`space-y-2 overflow-y-auto ${compact ? "max-h-[260px]" : "max-h-[340px]"}`}
        >
          {!lastSearch ? (
            <div
              className="rounded-[12px] border border-dashed px-4 py-6 text-center text-xs"
              style={{
                borderColor: "var(--border-strong)",
                color: "var(--text-tertiary)",
              }}
            >
              Type a query in the Workbench search input to inspect live L1/L2
              ranking breakdown and context multiplier telemetry.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ["Server Latency", `${lastSearch.serverMs.toFixed(2)} ms`],
                  ["L1 / L2 Split", `${lastSearch.l1Ms.toFixed(1)} / ${lastSearch.l2Ms.toFixed(1)} ms`],
                  ["Context Scope", SECTION_LABELS[activeTab]],
                  ["Fuzzy Fallback", lastSearch.usedFuzzyFallback ? "Active (Amber)" : "Direct L1"],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-[10px] border px-3 py-2"
                    style={{
                      background: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div
                      className="text-[11px]"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      {k}
                    </div>
                    <div
                      className="mt-0.5 text-xs font-semibold tabular-nums"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {v}
                    </div>
                  </div>
                ))}
              </div>
              <div
                className="overflow-x-auto rounded-[10px] border"
                style={{
                  borderColor: "var(--border-subtle)",
                  background: "var(--bg-surface)",
                }}
              >
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        borderColor: "var(--border-subtle)",
                        background: "var(--bg-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <th className="px-3 py-1.5">Concept</th>
                      <th className="px-3 py-1.5">Tier</th>
                      <th className="px-3 py-1.5">L1</th>
                      <th className="px-3 py-1.5">L2</th>
                      <th className="px-3 py-1.5">Usage Boost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lastSearch.matchedConcepts.slice(0, 6).map((c) => (
                      <tr
                        key={c.conceptId}
                        className="border-b last:border-b-0"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <td
                          className="px-3 py-1.5 font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {c.displayLabel}{" "}
                          <span
                            className="font-mono text-[10px]"
                            style={{ color: "var(--text-tertiary)" }}
                          >
                            {c.conceptId}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 font-mono text-[11px]">
                          {c.matchTier}
                        </td>
                        <td className="px-3 py-1.5">{c.l1Score.toFixed(2)}</td>
                        <td
                          className="px-3 py-1.5 font-semibold"
                          style={{ color: "var(--accent-primary)" }}
                        >
                          {c.l2Score.toFixed(2)}
                        </td>
                        <td className="px-3 py-1.5">
                          +{c.usageBoost.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
