# ASPRAS Phase 18 Accessibility and Responsive Report

## 1. Automated WCAG 2.2 AA Verification (`axe-core 4.14.1`)

Executed inside live Google Chrome (`159.0.8154.59`) via `tests/e2e/phase18-browser.mjs` against production `next start`, testing tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, and `wcag22aa`.

| View Scanned | URL Path | Violations (Before Fix) | Violations (After Fix) |
| :--- | :--- | :---: | :---: |
| Public Homepage | `/` | 0 | **0** |
| Public Academic Staff Directory | `/staff?q=...` | 0 | **0** |
| Public Academic Staff Profile | `/staff/[id]` | 0 | **0** |
| Public Research Publication Directory | `/publications` | 0 | **0** |
| Public Publication Detail | `/publications/[id]` | 0 | **0** |
| Sign-In Page | `/login` | 0 | **0** |
| Staff Dashboard | `/dashboard` | 1 (`label-content-name-mismatch`) | **0** |
| Staff Analytics | `/dashboard/analytics` | 1 (`label-content-name-mismatch`) | **0** |
| Administrator Dashboard | `/admin` | 1 (`label-content-name-mismatch`) | **0** |
| Administrator Analytics | `/admin/analytics` | 1 (`label-content-name-mismatch`) | **0** |
| **Total Across 10 Views** | — | **4** | **0** |

## 2. Responsive Layout Verification (`375px – 1440px`)

Verified `document.documentElement.scrollWidth <= window.innerWidth + 1` across viewports `375px`, `768px`, `1024px`, `1280px`, and `1440px` (`height: 900px`):

- `public_home`: **0px overflow** across all 5 viewports.
- `public_staff_directory`: **0px overflow** across all 5 viewports.
- `public_staff_profile`: **0px overflow** across all 5 viewports.
- `auth_login`: **0px overflow** across all 5 viewports.
- `staff_dashboard`: Initial run detected `484px` (`+109px` overflow) at `375px` inside collaborator recommendation card grid (`P18-DEF-02`). Resolved cleanly -> **0px overflow** across all 5 viewports.
- `admin_dashboard`: **0px overflow** across all 5 viewports.

## 3. Manual Assistive-Technology & Interactive Audit Scope

- Automated `axe-core` and Chrome DOM geometry checks are complete and passing (`0` violations, `0` horizontal overflows).
- Interactive manual screen-reader (VoiceOver/NVDA) and full keyboard-only exploratory sessions with human users are part of the pending human usability evaluation documented in [study-methodology.md](../evaluation/usability/study-methodology.md).
