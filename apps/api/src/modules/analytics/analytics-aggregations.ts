import {
  ANALYTICS_TOP_COAUTHOR_PAIRS_LIMIT,
  ANALYTICS_TOP_CROSS_UNIT_PAIRS_LIMIT,
  type CompletenessBucketKey
} from "./analytics.constants";

export function classifyCompletenessBucket(score: number): CompletenessBucketKey {
  if (score >= 80) return "80_100";
  if (score >= 50) return "50_79";
  return "below_50";
}

export function computeClassificationCoverage(
  classifiedPublications: number,
  totalVerifiedPublications: number
): {
  classifiedPublications: number;
  totalVerifiedPublications: number;
  unclassifiedPublications: number;
  coverageRatio: number | null;
  isApplicable: boolean;
} {
  const safeTotal = Math.max(0, Math.trunc(totalVerifiedPublications));
  const safeClassified = Math.min(safeTotal, Math.max(0, Math.trunc(classifiedPublications)));
  return {
    classifiedPublications: safeClassified,
    totalVerifiedPublications: safeTotal,
    unclassifiedPublications: Math.max(0, safeTotal - safeClassified),
    coverageRatio: safeTotal > 0 ? Number((safeClassified / safeTotal).toFixed(4)) : null,
    isApplicable: safeTotal > 0
  };
}

export function fillAnnualTrendSeries(
  countsByYear: ReadonlyMap<number, number>,
  startYear: number,
  endYear: number
): Array<{ year: number; count: number }> {
  if (endYear < startYear) return [];
  const series: Array<{ year: number; count: number }> = [];
  for (let year = startYear; year <= endYear; year += 1) {
    series.push({
      year,
      count: countsByYear.get(year) ?? 0
    });
  }
  return series;
}

export function canonicalizeUndirectedPair(
  idA: string,
  idB: string
): { firstId: string; secondId: string; key: string } | null {
  if (idA === idB) return null;
  const [firstId, secondId] = idA < idB ? [idA, idB] : [idB, idA];
  return { firstId, secondId, key: `${firstId}:${secondId}` };
}

export interface VerifiedInternalAuthorRow {
  publicationId: string;
  staffId: string;
  displayName: string;
  academicRank: string;
  departmentId: string;
  departmentName: string;
  facultyId: string;
  facultyName: string;
  isPubliclyDiscoverable: boolean;
}

export interface CoAuthorPairSummary {
  pairKey: string;
  staffA: {
    id: string;
    displayName: string;
    academicRank: string;
    departmentName: string;
    facultyName: string;
    publicProfileId: string | null;
  };
  staffB: {
    id: string;
    displayName: string;
    academicRank: string;
    departmentName: string;
    facultyName: string;
    publicProfileId: string | null;
  };
  sharedPublications: number;
  isCrossDepartment: boolean;
  isCrossFaculty: boolean;
}

export interface CrossUnitPairSummary {
  unitAId: string;
  unitAName: string;
  unitBId: string;
  unitBName: string;
  sharedPublications: number;
}

export interface InstitutionalCoAuthorshipSummary {
  distinctCoAuthorPairs: number;
  multiInternalAuthorPublications: number;
  crossDepartmentPublications: number;
  crossFacultyPublications: number;
  distinctParticipatingStaff: number;
  topPairsTotal: number;
  topPairsTruncated: boolean;
  topPairs: CoAuthorPairSummary[];
  crossDepartmentUnitPairs: CrossUnitPairSummary[];
  crossFacultyUnitPairs: CrossUnitPairSummary[];
}

/**
 * Computes institutional co-authorship and cross-unit metrics strictly from
 * verified internal PublicationAuthor rows.
 *
 * Integrity invariants:
 * - Deduplicates internal authors per publication (`publicationId + staffId`) first.
 * - Counts canonical undirected co-author pairs (`min(a,b):max(a,b)`).
 * - Counts cross-department (`>= 2` distinct current departments on same pub) and
 *   cross-faculty (`>= 2` distinct current faculties on same pub) per unique publication.
 */
