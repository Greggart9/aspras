# ASPRAS component library

The library uses the Phase 01 variables and semantic Tailwind CSS v4 utilities from [globals.css](../apps/web/src/app/globals.css). Import components by name from their specific module using the `@/` alias. CSS variants use Class Variance Authority where a component has visual choices, and `cn()` merges classes so callers can customize the defaults. [Design system](design-system.md)

## Inventory

All paths below are relative to `apps/web/src/components`. Modules expose the named components shown here.

| Folder | Created in Phase 02 | Refined in Phase 02 | Reused |
| --- | --- | --- | --- |
| `ui` | `checkbox`, `radio-group`, `switch`, `separator`, `alert-dialog`, `sheet`, `dropdown-menu`, `popover`, `pagination`, `breadcrumb`, `spinner`, `progress`, `alert`, `sonner` | `button`, `textarea`, `card`, `badge`, `avatar`, `dialog`, `table` | `input`, `select`, `label`, `tooltip`, `tabs`, `skeleton` |
| `forms` | `form-field`, `text-field`, `textarea-field`, `select-field`, `password-field`, `search-field`, `form-error`, `form-actions` | — | — |
| `shared` | `logo`, `search-bar`, `filter-bar`, `empty-state`, `error-state`, `loading-state`, `confirmation-dialog`, `status-badge`, `user-avatar`, `file-upload` | `page-header` | `page-placeholder`, `system-status` |
| `data-table` | `data-table`, `data-table-column-header`, `data-table-types` | — | — |
| `charts` | `chart-container`, `chart-tooltip`, `chart-legend`, `chart-data-table`, `bar-chart`, `line-chart`, `donut-chart`, `stat-card`, plus the shared Cartesian implementation and chart types | — | — |
| `layout` | — | The dashboard shell uses the shared wordmark | Existing dashboard and navigation foundations |

Low-level UI primitives expose native or Radix props. Application-neutral compositions live in `shared`. Field wrappers live in `forms`. Tables and charts accept data and configuration from their features. Keep feature-specific components and decisions within the relevant `features/<feature>/components` folder.

## Primitives

| Component | API and usage |
| --- | --- |
| `Button` | Variants `default` (primary), `secondary`, `outline`, `ghost`, `destructive`, `link`. Sizes `sm`, `default`, `lg`, `icon`. Explicit `type="submit"` submits forms. `leadingIcon` and `trailingIcon` decorate the label, `className="w-full"` fills the container, and `asChild` composes a single link or polymorphic trigger. `isLoading` preserves the label footprint, shows a spinner, sets `aria-busy`, and prevents activation. |
| `Input`, `Textarea`, `Label` | Accept native properties, including `type`, `name`, `autoComplete`, `readOnly`, `disabled`, and `aria-invalid`. Textareas resize vertically. Give each control a visible associated label. |
| `Select`, `Checkbox`, `RadioGroup`, `Switch` | Radix supplies keyboard and selection behavior, controlled or default values, and disabled semantics. Use `Checkbox` with `checked="indeterminate"` where the choice is mixed. Label each radio and its group. Use switches for immediate binary settings. Use `SelectField` for an explicit empty options state. |
| `Card` | Compose `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`, and `CardAction`. Standard cards use a border. |
| `Badge` and `Avatar` | Badge tones include `default`, `secondary`, `outline`, `success`, `warning`, `destructive`, `info`, and `neutral`. `muted` aliases `neutral` for existing callers. Avatar sizes are `sm`, `default`, and `lg`. Use `AvatarImage` with `AvatarFallback` or the `UserAvatar` composition. |
| `Dialog`, `AlertDialog`, `Sheet` | Use named titles and descriptions inside the portaled content. Use `AlertDialog` for confirmations and `Sheet` with `side="left"`, `"right"`, `"top"`, or `"bottom"` for contextual panels. The primitives manage modal focus, Escape and focus restoration. |
| `DropdownMenu`, `Popover`, `Tooltip` | Menus support actions and checkable items. Give each trigger an accessible name. Label popover content and give icon-only triggers an accessible name independent of their tooltip. |
| `Tabs`, `Breadcrumb`, `Pagination` | Use Radix tabs with matching trigger and panel values. Compose breadcrumb links, separators, and the current page. Pagination exposes a one-based `page`, `totalPages`, and `onPageChange`; pass navigation logic from the caller. |
| `Alert`, `Skeleton`, `Spinner`, `Progress`, `Toaster` | Alerts accept a semantic variant and optional live-region role. Provide nearby status text for skeletons. A spinner takes `size` and an optional accessible `label`. Give native progress a label and omit `value` for indeterminate progress. Import `toast` from `ui/sonner`. The root layout mounts the toaster once. |

