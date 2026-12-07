import type {
  CommitRequest,
  CommittedEncounterItem,
  GuidedCatalogResponse,
  HistoryCategory,
  OeSystem,
  SearchMode,
  SearchResponse,
  UiContext,
} from "../types/search";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080";

// Same-origin Next.js rewrite proxy (/api/* -> http://localhost:8080/api/*)
// avoids CORS failures when Next.js runs on alternate local ports (e.g. 3001).
const FETCH_BASE = process.env.NEXT_PUBLIC_API_BASE || "";

export interface SearchQueryParams {
  q?: string;
  uiContext?: UiContext;
  historyCategory?: HistoryCategory;
  oeSystem?: OeSystem;
  mode?: SearchMode;
  site?: string | null;
  cause?: string | null;
  laterality?: string | null;
  severity?: string | null;
  duration?: string | null;
  rootConceptId?: string | null;
  activeConcepts?: string[];
  ccConcepts?: string[];
}

export interface TimedApiResult<T> {
  data: T;
  e2eMs: number;
  url: string;
}

export async function searchTerminology(
  params: SearchQueryParams,
  signal?: AbortSignal
): Promise<TimedApiResult<SearchResponse>> {
  const qs = new URLSearchParams();
  if (params.q !== undefined) qs.set("q", params.q);
  if (params.uiContext) qs.set("uiContext", params.uiContext);
  if (params.historyCategory) qs.set("historyCategory", params.historyCategory);
  if (params.oeSystem) qs.set("oeSystem", params.oeSystem);
  if (params.mode) qs.set("mode", params.mode);
  if (params.site) qs.set("site", params.site);
  if (params.cause) qs.set("cause", params.cause);
  if (params.laterality) qs.set("laterality", params.laterality);
  if (params.severity) qs.set("severity", params.severity);
  if (params.duration) qs.set("duration", params.duration);
  if (params.rootConceptId) qs.set("rootConceptId", params.rootConceptId);
  if (params.activeConcepts && params.activeConcepts.length > 0) {
    qs.set("activeConcepts", params.activeConcepts.join(","));
  }
  if (params.ccConcepts && params.ccConcepts.length > 0) {
    qs.set("ccConcepts", params.ccConcepts.join(","));
  }

  const url = `${FETCH_BASE}/api/search?${qs.toString()}`;
  const t0 = performance.now();
  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on GET /api/search`);
  }
  const data = (await res.json()) as SearchResponse;
  const e2eMs = Number((performance.now() - t0).toFixed(1));
  return { data, e2eMs, url };
}

export async function fetchGuidedCatalog(
  signal?: AbortSignal
): Promise<TimedApiResult<GuidedCatalogResponse>> {
  const url = `${FETCH_BASE}/api/guided/catalog`;
  const t0 = performance.now();
  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on GET /api/guided/catalog`);
  }
  const data = (await res.json()) as GuidedCatalogResponse;
  const e2eMs = Number((performance.now() - t0).toFixed(1));
  return { data, e2eMs, url };
}

export async function commitEncounterItem(
  payload: CommitRequest,
  signal?: AbortSignal
): Promise<TimedApiResult<CommittedEncounterItem>> {
  const url = `${FETCH_BASE}/api/commit`;
  const t0 = performance.now();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on POST /api/commit`);
  }
  const data = (await res.json()) as CommittedEncounterItem;
  const e2eMs = Number((performance.now() - t0).toFixed(1));
  return { data, e2eMs, url };
}
