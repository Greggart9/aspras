import assert from "node:assert/strict";
import test from "node:test";
import { buildPublicPublicationFilterHref } from "../src/config/navigation.ts";
import { formatBibliographicReference } from "../src/features/publications/reference-formatter.ts";

test("formatBibliographicReference preserves author order, Unicode names, DOI preference, and omits missing optional fields", () => {
  const full = formatBibliographicReference({
    authors: [
      { displayName: "Prof. José Núñez", position: 2 },
      { displayName: "Dr. David Adewale", position: 1 }
    ],
    publicationYear: 2025,
    title: "Dependable Distributed University Systems",
    venue: "Journal of Reliable Software",
    doiUrl: "https://doi.org/10.5555/aspras.2025.001",
    publicationUrl: "https://publisher.example.org/paper"
  });

  assert.equal(
    full,
    "Dr. David Adewale, Prof. José Núñez. (2025). Dependable Distributed University Systems. Journal of Reliable Software. https://doi.org/10.5555/aspras.2025.001"
  );

  // Falls back to publicationUrl when DOI is absent and omits null year/venue cleanly
  const minimal = formatBibliographicReference({
    authors: [{ displayName: "External Contributor", position: 1 }],
    publicationYear: null,
    title: "Campus Energy Microgrids?",
    venue: null,
    doiUrl: null,
    publicationUrl: "https://example.org/microgrids"
  });

  assert.equal(
    minimal,
    "External Contributor. Campus Energy Microgrids? https://example.org/microgrids"
  );
});

test("buildPublicPublicationFilterHref encodes publication filters cleanly and omits default sort/page", () => {
  assert.equal(
    buildPublicPublicationFilterHref({
      q: "  machine learning & AI ",
      type: "JOURNAL_ARTICLE",
      year: 2025,
      facultyId: "fac-1",
      departmentId: "dept-1",
      authorId: "staff-1",
      sort: "title_asc",
      page: 2
    }),
    "/publications?q=machine+learning+%26+AI&type=JOURNAL_ARTICLE&year=2025&facultyId=fac-1&departmentId=dept-1&authorId=staff-1&sort=title_asc&page=2"
  );

  assert.equal(
    buildPublicPublicationFilterHref({ sort: "year_desc", page: 1 }),
    "/publications"
  );
  assert.equal(
    buildPublicPublicationFilterHref({ q: "cybersecurity", sort: "relevance", page: 1 }),
    "/publications?q=cybersecurity"
  );
});
