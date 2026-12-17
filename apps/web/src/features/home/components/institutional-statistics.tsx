import { PageContainer } from "@/components/layout/page-container";
import type { PublicStatistics } from "@/features/home/types";

export interface InstitutionalStatisticsProps {
  statistics: PublicStatistics;
}

const numberFormatter = new Intl.NumberFormat("en-US");

export function InstitutionalStatistics({ statistics }: InstitutionalStatisticsProps) {
  const items = [
    {
      label: "Public profiles",
      value: statistics.publicAcademicStaff,
      caption: "Discoverable academic staff"
    },
    {
      label: "Active faculties",
      value: statistics.activeFaculties,
      caption: "Colleges and faculties"
    },
    {
      label: "Departments",
      value: statistics.activeDepartments,
      caption: "Accredited academic units"
    },
    {
      label: "Verified works",
      value: statistics.verifiedPublications,
      caption: "Peer-verified scholarship"
    }
  ] as const;

  return (
    <section
      aria-label="Institutional academic overview"
      className="border-t border-border bg-surface py-10 md:py-12"
    >
      <PageContainer>
        <ul
          className="grid grid-cols-2 divide-y divide-border sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
          role="list"
        >
          {items.map(({ label, value, caption }, idx) => (
            <li
              key={label}
              className={`min-w-0 py-4 sm:py-3 ${
                idx > 0 ? "lg:pl-8" : ""
              } ${idx < items.length - 1 ? "lg:pr-8" : ""} ${
                idx % 2 === 0 ? "pr-4 sm:pr-6" : "pl-4 sm:pl-6 lg:pl-8"
              }`}
            >
              <p className="text-[0.6875rem] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                {label}
              </p>
              <p className="mt-2 font-serif text-[2.25rem] leading-none font-normal tabular-nums tracking-tight text-foreground sm:text-[2.75rem]">
                {numberFormatter.format(value)}
              </p>
              <p className="mt-1.5 text-caption text-muted-foreground">{caption}</p>
            </li>
          ))}
        </ul>
      </PageContainer>
    </section>
  );
}
