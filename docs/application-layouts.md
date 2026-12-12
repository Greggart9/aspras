# ASPRAS application layouts and navigation

This document describes the Phase 03 layout architecture, route group composition, navigation configuration, responsive behavior, accessibility conventions, and extension patterns for `apps/web`.

All layout components consume the centralized design system tokens in [apps/web/src/app/globals.css](../apps/web/src/app/globals.css) and reuse the Phase 02 primitives and shared components documented in [component-library.md](component-library.md).

---

## 1. Application layout architecture

ASPRAS provides three shared application shells on top of the Next.js App Router root layout:

1. **Root layout** ([apps/web/src/app/layout.tsx](../apps/web/src/app/layout.tsx)): Loads the local `InterVariable` font (`--font-inter`), imports `globals.css`, declares default metadata from [site.ts](../apps/web/src/config/site.ts), sets `<html lang="en">`, and mounts `QueryProvider` and the single global Sonner `<Toaster />`.
2. **Public layout** (`PublicLayout`): Wraps the public research discovery site with skip navigation, `PublicNavbar`, `<main>`, and `PublicFooter`.
3. **Authentication layout** (`AuthLayout`): Wraps institutional sign-in and account recovery/activation pages in a responsive two-column layout with `AuthBrandPanel`.
4. **Shared dashboard layout** (`DashboardLayout`): A single reusable portal shell shared by both the academic staff portal (`/dashboard`) and the university administrator portal (`/admin`), parameterized by navigation configuration and `PortalContext`.

Individual feature pages never import the navbar, footer, sidebar, or dashboard header manually; they inherit the appropriate shell through Next.js nested layouts.

---

## 2. Route group structure

Route groups organize shared shells without introducing extra URL segments and preserve all 26 approved MVP routes (see [routes.md](routes.md)):

```text
apps/web/src/app/
├── layout.tsx                    # Root Server Component layout (fonts, globals.css, QueryProvider, Toaster)
├── globals.css                   # Single source of truth for design tokens
├── loading.tsx                   # Root route loading fallback
├── error.tsx                     # Client Component error boundary (ErrorState + retry + home link)
├── not-found.tsx                 # Global 404 experience (EmptyState + home link)
│
├── (public)/
│   ├── layout.tsx                # Renders PublicLayout
│   ├── loading.tsx               # Public content loading skeleton
│   ├── page.tsx                  # /
│   ├── staff/                    # /staff, /staff/[id]
│   └── publications/             # /publications, /publications/[id]
│
├── (auth)/
│   ├── layout.tsx                # Renders AuthLayout
│   ├── login/                    # /login
│   ├── forgot-password/          # /forgot-password
│   ├── reset-password/           # /reset-password
│   └── activate-account/         # /activate-account
│
├── (staff)/
│   └── dashboard/
│       ├── layout.tsx            # Renders DashboardLayout(staffNavigation, portals.staff)
│       ├── loading.tsx           # Dashboard content loading skeleton
│       ├── page.tsx              # /dashboard
│       ├── profile/              # /dashboard/profile
│       ├── publications/         # /dashboard/publications, /new, /[id]/edit
│       ├── collaborators/        # /dashboard/collaborators
│       ├── analytics/            # /dashboard/analytics
│       └── settings/             # /dashboard/settings
│
└── (admin)/
    └── admin/
        ├── layout.tsx            # Renders DashboardLayout(adminNavigation, portals.admin)
        ├── loading.tsx           # Dashboard content loading skeleton
        ├── page.tsx              # /admin
        ├── staff/                # /admin/staff, /new, /[id]
        ├── departments/          # /admin/departments
        ├── publications/         # /admin/publications, /[id]
        ├── analytics/            # /admin/analytics
        └── settings/             # /admin/settings
```

Route-level `loading.tsx` files inside `(public)`, `(staff)/dashboard`, and `(admin)/admin` keep the persistent shell visible while child page content loads via [route-loading.tsx](../apps/web/src/components/layout/route-loading.tsx).

