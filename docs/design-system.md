# ASPRAS design system

ASPRAS uses light surfaces, slate text and academic blue for primary actions. Use borders on standard cards and reserve elevation for floating surfaces. Keep research screens compact and controls easy to identify, including at narrow widths and larger text sizes.

## Source of truth

[apps/web/src/app/globals.css](../apps/web/src/app/globals.css) defines the palette, semantic variables and Tailwind v4 mappings. Primitive tokens store palette values. Semantic tokens describe where a value is used. For example, `--brand-800` holds a color and `--primary` assigns it to an action. Changing `--primary` updates the default button and badge, selected portal navigation, links and focus indicators through their semantic aliases.

Use `components/ui` for application primitives, `components/layout` for the shared shells and navigation, and `components/shared` for feature-independent compositions. Both portals use the same dashboard shell and sidebar tokens. The current theme is light. A future theme can override semantic values while keeping the component utilities. [Component library and usage examples](component-library.md)

## Palettes

| Step | Brand | Neutral |
| --- | --- | --- |
| 0 | — | `#FFFFFF` |
| 50 | `#EFF6FF` | `#F8FAFC` |
| 100 | `#DBEAFE` | `#F1F5F9` |
| 200 | `#BFDBFE` | `#E2E8F0` |
| 300 | `#93C5FD` | `#CBD5E1` |
| 400 | `#60A5FA` | `#94A3B8` |
| 500 | `#3B82F6` | `#64748B` |
| 600 | `#2563EB` | `#475569` |
| 700 | `#1D4ED8` | `#334155` |
| 800 | `#1E40AF` | `#1E293B` |
| 900 | `#1E3A8A` | `#0F172A` |
| 950 | `#172554` | `#020617` |

The steps are exposed as `--brand-<step>` and `--neutral-<step>`. Use semantic colors in application components. Use the primitives when defining a new semantic role or inspecting the palette.

### Semantic colors

| Role | Variables | Use |
| --- | --- | --- |
| Primary | `primary`, `primary-hover`, `primary-active`, `primary-foreground` | Primary action on brand-800, brand-900 on hover and brand-950 when pressed, with white text |
| Secondary | `secondary`, `secondary-hover`, `secondary-foreground` | Low-emphasis blue action using brand-50 and brand-100 with primary-colored text |
| Accent | `accent`, `accent-foreground` | Selected surfaces use brand-100 with brand-900 text |
| Canvas | `background`, `foreground` | White page canvas and neutral-900 main text |
| Surfaces | `surface`, `surface-hover`, `surface-raised` | Neutral-50 base surface, neutral-100 hover and white raised surface |
| Card and popover | `card`, `card-foreground`, `popover`, `popover-foreground` | Shared pairs for grouped content and overlays |
| Muted | `muted`, `muted-foreground` | Neutral-50 surface and neutral-600 secondary text or placeholder |
| Boundaries | `border`, `border-strong`, `input` | Neutral-200 dividers and neutral-500 required control borders |
| Focus | `ring`, `focus-ring-color` | Primary-colored keyboard outline |
| Links | `link`, `link-hover` | Primary and primary-hover, with underlines for content links |
| Disabled | `disabled`, `disabled-foreground` | Neutral-100 surface and neutral-600 text |

### Feedback

| Status | Base | Foreground on tint | Background | Border |
| --- | --- | --- | --- | --- |
| Success | `success` | `success-foreground` | `success-background` | `success-border` |
| Warning | `warning` | `warning-foreground` | `warning-background` | `warning-border` |
| Error | `destructive` | `destructive-foreground` | `destructive-background` | `destructive-border` |
| Information | `info` | `info-foreground` | `info-background` | `info-border` |

Use the base token for status text or icons on white. Use the foreground, background and border together for tinted badges and notices. Solid destructive actions pair `destructive` or `destructive-hover` with `destructive-solid-foreground`. Include explicit text such as “Verified” or “Pending review” and associate field errors with their fields.

## Typography

