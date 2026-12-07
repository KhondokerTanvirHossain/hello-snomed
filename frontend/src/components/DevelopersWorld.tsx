"use client";

import React, { useState } from "react";
import type { SearchMode, UiContext } from "../types/search";
import {
  API_BASE,
  commitEncounterItem,
  fetchGuidedCatalog,
  searchTerminology,
} from "../lib/api";

interface DevelopersWorldProps {
  backendStatus: "online" | "offline" | "checking";
  onBackendStatusChange: (status: "online" | "offline") => void;
}

type EndpointKey = "search" | "catalog" | "commit";

export function DevelopersWorld({
  backendStatus,
  onBackendStatusChange,
}: DevelopersWorldProps) {
  const [endpoint, setEndpoint] = useState<EndpointKey>("search");
  const [q, setQ] = useState("low back pain");
  const [uiContext, setUiContext] = useState<UiContext>("CHIEF_COMPLAINT");
  const [mode, setMode] = useState<SearchMode>("GUIDED");

  const [loading, setLoading] = useState(false);
  const [responseJson, setResponseJson] = useState<string>(
    '// Click "Run Live Request" to hit the Spring Boot PoC backend.'
  );
  const [latency, setLatency] = useState<{
    e2eMs: number;
    serverMs?: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedSdk, setCopiedSdk] = useState(false);

  const runLiveRequest = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (endpoint === "search") {
        const res = await searchTerminology({ q, uiContext, mode });
        setLatency({ e2eMs: res.e2eMs, serverMs: res.data.serverMs });
        setResponseJson(JSON.stringify(res.data, null, 2));
      } else if (endpoint === "catalog") {
        const res = await fetchGuidedCatalog();
        setLatency({ e2eMs: res.e2eMs });
        setResponseJson(JSON.stringify(res.data, null, 2));
      } else {
        const res = await commitEncounterItem({
          conceptId: "279040009",
          rootConceptId: "279039007",
          preferredTerm: "Mechanical low back pain",
          selectedRank: 1,
          uiContext: "CHIEF_COMPLAINT",
          site: "localized lumbar",
          cause: "mechanical",
          duration: "2 weeks",
        });
        setLatency({ e2eMs: res.e2eMs });
        setResponseJson(JSON.stringify(res.data, null, 2));
      }
      onBackendStatusChange("online");
    } catch (err) {
      onBackendStatusChange("offline");
      setErrorMsg(
        `Could not reach ${API_BASE}. Start the Spring Boot backend (./gradlew bootRun) and retry.`
      );
      setResponseJson(
        JSON.stringify({ error: (err as Error).message, baseUrl: API_BASE }, null, 2)
      );
    } finally {
      setLoading(false);
    }
  };

  const curlSnippet =
    endpoint === "search"
      ? `curl "${API_BASE}/api/search?q=${encodeURIComponent(q)}&uiContext=${uiContext}&mode=${mode}"`
      : endpoint === "catalog"
      ? `curl "${API_BASE}/api/guided/catalog"`
      : `curl -X POST "${API_BASE}/api/commit" \\\n  -H "Content-Type: application/json" \\\n  -d '{"conceptId":"279040009","rootConceptId":"279039007","preferredTerm":"Mechanical low back pain","selectedRank":1,"uiContext":"CHIEF_COMPLAINT","site":"localized lumbar","cause":"mechanical"}'`;

  const sdkSnippet = `import { CliniooWorkbench } from "@clinioo/react";

export function ConsultationPage() {
  return (
    <CliniooWorkbench
      apiBase="${API_BASE}"
      mode="GUIDED"
      zeroPhiStateless
      onFhirBundleReady={(bundle) => {
        // Deterministic HL7 FHIR R4 Bundle with SNOMED CT + ICD-10-CM
        console.log(bundle.entry);
      }}
    />
  );
}`;

  const copySdk = async () => {
    try {
      await navigator.clipboard.writeText(sdkSnippet);
      setCopiedSdk(true);
      setTimeout(() => setCopiedSdk(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl font-bold tracking-tight sm:text-3xl"
            style={{ color: "var(--text-primary)" }}
          >
            Clinioo Developers &amp; Live API
          </h1>
          <p
            className="mt-1.5 text-sm"
            style={{ color: "var(--text-secondary)" }}
          >
            Test the live Spring Boot terminology endpoints directly from your browser.
          </p>
        </div>

        <span
          className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"
          style={{
            background:
              backendStatus === "offline"
                ? "var(--status-warning-bg)"
                : "var(--accent-soft)",
            borderColor:
              backendStatus === "offline"
                ? "var(--status-warning-border)"
                : "var(--accent-primary)",
            color:
              backendStatus === "offline"
                ? "var(--status-warning)"
                : "var(--accent-primary)",
          }}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{
              background:
                backendStatus === "offline"
                  ? "var(--status-warning)"
                  : "var(--accent-primary)",
            }}
          />
          {backendStatus === "offline"
            ? `Backend offline (${API_BASE})`
            : `Live backend (${API_BASE})`}
        </span>
      </div>

      {/* Interactive Live Try-It Panel */}
      <section
        className="mt-6 overflow-hidden rounded-[16px] border"
        style={{
          background: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{
            borderColor: "var(--border-subtle)",
            background: "var(--bg-subtle)",
          }}
        >
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["search", "GET /api/search"],
                ["catalog", "GET /api/guided/catalog"],
                ["commit", "POST /api/commit"],
              ] as [EndpointKey, string][]
            ).map(([id, label]) => {
              const active = endpoint === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEndpoint(id)}
                  className="clinioo-pressable rounded-[8px] border px-3 py-1.5 font-mono text-xs font-semibold"
                  style={{
                    background: active ? "var(--bg-surface)" : "transparent",
                    borderColor: active
                      ? "var(--accent-primary)"
                      : "transparent",
                    color: active
                      ? "var(--accent-primary)"
                      : "var(--text-secondary)",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={runLiveRequest}
            disabled={loading}
            className="clinioo-pressable clinioo-focus rounded-[8px] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            style={{ background: "var(--accent-primary)" }}
          >
            {loading ? "Running…" : "Run Live Request"}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Request Params */}
          <div
            className="space-y-4 border-b p-5 lg:col-span-5 lg:border-r lg:border-b-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {endpoint === "search" && (
              <div className="space-y-3 text-xs">
                <label className="block">
                  <span
                    className="mb-1 block font-semibold"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Query (`q`)
                  </span>
                  <input
                    type="text"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    className="w-full rounded-[8px] border px-3 py-2 text-sm outline-none"
                    style={{
                      background: "var(--bg-subtle)",
                      borderColor: "var(--border-strong)",
                      color: "var(--text-primary)",
                    }}
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span
                      className="mb-1 block font-semibold"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      uiContext
                    </span>
                    <select
                      value={uiContext}
                      onChange={(e) => setUiContext(e.target.value as UiContext)}
                      className="w-full rounded-[8px] border px-2.5 py-2 text-xs outline-none"
                      style={{
                        background: "var(--bg-subtle)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value="CHIEF_COMPLAINT">CHIEF_COMPLAINT</option>
                      <option value="MEDICAL_HISTORY">MEDICAL_HISTORY</option>
                      <option value="ON_EXAMINATION">ON_EXAMINATION</option>
                      <option value="INVESTIGATION">INVESTIGATION</option>
                      <option value="DIAGNOSIS">DIAGNOSIS</option>
                    </select>
                  </label>

                  <label className="block">
                    <span
                      className="mb-1 block font-semibold"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      mode
                    </span>
                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value as SearchMode)}
                      className="w-full rounded-[8px] border px-2.5 py-2 text-xs outline-none"
                      style={{
                        background: "var(--bg-subtle)",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <option value="GUIDED">GUIDED</option>
                      <option value="PLAIN">PLAIN</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

            <div>
              <div
                className="mb-1.5 text-xs font-semibold"
                style={{ color: "var(--text-secondary)" }}
              >
                cURL Command
              </div>
              <pre
                className="overflow-x-auto rounded-[10px] border p-3 font-mono text-[11px] leading-relaxed"
                style={{
                  background: "var(--bg-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                {curlSnippet}
              </pre>
            </div>

            {errorMsg && (
              <div
                className="rounded-[10px] border px-3 py-2 text-xs"
                style={{
                  background: "var(--status-warning-bg)",
                  borderColor: "var(--status-warning-border)",
                  color: "var(--status-warning)",
                }}
              >
                {errorMsg}
              </div>
            )}
          </div>

          {/* Live JSON Output */}
          <div className="p-5 lg:col-span-7">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span
                className="font-semibold"
                style={{ color: "var(--text-secondary)" }}
              >
                Live JSON Response
              </span>
              {latency && (
                <span
                  className="font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--accent-primary)" }}
                >
                  {latency.serverMs !== undefined
                    ? `server ${latency.serverMs.toFixed(1)} ms · `
                    : ""}
                  e2e {latency.e2eMs} ms
                </span>
              )}
            </div>
            <pre
              className="max-h-[340px] overflow-auto rounded-[10px] border p-3.5 font-mono text-[11px] leading-relaxed"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {responseJson}
            </pre>
          </div>
        </div>
      </section>

      {/* React SDK Embed + Stateless vs. HIPAA Enterprise */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          className="rounded-[16px] border p-5 lg:col-span-6"
          style={{
            background: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between">
            <h2
              className="text-base font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Embeddable React SDK
            </h2>
            <button
              type="button"
              onClick={copySdk}
              className="clinioo-pressable rounded-[8px] border px-2.5 py-1 text-xs font-medium"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              {copiedSdk ? "Copied" : "Copy Snippet"}
            </button>
          </div>
          <pre
            className="mt-3 overflow-x-auto rounded-[10px] border p-3.5 font-mono text-[11px] leading-relaxed"
            style={{
              background: "var(--bg-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {sdkSnippet}
          </pre>
        </section>

        <section
          className="rounded-[16px] border p-5 lg:col-span-6"
          style={{
            background: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <h2
            className="text-base font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            Stateless Zero-PHI vs. HIPAA Enterprise
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div
              className="rounded-[12px] border p-4"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="text-xs font-bold"
                style={{ color: "var(--accent-primary)" }}
              >
                Free Stateless · Zero PHI
              </div>
              <ul
                className="mt-2.5 space-y-1.5 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                <li>• Zero patient identifiers stored</li>
                <li>• Full SNOMED CT GPS + FHIR R4</li>
                <li>• Sub-10ms search &amp; guided slots</li>
                <li>• Ideal for prototypes &amp; OSS EHRs</li>
              </ul>
            </div>

            <div
              className="rounded-[12px] border p-4"
              style={{
                background: "var(--bg-subtle)",
                borderColor: "var(--accent-primary)",
              }}
            >
              <div
                className="text-xs font-bold"
                style={{ color: "var(--text-primary)" }}
              >
                Enterprise · HIPAA-Ready
              </div>
              <ul
                className="mt-2.5 space-y-1.5 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                <li>• Dedicated VPC / on-prem Docker</li>
                <li>• Full International SNOMED + RxNorm</li>
                <li>• Signed BAA + clinician ranking telemetry</li>
                <li>• Custom regional synonym packs</li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