---

## 3. Public layout

[public-layout.tsx](../apps/web/src/components/layout/public-layout.tsx) composes:

- `SkipNavigation` targeting `#main-content`
- `PublicNavbar` (`<header>`)
- `<main id="main-content" tabIndex={-1} className="min-w-0 flex-1 -outline-offset-2">`
- `PublicFooter` (`<footer>`)

The outer container uses `flex min-h-dvh flex-col` so short pages keep the footer anchored near the bottom of the viewport while long pages scroll naturally without fixed-height clipping. Public pages apply `PageContainer` inside the page so full-width hero bands and constrained reading widths (`max-w-reading` for `/staff/[id]` and `/publications/[id]`) are both supported.

---

## 4. Public navbar and footer

### Public navbar

[public-navbar.tsx](../apps/web/src/components/layout/public-navbar.tsx) uses `min-h-public-navbar-height` (`72px`), `bg-surface-raised`, and `border-b border-border`:

- **Left**: Shared `Logo` (`mark` + wordmark) linking to `/`.
- **Center (desktop `md+`)**: Shared `Navigation` component rendering `publicNavigation` (`Home`, `Academic Staff`, `Publications`).
- **Right (desktop `md+`)**: Primary `Button` linking to `/login` (`Sign in`).
- **Mobile (`< md`)**: `MobileNavigation` drawer button opening a right-side `Sheet` with the exact same `publicNavigation` items plus the `Sign in` action.

### Public footer

[public-footer.tsx](../apps/web/src/components/layout/public-footer.tsx) consumes `site`, `publicNavigation`, and `publicAccountNavigation`:

- **Brand column**: `Logo` and platform summary from `site.summary`.
- **Explore column**: `Home` (`/`), `Academic Staff` (`/staff`), `Publications` (`/publications`).
- **Account column**: `Sign in` (`/login`), `Activate account` (`/activate-account`), `Forgot password` (`/forgot-password`).
- **Bottom bar**: Copyright year and `ASPRAS` product name without invented institutional claims or unapproved legal/marketing routes.

---

## 5. Authentication layout

[auth-layout.tsx](../apps/web/src/components/layout/auth-layout.tsx) and [auth-brand-panel.tsx](../apps/web/src/components/layout/auth-brand-panel.tsx) wrap `/login`, `/forgot-password`, `/reset-password`, and `/activate-account`:

- **Desktop (`lg+`)**: Two-column `min-h-dvh` grid (`lg:grid-cols-2`). The left `<main>` centers form content inside `PageContainer` (`width="form"`, `max-w-auth` = `420px`) with the shared `Logo`. The right `<aside>` (`AuthBrandPanel`) renders brand-token styling (`bg-primary text-primary-foreground`), a local Lucide icon (`BookOpenText`), subtle decorative rings (`aria-hidden="true"`), and academic platform messaging—without external images or fabricated statistics.
- **Mobile & tablet (`< lg`)**: `AuthBrandPanel` is hidden and the form renders in a single centered column with `px-page-padding` and natural vertical scrolling.
- No global `overflow-hidden` is applied, ensuring content remains scrollable at shorter viewport heights, browser zoom, or when validation messages appear.

---

## 6. Shared dashboard shell

[dashboard-layout.tsx](../apps/web/src/components/layout/dashboard-layout.tsx) implements the single dashboard shell consumed by both `apps/web/src/app/(staff)/dashboard/layout.tsx` and `apps/web/src/app/(admin)/admin/layout.tsx`.

### Interface

```ts
interface DashboardLayoutProps {
  children: ReactNode;
  navigation: readonly DashboardNavItem[];
  portal: PortalContext;
  user?: DashboardUser;
  onSignOut?: () => void;
  currentBreadcrumb?: string;
  contentWidth?: PageContainerProps["width"];
  defaultCollapsed?: boolean;
  pathnameOverride?: string;
}
```

### Structure