Inter Variable is bundled locally through `next/font/local`. The root layout exposes `--font-inter` and `font-sans` consumes it. Next.js supplies a metric-adjusted fallback and the stack also includes system UI and generic sans-serif. The font and its SIL Open Font License live under `apps/web/src/app/fonts`. [Inter 4.1 release](https://github.com/rsms/inter/releases/tag/v4.1) · [Next.js font support](https://nextjs.org/docs/app/api-reference/components/font)

| Utility | Size / line height | Weight |
| --- | --- | --- |
| `text-display-lg` | 48 / 56 px | Bold |
| `text-display-md` | 40 / 48 px | Bold |
| `text-heading-1` | 32 / 40 px | Semibold |
| `text-heading-2` | 28 / 36 px | Semibold |
| `text-heading-3` | 24 / 32 px | Semibold |
| `text-heading-4` | 20 / 28 px | Semibold |
| `text-heading-5` | 18 / 26 px | Semibold |
| `text-heading-6` | 16 / 24 px | Semibold |
| `text-body-lg` | 16 / 26 px | Regular |
| `text-body-md` | 14 / 22 px | Regular |
| `text-body-sm` | 13 / 20 px | Regular |
| `text-caption` | 12 / 18 px | Regular |

Sizes and line heights use rem. Select the HTML heading level for the document outline and the utility for visual size. Use `font-normal` (400), `font-medium` (500), `font-semibold` (600) or `font-bold` (700) to override a style's default weight. Use display styles sparingly in dense screens.

## Spacing

Each Tailwind spacing step is `0.25rem`. Use `0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24` for 0, 4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 56, 64, 80 and 96 px at the default root size.

| Token | Default | Example |
| --- | --- | --- |
| `page-padding` | 16 px mobile, 32 px at `md` and above | `px-page-padding` |
| `section-spacing` | 32 px | `space-y-section-spacing` |
| `card-padding` | 20 px | `p-card-padding` |
| `form-gap` | 16 px | `gap-form-gap` |
| `field-gap` | 8 px | `gap-field-gap` |
| `dashboard-gap` | 24 px | `gap-dashboard-gap` |
| `container-padding` | Uses `page-padding` | `px-container-padding` |

## Radius and elevation

| Utility | Default | Typical use |
| --- | --- | --- |
| `rounded-none` | 0 | Flush regions |
| `rounded-xs` | 4 px | Small swatches |
| `rounded-sm` | 6 px | Compact inset elements |
| `rounded-md` | 8 px | Buttons, fields and navigation items |
| `rounded-lg` | 12 px | Cards, dialogs and popovers |
| `rounded-xl` | 16 px | Larger containers |
| `rounded-full` | 9999 px | Avatars and pill badges |

The shadcn/ui-compatible `--radius` sets `rounded-lg`. The smaller and larger corners derive from it. `shadow-none` is flat, `shadow-xs` and `shadow-sm` provide subtle elevation, `shadow-md` fits dropdowns and tooltips, and `shadow-lg` and `shadow-xl` fit larger floating surfaces. Standard cards use a border.

## Layout

| Variable | Default | Tailwind usage |
| --- | --- | --- |
| `--sidebar-width` | 256 px | `w-sidebar-width` |
| `--sidebar-collapsed-width` | 72 px | `w-sidebar-collapsed-width` |
| `--dashboard-header-height` | 64 px | `min-h-dashboard-header-height` |
| `--public-navbar-height` | 72 px | `min-h-public-navbar-height` |
| `--content-max-width` | 1280 px | `max-w-content` |
| `--reading-max-width` | 768 px | `max-w-reading` |
| `--auth-form-max-width` | 420 px | `max-w-auth` |
| `--dashboard-page-padding` | 24 px | `p-dashboard-padding` at `md` and above |
| `--mobile-page-padding` | 16 px | `p-page-padding` or `p-dashboard-padding` below `md` |
| `--desktop-page-padding` | 32 px | `p-page-padding` at `md` and above |
| `--minimum-control-height` | 40 px | `min-h-minimum-control-height` |
| `--comfortable-control-height` | 44 px | `min-h-comfortable-control-height` |

Use Tailwind's default breakpoints and mobile-first variants. Apply desktop sidebars at the shell's desktop breakpoint. Use fluid widths with maximum widths and minimum heights where content may wrap. The collapsed width is available for future layout work.

### Navigation

| Role | Variables |
| --- | --- |
| Default sidebar | `sidebar`, `sidebar-foreground`, `sidebar-muted`, `sidebar-border` |
| Pointer and current page | `sidebar-hover`, `sidebar-active`, `sidebar-active-foreground` |
| Prominent action | `sidebar-primary`, `sidebar-primary-foreground` |
| Pressed or accented state | `sidebar-accent`, `sidebar-accent-foreground` |
| Keyboard focus | `sidebar-ring` |

The sidebar marks the current page with `aria-current="page"`, a filled background and an underline. Public navigation uses the shared brand, surface and text colors.

## Chart colors

| Series | Color | Series | Color |
| --- | --- | --- | --- |
| `chart-1` | `#2563EB` | `chart-5` | `#BE185D` |
| `chart-2` | `#0F766E` | `chart-6` | `#0891B2` |
| `chart-3` | `#7C3AED` | `chart-7` | `#4D7C0F` |
| `chart-4` | `#B45309` | `chart-8` | `#64748B` |

Pass CSS variables directly to Recharts through props such as `stroke="var(--chart-1)"` or `fill="var(--chart-2)"`. Use `chart-axis` for axis lines, `chart-label` for text, `chart-grid` for decorative gridlines and `chart-tooltip-background` with `chart-tooltip-foreground` for tooltips. Pair series colors with direct labels, legends, markers, dash patterns or another discernible distinction. Use separate label text colors and recheck contrast when adding a new background or overlapping series.

## Interaction and motion

| State | Treatment |
| --- | --- |
| Default | Use the component's semantic foreground, background and control boundary |
| Hover | Use `hover-background` or the corresponding variant hover token |
| Active | Use `active-background` or `primary-active` while the control is pressed |
| Focus-visible | Keep the shared outline. It uses `focus-ring-color`, `focus-ring-width` (2 px) and `focus-ring-offset` (2 px) |
| Disabled | Use native `disabled` where supported and the disabled foreground and background |
| Loading | Use loading foreground and background with a text status. Use `aria-busy` during updates and announce consequential state changes |
| Selected | Use `selected-background` and the matching ARIA state, plus an underline, check mark or label |
| Invalid | Use the destructive border, `aria-invalid` and an associated error message |
| Read-only | Use native `readonly` on supported fields and `readonly-background`. Keep the content focusable and selectable |

| Utility | Duration |
| --- | --- |
| `duration-instant` | 0 ms |
| `duration-fast` | 100 ms |
| `duration-normal` | 150 ms |
| `duration-medium` | 200 ms |
| `duration-slow` | 300 ms |

Use `ease-standard` for interaction feedback, `ease-enter` for entering overlays and `ease-exit` for exiting overlays. Limit transitions to the properties that change. For reduced motion, the global stylesheet shortens transitions and animations and limits animation repetition. Apply continuous loading animations with `motion-safe` and provide text so the status is still clear.

## Accessibility checks

WCAG 2.2 AA requires at least 4.5:1 for normal text, 3:1 for qualifying large text and 3:1 for essential control boundaries and graphical marks against adjacent colors. The following ratios use the relative luminance of the resolved sRGB tokens. Ratios are rounded to two decimals. [Text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum) · [Non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast) · [Visible focus](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html)

| Measured pair | Ratio |
| --- | --- |
| Main text on canvas, card and popover | 17.85:1 |
| Muted text on muted surface | 7.24:1 |
| Primary button default / hover / pressed | 8.72 / 10.36 / 14.69:1 |
| Secondary button default / hover | 8.01 / 7.15:1 |
| Accent text on accent | 8.49:1 |
| Link default / hover on white | 8.72 / 10.36:1 |
| Public selected link on accent / current sidebar link on primary | 7.15 / 8.72:1 |
| Input border on white / read-only surface | 4.76 / 4.55:1 |
| Focus ring on white / sidebar / selected tint | 8.72 / 8.34 / 7.15:1 |
| Success / warning / error / info text on its tint | 8.70 / 8.75 / 9.16 / 9.52:1 |
| Success / warning / error / info border on its tint | 4.79 / 6.84 / 5.91 / 6.16:1 |
| White text on solid destructive | 6.47:1 |
| Loading / disabled text on their surfaces | 6.92 / 6.92:1 |
| Chart label on white | 7.58:1 |
| Chart series on white | 3.68–6.04:1 |

The chart grid is decorative at 1.23:1 on white. Use the axis token for essential reference lines. `chart-6` is suitable for graphical marks on white and falls below the normal-text threshold. Use `chart-label` for series labels. Check adjacent colors and state combinations in the component where they appear. Keep focus visible and unobscured, support text scaling, use semantic labels, and pair color-coded status with text or an appropriate icon.

## Usage and maintenance

```tsx
<div className="mx-auto max-w-content px-page-padding py-section-spacing">
  <section className="rounded-lg border border-border bg-card p-card-padding text-card-foreground">
    <h2 className="text-heading-2">Publications</h2>
    <p className="text-body-md text-muted-foreground">View recent research.</p>
    <p className="border border-success-border bg-success-background text-success-foreground">
      Verified
    </p>
    <Button>View publications</Button>
  </section>
</div>
```

For a new visual role, first check for an existing semantic token. Add any needed primitive centrally, reference it from a semantic variable and expose that role through `@theme inline`. When adding named typography or spacing utilities, add their suffixes to the matching merge group in `apps/web/src/lib/utils.ts` so component class overrides compose correctly. Update the showcase, verify generated utilities and remeasure the affected color pairs. For a brand refresh, change the palette or role assignment in `globals.css`, then verify the consuming controls, navigation, focus outlines and showcase together. [Tailwind theme mappings](https://tailwindcss.com/docs/theme)

## Development showcase

From the repository root:

```bash
pnpm dev:web
```

Open `http://localhost:3000/dev/design-system`. To run on a different local port:

```bash
pnpm --filter @aspras/web exec next dev --hostname 127.0.0.1 --port 3317
```

Open `http://127.0.0.1:3317/dev/design-system`. The showcase runs without the other ASPRAS services. Next.js registers its `page.dev.tsx` only in development, so the production URL returns HTTP 404. [Next.js page extensions](https://nextjs.org/docs/15/app/api-reference/config/next-config-js/pageExtensions)