export function summarizeInstitutionalCoAuthorship(
  rows: readonly VerifiedInternalAuthorRow[],
  options?: {
    topPairsLimit?: number;
    topUnitPairsLimit?: number;
  }
): InstitutionalCoAuthorshipSummary {
  const topPairsLimit = options?.topPairsLimit ?? ANALYTICS_TOP_COAUTHOR_PAIRS_LIMIT;
  const topUnitPairsLimit = options?.topUnitPairsLimit ?? ANALYTICS_TOP_CROSS_UNIT_PAIRS_LIMIT;

  const staffMeta = new Map<string, VerifiedInternalAuthorRow>();
  const deptNameById = new Map<string, string>();
  const facultyNameById = new Map<string, string>();
  const authorsByPub = new Map<string, Map<string, VerifiedInternalAuthorRow>>();

  for (const row of rows) {
    if (!staffMeta.has(row.staffId)) {
      staffMeta.set(row.staffId, row);
    }
    if (!deptNameById.has(row.departmentId)) {
      deptNameById.set(row.departmentId, row.departmentName);
    }
    if (!facultyNameById.has(row.facultyId)) {
      facultyNameById.set(row.facultyId, row.facultyName);
    }

    let pubAuthors = authorsByPub.get(row.publicationId);
    if (!pubAuthors) {
      pubAuthors = new Map<string, VerifiedInternalAuthorRow>();
      authorsByPub.set(row.publicationId, pubAuthors);
    }
    if (!pubAuthors.has(row.staffId)) {
      pubAuthors.set(row.staffId, row);
    }
  }

  let multiInternalAuthorPublications = 0;
  let crossDepartmentPublications = 0;
  let crossFacultyPublications = 0;
  const participatingStaffIds = new Set<string>();
  const pairPubSets = new Map<string, Set<string>>();
  const deptPairPubSets = new Map<string, Set<string>>();
  const facultyPairPubSets = new Map<string, Set<string>>();

  for (const [publicationId, pubAuthorsMap] of authorsByPub.entries()) {
    const authors = Array.from(pubAuthorsMap.values());
    if (authors.length < 2) {
      continue;
    }

    multiInternalAuthorPublications += 1;

    const deptIds = new Set<string>();
    const facultyIds = new Set<string>();
    for (const author of authors) {
      participatingStaffIds.add(author.staffId);
      deptIds.add(author.departmentId);
      facultyIds.add(author.facultyId);
    }

    if (deptIds.size >= 2) {
      crossDepartmentPublications += 1;
      const sortedDepts = Array.from(deptIds).sort();
      for (let i = 0; i < sortedDepts.length; i += 1) {
        for (let j = i + 1; j < sortedDepts.length; j += 1) {
          const unitKey = `${sortedDepts[i]}:${sortedDepts[j]}`;
          let set = deptPairPubSets.get(unitKey);
          if (!set) {
            set = new Set<string>();
            deptPairPubSets.set(unitKey, set);
          }
          set.add(publicationId);
        }
      }
    }

    if (facultyIds.size >= 2) {
      crossFacultyPublications += 1;
      const sortedFaculties = Array.from(facultyIds).sort();
      for (let i = 0; i < sortedFaculties.length; i += 1) {
        for (let j = i + 1; j < sortedFaculties.length; j += 1) {
          const unitKey = `${sortedFaculties[i]}:${sortedFaculties[j]}`;
          let set = facultyPairPubSets.get(unitKey);
          if (!set) {
            set = new Set<string>();
            facultyPairPubSets.set(unitKey, set);
          }
          set.add(publicationId);
        }
      }
    }

    for (let i = 0; i < authors.length; i += 1) {
      for (let j = i + 1; j < authors.length; j += 1) {
        const pair = canonicalizeUndirectedPair(authors[i]!.staffId, authors[j]!.staffId);
        if (!pair) continue;
        let set = pairPubSets.get(pair.key);
        if (!set) {
          set = new Set<string>();
          pairPubSets.set(pair.key, set);
        }
        set.add(publicationId);
      }
    }
  }

  const allPairs: CoAuthorPairSummary[] = [];
  for (const [pairKey, pubSet] of pairPubSets.entries()) {
    const [firstId, secondId] = pairKey.split(":");
    const a = staffMeta.get(firstId!)!;
    const b = staffMeta.get(secondId!)!;
    const orderedFirst = a.displayName.localeCompare(b.displayName) <= 0 ? a : b;
    const orderedSecond = orderedFirst === a ? b : a;
    allPairs.push({
      pairKey,
      staffA: {
        id: orderedFirst.staffId,
        displayName: orderedFirst.displayName,
        academicRank: orderedFirst.academicRank,
        departmentName: orderedFirst.departmentName,
        facultyName: orderedFirst.facultyName,
        publicProfileId: orderedFirst.isPubliclyDiscoverable ? orderedFirst.staffId : null
      },
      staffB: {
        id: orderedSecond.staffId,
        displayName: orderedSecond.displayName,
        academicRank: orderedSecond.academicRank,
        departmentName: orderedSecond.departmentName,
        facultyName: orderedSecond.facultyName,
        publicProfileId: orderedSecond.isPubliclyDiscoverable ? orderedSecond.staffId : null
      },
      sharedPublications: pubSet.size,
      isCrossDepartment: orderedFirst.departmentId !== orderedSecond.departmentId,
      isCrossFaculty: orderedFirst.facultyId !== orderedSecond.facultyId
    });
  }

  allPairs.sort(
    (x, y) =>
      y.sharedPublications - x.sharedPublications ||
      x.staffA.displayName.localeCompare(y.staffA.displayName) ||
      x.staffB.displayName.localeCompare(y.staffB.displayName) ||
      x.pairKey.localeCompare(y.pairKey)
  );

  const mapUnitPairs = (
    pairMap: Map<string, Set<string>>,
    nameMap: Map<string, string>
  ): CrossUnitPairSummary[] =>
    Array.from(pairMap.entries())
      .map(([unitKey, pubSet]) => {
        const [idA, idB] = unitKey.split(":");
        const nameA = nameMap.get(idA!) ?? idA!;
        const nameB = nameMap.get(idB!) ?? idB!;
        const [firstId, firstName, secondId, secondName] =
          nameA.localeCompare(nameB) <= 0
            ? [idA!, nameA, idB!, nameB]
            : [idB!, nameB, idA!, nameA];
        return {
          unitAId: firstId,
          unitAName: firstName,
          unitBId: secondId,
          unitBName: secondName,
          sharedPublications: pubSet.size
        };
      })
      .sort(
        (x, y) =>
          y.sharedPublications - x.sharedPublications ||
          x.unitAName.localeCompare(y.unitAName) ||
          x.unitBName.localeCompare(y.unitBName)
      )
      .slice(0, topUnitPairsLimit);

  return {
    distinctCoAuthorPairs: allPairs.length,
    multiInternalAuthorPublications,
    crossDepartmentPublications,
    crossFacultyPublications,
    distinctParticipatingStaff: participatingStaffIds.size,
    topPairsTotal: allPairs.length,
    topPairsTruncated: allPairs.length > topPairsLimit,
    topPairs: allPairs.slice(0, topPairsLimit),
    crossDepartmentUnitPairs: mapUnitPairs(deptPairPubSets, deptNameById),
    crossFacultyUnitPairs: mapUnitPairs(facultyPairPubSets, facultyNameById)
  };
}