- Outer grid: `min-h-dvh bg-surface lg:grid lg:grid-cols-[auto_minmax(0,1fr)]` (`minmax(0, 1fr)` plus `min-w-0` on inner containers prevents wide data tables from pushing the shell into horizontal page overflow).
- `SkipNavigation`
- `DashboardSidebar` (persistent sticky desktop sidebar on `lg+`)
- `DashboardHeader` (mobile navigation trigger on `< lg`, `DashboardBreadcrumbs`, `Public site` link on `sm+`, and optional `DashboardUserMenu`)
- `<main id="main-content" tabIndex={-1}>` wrapping a `PageContainer` (`padding="dashboard"`, `spacing="dashboard"`, `py-dashboard-padding`)

`DashboardUserMenu` ([dashboard-user-menu.tsx](../apps/web/src/components/layout/dashboard-user-menu.tsx)) accepts `user`, `portal`, and optional `onSignOut`. It renders `My profile` only when `portal.profile` is defined (staff portal), always renders `Account settings` using `portal.settings`, and only renders `Sign out` when a real `onSignOut` callback is provided. Neither production portal layout hardcodes a fake user or no-op sign-out control.

---

## 7. Staff navigation configuration

Defined in [staff-navigation.ts](../apps/web/src/config/staff-navigation.ts) and [roles.ts](../apps/web/src/config/roles.ts) (`portals.staff`):

| Label | Route | Icon key (Lucide) | Match | Section |
| --- | --- | --- | --- | --- |
| Overview | `/dashboard` | `overview` (`LayoutDashboard`) | `exact` | Primary |
| My profile | `/dashboard/profile` | `profile` (`UserRound`) | `nested` | Primary |
| Publications | `/dashboard/publications` | `publications` (`BookOpen`) | `nested` | Primary |
| Collaborators | `/dashboard/collaborators` | `people` (`UsersRound`) | `nested` | Primary |
| Analytics | `/dashboard/analytics` | `analytics` (`ChartNoAxesCombined`) | `nested` | Primary |
| Settings | `/dashboard/settings` | `settings` (`Settings`) | `nested` | `footer` |

Subroutes `/dashboard/publications/new` and `/dashboard/publications/[id]/edit` inherit the `Publications` active state and do not appear as independent sidebar items.

---

## 8. Administrator navigation configuration

Defined in [admin-navigation.ts](../apps/web/src/config/admin-navigation.ts) and [roles.ts](../apps/web/src/config/roles.ts) (`portals.admin`):

| Label | Route | Icon key (Lucide) | Match | Section |
| --- | --- | --- | --- | --- |
| Overview | `/admin` | `overview` (`LayoutDashboard`) | `exact` | Primary |
| Academic staff | `/admin/staff` | `people` (`UsersRound`) | `nested` | Primary |
| Departments | `/admin/departments` | `departments` (`Building2`) | `nested` | Primary |
| Publications | `/admin/publications` | `publications` (`BookOpen`) | `nested` | Primary |
| Analytics | `/admin/analytics` | `analytics` (`ChartNoAxesCombined`) | `nested` | Primary |
| Settings | `/admin/settings` | `settings` (`Settings`) | `nested` | `footer` |

Subroutes `/admin/staff/new`, `/admin/staff/[id]`, and `/admin/publications/[id]` inherit their parent navigation item's active state. Icon identifiers are serializable strings (`NavIcon`) resolved to Lucide components inside the client [navigation.tsx](../apps/web/src/components/layout/navigation.tsx) module so configuration objects can cross Server → Client boundaries safely.

---

## 9. Active route matching

[navigation.ts](../apps/web/src/config/navigation.ts) exports `findActiveNavigation(items, pathname)`, shared across desktop public nav, desktop dashboard sidebar, and mobile drawers:

