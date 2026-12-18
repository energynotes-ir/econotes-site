export type ResearchCaseId = "usd-tedpix" | "liquidity-cpi";
export type AppView = "overview" | "series" | "analysis" | "catalog" | "method" | "markets";
export type MarketSubview = "currency" | "indices" | "gold" | "bonds" | "risk";
export type AppRoute = {
  view: AppView;
  seriesId?: string;
  caseId?: ResearchCaseId;
  range?: 3 | 12 | null;
  marketSubview?: MarketSubview;
  analysisTool?: "relationships" | "scenario";
};

const knownCases = new Set<ResearchCaseId>(["usd-tedpix", "liquidity-cpi"]);
const marketSubviews = new Set<MarketSubview>(["currency", "indices", "gold", "bonds", "risk"]);

function parseRange(value: string | null): 3 | 12 | null {
  if (value === "3") return 3;
  if (value === "12") return 12;
  return null;
}

export function parseAppHash(hash: string): AppRoute {
  const raw = hash.replace(/^#/, "");
  if (!raw) return { view: "overview" };
  const queryIndex = raw.indexOf("?");
  const path = (queryIndex < 0 ? raw : raw.slice(0, queryIndex)).replace(/^\/+|\/+$/g, "");
  const params = new URLSearchParams(queryIndex < 0 ? "" : raw.slice(queryIndex + 1));
  const parts = path.split("/").map((part) => {
    try { return decodeURIComponent(part); } catch { return ""; }
  });
  const range = parseRange(params.get("range"));
  if (parts[0] === "series" && parts[1]) return { view: "series", seriesId: parts[1], range: params.has("range") ? range : 12 };
  if (parts[0] === "analysis" && parts[1] === "case" && knownCases.has(parts[2] as ResearchCaseId)) {
    return { view: "analysis", caseId: parts[2] as ResearchCaseId, range: params.has("range") ? range : parts[2] === "liquidity-cpi" ? null : 12 };
  }
  if (parts[0] === "analysis" && parts[1] === "tools" && parts[2] === "risk") {
    return { view: "markets", marketSubview: "risk" };
  }
  if (parts[0] === "analysis" && parts[1] === "tools" && ["relationships", "scenario"].includes(parts[2])) {
    return { view: "analysis", analysisTool: parts[2] as AppRoute["analysisTool"] };
  }
  if (parts[0] === "analysis") return { view: "analysis" };
  if (parts[0] === "markets") {
    const subview = parts[1] as MarketSubview;
    return { view: "markets", marketSubview: marketSubviews.has(subview) ? subview : "indices" };
  }
  if (["overview", "catalog", "method"].includes(parts[0])) return { view: parts[0] as AppView };
  return { view: "overview" };
}

export function appHash(route: AppRoute): string {
  const params = new URLSearchParams();
  if (route.view === "series" && route.seriesId) {
    params.set("range", route.range === null ? "all" : String(route.range ?? 12));
    return `#/series/${encodeURIComponent(route.seriesId)}?${params.toString()}`;
  }
  if (route.view === "analysis" && route.caseId) {
    params.set("range", route.range === null ? "all" : String(route.range ?? (route.caseId === "liquidity-cpi" ? "all" : 12)));
    return `#/analysis/case/${route.caseId}?${params.toString()}`;
  }
  if (route.view === "analysis" && route.analysisTool) return `#/analysis/tools/${route.analysisTool}`;
  if (route.view === "markets") return `#/markets/${route.marketSubview ?? "indices"}`;
  return `#/${route.view}`;
}
