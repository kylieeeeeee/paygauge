## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## UI Design System (All Pages)

All calculator and tool pages must strictly follow the PayGauge Salary Calculator visual language:

- **Hero block**: Minimal single `<h1>` inside `.hero-block` (no eyebrow label or subtitle paragraph).
- **Layout grid**: Primary workspace uses a 2-column Bento grid (`356px minmax(0, 1fr)`, `14px` gap, collapsing to `minmax(0, 1fr)` at `<= 860px`) with `min-width: 0` on cards and stacks.
- **Cards**: `background: var(--surface)`, `1px solid var(--card-border)`, `border-radius: 8px`, `padding: 24px` (`.hero-card`: `26px 28px`, `.table-card`: `14px 24px`).
- **Segmented tabs**: Capsule pill bar (`background: var(--surface-2)`, `padding: 4px`, `border-radius: 999px`, no outer border) with `border-radius: 999px` buttons (`--pill-active-bg` / `--pill-active-text`).
- **Primary currency inputs**: `type="text" inputmode="decimal"` with live comma grouping via `src/lib/format-number-input.js`; `.big-input-wrap` uses `var(--surface-2)`, transparent border (`border-radius: 6px`, `padding: 11px 16px`), `$` `26px`, input `30px` tabular-nums.
- **Quick chips**: Equal-width CSS grid (`gap: 6px`), transparent background, `1px solid var(--card-border)`, `border-radius: 4px`, `12px` font.
- **Hero result & stats**: Main figure uses `clamp(42px, 6vw, 60px)` bold `var(--accent)` (or `var(--danger)` for negative real change); secondary KPIs use borderless `.mini-box` tiles (`background: var(--surface-2)`, `border-radius: 6px`, `padding: 13px 15px`).
- **Charts**: Pure inline SVG (no heavy chart libraries), matching existing typography (`Inter` `10–11px` axis labels) and subtle `160–260ms` ease-out micro-animations.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
