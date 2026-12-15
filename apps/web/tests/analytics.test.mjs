import assert from "node:assert/strict";
import test from "node:test";
import { analyticsKeys } from "../src/features/analytics/query-keys.ts";
import {
  buildAdminAnalyticsExportPath,
  buildAdminAnalyticsUrl,
  buildStaffAnalyticsExportPath,
  buildStaffAnalyticsUrl,
  countActiveAdminFilters,
  parseAdminAnalyticsSearchParams,
  parseStaffAnalyticsSearchParams,
  validateYearRangeInputs
} from "../src/features/analytics/utils.ts";

test("analytics query keys strictly isolate personalized caches by authenticated userId", () => {
  const keyA = analyticsKeys.staffDashboard("user-a");
  const keyB = analyticsKeys.staffDashboard("user-b");
  assert.notDeepEqual(keyA, keyB);
  assert.notDeepEqual(
    analyticsKeys.staffAnalytics("user-a", { startYear: 2022 }),
    analyticsKeys.staffAnalytics("user-b", { startYear: 2022 })
  );
});

test("staff analytics URL and CSV export helpers encode year filters consistently", () => {
  const parsed = parseStaffAnalyticsSearchParams(new URLSearchParams("startYear=2021&endYear=2025"));
  assert.deepEqual(parsed, { startYear: 2021, endYear: 2025 });
  assert.equal(buildStaffAnalyticsUrl(parsed), "/dashboard/analytics?startYear=2021&endYear=2025");
  assert.equal(
    buildStaffAnalyticsExportPath("coauthors", parsed),
    "/staff/me/analytics/export?reportType=coauthors&startYear=2021&endYear=2025"
  );

  assert.equal(validateYearRangeInputs("2026", "2022").ok, false);
  assert.equal(validateYearRangeInputs("1950", "2026").ok, false);
  assert.deepEqual(validateYearRangeInputs("2022", "2026"), {
    ok: true,
    startYear: 2022,
    endYear: 2026
  });
});

test("admin analytics URL parser and builder preserve tabs, filters, and export parity", () => {
  const params = new URLSearchParams(
    "tab=collaboration&facultyId=fac-1&departmentId=dept-2&startYear=2020&endYear=2026"
  );
  const state = parseAdminAnalyticsSearchParams(params);
  assert.equal(state.tab, "collaboration");
  assert.equal(state.facultyId, "fac-1");
  assert.equal(state.departmentId, "dept-2");
  assert.equal(state.startYear, 2020);
  assert.equal(state.endYear, 2026);
  assert.equal(countActiveAdminFilters(state), 3);

  assert.equal(
    buildAdminAnalyticsUrl(state),
    "/admin/analytics?tab=collaboration&facultyId=fac-1&departmentId=dept-2&startYear=2020&endYear=2026"
  );
  assert.equal(
    buildAdminAnalyticsExportPath("coauthorship_summary", state),
    "/admin/analytics/export?reportType=coauthorship_summary&facultyId=fac-1&departmentId=dept-2&startYear=2020&endYear=2026"
  );
});
