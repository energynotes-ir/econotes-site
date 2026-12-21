import type { ChangeTransform } from "./analytics";

export type ResearchCaseId = "usd-tedpix" | "liquidity-cpi";
export type AppView = "overview" | "series" | "analysis" | "catalog" | "method" | "markets";
export type MarketSubview = "currency" | "indices" | "gold" | "bonds" | "risk";
export type AnalysisDisplayMode = "synchronized" | "native";
export type ScenarioMode = "one-period" | "persistent";
export type AnalysisContext = {
  months?: 1 | 3 | 12 | null;
  windowSize?: 12 | 30 | 60 | 120;
  displayMode?: AnalysisDisplayMode;
  leftId?: string;
  rightId?: string;
  leftTransform?: ChangeTransform;
  rightTransform?: ChangeTransform;
  regimeDriverId?: string;
  scenarioMode?: ScenarioMode;
  scenarioPeriods?: number;
  shock?: number;
};
export type AppRoute = {
  view: AppView;
  seriesId?: string;
  macroId?: string;
  caseId?: ResearchCaseId;
  range?: 1 | 3 | 12 | null;
  from?: string;
  to?: string;
  marketSubview?: MarketSubview;
  analysisTool?: "relationships" | "scenario";
  analysisContext?: AnalysisContext;
};

const knownCases = new Set<ResearchCaseId>(["usd-tedpix", "liquidity-cpi"]);
const marketSubviews = new Set<MarketSubview>(["currency", "indices", "gold", "bonds", "risk"]);

function parseRange(value: string | null): 1 | 3 | 12 | null {
  if (value === "1") return 1;
  if (value === "3") return 3;
  if (value === "12") return 12;
  return null;
}

function parseDateParam(value: string | null): string | undefined {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function parseAnalysisContext(params: URLSearchParams): AnalysisContext | undefined {
  const context: AnalysisContext = {};
  const months = params.has("months") ? parseRange(params.get("months")) : undefined;
  const windowSize = Number(params.get("window"));
  const scenarioPeriods = Number(params.get("periods"));
  const shock = Number(params.get("shock"));
  const leftTransform = params.get("leftTransform");
  const rightTransform = params.get("rightTransform");
  if (params.has("months")) context.months = months;
  if ([12, 30, 60, 120].includes(windowSize)) context.windowSize = windowSize as AnalysisContext["windowSize"];
  if (params.get("display") === "native" || params.get("display") === "synchronized") context.displayMode = params.get("display") as AnalysisContext["displayMode"];
  if (params.get("left")) context.leftId = params.get("left") ?? undefined;
  if (params.get("right")) context.rightId = params.get("right") ?? undefined;
  if (leftTransform === "log-growth" || leftTransform === "difference") context.leftTransform = leftTransform;
  if (rightTransform === "log-growth" || rightTransform === "difference") context.rightTransform = rightTransform;
  if (params.get("regime")) context.regimeDriverId = params.get("regime") ?? undefined;
  if (params.get("mode") === "one-period" || params.get("mode") === "persistent") context.scenarioMode = params.get("mode") as AnalysisContext["scenarioMode"];
  if (Number.isInteger(scenarioPeriods) && scenarioPeriods >= 1 && scenarioPeriods <= 36) context.scenarioPeriods = scenarioPeriods;
  if (params.has("shock") && params.get("shock") !== "" && Number.isFinite(shock) && shock >= -100 && shock <= 100) context.shock = shock;
  return Object.keys(context).length ? context : undefined;
}

function appendAnalysisContext(params: URLSearchParams, context?: AnalysisContext) {
  if (!context) return;
  if (context.months !== undefined) params.set("months", context.months === null ? "all" : String(context.months));
  if (context.windowSize !== undefined) params.set("window", String(context.windowSize));
  if (context.displayMode) params.set("display", context.displayMode);
  if (context.leftId) params.set("left", context.leftId);
  if (context.rightId) params.set("right", context.rightId);
  if (context.leftTransform) params.set("leftTransform", context.leftTransform);
  if (context.rightTransform) params.set("rightTransform", context.rightTransform);
  if (context.regimeDriverId) params.set("regime", context.regimeDriverId);
  if (context.scenarioMode) params.set("mode", context.scenarioMode);
  if (context.scenarioPeriods !== undefined) params.set("periods", String(context.scenarioPeriods));
  if (context.shock !== undefined) params.set("shock", String(context.shock));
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
  const from = parseDateParam(params.get("from"));
  const to = parseDateParam(params.get("to"));
  if (parts[0] === "series" && parts[1]) return { view: "series", seriesId: parts[1], range: params.has("range") ? range : 12, from, to };
  if (parts[0] === "analysis" && parts[1] === "case" && knownCases.has(parts[2] as ResearchCaseId)) {
    return { view: "analysis", caseId: parts[2] as ResearchCaseId, range: params.has("range") ? range : parts[2] === "liquidity-cpi" ? null : 12 };
  }
  if (parts[0] === "analysis" && parts[1] === "tools" && parts[2] === "risk") {
    return { view: "markets", marketSubview: "risk" };
  }
  if (parts[0] === "analysis" && parts[1] === "tools" && ["relationships", "scenario"].includes(parts[2])) {
    const analysisTool = parts[2] as AppRoute["analysisTool"];
    const analysisContext = parseAnalysisContext(params);
    return analysisContext ? { view: "analysis", analysisTool, analysisContext } : { view: "analysis", analysisTool };
  }
  if (parts[0] === "analysis") return { view: "analysis" };
  if (parts[0] === "markets") {
    const subview = parts[1] as MarketSubview;
    return { view: "markets", marketSubview: marketSubviews.has(subview) ? subview : "indices" };
  }
  if (parts[0] === "catalog") return { view: "catalog", macroId: params.get("macro") ?? undefined };
  if (["overview", "method"].includes(parts[0])) return { view: parts[0] as AppView };
  return { view: "overview" };
}

export function appHash(route: AppRoute): string {
  const params = new URLSearchParams();
  if (route.view === "series" && route.seriesId) {
    params.set("range", route.range === null ? "all" : String(route.range ?? 12));
    if (route.from) params.set("from", route.from);
    if (route.to) params.set("to", route.to);
    return `#/series/${encodeURIComponent(route.seriesId)}?${params.toString()}`;
  }
  if (route.view === "analysis" && route.caseId) {
    params.set("range", route.range === null ? "all" : String(route.range ?? (route.caseId === "liquidity-cpi" ? "all" : 12)));
    return `#/analysis/case/${route.caseId}?${params.toString()}`;
  }
  if (route.view === "analysis" && route.analysisTool) {
    appendAnalysisContext(params, route.analysisContext);
    const query = params.toString();
    return `#/analysis/tools/${route.analysisTool}${query ? `?${query}` : ""}`;
  }
  if (route.view === "markets") return `#/markets/${route.marketSubview ?? "indices"}`;
  if (route.view === "catalog" && route.macroId) return `#/catalog?macro=${encodeURIComponent(route.macroId)}`;
  return `#/${route.view}`;
}