- Normalizes trailing slashes (`/` preserved).
- Exact match (`path === item.href`) returns `{ item, current: "page" }`.
- Nested match (`item.match === "nested"`) checks `path.startsWith(item.href + "/")`, respecting segment boundaries so `/admin/staffing` never matches `/admin/staff`, and picks the most specific (longest) matching `href`, returning `{ item, current: "location" }`.
- Overview items (`/`, `/dashboard`, `/admin`) use `match: "exact"` so they are never highlighted on child routes.
- Active items receive distinct background/foreground tokens (`bg-sidebar-active text-sidebar-active-foreground` in sidebars, `bg-selected-background text-link` in public nav), `font-semibold`, underline (or inset ring when collapsed), and `aria-current="page"` or `aria-current="location"`.

Unit tests in [apps/web/tests/navigation.test.mjs](../apps/web/tests/navigation.test.mjs) verify public, staff, and admin matching and breadcrumb generation.

---

## 10. Desktop sidebar behavior

[dashboard-sidebar.tsx](../apps/web/src/components/layout/dashboard-sidebar.tsx) renders on `lg+` as a sticky full-height sidebar (`sticky top-0 h-dvh`):

- **Expanded state**: `w-sidebar-width` (`256px`), displays `Logo` (`mark` + wordmark), `portal.workspace` label, collapse toggle (`PanelLeftClose`), navigation icons + labels, and footer-grouped `Settings`.
- **Collapsed state**: `w-sidebar-collapsed-width` (`72px`), switches `Logo` to `compact` mode, switches toggle to `PanelLeftOpen`, centers `44px` icon links, keeps labels in DOM via `sr-only` for screen readers, and wraps each icon link in a Radix `Tooltip` (`side="right"`).
- **Motion**: Uses `motion-safe:transition-[width] motion-safe:duration-normal ease-standard` and respects `prefers-reduced-motion`.
- **State**: Managed via local React state (`defaultCollapsed` prop) to guarantee zero hydration mismatch and zero initial layout shift.

---

## 11. Mobile navigation behavior

[mobile-navigation.tsx](../apps/web/src/components/layout/mobile-navigation.tsx) is reused by both `PublicNavbar` (visible below `md`, `side="right"`) and `DashboardHeader` (visible below `lg`, `side="left"`):

- Built on the Phase 02 Radix `Sheet` primitive (modal focus trap, Escape-to-close, accessible `SheetTitle` and `SheetDescription`, scroll management).
- Renders the exact same `Navigation` component and navigation config as desktop, preserving active states and touch target heights (`min-h-comfortable-control-height` = `44px`).
- Closes automatically when a navigation link or action button is activated via unmodified primary click (including selecting the currently active route) and when the viewport resizes past the breakpoint where the trigger hides.
- Restores focus to the trigger button when visible, or to `#main-content` if the trigger is hidden after a viewport resize.

---

## 12. Breadcrumb generation

[dashboard-breadcrumbs.tsx](../apps/web/src/components/layout/dashboard-breadcrumbs.tsx) consumes the Phase 02 `Breadcrumb` primitives and `getDashboardBreadcrumbs(trail, navigation, pathname, currentLabel)` in [navigation.ts](../apps/web/src/config/navigation.ts):

- Root index (`/dashboard`, `/admin`) renders a single current-page item (`Dashboard` / `Admin`).
- Section pages render `Root / Section` (e.g., `Dashboard / My profile`, `Admin / Departments`).
- Detail/subroutes match `portal.detailRoutes` patterns (supporting `[id]` segments) to render descriptive leaf labels without exposing raw database IDs or UUIDs:
  - `/dashboard/publications/new` → `Dashboard / Publications / Add publication`
  - `/dashboard/publications/[id]/edit` → `Dashboard / Publications / Edit publication`
  - `/admin/staff/new` → `Admin / Academic staff / Add staff`
  - `/admin/staff/[id]` → `Admin / Academic staff / Staff details`
  - `/admin/publications/[id]` → `Admin / Publications / Publication review`
- Parent crumbs render as `Next.js` links; the current crumb renders as `<BreadcrumbPage>` (`aria-current="page"`, non-link).
- Feature pages in later phases can pass a resolved record title via `currentLabel` / `currentBreadcrumb` without introducing global breadcrumb state.
- `BreadcrumbList` wraps gracefully (`flex-wrap`) with `min-w-0 wrap-anywhere` items so narrow screens never overflow horizontally.

