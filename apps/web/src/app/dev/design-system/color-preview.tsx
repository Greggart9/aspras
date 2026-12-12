"use client";

import { useEffect, useState } from "react";

const brandSteps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const colorGroups = [
  { title: "Brand palette", tokens: brandSteps.map((step) => `brand-${step}`) },
  { title: "Neutral palette", tokens: [0, ...brandSteps].map((step) => `neutral-${step}`) },
  {
    title: "Semantic colors",
    tokens: [
      "primary", "primary-hover", "primary-active", "primary-foreground", "secondary",
      "secondary-hover", "secondary-foreground", "accent", "accent-foreground",
      "foreground", "muted-foreground", "link", "link-hover", "ring", "disabled",
      "disabled-foreground", "hover-background", "active-background", "selected-background",
      "readonly-background", "loading-background", "loading-foreground"
    ]
  },
  {
    title: "Surfaces and boundaries",
    tokens: [
      "background", "surface", "surface-hover", "surface-raised", "card", "card-foreground",
      "popover", "popover-foreground", "muted", "border", "border-strong", "input"
    ]
  },
  {
    title: "Feedback colors",
    tokens: ["success", "warning", "destructive", "info"].flatMap((status) =>
      [status, `${status}-foreground`, `${status}-background`, `${status}-border`]
    )
  },
  {
    title: "Sidebar colors",
    tokens: [
      "sidebar", "sidebar-foreground", "sidebar-muted", "sidebar-border", "sidebar-hover",
      "sidebar-active", "sidebar-active-foreground", "sidebar-primary", "sidebar-primary-foreground",
      "sidebar-accent", "sidebar-accent-foreground", "sidebar-ring"
    ]
  },
  {
    title: "Chart colors",
    tokens: [
      "chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8",
      "chart-grid", "chart-axis", "chart-label", "chart-tooltip-background", "chart-tooltip-foreground"
    ]
  }
];

export function ColorPreview() {
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const root = getComputedStyle(document.documentElement);
    setValues(Object.fromEntries(
      colorGroups.flatMap(({ tokens }) =>
        tokens.map((token) => [token, root.getPropertyValue(`--${token}`).trim()])
      )
    ));
  }, []);

  return (
    <section id="colors" aria-labelledby="colors-heading" className="space-y-4">
      <h2 id="colors-heading" className="text-heading-2">Colors</h2>
      {colorGroups.map(({ title, tokens }) => (
        <div key={title} className="space-y-3">
          <h3 className="text-heading-6">{title}</h3>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {tokens.map((token) => (
              <div key={token} className="min-w-0 rounded-md border border-border bg-card p-2">
                <dt className="space-y-2">
                  <span
                    aria-hidden="true"
                    className="block h-8 rounded-xs border border-border"
                    style={{ backgroundColor: `var(--${token})` }}
                  />
                  <code className="block wrap-anywhere text-caption">{token}</code>
                </dt>
                <dd className="font-mono text-caption text-muted-foreground">{values[token]}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}