```tsx
import Link from "next/link";
import { Button } from "@/components/ui/button";

<Button type="submit" isLoading={formState.isSubmitting}>Save changes</Button>
<Button variant="outline" asChild><Link href="/staff">View directory</Link></Button>
```

Use text or an `aria-label` for icon-only controls. For async activation controlled outside a form, set loading when the action starts and handle concurrent requests in the caller where needed. Use an actual button for actions that can be disabled or need to submit.

## Forms and shared compositions

`FormField` uses a generated ID unless the caller supplies one. Its render function receives the ID, merged `aria-describedby`, and `aria-invalid`. Pass the supplied attributes to the actual control. Use native `required` or Radix required state along with the visual required marker. `TextField` and `TextareaField` accept React Hook Form's `register()` props. `SelectField` accepts typed options and works with a React Hook Form `Controller` through `value` and `onValueChange`; pass the focus ref in `triggerProps`. Supply a nonempty value for each option, since Radix reserves an empty string for the placeholder. The field disables the trigger and explains the empty state when no options are available.

```tsx
import { TextField } from "@/components/forms/text-field";
import { FormActions } from "@/components/forms/form-actions";

<TextField
  {...register("email")}
  label="Email"
  description="Use your university email address."
  type="email"
  autoComplete="email"
  required
  error={errors.email?.message}
/>
<FormActions submitLabel="Continue" onCancel={onCancel} isLoading={isSubmitting} />
```

`PasswordField` preserves a stable input and supports the caller's autocomplete value. `SearchField` is controlled through `value` and `onValueChange`. Its clear action returns focus to the search input. `SearchBar` adds a slot for adjacent actions and `FilterBar` arranges supplied controls with a clear action and active count. They gather input for the caller to use.

`PageHeader` takes `title`, optional description, breadcrumbs, and primary and secondary action slots. Choose an appropriate heading with `headingAs` when the header sits within a section. `Logo` provides the existing wordmark in three sizes. `StatusBadge` maps known statuses to visible labels and tones and accepts label and variant overrides. `UserAvatar` displays an optional local image, initials, or a default icon and supports a decorative mode next to a visible name.

`EmptyState` accepts copy, an optional icon, and action slots. `ErrorState` can show a retry button with retrying state and an alternative action. Pass user-facing copy to both. `LoadingState` announces a local section status and can display supplied skeletons. `FileUpload` accepts a controlled array of selected files, `accept`, `maxSizeBytes`, and callbacks, with optional multiple selection and file dropping. It returns locally validated `File` objects and supports removal. The browser's native picker is available from the keyboard.

`ConfirmationDialog` takes controlled `open` and `onOpenChange`, an explicit title and action labels, a standard or destructive variant, and `onConfirm` and `onCancel`. The asynchronous callback controls success. A rejection shows the supplied `failureMessage`, keeps the dialog open, and returns focus to the confirm button. Use the `trigger` slot for automatic focus restoration or `returnFocusRef` when opening it from elsewhere.

