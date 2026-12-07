"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { searchTerminology } from "../lib/api";
import { CliniOwl } from "./CliniOwl";

const DynamicGpuFiberCanvas = dynamic(
  () => import("./GpuFiberCanvas").then((m) => m.GpuFiberCanvas),
  { ssr: false }
);

interface OverviewWorldProps {
  theme: "light" | "dark";
  onNavigate: (world: "overview" | "workbench" | "graph" | "developers") => void;
  onBackendStatusChange: (status: "online" | "offline") => void;
}

type SampleKey = "lbp" | "mech" | "loose" | "nasal";

const OV_SAMPLES: Record<
  SampleKey,
  {
    chipLabel: string;
    query: string;
    sentence: React.ReactNode;
    nodes: string[];
  }
> = {
  lbp: {
    chipLabel: "Low back pain",
    query: "low back pain",
    sentence: (
      <>
        1. Low back pain radiating to{" "}
        <span className="clinioo-slot-link">left lower limb</span> ·{" "}
        <span className="clinioo-slot-link">radiating / radicular</span> for{" "}
        <span className="clinioo-slot-link tabular-nums">3 weeks</span>
      </>
    ),
    nodes: [
      "Root · 279039007",
      "Laterality · 272741003",
      "[Dx] 2415007",
      "[Inv] 241648005",
    ],
  },
  mech: {
    chipLabel: "Mechanical LBP",
    query: "low back pain",
    sentence: (
      <>
        1. Low back pain ·{" "}
        <span className="clinioo-slot-link">localized lumbar</span> ·{" "}
        <span className="clinioo-slot-link">mechanical</span> →{" "}
        <strong>Mechanical low back pain</strong>
      </>
    ),
    nodes: [
      "Root · 279039007",
      "✓ Strict Promotion · 279040009",
      "ICD-10 · M54.59",
    ],
  },
  loose: {
    chipLabel: "loose motion",
    query: "loose motion",
    sentence: (
      <>
        1. Diarrhea <span style={{ opacity: 0.7 }}>(via &ldquo;loose motion&rdquo;)</span>{" "}
        for <span className="clinioo-slot-link tabular-nums">2 days</span>
      </>
    ),
    nodes: ["Root · 62315008", "South Asian English", "FHIR · Condition"],
  },
  nasal: {
    chipLabel: "Nasal obstruction + pin",
    query: "nasal obstruction",
    sentence: (
      <>
        1. Nasal obstruction · <span className="clinioo-slot-link">nose</span> ·{" "}
        <span className="clinioo-slot-link">foreign body</span> →{" "}
        <strong>Foreign body in nose</strong>
      </>
    ),
    nodes: [
      "Root · 232209000",
      "Site · 45206002",
      "✓ Strict Promotion · 74699008",
    ],
  },
};

