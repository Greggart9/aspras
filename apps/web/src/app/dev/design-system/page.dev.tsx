import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ColorPreview } from "./color-preview";
import { ComponentPreview } from "./component-preview";
import { FormsPreview } from "./forms-preview";
import { SharedPreview } from "./shared-preview";
import { TablePreview } from "./table-preview";
import { ChartsPreview } from "./charts-preview";

export const metadata: Metadata = { title: "Design system | ASPRAS" };

const typography = [
  ["text-display-lg", "Research discovery"],
  ["text-display-md", "Academic expertise"],
  ["text-heading-1", "Research directory"],
  ["text-heading-2", "Staff profiles"],
  ["text-heading-3", "Research interests"],
  ["text-heading-4", "Selected publications"],
  ["text-heading-5", "Journal articles"],
  ["text-heading-6", "Publication details"],
  ["text-body-lg", "Explore expertise across academic departments."],
  ["text-body-md", "Profiles list research interests and publications."],
  ["text-body-sm", "Filter publications by year or research area."],
  ["text-caption", "Publication metadata"]
] as const;

const weights = ["font-normal", "font-medium", "font-semibold", "font-bold"] as const;
const spacing = [
  "w-0", "w-1", "w-2", "w-3", "w-4", "w-5", "w-6", "w-7",
  "w-8", "w-10", "w-12", "w-14", "w-16", "w-20", "w-24"
];
const radii = [
  "rounded-none", "rounded-xs", "rounded-sm", "rounded-md",
  "rounded-lg", "rounded-xl", "rounded-full"
];
const shadows = ["shadow-none", "shadow-xs", "shadow-sm", "shadow-md", "shadow-lg", "shadow-xl"];
const layoutWidths = [
  ["sidebar-width", "w-sidebar-width"],
  ["sidebar-collapsed-width", "w-sidebar-collapsed-width"],
  ["auth-form-max-width", "w-full max-w-auth"],
  ["reading-max-width", "w-full max-w-reading"],
  ["content-max-width", "w-full max-w-content"]
] as const;

export default function DesignSystemPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-border bg-surface-raised">
        <div className="mx-auto flex min-h-public-navbar-height max-w-content flex-wrap items-center justify-between gap-3 px-container-padding py-2">
          <Link href="/" className="font-semibold no-underline">ASPRAS</Link>
          <nav aria-label="Showcase sections" className="flex flex-wrap gap-x-4 gap-y-2 text-body-sm">
            <a href="#colors">Colors</a>
            <a href="#typography">Typography</a>
            <a href="#spacing">Spacing</a>
            <a href="#components">Components</a>
            <a href="#form-examples">Forms</a>
            <a href="#table-example">Table</a>
            <a href="#chart-examples">Charts</a>
            <a href="#layout">Layout</a>
            <Link href="/dev/layouts">Layout previews</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-content space-y-section-spacing px-page-padding py-section-spacing">
        <header className="space-y-2">
          <h1 className="text-heading-1">Design system</h1>
          <p className="text-body-lg text-muted-foreground">
            Inspect the shared tokens and try the starter components.
          </p>
        </header>

        <ColorPreview />

        <section id="typography" aria-labelledby="typography-heading" className="space-y-4">
          <h2 id="typography-heading" className="text-heading-2">Typography</h2>
          <dl className="divide-y divide-border rounded-lg border border-border bg-card px-card-padding">
            {typography.map(([style, sample]) => (
              <div key={style} className="grid gap-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline">
                <dt className="font-mono text-caption text-muted-foreground">{style}</dt>
                <dd className={`wrap-anywhere ${style}`}>{sample}</dd>
              </div>
            ))}
          </dl>
          <ul className="flex flex-wrap gap-3">
            {weights.map((weight) => (
              <li key={weight} className={`rounded-md border border-border bg-card px-3 py-2 ${weight}`}>
                {weight}
              </li>
            ))}
          </ul>
        </section>

        <section id="spacing" aria-labelledby="spacing-heading" className="space-y-4">
          <h2 id="spacing-heading" className="text-heading-2">Spacing</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <ul className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-card p-card-padding sm:grid-cols-3">
              {spacing.map((width) => (
                <li key={width} className="space-y-1">
                  <code className="text-caption text-muted-foreground">{width}</code>
                  <span aria-hidden="true" className={`block h-2 max-w-full bg-primary ${width}`} />
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-section-spacing rounded-lg border border-border bg-card p-card-padding">
              <div className="bg-secondary p-page-padding text-secondary-foreground">
                <code>p-page-padding</code>
                <div className="mt-2 rounded-lg border border-border bg-card p-card-padding text-card-foreground">
                  <code>p-card-padding</code>
                </div>
              </div>
              <div className="grid gap-dashboard-gap sm:grid-cols-2">
                <code className="wrap-anywhere bg-muted p-2">gap-section-spacing</code>
                <code className="wrap-anywhere bg-muted p-2">gap-dashboard-gap</code>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="radii-heading" className="space-y-4">
          <h2 id="radii-heading" className="text-heading-2">Border radius</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            {radii.map((radius) => (
              <li key={radius} className="space-y-2 rounded-lg border border-border bg-card p-3">
                <div aria-hidden="true" className={`h-12 border border-border-strong bg-secondary ${radius}`} />
                <code className="text-caption text-muted-foreground">{radius}</code>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="elevation-heading" className="space-y-4">
          <h2 id="elevation-heading" className="text-heading-2">Elevation</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {shadows.map((shadow) => (
              <li key={shadow} className={`rounded-lg border border-border bg-card p-card-padding ${shadow}`}>
                <code className="text-caption text-muted-foreground">{shadow}</code>
              </li>
            ))}
          </ul>
        </section>

        <ComponentPreview />
        <FormsPreview />
        <SharedPreview />
        <TablePreview />
        <ChartsPreview />

        <section id="layout" aria-labelledby="layout-heading" className="space-y-4">
          <h2 id="layout-heading" className="text-heading-2">Layout dimensions</h2>
          <div className="space-y-3 rounded-lg border border-border bg-card p-card-padding">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex min-h-dashboard-header-height items-center rounded-md bg-muted p-2">
                <code className="text-caption">--dashboard-header-height</code>
              </div>
              <div className="flex min-h-public-navbar-height items-center rounded-md bg-muted p-2">
                <code className="text-caption">--public-navbar-height</code>
              </div>
            </div>
            <ul className="space-y-3">
              {layoutWidths.map(([token, width]) => (
                <li key={token} className="space-y-1">
                  <code className="text-caption text-muted-foreground">--{token}</code>
                  <span aria-hidden="true" className={`block h-2 max-w-full rounded-full bg-primary ${width}`} />
                </li>
              ))}
            </ul>
            <div className="rounded-md bg-secondary p-page-padding text-secondary-foreground">
              <div className="rounded-xs border border-border bg-card p-dashboard-padding text-card-foreground">
                <code className="text-caption">p-page-padding · p-dashboard-padding</code>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