```tsx
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { Button } from "@/components/ui/button";

<ConfirmationDialog
  open={open}
  onOpenChange={setOpen}
  trigger={<Button variant="outline">Remove item</Button>}
  title="Remove this item?"
  description="Confirm to remove the selected item."
  confirmLabel="Remove item"
  variant="destructive"
  onConfirm={removeItem}
/>
```

## Data tables

`DataTable` accepts typed data and TanStack Table column definitions. It supplies table semantics, a named scroll region, keyboard sort buttons, pagination, and shared loading, error, and empty states. Header callbacks should render a label for sortable columns. To supply custom interactive headers, disable sorting for those columns. Add row actions in a display column with `enableSorting: false`.

```tsx
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/data-table/data-table";

type RecordRow = { id: string; name: string };
const columns: ColumnDef<RecordRow>[] = [{ accessorKey: "name", header: "Name" }];

<DataTable
  label="Records"
  data={records}
  columns={columns}
  getRowId={(row) => row.id}
  search={{ label: "Search records", columnIds: ["name"] }}
  pagination={{ pageSize: 10 }}
/>
```

Client-side sorting and search use TanStack row models. Provide `filters.state` and `filters.controls` to connect feature-supplied filters. Disable pagination with `pagination={false}` or use `mode: "manual"` with a zero-based `pageIndex`, `pageSize`, `pageCount`, and `onPageChange` for pre-paginated data. Configure `sorting.manual` and `filters.manual` for externally sorted and filtered rows. Supply controlled search values and the callback for external search. Table controls stay available while loading or showing an empty result. Set `tableClassName` to give wide columns room inside horizontal scrolling.

## Charts and metrics

`ChartContainer` sets responsive, measurable plot height and provides title, description, loading, empty, and retryable error states. Bar and line charts take a category key and label, typed numeric series, optional formatting callbacks, and centralized chart color names. Donut charts take labelled positive values and show the empty state when the total is zero. The chart details panel exposes the data as a semantic table. The legend includes text, and multi-series lines use different stroke styles. `StatCard` takes a descriptive label and value, optional icon, description, trend, and comparison period. Trend direction and semantic tone are supplied independently.

```tsx
import { BarChart } from "@/components/charts/bar-chart";

<BarChart
  title="Example records"
  data={[{ period: "Jan", count: 3 }, { period: "Feb", count: 5 }]}
  categoryKey="period"
  categoryLabel="Month"
  series={[{ dataKey: "count", label: "Records", color: "chart-1" }]}
/>
```

The chart components use the Phase 01 `--chart-*` variables for marks, grid, axes, and tooltips. Keep chart labels and data alternatives meaningful and use symbols, styles, or direct labels when series would otherwise depend on color alone. [Recharts keyboard layer](https://github.com/recharts/recharts/wiki/Recharts-and-accessibility)

## Extending and checking the library

Extend an existing component for a shared behavior or visual variant. Add a composition when multiple callers need the same structure. Put business decisions in the consuming feature. Keep markup usable with a visible focus outline, keyboard-operable native or Radix controls, named icon actions, and text for errors and states. Preserve native attributes and element semantics. Use client boundaries where handling state, callbacks, or browser APIs requires them. Use fluid widths, wrapping action groups, scrollable tables, and the shared layout tokens. [Radix Primitives](https://www.radix-ui.com/primitives) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

Phase 02 browser checks exercised keyboard operation and responsive rendering. Automated axe scans found zero violations at 375 and 1440 px. Axe could not calculate contrast for SVG axis text. The rendered axis label color measured 7.58:1 against the card surface. Screen reader announcements and chart navigation still need manual evaluation with assistive technology.

From the repository root, run:

```bash
pnpm dev:web
```

Open `http://localhost:3000/dev/design-system`. An isolated local port can be used by running `pnpm --filter @aspras/web exec next dev --hostname 127.0.0.1 --port 3317` and opening `http://127.0.0.1:3317/dev/design-system`. The showcase contains the Phase 01 design tokens and interactive examples using fictional data. Production builds exclude the showcase route.