---

## 13. Page container usage

[page-container.tsx](../apps/web/src/components/layout/page-container.tsx) centralizes container widths, responsive padding, and vertical rhythm:

| Prop | Values | Token / CSS behavior |
| --- | --- | --- |
| `width` | `"default"` (default), `"full"`, `"form"`, `"reading"` | `max-w-content` (`1280px`), unconstrained, `max-w-auth` (`420px`), `max-w-reading` (`768px`) |
| `padding` | `"page"` (default), `"dashboard"`, `"none"` | `px-page-padding` (`16px` / `32px`), `px-dashboard-padding` (`16px` / `24px`), none |
| `spacing` | `"none"` (default), `"section"`, `"dashboard"` | none, `space-y-section-spacing` (`32px`), `space-y-dashboard-gap` (`24px`) |
| `as` | `"div"` (default), `"main"`, `"section"` | Semantic wrapper element |

`DashboardLayout` already wraps child pages in a `PageContainer` (`padding="dashboard"`, `spacing="dashboard"`). Inside dashboard pages, use `PageContainer` with `padding="none"` only when constraining a sub-region (for example, `width="reading"` or `width="form"`), rather than double-padding the page.

---

## 14. Responsive behavior

Layouts follow mobile-first Tailwind breakpoints and CSS custom properties defined in `globals.css`:

- **Mobile (`375px`–`767px`)**: Single-column auth layout (`AuthBrandPanel` hidden); public navbar uses mobile drawer trigger; dashboard uses mobile drawer trigger (`< lg`) with `16px` page/dashboard padding (`--mobile-page-padding`); footer stacks brand above two-column links.
- **Tablet (`768px`–`1023px`)**: Public navbar switches to 3-column desktop bar (`md:grid`); `page-padding` increases to `32px` and `dashboard-padding` to `24px`; dashboard continues using the left mobile drawer until `lg` to preserve horizontal space for content and tables.
- **Desktop (`1024px`–`1440px+`)**: Auth displays two-column split layout (`lg:grid-cols-2`); dashboard displays persistent collapsible desktop sidebar (`256px` expanded / `72px` collapsed) alongside `minmax(0, 1fr)` content area so wide data tables scroll within their own container.

---

## 15. Accessibility conventions

- **Landmarks**: Each route renders a single `<main id="main-content" tabIndex={-1}>`, plus semantic `<header>`, `<nav aria-label="...">`, `<aside aria-label="...">`, and `<footer>` landmarks.
- **Skip navigation**: [skip-navigation.tsx](../apps/web/src/components/layout/skip-navigation.tsx) provides a keyboard-focusable `Skip to main content` link at the top of `PublicLayout`, `AuthLayout`, and `DashboardLayout`.
- **Current page indication**: Active links combine semantic color, weight, underline/ring, and `aria-current="page"` or `aria-current="location"` (never color alone).
- **Icon-only controls**: Sidebar toggle, mobile menu triggers, close buttons, and collapsed nav links all expose accessible names (`aria-label` or `sr-only` text) independent of tooltips.
- **Focus & motion**: Focus rings inherit `--focus-ring-color` (and `--sidebar-ring` inside sidebars); transitions respect `prefers-reduced-motion`; interactive navigation uses native `<Link>` and `<Button>` elements only.

---

## 16. Server and Client Component boundaries

Root layout (`app/layout.tsx`), all four route group layouts, `PublicLayout`, `PublicNavbar`, `PublicFooter`, `AuthLayout`, `AuthBrandPanel`, `DashboardLayout`, `DashboardHeader`, and `PageContainer` remain **Server Components**.

Only interactive leaves use `"use client"`:

- `Navigation` (`usePathname`)
- `MobileNavigation` (drawer `open` state, resize listener, focus restoration)
- `DashboardSidebar` (sidebar `collapsed` state, `TooltipProvider`)
- `DashboardBreadcrumbs` (`usePathname`)
- `DashboardUserMenu` (Radix `DropdownMenu`)
- `app/error.tsx` (Next.js error boundary requirement)

