"use client";

import React, { useState } from "react";
import type {
  CommittedEncounterItem,
  GuidedTemplate,
  NextHop,
  SlotCode,
  UiContext,
} from "../types/search";
import {
  LATERALITY_SCTIDS,
  buildPartOfSpeechCodes,
  buildPlainSentence,
  fhirTargetFor,
} from "../lib/clinicalSentence";

interface SectionMeta {
  key: UiContext;
  label: string;
}

interface SettledCodesTrayProps {
  sections: SectionMeta[];
  committedBySection: Record<UiContext, CommittedEncounterItem[]>;
  templates: Record<string, GuidedTemplate>;
  slotCatalog: Record<string, SlotCode[]>;
  onAcceptNextHop: (hop: NextHop) => void;
}

const ATTR_META: Record<string, { sctid: string; label: string }> = {
  Root: { sctid: "116680003", label: "is a / root" },
  Site: { sctid: "363698007", label: "Finding site" },
  "Finding site": { sctid: "363698007", label: "Finding site" },
  Laterality: { sctid: "272741003", label: "Laterality" },
  Qualifier: { sctid: "363714003", label: "Qualifier" },
  "Co-code": { sctid: "116680003", label: "Co-code" },
  "Cause/Course": { sctid: "116676008", label: "Morphology / Course" },
  Reaction: { sctid: "42752001", label: "Manifestation" },
  Relative: { sctid: "408732007", label: "Subject relationship" },
  Severity: { sctid: "246112005", label: "Severity" },
  "Onset (FHIR)": { sctid: "FHIR R4", label: "onsetString" },
  "Performed (FHIR)": { sctid: "FHIR R4", label: "performedString" },
};

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function SettledCodesTray({
  sections,
  committedBySection,
  templates,
  slotCatalog,
  onAcceptNextHop,
}: SettledCodesTrayProps) {
  // Default to SNOMED Graph per v10 spec
  const [view, setView] = useState<"TABLE" | "GRAPH">("GRAPH");

  const allEntries: { sec: SectionMeta; item: CommittedEncounterItem }[] = [];
  let codedCount = 0;
  for (const sec of sections) {
    for (const item of committedBySection[sec.key]) {
      allEntries.push({ sec, item });
      if (!item.isFreeText) codedCount++;
    }
  }
  const totalCount = allEntries.length;
  const summaryText = totalCount
    ? `${codedCount}/${totalCount} coded (${Math.round((codedCount / totalCount) * 100)}%)`
    : "0 items";

  return (
    <section className="rounded-xl bg-[var(--card)] border border-[var(--border)] overflow-hidden shadow-sm">
      {/* Tray Header */}
      <div className="px-4 py-2.5 border-b border-[var(--border)] bg-[var(--content)]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="pulse-dot" />
          <span className="font-semibold text-[var(--foreground)]">
            Settled SNOMED CT Codes
          </span>
          <span className="text-[var(--muted-foreground)]">
            (PoC demo view — never shown on production Rx)
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[var(--muted-foreground)] tabular-nums">
            {summaryText}
          </span>
          <div className="flex items-center p-0.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
            {(["TABLE", "GRAPH"] as const).map((v) => {
              const active = view === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {v === "TABLE" ? "Table" : "SNOMED Graph"}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Table View */}
      {view === "TABLE" && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--content)]/60 text-[var(--muted-foreground)] border-b border-[var(--border)]">
              <tr>
                <th className="px-4 py-2 font-medium">Section</th>
                <th className="px-4 py-2 font-medium">Prescription Line</th>
                <th className="px-4 py-2 font-medium">Primary / Promoted Code</th>
                <th className="px-4 py-2 font-medium">
                  All Part-of-Speech SNOMED Codes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {allEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-5 text-center text-[var(--muted-foreground)]"
                  >
                    No settled SNOMED CT codes yet — add items above.
                  </td>
                </tr>
              ) : (
                allEntries.map(({ sec, item }) => {
                  const tpl = item.rootConceptId
                    ? templates[item.rootConceptId]
                    : undefined;
                  const promoted =
                    !item.isFreeText &&
                    Boolean(item.conceptId) &&
                    Boolean(item.rootConceptId) &&
                    item.conceptId !== item.rootConceptId;
                  const posCodes =
                    item.partOfSpeechCodes && item.partOfSpeechCodes.length > 0
                      ? item.partOfSpeechCodes
                      : buildPartOfSpeechCodes(item, slotCatalog);

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[var(--content)]/40 transition-colors align-top"
                    >
                      <td className="px-4 py-2.5 font-medium text-[var(--muted-foreground)] whitespace-nowrap">
                        {sec.label}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--foreground)] min-w-[200px]">
                        {buildPlainSentence(item, tpl)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {item.isFreeText ? (
                          <span className="text-[var(--muted-foreground)] italic">
                            Uncoded
                          </span>
                        ) : (
                          <div className="space-y-0.5">
                            <div>
                              <span
                                className={`font-mono font-semibold px-1.5 py-0.5 rounded ${
                                  promoted
                                    ? "bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/40"
                                    : "bg-[var(--content)] border border-[var(--border)]"
                                }`}
                              >
                                {item.conceptId}
                              </span>
                              {promoted && (
                                <span className="ml-1 text-[var(--success)] font-medium">
                                  ★ Promoted
                                </span>
                              )}
                            </div>
                            <div className="text-[var(--foreground)] font-medium">
                              {item.preferredTerm}
                            </div>
                            <div className="font-mono text-[var(--muted-foreground)]">
                              {fhirTargetFor(sec.key, item)}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {item.isFreeText ? (
                          <span className="font-mono text-[var(--muted-foreground)]">
                            coding: [] (free text)
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {posCodes.map((p, i) => (
                              <span
                                key={`${p.role}-${p.conceptId}-${i}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--content)] border border-[var(--border)] font-mono"
                              >
                                <span className="text-[var(--muted-foreground)]">
                                  {p.role}:
                                </span>
                                <strong className="text-[var(--foreground)]">
                                  {p.conceptId}
                                </strong>
                                <span className="text-[var(--muted-foreground)] font-sans">
                                  {p.label}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Official SNOMED CT Diagramming Guideline SVG Graph View */}
      {view === "GRAPH" && (
        <div className="p-4 space-y-3 overflow-x-auto bg-[var(--background)]/40">
          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded-sm border-2 border-[var(--primary)] bg-[var(--primary)]/15" />
                Promoted / Defined
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded-sm border border-[var(--border)] bg-[var(--card)]" />
                Component SNOMED
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded-full border border-[var(--warning)] bg-[var(--warning)]/15" />
                SNOMED Attribute
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded-sm border border-dashed border-[var(--success)] bg-[var(--success)]/10" />
                Clickable Next-Hop (Inv / Dx)
              </span>
            </div>
            <span>
              Click any dashed Next-Hop node to accept it into Investigation or Diagnosis
            </span>
          </div>

          {allEntries.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--muted-foreground)]">
              No settled SNOMED CT nodes yet — add items above.
            </div>
          ) : (
            <div className="space-y-4">
              {allEntries.map(({ sec, item }) => {
                if (item.isFreeText) {
                  return (
                    <div
                      key={item.id}
                      className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-xs text-[var(--muted-foreground)]"
                    >
                      <strong>{sec.label}:</strong> &ldquo;{item.preferredTerm}&rdquo; →{" "}
                      <span className="font-mono">
                        coding: [] (Free-Text Escape Hatch)
                      </span>
                    </div>
                  );
                }

                const tpl = item.rootConceptId
                  ? templates[item.rootConceptId]
                  : undefined;
                const promoted =
                  Boolean(item.conceptId) &&
                  Boolean(item.rootConceptId) &&
                  item.conceptId !== item.rootConceptId;

                const allPos =
                  item.partOfSpeechCodes && item.partOfSpeechCodes.length > 0
                    ? item.partOfSpeechCodes
                    : buildPartOfSpeechCodes(item, slotCatalog);
                const filteredPos = allPos.filter(
                  (p) => !(p.role === "Root" && !promoted)
                );
                const rows: SlotCode[] =
                  filteredPos.length > 0
                    ? filteredPos
                    : [
                        {
                          role: "Root",
                          conceptId: item.conceptId || "",
                          label: item.preferredTerm,
                          fsn: item.fsn,
                        },
                      ];

                const nextHops: NextHop[] =
                  sec.key === "CHIEF_COMPLAINT"
                    ? item.nextHops && item.nextHops.length > 0
                      ? item.nextHops
                      : tpl?.nextHops || []
                    : [];

                const rowH = 44;
                const padY = 18;
                const maxRows = Math.max(rows.length, nextHops.length, 1);
                const svgH = Math.max(96, maxRows * rowH + padY * 2);
                const hasNext = nextHops.length > 0;
                const svgW = hasNext ? 1160 : 860;
                const rootY = svgH / 2;
                const rgX = 278;
                const bracketRightX = 816;
                const nextX = 898;
                const firstCompY = padY + rowH / 2;
                const lastCompY = padY + (rows.length - 1) * rowH + rowH / 2;
                const bracketTopY = firstCompY - 14;
                const bracketBotY = lastCompY + 14;
                const bracketMidY = (bracketTopY + bracketBotY) / 2;
                const markerId = `arrow-${item.id.replace(/[^a-zA-Z0-9]/g, "")}`;

                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--foreground)]">
                        <span className="text-[var(--muted-foreground)] mr-1.5">
                          {sec.label}:
                        </span>
                        {buildPlainSentence(item, tpl)}
                      </span>
                      <span className="font-mono text-[var(--muted-foreground)]">
                        {fhirTargetFor(sec.key, item)}
                        {hasNext ? " · leads to → Next-Hop Dx/Inv" : ""}
                      </span>
                    </div>

                    <svg
                      viewBox={`0 0 ${svgW} ${svgH}`}
                      className="w-full min-w-[780px] h-auto block"
                      role="img"
                      aria-label={`SNOMED CT graph for ${item.preferredTerm}`}
                    >
                      <defs>
                        <marker
                          id={markerId}
                          viewBox="0 0 10 10"
                          refX="8"
                          refY="5"
                          markerWidth="6"
                          markerHeight="6"
                          orient="auto-start-reverse"
                        >
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--muted-foreground)" />
                        </marker>
                      </defs>

                      {/* Primary Concept Box (double-bordered if lexically promoted) */}
                      {promoted && (
                        <rect
                          x={8}
                          y={rootY - 26}
                          width={236}
                          height={52}
                          rx={8}
                          fill="none"
                          stroke="var(--primary)"
                          strokeWidth={1.5}
                          opacity={0.45}
                        />
                      )}
                      <rect
                        x={12}
                        y={rootY - 22}
                        width={228}
                        height={44}
                        rx={6}
                        fill="var(--card)"
                        stroke="var(--primary)"
                        strokeWidth={promoted ? 2 : 1.5}
                      />
                      <text
                        x={24}
                        y={rootY - 4}
                        fontSize="12.5"
                        fontWeight="700"
                        fill="var(--foreground)"
                      >
                        {truncate(item.preferredTerm, 24)}
                      </text>
                      <text
                        x={24}
                        y={rootY + 13}
                        fontSize="11.5"
                        fontFamily="ui-monospace, monospace"
                        fill="var(--primary)"
                      >
                        {item.conceptId}
                        {promoted ? " ★ Promoted" : ""}
                      </text>

                      {/* Role Group Connector + Circle */}
                      <line
                        x1={240}
                        y1={rootY}
                        x2={rgX - 10}
                        y2={rootY}
                        stroke="var(--border)"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={rgX}
                        cy={rootY}
                        r={10}
                        fill="var(--card)"
                        stroke="var(--warning)"
                        strokeWidth={1.8}
                      />
                      <circle cx={rgX} cy={rootY} r={3.5} fill="var(--warning)" />

                      {/* Part-of-Speech Attribute & Value Branches */}
                      {rows.map((p, i) => {
                        const y = padY + i * rowH + rowH / 2;
                        const effectiveRole = LATERALITY_SCTIDS.has(p.conceptId)
                          ? "Laterality"
                          : p.role;
                        const attr = ATTR_META[effectiveRole] || {
                          sctid: "attr",
                          label: effectiveRole,
                        };
                        const isFhir =
                          effectiveRole === "Onset (FHIR)" ||
                          effectiveRole === "Performed (FHIR)";
                        const attrColor = isFhir
                          ? "var(--muted-foreground)"
                          : "var(--warning)";
                        return (
                          <g key={`${p.role}-${p.conceptId}-${i}`}>
                            <path
                              d={`M ${rgX + 10} ${rootY} C ${rgX + 35} ${rootY}, ${rgX + 25} ${y}, ${rgX + 50} ${y}`}
                              fill="none"
                              stroke="var(--border)"
                              strokeWidth={1.5}
                            />
                            <rect
                              x={rgX + 50}
                              y={y - 15}
                              width={186}
                              height={30}
                              rx={15}
                              fill="var(--card)"
                              stroke={attrColor}
                              strokeWidth={1.3}
                            />
                            <text
                              x={rgX + 143}
                              y={y - 1}
                              textAnchor="middle"
                              fontSize="12"
                              fontWeight="600"
                              fill="var(--foreground)"
                            >
                              {attr.label}
                            </text>
                            <text
                              x={rgX + 143}
                              y={y + 11}
                              textAnchor="middle"
                              fontSize="10.5"
                              fontFamily="ui-monospace, monospace"
                              fill="var(--muted-foreground)"
                            >
                              {attr.sctid}
                            </text>
                            <line
                              x1={rgX + 236}
                              y1={y}
                              x2={rgX + 268}
                              y2={y}
                              stroke="var(--border)"
                              strokeWidth={1.5}
                              markerEnd={`url(#${markerId})`}
                            />
                            <rect
                              x={rgX + 272}
                              y={y - 16}
                              width={248}
                              height={32}
                              rx={6}
                              fill="var(--card)"
                              stroke={isFhir ? "var(--border)" : "var(--primary)"}
                              strokeDasharray={isFhir ? "4 3" : undefined}
                              strokeWidth={1.2}
                            />
                            <text
                              x={rgX + 284}
                              y={y - 1}
                              fontSize="12"
                              fontWeight="600"
                              fill="var(--foreground)"
                            >
                              {truncate(p.label, 24)}
                            </text>
                            <text
                              x={rgX + 284}
                              y={y + 12}
                              fontSize="11"
                              fontFamily="ui-monospace, monospace"
                              fill="var(--muted-foreground)"
                            >
                              {p.conceptId}
                            </text>
                          </g>
                        );
                      })}

                      {/* Grouping Bracket `]` spanning ALL component rows -> feeds Next-Hop arrows from center */}
                      {hasNext && (
                        <g>
                          <path
                            d={`M 804 ${bracketTopY} L ${bracketRightX} ${bracketTopY} L ${bracketRightX} ${bracketBotY} L 804 ${bracketBotY}`}
                            fill="none"
                            stroke="var(--primary)"
                            strokeWidth={1.6}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity={0.7}
                          />
                          <circle
                            cx={bracketRightX}
                            cy={bracketMidY}
                            r={3}
                            fill="var(--primary)"
                          />
                        </g>
                      )}

                      {/* Interactive Next-Hop Clinical Pathway Column (Dx? / Inv?) */}
                      {hasNext &&
                        nextHops.map((nh, i) => {
                          const y = padY + i * rowH + rowH / 2;
                          const added = committedBySection[nh.targetSection].some(
                            (x) => x.conceptId === nh.conceptId
                          );
                          const strokeCol = added
                            ? "var(--success)"
                            : "var(--primary)";
                          return (
                            <g key={`${nh.targetSection}-${nh.conceptId}`}>
                              <path
                                d={`M ${bracketRightX + 3} ${bracketMidY} C ${bracketRightX + 42} ${bracketMidY}, ${nextX - 42} ${y}, ${nextX - 6} ${y}`}
                                fill="none"
                                stroke={strokeCol}
                                strokeWidth={1.5}
                                strokeDasharray={added ? undefined : "5 4"}
                                markerEnd={`url(#${markerId})`}
                              />
                              <g
                                onClick={() => {
                                  if (!added) onAcceptNextHop(nh);
                                }}
                                style={{ cursor: added ? "default" : "pointer" }}
                              >
                                <rect
                                  x={nextX}
                                  y={y - 16}
                                  width={248}
                                  height={32}
                                  rx={6}
                                  fill={
                                    added
                                      ? "color-mix(in srgb, var(--success) 12%, var(--card))"
                                      : "var(--card)"
                                  }
                                  stroke={strokeCol}
                                  strokeDasharray={added ? undefined : "5 3"}
                                  strokeWidth={1.4}
                                />
                                <text
                                  x={nextX + 10}
                                  y={y - 1}
                                  fontSize="12"
                                  fontWeight="600"
                                  fill="var(--foreground)"
                                >
                                  {added ? "✓ " : "+ "}
                                  {truncate(nh.displayLabel, 22)}
                                </text>
                                <text
                                  x={nextX + 10}
                                  y={y + 12}
                                  fontSize="11"
                                  fontFamily="ui-monospace, monospace"
                                  fill={
                                    added
                                      ? "var(--success)"
                                      : "var(--muted-foreground)"
                                  }
                                >
                                  {nh.tag} · {nh.conceptId}
                                  {added ? " (Added)" : " · click to add"}
                                </text>
                              </g>
                            </g>
                          );
                        })}
                    </svg>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