export interface IndividualCoAuthorSummary {
  staffId: string;
  displayName: string;
  academicRank: string;
  departmentId: string;
  departmentName: string;
  facultyId: string;
  facultyName: string;
  publicProfileId: string | null;
  sharedPublications: number;
  isCrossDepartment: boolean;
  isCrossFaculty: boolean;
}

export interface IndividualCoAuthorshipResult {
  distinctInternalCoAuthors: number;
  multiInternalAuthorPublications: number;
  crossDepartmentPublications: number;
  crossFacultyPublications: number;
  coAuthors: IndividualCoAuthorSummary[];
}

/**
 * Summarizes recorded verified co-authors and cross-unit publications for one staff member.
 * Subject must be present as an internal author on each publication.
 */
export function summarizeIndividualCoAuthorship(
  subjectStaffId: string,
  subjectDepartmentId: string,
  subjectFacultyId: string,
  rows: readonly VerifiedInternalAuthorRow[]
): IndividualCoAuthorshipResult {
  const authorsByPub = new Map<string, Map<string, VerifiedInternalAuthorRow>>();
  for (const row of rows) {
    let pubMap = authorsByPub.get(row.publicationId);
    if (!pubMap) {
      pubMap = new Map<string, VerifiedInternalAuthorRow>();
      authorsByPub.set(row.publicationId, pubMap);
    }
    if (!pubMap.has(row.staffId)) {
      pubMap.set(row.staffId, row);
    }
  }

  let multiInternalAuthorPublications = 0;
  let crossDepartmentPublications = 0;
  let crossFacultyPublications = 0;
  const coAuthorPubSets = new Map<
    string,
    { meta: VerifiedInternalAuthorRow; publicationIds: Set<string> }
  >();

  for (const [publicationId, pubAuthorsMap] of authorsByPub.entries()) {
    if (!pubAuthorsMap.has(subjectStaffId)) continue;
    const authors = Array.from(pubAuthorsMap.values());
    if (authors.length < 2) continue;

    multiInternalAuthorPublications += 1;
    const deptIds = new Set<string>();
    const facultyIds = new Set<string>();
    for (const author of authors) {
      deptIds.add(author.departmentId);
      facultyIds.add(author.facultyId);
      if (author.staffId === subjectStaffId) continue;

      let entry = coAuthorPubSets.get(author.staffId);
      if (!entry) {
        entry = { meta: author, publicationIds: new Set<string>() };
        coAuthorPubSets.set(author.staffId, entry);
      }
      entry.publicationIds.add(publicationId);
    }

    if (deptIds.size >= 2) crossDepartmentPublications += 1;
    if (facultyIds.size >= 2) crossFacultyPublications += 1;
  }

  const coAuthors: IndividualCoAuthorSummary[] = Array.from(coAuthorPubSets.values())
    .map(({ meta, publicationIds }) => ({
      staffId: meta.staffId,
      displayName: meta.displayName,
      academicRank: meta.academicRank,
      departmentId: meta.departmentId,
      departmentName: meta.departmentName,
      facultyId: meta.facultyId,
      facultyName: meta.facultyName,
      publicProfileId: meta.isPubliclyDiscoverable ? meta.staffId : null,
      sharedPublications: publicationIds.size,
      isCrossDepartment: meta.departmentId !== subjectDepartmentId,
      isCrossFaculty: meta.facultyId !== subjectFacultyId
    }))
    .sort(
      (a, b) =>
        b.sharedPublications - a.sharedPublications ||
        a.displayName.localeCompare(b.displayName) ||
        a.staffId.localeCompare(b.staffId)
    );

  return {
    distinctInternalCoAuthors: coAuthors.length,
    multiInternalAuthorPublications,
    crossDepartmentPublications,
    crossFacultyPublications,
    coAuthors
  };
}

const FORMULA_INJECTION_PREFIX_REGEX = /^[=+\-@＝＋－＠\t\r\n]/;

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet formula injection.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);

  // Neutralize formula-triggering prefixes even when preceded by leading spaces
  if (
    typeof value === "string" &&
    (FORMULA_INJECTION_PREFIX_REGEX.test(text) || FORMULA_INJECTION_PREFIX_REGEX.test(text.trimStart()))
  ) {
    text = `'${text}`;
  }

  if (text.includes('"') || text.includes(",") || text.includes("\n") || text.includes("\r")) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function buildCsvDocument(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>
): string {
  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(","),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
  ];
  return `${lines.join("\r\n")}\r\n`;
}
