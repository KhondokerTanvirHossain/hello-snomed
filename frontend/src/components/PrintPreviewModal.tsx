"use client";

import React from "react";
import type {
  CommittedEncounterItem,
  GuidedTemplate,
  UiContext,
  VitalsState,
} from "../types/search";
import { OE_SYSTEM_LABELS, buildPlainSentence } from "../lib/clinicalSentence";

const OE_PRINT_ORDER = [
  "GENERAL",
  "CARDIOVASCULAR",
  "RESPIRATORY",
  "ABDOMINAL",
  "NEUROLOGICAL",
  "LOCOMOTOR",
  "UROGENITAL",
] as const;

interface PrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  committedBySection: Record<UiContext, CommittedEncounterItem[]>;
  templates: Record<string, GuidedTemplate>;
  vitals: VitalsState;
}

const PRINT_SECTIONS: { key: UiContext; heading: string }[] = [
  { key: "CHIEF_COMPLAINT", heading: "Chief Complaints" },
  { key: "MEDICAL_HISTORY", heading: "History" },
  { key: "ON_EXAMINATION", heading: "On Examination" },
  { key: "DIAGNOSIS", heading: "Diagnosis" },
  { key: "INVESTIGATION", heading: "Investigations" },
];

export function PrintPreviewModal({
  open,
  onClose,
  committedBySection,
  templates,
  vitals,
}: PrintPreviewModalProps) {
  if (!open) return null;

  const vitalsLine = [
    vitals.pulse && `P: ${vitals.pulse} bpm`,
    vitals.bp && `BP: ${vitals.bp} mmHg`,
    vitals.temp && `T: ${vitals.temp} °F`,
    vitals.rr && `RR: ${vitals.rr}/min`,
    vitals.wt && `Wt: ${vitals.wt} kg`,
    vitals.ht && `Ht: ${vitals.ht} ft`,
  ]
    .filter(Boolean)
    .join(" · ");

  const nonEmptyBlocks = PRINT_SECTIONS.filter(
    (s) =>
      committedBySection[s.key].length > 0 ||
      (s.key === "ON_EXAMINATION" && vitalsLine.length > 0)
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="A4 Prescription Preview"
    >
      {/* Sticky Preview Toolbar */}
      <div className="sticky top-0 z-10 bg-[var(--card)] border-b border-[var(--border)] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-1 rounded-md border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--content)] font-medium cursor-pointer"
        >
          ← Continue Editing
        </button>
        <span className="text-[var(--muted-foreground)] font-medium">
          A4 Prescription Preview (Zero SNOMED codes printed on patient sheet)
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-3.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-medium hover:opacity-90 cursor-pointer"
        >
          Print / Save PDF
        </button>
      </div>

      {/* Crisp White A4 Sheet */}
      <div className="py-6 px-3 flex justify-center">
        <article
          id="print-sheet"
          className="w-full max-w-[794px] min-h-[900px] bg-white text-slate-900 rounded-md shadow-xl border border-slate-200 p-8 sm:p-10 space-y-5"
        >
          {/* Patient Header + Barcode (BetterHealth layout) */}
          <div className="pb-3 border-b border-slate-300 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs sm:text-sm">
              <div className="w-9 h-9 rounded bg-slate-200 flex items-center justify-center font-semibold text-slate-600 text-xs">
                PT
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <strong className="font-bold text-slate-900">Tan</strong>
                  <span>35 Y, MALE</span>
                  <span>Visit: 1</span>
                  <span>Date: 05 Dec 2026</span>
                </div>
                <div className="text-xs text-slate-500 font-mono">
                  ID: PT-20260728-4907
                </div>
              </div>
            </div>

            {/* Clean SVG Barcode */}
            <div className="text-right">
              <svg
                width="130"
                height="32"
                viewBox="0 0 130 32"
                className="inline-block"
                aria-label="Patient barcode PT-20260728-4907"
              >
                <g fill="#0f172a">
                  <rect x="2" y="2" width="3" height="22" />
                  <rect x="7" y="2" width="1.5" height="22" />
                  <rect x="11" y="2" width="2.5" height="22" />
                  <rect x="16" y="2" width="1" height="22" />
                  <rect x="20" y="2" width="3.5" height="22" />
                  <rect x="26" y="2" width="1.5" height="22" />
                  <rect x="30" y="2" width="2" height="22" />
                  <rect x="35" y="2" width="3" height="22" />
                  <rect x="41" y="2" width="1" height="22" />
                  <rect x="45" y="2" width="2.5" height="22" />
                  <rect x="50" y="2" width="1.5" height="22" />
                  <rect x="54" y="2" width="3" height="22" />
                  <rect x="60" y="2" width="1" height="22" />
                  <rect x="64" y="2" width="2.5" height="22" />
                  <rect x="69" y="2" width="3" height="22" />
                  <rect x="75" y="2" width="1.5" height="22" />
                  <rect x="79" y="2" width="2" height="22" />
                  <rect x="84" y="2" width="3" height="22" />
                  <rect x="90" y="2" width="1.5" height="22" />
                  <rect x="94" y="2" width="2.5" height="22" />
                  <rect x="99" y="2" width="1" height="22" />
                  <rect x="103" y="2" width="3.5" height="22" />
                  <rect x="109" y="2" width="1.5" height="22" />
                  <rect x="114" y="2" width="2.5" height="22" />
                  <rect x="119" y="2" width="3" height="22" />
                  <rect x="124" y="2" width="2" height="22" />
                </g>
                <text
                  x="65"
                  y="31"
                  textAnchor="middle"
                  fontSize="8"
                  fontFamily="ui-monospace, monospace"
                  fill="#475569"
                >
                  PT-20260728-4907
                </text>
              </svg>
            </div>
          </div>

          {/* Two-Column A4 Prescription Body */}
          <div className="grid grid-cols-12 gap-6 min-h-[700px]">
            {/* Left Clinical Column (Natural English sentences, ZERO SNOMED codes) */}
            <div className="col-span-5 pr-5 border-r border-slate-300 space-y-4 text-xs leading-relaxed">
              {nonEmptyBlocks.length === 0 ? (
                <p className="text-slate-400 italic">
                  No clinical entries added yet.
                </p>
              ) : (
                nonEmptyBlocks.map((sec) => {
                  const items = committedBySection[sec.key];
                  if (sec.key === "MEDICAL_HISTORY") {
                    const chronic = items.filter(
                      (i) => !i.historyCategory || i.historyCategory === "CHRONIC"
                    );
                    const surgical = items.filter((i) => i.historyCategory === "SURGICAL");
                    const allergy = items.filter((i) => i.historyCategory === "ALLERGY");
                    const family = items.filter((i) => i.historyCategory === "FAMILY");
                    const social = items.filter((i) => i.historyCategory === "SOCIAL");
                    const groups = [
                      { label: null, list: chronic },
                      { label: "Allergies:", list: allergy },
                      { label: "Surgical:", list: surgical },
                      { label: "Family:", list: family },
                      { label: "Social:", list: social },
                    ].filter((g) => g.list.length > 0);
                    return (
                      <div key={sec.key} className="space-y-1.5">
                        <h3 className="font-bold text-slate-900 mb-1">
                          {sec.heading}
                        </h3>
                        {groups.map((g, gi) => (
                          <div key={gi}>
                            {g.label && (
                              <div className="font-semibold text-slate-700 text-[11px] mt-1">
                                {g.label}
                              </div>
                            )}
                            <ul className="list-disc pl-4 space-y-0.5 text-slate-800">
                              {g.list.map((it) => (
                                <li key={it.id}>{buildPlainSentence(it)}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    );
                  }
                  if (sec.key === "ON_EXAMINATION") {
                    const bySys = new Map<string, CommittedEncounterItem[]>();
                    for (const it of items) {
                      const sysKey = it.oeSystem || "GENERAL";
                      const arr = bySys.get(sysKey) || [];
                      arr.push(it);
                      bySys.set(sysKey, arr);
                    }
                    const oeGroups = OE_PRINT_ORDER.filter((sys) => bySys.has(sys)).map(
                      (sys) => ({
                        label: `${OE_SYSTEM_LABELS[sys] || sys}:`,
                        list: bySys.get(sys)!,
                      })
                    );
                    return (
                      <div key={sec.key} className="space-y-1.5">
                        <h3 className="font-bold text-slate-900 mb-1">
                          {sec.heading}
                        </h3>
                        {vitalsLine && (
                          <p className="text-slate-700 mb-1">{vitalsLine}</p>
                        )}
                        {oeGroups.map((g, gi) => (
                          <div key={gi}>
                            <div className="font-semibold text-slate-700 text-[11px] mt-1">
                              {g.label}
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5 text-slate-800">
                              {g.list.map((it) => {
                                const tpl = it.rootConceptId
                                  ? templates[it.rootConceptId]
                                  : undefined;
                                return (
                                  <li key={it.id}>{buildPlainSentence(it, tpl)}</li>
                                );
                              })}
                            </ul>
                          </div>
                        ))}
                      </div>
                    );
                  }
                  return (
                    <div key={sec.key}>
                      <h3 className="font-bold text-slate-900 mb-1">
                        {sec.heading}
                      </h3>
                      {items.length > 0 && (
                        <ul className="list-disc pl-4 space-y-1 text-slate-800">
                          {items.map((it) => {
                            const tpl = it.rootConceptId
                              ? templates[it.rootConceptId]
                              : undefined;
                            return (
                              <li key={it.id}>{buildPlainSentence(it, tpl)}</li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Right Rx Column */}
            <div className="col-span-7 space-y-4 text-xs leading-relaxed">
              <div className="text-lg font-serif font-bold text-slate-900">
                Rx
              </div>
              <p className="text-slate-400 italic">
                Medicines, Advice, Follow-up, and Referral render here from the
                Drug DB &amp; Plan modules.
              </p>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
