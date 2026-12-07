"use client";

import React, { useEffect, useState } from "react";
import type {
  CommittedEncounterItem,
  GuidedTemplate,
  UiContext,
  VitalsState,
} from "../types/search";
import { buildPlainSentence } from "../lib/clinicalSentence";

interface PrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  encounter: Record<UiContext, CommittedEncounterItem[]>;
  vitals: VitalsState;
  catalog: Record<string, GuidedTemplate>;
  patient?: {
    name: string;
    ageSex: string;
    mrn: string;
    visitDate: string;
  };
}

const SECTIONS: { key: UiContext; label: string }[] = [
  { key: "CHIEF_COMPLAINT", label: "Chief Complaints (C/C)" },
  { key: "MEDICAL_HISTORY", label: "Medical History" },
  { key: "ON_EXAMINATION", label: "On Examination (O/E)" },
  { key: "INVESTIGATION", label: "Investigations Advised" },
  { key: "DIAGNOSIS", label: "Diagnosis" },
];

export function PrintPreviewModal({
  open,
  onClose,
  encounter,
  vitals,
  catalog,
  patient = {
    name: "A. Rahman",
    ageSex: "42Y · M",
    mrn: "CLN-2026-0418",
    visitDate: "OPD Consultation",
  },
}: PrintPreviewModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const hasVitals = Object.values(vitals).some((v) => v.trim().length > 0);

  const buildPlainClinicalText = () => {
    const lines: string[] = [
      `PATIENT: ${patient.name} (${patient.ageSex}) | MRN: ${patient.mrn}`,
      `VISIT: ${patient.visitDate}`,
      "",
    ];
    if (hasVitals) {
      const vp: string[] = [];
      if (vitals.pulse) vp.push(`Pulse: ${vitals.pulse} /min`);
      if (vitals.bp) vp.push(`BP: ${vitals.bp} mmHg`);
      if (vitals.temp) vp.push(`Temp: ${vitals.temp} °F`);
      if (vitals.rr) vp.push(`RR: ${vitals.rr} /min`);
      if (vitals.wt) vp.push(`Wt: ${vitals.wt} kg`);
      if (vitals.ht) vp.push(`Ht: ${vitals.ht} cm`);
      lines.push(`VITALS: ${vp.join(" | ")}`, "");
    }
    for (const sec of SECTIONS) {
      const items = encounter[sec.key] || [];
      if (items.length === 0) continue;
      lines.push(`${sec.label.toUpperCase()}:`);
      items.forEach((it, idx) => {
        const tpl = catalog[it.rootConceptId || it.conceptId || ""];
        lines.push(`  ${idx + 1}. ${buildPlainSentence(it, tpl)}`);
      });
      lines.push("");
    }
    return lines.join("\n").trim();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainClinicalText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Clinical Note Print Preview"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[16px] border"
        style={{
          background: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-modal)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Action bar (non-printable) */}
        <div
          className="no-print flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3"
          style={{
            borderColor: "var(--border-subtle)",
            background: "var(--bg-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="text-sm font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              A4 Clinical Note Preview
            </span>
            <span
              className="text-xs"
              style={{ color: "var(--text-tertiary)" }}
            >
              Clean clinical prose · Zero codes
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="clinioo-pressable clinioo-focus rounded-[8px] border px-3 py-1.5 text-xs font-medium"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              {copied ? "Copied Clinical Text" : "Copy Clinical Text"}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="clinioo-pressable clinioo-focus rounded-[8px] px-3.5 py-1.5 text-xs font-semibold text-white"
              style={{ background: "var(--accent-primary)" }}
            >
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close print preview"
              className="clinioo-pressable clinioo-focus rounded-[8px] border px-2.5 py-1.5 text-xs font-medium"
              style={{
                background: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Close
            </button>
          </div>
        </div>

        {/* Theme-Invariant #FFFFFF A4 Paper Sheet */}
        <div className="overflow-y-auto bg-[#E5E7EB] p-4 sm:p-8">
          <article
            id="clinioo-print-sheet"
            className="mx-auto w-full max-w-[720px] rounded-[4px] bg-white px-8 py-9 text-black shadow-md"
            style={{ backgroundColor: "#FFFFFF", color: "#000000" }}
          >
            {/* Header */}
            <header className="flex items-start justify-between border-b-2 border-black pb-4">
              <div>
                <h1 className="text-lg font-bold tracking-tight text-black">
                  Outpatient Clinical Summary
                </h1>
                <p className="mt-0.5 text-xs text-[#374151]">
                  {patient.visitDate}
                </p>
              </div>
              <div className="text-right text-xs leading-5 text-black">
                <div className="font-semibold">
                  {patient.name} · {patient.ageSex}
                </div>
                <div className="tabular-nums text-[#374151]">
                  MRN: {patient.mrn}
                </div>
              </div>
            </header>

            {/* Vitals strip if populated */}
            {hasVitals && (
              <section className="mt-4 border-b border-[#D1D5DB] pb-3">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#374151]">
                  Vitals
                </h2>
                <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums text-black">
                  {vitals.pulse && (
                    <span>
                      <strong>Pulse:</strong> {vitals.pulse} /min
                    </span>
                  )}
                  {vitals.bp && (
                    <span>
                      <strong>BP:</strong> {vitals.bp} mmHg
                    </span>
                  )}
                  {vitals.temp && (
                    <span>
                      <strong>Temp:</strong> {vitals.temp} °F
                    </span>
                  )}
                  {vitals.rr && (
                    <span>
                      <strong>RR:</strong> {vitals.rr} /min
                    </span>
                  )}
                  {vitals.wt && (
                    <span>
                      <strong>Wt:</strong> {vitals.wt} kg
                    </span>
                  )}
                  {vitals.ht && (
                    <span>
                      <strong>Ht:</strong> {vitals.ht} cm
                    </span>
                  )}
                </div>
              </section>
            )}

            {/* Clinical Sections */}
            <div className="mt-5 space-y-5">
              {SECTIONS.map((sec) => {
                const items = encounter[sec.key] || [];
                if (items.length === 0) return null;
                return (
                  <section key={sec.key}>
                    <h2 className="border-b border-[#E5E7EB] pb-1 text-xs font-bold uppercase tracking-wider text-black">
                      {sec.label}
                    </h2>
                    <ol className="mt-2 space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-black list-decimal">
                      {items.map((it) => {
                        const tpl =
                          catalog[it.rootConceptId || it.conceptId || ""];
                        return (
                          <li key={it.id} className="pl-1">
                            {buildPlainSentence(it, tpl)}
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                );
              })}

              {SECTIONS.every((s) => (encounter[s.key] || []).length === 0) &&
                !hasVitals && (
                  <p className="py-12 text-center text-sm text-[#6B7280]">
                    No clinical findings recorded in this consultation yet.
                  </p>
                )}
            </div>

            {/* Signature Footer */}
            <footer className="mt-12 flex items-end justify-between border-t border-[#D1D5DB] pt-4 text-[11px] text-[#4B5563]">
              <span>Generated with Clinioo</span>
              <div className="w-44 border-t border-black pt-1 text-center text-black">
                Attending Physician Signature
              </div>
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
}
