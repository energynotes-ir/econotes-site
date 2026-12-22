# Dashboard Page Rules

## Purpose and audience

Help a broad Persian-speaking audience understand and analyze Iran's economy and markets, with deeper tools available to professionals. The product offers an accessible macroeconomic view; publishing research is not its objective. Keep sources and limitations traceable and avoid individual-stock recommendations.

## Visual hierarchy

1. Put the selected analytical area and its time scope first.
2. Show source, observation date, unit and frequency near each series value.
3. Group comparable risk and relationship charts in aligned grids with shared date controls.
4. Keep summary cards compact so they support the charts instead of competing with them.

## Language and evidence

- Use Persian labels and plain, specific descriptions. Retain standard technical acronyms such as OLS, VaR and YTM where useful, and define them nearby.
- Distinguish observation date from retrieval time and distinguish reported values from derived estimates.
- Describe the current scenario calculation as historical, simultaneous and descriptive. Do not call it a forecast or imply causality.
- State sample size, frequency, coverage limits and known data caveats where they affect interpretation.
- On the data catalog, show a compact coverage summary before the rows: result count, distinct sources, monthly-series count and latest observation date. Label observation date separately from publication date whenever publication timestamps are unavailable.
- Annual macro series need a second evidence row near the chart: year coverage, observation count, modeled-versus-observed classification and any missing years. Synthetic plotting anchors must be described as period placement, never as publication dates.
- Use exact units and avoid unsupported claims about prediction accuracy or investment performance.

## Interaction and accessibility

- Use the shared image-derived paper palette. Use Rooyin for display text and branded controls, and locally hosted Vazirmatn for body copy, metadata and numeric values.
- Use sage for the primary series and active states, parchment and soft sage for comparisons, blush for annotations, and coral for events, cautions and negative changes. Never encode meaning with color alone.
- Keep chart tooltips legible and include both chart date and original observation date when they differ.
- Preserve keyboard focus, visible controls, reduced-motion support, and mobile layouts without page-level horizontal overflow.
- Motion should confirm state changes; avoid decorative animation in analytical views.

## Active visual override (2026-12-20)

Use the cream, gray and orange palette from the master file for dashboard surfaces and chart canvases. Use charcoal for text and orange for active states, cautions and negative changes. Chart lines use darker derived shades for visibility on light surfaces; distinguish events and anomalies with labels and marks as well as color. Plot backgrounds, tooltips, axes and legends use the same surface tokens as the shell.

## Applied card rework

Card rhythm is now implemented as one system: title-to-value spacing, value-to-delta spacing, card padding, minimum heights, line wrapping and alignment between cards in the same row use the shared paper-theme tokens. Overview cards keep evidence and actions separate from the main value, while market cards keep the time series readable without forcing every card to the same content height. The complete task list, owner split and acceptance criteria remain in [`docs/REWORK_BLUEPRINT.md`](../../../docs/REWORK_BLUEPRINT.md).

The palette source of truth is [`src/app/palette.css`](../../../src/app/palette.css). Shell and chart semantic aliases consume those tokens, and `npm run sync:brand` keeps the static logo and favicon aligned after a palette revision.