export function OverviewWorld({
  theme,
  onNavigate,
  onBackendStatusChange,
}: OverviewWorldProps) {
  const [activeSample, setActiveSample] = useState<SampleKey>("lbp");
  const [liveServerMs, setLiveServerMs] = useState<number | null>(null);

  // Fire live GET /api/search when user switches hero preview chip
  useEffect(() => {
    const ctrl = new AbortController();
    const sample = OV_SAMPLES[activeSample];
    searchTerminology(
      { q: sample.query, uiContext: "CHIEF_COMPLAINT", mode: "GUIDED" },
      ctrl.signal
    )
      .then((res) => {
        setLiveServerMs(res.data.serverMs);
        onBackendStatusChange("online");
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setLiveServerMs(null);
        onBackendStatusChange("offline");
      });
    return () => ctrl.abort();
  }, [activeSample, onBackendStatusChange]);

  const current = OV_SAMPLES[activeSample];

  return (
    <div className="relative">
      {/* 300-Strand GPU GLSL Optical Fiber Backdrop + Fluted Prism Curtain */}
      <DynamicGpuFiberCanvas theme={theme} />

      <div className="ov-main">
        {/* Act 1: Hero */}
        <section className="ov-act ov-hero">
          <div className="ov-hero-block">
            <h1 className="ov-h1">The Doctor-Native SNOMED CT Server.</h1>
            <p className="ov-p">
              Built for engineers to ship EHRs clinicians actually love — guided
              SNOMED attribute slots, South Asian clinical English,
              voice-to-slot staging, and 3-layer per-doctor ranking in under 10
              ms.
            </p>

            <div className="ov-cta-row">
              <button
                type="button"
                className="ov-pill-pri clinioo-pressable"
                onClick={() => onNavigate("workbench")}
              >
                <span>Launch Live Workbench</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14M13 5l7 7-7 7" />
                </svg>
              </button>
              <button
                type="button"
                className="ov-pill-sec clinioo-pressable"
                onClick={() => onNavigate("graph")}
              >
                Explore SNOMED Graph
              </button>
            </div>

            {/* Interactive Mini Live Preview right in Hero */}
            <div
              className="ov-glass"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                marginTop: "6px",
              }}
            >
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {(Object.keys(OV_SAMPLES) as SampleKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveSample(key)}
                    className={`ov-chip clinioo-pressable ${
                      activeSample === key ? "active" : ""
                    }`}
                  >
                    {OV_SAMPLES[key].chipLabel}
                  </button>
                ))}
              </div>

              <div
                style={{
                  fontSize: "0.9375rem",
                  fontWeight: 500,
                  color: "var(--ov-ink-1)",
                }}
              >
                {current.sentence}
              </div>

              <div
                className="font-mono"
                style={{
                  display: "flex",
                  gap: "7px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {current.nodes.map((node) => (
                  <span key={node} className="ov-node-pill">
                    {node}
                  </span>
                ))}
                {liveServerMs !== null && (
                  <span
                    className="tabular-nums"
                    style={{
                      marginLeft: "auto",
                      fontSize: "11px",
                      color: "var(--ov-ink-3)",
                    }}
                  >
                    live {liveServerMs.toFixed(1)} ms
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Act 2: Why Clinioo vs Raw Snowstorm (Fluted Prism Split) */}
        <section className="ov-act ov-split">
          <div>
            <h2 className="ov-h2">
              Raw Snowstorm Is for Coders. Clinioo Is for OPD.
            </h2>
            <p className="ov-p">
              Raw SNOMED CT servers dump 193,232 static strings into a flat
              dropdown. Clinioo adds the clinical intelligence layer so
              55-year-old OPD clinicians finish notes in 3 minutes while
              verified SNOMED CT + HL7 FHIR R4 is captured silently.
            </p>
          </div>
          <div className="ov-glass">
            <div className="cmp-row">
              <div style={{ color: "var(--ov-ink-3)" }}>
                <strong>Raw Snowstorm</strong>
                <br />
                Flat FSN strings, zero clinical context
              </div>
              <div style={{ color: "var(--ov-ink-1)", fontWeight: 600 }}>
                <strong>Clinioo Server</strong>
                <br />
                5-section eRx context + guided SNOMED slots
              </div>
            </div>
            <div className="cmp-row">
              <div style={{ color: "var(--ov-ink-3)" }}>
                Misses <code>loose motion</code>, <code>LBP</code>,{" "}
                <code>HTN + DM</code>
              </div>
              <div style={{ color: "var(--ov-ink-1)", fontWeight: 600 }}>
                South Asian clinical English + 1-click compound macro split
              </div>
            </div>
            <div className="cmp-row">
              <div style={{ color: "var(--ov-ink-3)" }}>
                Static BM25 buries common OPD complaints
              </div>
              <div style={{ color: "var(--ov-ink-1)", fontWeight: 600 }}>
                3-layer personalization: Global → Specialty → Doctor
              </div>
            </div>
          </div>
        </section>

        {/* Act 3: 4 Core Engines Visual Strip (Diagonal Laser Beam) */}
        <section className="ov-act">
          <h2 className="ov-h2">
            Four Clinical Engines. One Embeddable Server.
          </h2>
          <p className="ov-p">
            Every keystroke, chip click, and spoken phrase flows through
            deterministic SNOMED validation — zero diagnostic auto-promotion in
            Chief Complaints.
          </p>
          <div className="engine-grid">
            <div className="ov-glass">
              <div
                style={{
                  fontWeight: 700,
                  marginBottom: "6px",
                  color: "var(--ov-ink-1)",
                }}
              >
                1 · Guided SNOMED Elaboration
              </div>
              <div style={{ fontSize: "0.8125rem", color: "var(--ov-ink-2)" }}>
                Uninterrupted left search + optional single-open right accordion
                (<strong>Elaborate</strong> / <strong>Specify</strong> /{" "}
                <strong>Notes</strong>) + 0px-shift inline micro-popovers.
              </div>
            </div>
            <div className="ov-glass">
              <div
                style={{
                  fontWeight: 700,
                  marginBottom: "6px",
                  color: "var(--ov-ink-1)",
                }}
              >
                2 · Voice-to-Slot Assistant
              </div>
              <div style={{ fontSize: "0.8125rem", color: "var(--ov-ink-2)" }}>
                Speech-to-text proposes verified SNOMED concepts &amp; slots in
                a Review &amp; Confirm staging bar — clinician confirms in 1
                click.
              </div>
            </div>
            <div className="ov-glass">
              <div
                style={{
                  fontWeight: 700,
                  marginBottom: "6px",
                  color: "var(--ov-ink-1)",
                }}
              >
                3 · Cross-Section Next-Hop Graph
              </div>
              <div style={{ fontSize: "0.8125rem", color: "var(--ov-ink-2)" }}>
                Committed C/C entries pre-warm <strong>Investigation</strong>{" "}
                (MRI of lumbar spine) and <strong>Diagnosis</strong>{" "}
                (Lumbosacral radiculopathy) as 1-click chips.
              </div>
            </div>
            <div className="ov-glass">
              <div
                style={{
                  fontWeight: 700,
                  marginBottom: "6px",
                  color: "var(--ov-ink-1)",
                }}
              >
                4 · Free Stateless vs. Enterprise HIPAA
              </div>
              <div style={{ fontSize: "0.8125rem", color: "var(--ov-ink-2)" }}>
                Stateless showcase stores zero PHI. Enterprise deploys a
                dedicated HIPAA-ready OPD server with tenant-isolated 3-layer
                learning.
              </div>
            </div>
          </div>
        </section>

        {/* Act 4: Finale Twist + Clini Brand Story */}
        <section
          className="ov-act"
          style={{ alignItems: "center", textAlign: "center", gap: "20px" }}
        >
          <CliniOwl size={72} />
          <h2 className="ov-h2" style={{ maxWidth: "20ch" }}>
            Calm for Doctors. Transparent for Engineers.
          </h2>
          <p className="ov-p" style={{ maxWidth: "54ch" }}>
            Clini stays quietly in empty states and docs — never in the active
            OPD header, clinical rows, or A4 printout. Open the live Workbench
            or inspect the full SNOMED Universe now.
          </p>
          <div className="ov-cta-row" style={{ justifyContent: "center" }}>
            <button
              type="button"
              className="ov-pill-pri clinioo-pressable"
              onClick={() => onNavigate("workbench")}
            >
              Open Clinician Workbench →
            </button>
            <button
              type="button"
              className="ov-pill-sec clinioo-pressable"
              onClick={() => onNavigate("developers")}
            >
              Read API &amp; SDK
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