---

## 17. Instructions for creating future pages

1. Place the route under the appropriate route group: `(public)`, `(auth)`, `(staff)/dashboard`, or `(admin)/admin`.
2. Do **not** import `PublicNavbar`, `PublicFooter`, `DashboardSidebar`, or `DashboardHeader` in the page file—the route group layout provides them.
3. Render the page title, description, and actions with `PageHeader` (using `<h1>`, the default `headingAs="h1"`).
4. For public pages, wrap content in `<PageContainer className="py-section-spacing">` (or `width="reading"` for profile/publication details).
5. For dashboard pages, render sections directly (the shell already provides `PageContainer` with `dashboard` padding and spacing), or wrap form/reading subsections with `<PageContainer width="form" padding="none">` / `<PageContainer width="reading" padding="none">`.
6. Register any new approved static path in [routes.ts](../apps/web/src/config/routes.ts).

---

## 18. Instructions for adding navigation items

1. Add the route constant to [routes.ts](../apps/web/src/config/routes.ts).
2. If a new icon is required, add a serializable icon key to `NavIcon` in [navigation.types.ts](../apps/web/src/config/navigation.types.ts) and map it to the Lucide component inside `icons` in [navigation.tsx](../apps/web/src/components/layout/navigation.tsx).
3. Add the item to [public-navigation.ts](../apps/web/src/config/public-navigation.ts), [staff-navigation.ts](../apps/web/src/config/staff-navigation.ts), or [admin-navigation.ts](../apps/web/src/config/admin-navigation.ts) with `match: "exact"` or `"nested"`. Both desktop and mobile navigation update automatically.
4. For nested detail subroutes that should not appear in the sidebar, add a breadcrumb entry to `detailRoutes` in [roles.ts](../apps/web/src/config/roles.ts) and add unit test coverage in [apps/web/tests/navigation.test.mjs](../apps/web/tests/navigation.test.mjs).

---

## 19. Authentication integration boundaries

> **Important (Phase 03 security boundary):** Authentication and role-based authorization are assigned to **Phase 05** and are **not** implemented in Phase 03.

- `/dashboard/*` and `/admin/*` are currently **unprotected** development scaffolds.
- Selecting `staffNavigation` or `adminNavigation` in a layout is purely presentational and does **not** enforce access control.
- Do **not** deploy the application publicly or populate it with real staff/institutional data until Express authentication, session validation, and role authorization middleware are implemented in Phase 05.
- When Phase 05 is implemented, pass authenticated user metadata (`DashboardUser`) and a real `onSignOut` handler into `DashboardLayout` from the authenticated portal layout/session boundary.

---

## 20. Development showcase instructions

Start the frontend from the repository root:

```bash
pnpm dev:web
```

Or on an isolated local port:

```bash
pnpm --filter @aspras/web exec next dev --hostname 127.0.0.1 --port 3317
```

Available development-only routes:

- `/dev/layouts` — Public layout overview with links to all layout previews
- `/dev/layouts?view=auth` — Authentication split-screen layout preview
- `/dev/layouts?view=staff` — Staff dashboard preview (expanded sidebar, nested publication breadcrumbs, full-width scrollable table, reading-width card, staff↔admin preview switcher)
- `/dev/layouts?view=admin` — Administrator dashboard preview (collapsed sidebar, custom record breadcrumb label, fictional preview account menu, staff↔admin preview switcher)
- `/dev/design-system` — Phase 01 tokens and Phase 02 component showcase (links to `/dev/layouts`)

All `/dev/*` routes use the `.dev.tsx` page extension (registered only in `PHASE_DEVELOPMENT_SERVER` in [next.config.ts](../apps/web/next.config.ts)) plus a runtime `NODE_ENV !== "development"` `notFound()` guard, so production builds exclude them and return HTTP `404`.
