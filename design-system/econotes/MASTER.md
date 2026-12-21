# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/econotes/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** EcoNotes
**Generated:** 2026-10-21 18:50:09
**Category:** Analytics Dashboard
**Design Dials:** Variance 7/10 (Balanced / Modern) | Motion 5/10 (Standard) | Density 8/10 (Dense / Dashboard)

**Rework authority:** The execution sequence and acceptance checklist live in [`docs/REWORK_BLUEPRINT.md`](../../docs/REWORK_BLUEPRINT.md). This file remains the source of truth for visual tokens and component rules; the editable runtime palette is [`src/app/palette.css`](../../src/app/palette.css).

---

## Global Rules

### Color Palette

The current reference image is the palette supplied on 21 December 2026. Its four sampled swatches are cream `#EFE8DD`, teal `#76ABAE`, charcoal `#303841`, and orange `#FF5722`. Supporting colors are derived for surfaces and readable text.

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Reference charcoal / text | `#303841` | `--text` |
| Reference orange / warning signal | `#FF5722` | `--danger` |
| Reference cream / canvas | `#EFE8DD` | `--bg` |
| Reference teal / primary series | `#76ABAE` | `--mint` |
| Sidebar / chrome | `#D2E1DF` | `--side` |
| Panel | `#F8F4EE` | `--panel` |
| Raised panel | `#FFFCF7` | `--panel-2` |
| Border | `#C1CDCA` | `--line` |
| Muted text | `#56636A` | `--muted` |
| Comparison series | `#4D777B` | `--cyan` |
| Secondary series | `#806A70` | `--violet` |
| Plot canvas | `#F8F4EE` | `--plot-bg` |

**Color Notes:** Use teal for data context and the reference orange more visibly for primary actions, active navigation, and selected controls. Use dark ink on orange and darker derived ink for small text. Preserve labels and line styles so meaning never depends on color alone.

### Typography

- **Display font:** Rooyin, self-hosted from its SIL Open Font License release for headings, navigation and branded controls. Its rounded Persian forms add personality without changing the paper palette.
- **Body font:** Vazirmatn, already self-hosted in the project for long-form Persian content, labels and dense explanatory text.
- **Numerals:** Vazirmatn with tabular numerals for aligned financial values; keep source symbols and ISO dates legible in chart tooltips.
- **Mood:** analytical, warm, precise, Persian-first, with a lively display layer.

### Spacing Variables

*Density: 7/10 — Standard*

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: var(--mint);
  color: var(--on-mint);
  padding: 12px 24px;
  border: 1px solid color-mix(in srgb, var(--mint) 65%, var(--line));
  border-radius: 8px;
  font-weight: 600;
  transition: background 200ms ease, border-color 200ms ease, transform 200ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  background: color-mix(in srgb, var(--mint) 82%, var(--text));
  transform: translateY(-1px);
}

/* Secondary Button */
.btn-secondary {
  background: transparent;
  color: var(--text);
  border: 1px solid var(--line);
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: background 200ms ease, border-color 200ms ease, color 200ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 24px;
  box-shadow: 0 1px 2px color-mix(in srgb, var(--palette-charcoal) 8%, transparent);
  transition: border-color 160ms ease, box-shadow 160ms ease;
  cursor: pointer;
}

.card:hover {
  border-color: color-mix(in srgb, var(--mint) 55%, var(--line));
  box-shadow: 0 6px 18px color-mix(in srgb, var(--mint) 12%, transparent);
}
```

### Inputs

```css
.input {
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-radius: 8px;
  font-size: 16px;
  color: var(--text);
  background: var(--panel-2);
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: var(--mint);
  outline: none;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--mint) 20%, transparent);
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: var(--panel-2);
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Minimalism & Swiss Style

**Keywords:** Clean, simple, spacious, functional, white space, high contrast, geometric, sans-serif, grid-based, essential

**Best For:** Enterprise apps, dashboards, documentation sites, SaaS platforms, professional tools

**Key Effects:** Subtle hover (200-250ms), smooth transitions, sharp shadows if any, clear type hierarchy, fast loading

### Page Pattern

**Pattern Name:** Macro Research Workspace

- **Information order:** source-aware headline and macro indicators, market risk measures, historical sensitivity and relationships, then the data catalog and methodology.
- **Primary action:** open macro analysis; keep secondary navigation for the catalog and historical scenario tools.
- **Trust signals:** show source, frequency, observation date, sample size and calculation caveats in context. Never label descriptive estimates as validated forecasts.
- **Navigation:** compact persistent sidebar with named analytical areas and a short list of quick-access series.

---

## Motion and feedback

- Keep feedback immediate and limited to color, border and small position changes on direct interaction.
- Do not add scroll-reveal animation or a motion library to analytical views without a specific product need.
- Preserve the final readable state when `prefers-reduced-motion: reduce` is enabled.
- Make translucent navigation opaque when `prefers-reduced-transparency: reduce` is enabled.

---

## Anti-Patterns (Do NOT Use)

- ❌ Ornate design
- ❌ No filtering

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile

## Active visual direction (2026-12-20)

The product follows the four-color palette sampled from the current reference image:

- `#303841` charcoal anchors the visual character.
- `#FF5722` orange carries negative movement and risk signals.
- `#EFE8DD` cream gives the workspace its paper canvas.
- `#76ABAE` teal is the primary brand and analytical signal.

The interface derives light surfaces and readable inks from those colors. The logo uses a rising market line with a teal signal dot.
