import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCollaboratorFilterHref,
  buildPublicSearchHref,
  buildPublicStaffFilterHref,
  findActiveNavigation,
  getDashboardBreadcrumbs
} from "../src/config/navigation.ts";

const publicNavigation = [
  { id: "home", label: "Home", href: "/", match: "exact" },
  { id: "staff", label: "Academic Staff", href: "/staff", match: "nested" },
  { id: "publications", label: "Research Publications", href: "/publications", match: "nested" }
];

const staffNavigation = [
  { id: "overview", label: "Overview", href: "/dashboard", match: "exact" },
  { id: "profile", label: "My Profile", href: "/dashboard/profile", match: "nested" },
  { id: "publications", label: "My Publications", href: "/dashboard/publications", match: "nested" },
  { id: "collaborators", label: "Find Collaborators", href: "/dashboard/collaborators", match: "nested" },
  { id: "analytics", label: "Research Analytics", href: "/dashboard/analytics", match: "nested" },
  { id: "settings", label: "Settings", href: "/dashboard/settings", match: "nested" }
];

const staffTrail = {
  root: { href: "/dashboard", label: "Dashboard" },
  detailRoutes: [
    { pattern: "/dashboard/publications/new", label: "Add publication" },
    { pattern: "/dashboard/publications/[id]/edit", label: "Edit publication" }
  ]
};

const adminNavigation = [
  { id: "overview", label: "Overview", href: "/admin", match: "exact" },
  { id: "staff", label: "Academic Staff", href: "/admin/staff", match: "nested" },
  { id: "departments", label: "Faculties & Departments", href: "/admin/departments", match: "nested" },
  { id: "publications", label: "Research Publications", href: "/admin/publications", match: "nested" },
  { id: "analytics", label: "Research Analytics", href: "/admin/analytics", match: "nested" },
  { id: "settings", label: "Settings", href: "/admin/settings", match: "nested" }
];

const adminTrail = {
  root: { href: "/admin", label: "Admin" },
  detailRoutes: [
    { pattern: "/admin/staff/new", label: "Add staff" },
    { pattern: "/admin/staff/[id]", label: "Staff details" },
    { pattern: "/admin/publications/[id]", label: "Publication review" }
  ]
};

test("public navigation matches home only at root and keeps parent active for nested detail routes", () => {
  assert.deepEqual(findActiveNavigation(publicNavigation, "/"), { item: publicNavigation[0], current: "page" });
  assert.deepEqual(findActiveNavigation(publicNavigation, "/staff"), { item: publicNavigation[1], current: "page" });
  assert.deepEqual(findActiveNavigation(publicNavigation, "/staff/123"), { item: publicNavigation[1], current: "location" });
  assert.deepEqual(findActiveNavigation(publicNavigation, "/publications/456"), { item: publicNavigation[2], current: "location" });
  assert.equal(findActiveNavigation(publicNavigation, "/staffing"), undefined);
  assert.equal(findActiveNavigation(publicNavigation, "/login"), undefined);
});

test("staff navigation uses exact match for overview and nested match for publication subroutes", () => {
  assert.deepEqual(findActiveNavigation(staffNavigation, "/dashboard"), { item: staffNavigation[0], current: "page" });
  assert.deepEqual(findActiveNavigation(staffNavigation, "/dashboard/"), { item: staffNavigation[0], current: "page" });
  assert.deepEqual(findActiveNavigation(staffNavigation, "/dashboard/profile"), { item: staffNavigation[1], current: "page" });
  assert.deepEqual(findActiveNavigation(staffNavigation, "/dashboard/publications/new"), { item: staffNavigation[2], current: "location" });
  assert.deepEqual(findActiveNavigation(staffNavigation, "/dashboard/publications/123/edit"), { item: staffNavigation[2], current: "location" });
  assert.equal(findActiveNavigation(staffNavigation, "/dashboard/unknown"), undefined);
});

test("admin navigation matches overview only at index and respects segment boundaries", () => {
  const extended = [
    ...adminNavigation,
    { id: "staff-team", label: "Staff team", href: "/admin/staff/team", match: "nested" }
  ];
  assert.deepEqual(findActiveNavigation(adminNavigation, "/admin/"), { item: adminNavigation[0], current: "page" });
  assert.deepEqual(findActiveNavigation(adminNavigation, "/admin/staff/new"), { item: adminNavigation[1], current: "location" });
  assert.deepEqual(findActiveNavigation(adminNavigation, "/admin/publications/123"), { item: adminNavigation[3], current: "location" });
  assert.deepEqual(findActiveNavigation(extended, "/admin/staff/team/5"), { item: extended[6], current: "location" });
  assert.deepEqual(findActiveNavigation(extended, "/admin/staff/team"), { item: extended[6], current: "page" });
  assert.equal(findActiveNavigation(adminNavigation, "/admin/staffing"), undefined);
  assert.equal(findActiveNavigation(adminNavigation, "/admin/unknown"), undefined);
});

test("staff breadcrumbs link parent routes and hide dynamic identifiers", () => {
  assert.deepEqual(getDashboardBreadcrumbs(staffTrail, staffNavigation, "/dashboard"), [{ label: "Dashboard" }]);
  assert.deepEqual(getDashboardBreadcrumbs(staffTrail, staffNavigation, "/dashboard/profile"), [
    { label: "Dashboard", href: "/dashboard" },
    { label: "My Profile" }
  ]);
  assert.deepEqual(getDashboardBreadcrumbs(staffTrail, staffNavigation, "/dashboard/publications"), [
    { label: "Dashboard", href: "/dashboard" },
    { label: "My Publications" }
  ]);
  assert.deepEqual(getDashboardBreadcrumbs(staffTrail, staffNavigation, "/dashboard/publications/new"), [
    { label: "Dashboard", href: "/dashboard" },
    { label: "My Publications", href: "/dashboard/publications" },
    { label: "Add publication" }
  ]);
  assert.deepEqual(
    getDashboardBreadcrumbs(staffTrail, staffNavigation, "/dashboard/publications/9f8b7c6d-1234/edit"),
    [
      { label: "Dashboard", href: "/dashboard" },
      { label: "My Publications", href: "/dashboard/publications" },
      { label: "Edit publication" }
    ]
  );
  assert.equal(
    getDashboardBreadcrumbs(staffTrail, staffNavigation, "/dashboard/publications/9f8b7c6d-1234/edit", "Custom paper title").at(-1)?.label,
    "Custom paper title"
  );
});

test("admin breadcrumbs link parent routes and use named static and dynamic leaves", () => {
  assert.deepEqual(getDashboardBreadcrumbs(adminTrail, adminNavigation, "/admin"), [{ label: "Admin" }]);
  assert.deepEqual(getDashboardBreadcrumbs(adminTrail, adminNavigation, "/admin/staff"), [
    { label: "Admin", href: "/admin" },
    { label: "Academic Staff" }
  ]);
  assert.deepEqual(getDashboardBreadcrumbs(adminTrail, adminNavigation, "/admin/staff/new"), [
    { label: "Admin", href: "/admin" },
    { label: "Academic Staff", href: "/admin/staff" },
    { label: "Add staff" }
  ]);
  assert.deepEqual(getDashboardBreadcrumbs(adminTrail, adminNavigation, "/admin/staff/a1b2c3d4"), [
    { label: "Admin", href: "/admin" },
    { label: "Academic Staff", href: "/admin/staff" },
    { label: "Staff details" }
  ]);
  assert.deepEqual(getDashboardBreadcrumbs(adminTrail, adminNavigation, "/admin/departments"), [
    { label: "Admin", href: "/admin" },
    { label: "Faculties & Departments" }
  ]);
  assert.deepEqual(getDashboardBreadcrumbs(adminTrail, adminNavigation, "/admin/publications/private-id"), [
    { label: "Admin", href: "/admin" },
    { label: "Research Publications", href: "/admin/publications" },
    { label: "Publication review" }
  ]);
  assert.equal(
    getDashboardBreadcrumbs(adminTrail, adminNavigation, "/admin/staff/123", "Example name").at(-1)?.label,
    "Example name"
  );
});

test("public homepage staff-first search and filter URL builders safely encode query parameters", () => {
  assert.equal(
    buildPublicSearchHref("staff", "  machine learning & AI  "),
    "/staff?q=machine+learning+%26+AI"
  );
  assert.equal(
    buildPublicSearchHref("publications", "distributed systems"),
    "/publications?q=distributed+systems"
  );
  assert.equal(buildPublicSearchHref("staff", "   "), "/staff");
  assert.equal(buildPublicSearchHref("publications", ""), "/publications");
  assert.equal(
    buildPublicStaffFilterHref({
      q: " Dr. Okafor ",
      facultyId: "fac-456",
      departmentId: "dept-789"
    }),
    "/staff?q=Dr.+Okafor&facultyId=fac-456&departmentId=dept-789"
  );
  assert.equal(
    buildPublicStaffFilterHref({ specialization: "Distributed Systems" }),
    "/staff?specialization=Distributed+Systems"
  );
  assert.equal(
    buildPublicStaffFilterHref({ researchArea: "area-123" }),
    "/staff?researchArea=area-123"
  );
  assert.equal(
    buildPublicStaffFilterHref({
      q: "Adewale",
      rank: "Senior Lecturer",
      sort: "name_desc",
      page: 2
    }),
    "/staff?q=Adewale&rank=Senior+Lecturer&sort=name_desc&page=2"
  );
  // Default sort & page=1 omitted for clean shareable URLs
  assert.equal(
    buildPublicStaffFilterHref({ q: "Adewale", sort: "relevance", page: 1 }),
    "/staff?q=Adewale"
  );
  // Phase 15: intelligent mode preserved in URL; standard mode omitted cleanly
  assert.equal(
    buildPublicStaffFilterHref({
      q: "who teaches renewable energy systems",
      mode: "intelligent",
      facultyId: "fac-1"
    }),
    "/staff?q=who+teaches+renewable+energy+systems&mode=intelligent&facultyId=fac-1"
  );
  assert.equal(
    buildPublicStaffFilterHref({ q: "Adewale", mode: "standard" }),
    "/staff?q=Adewale"
  );
  assert.equal(
    buildPublicStaffFilterHref({ publicationResearchAreaId: "area-pub-1" }),
    "/staff?publicationResearchAreaId=area-pub-1"
  );
  // Phase 15: staff query supports up to 300 characters
  const longStaffQuery = "a".repeat(310);
  const encodedLong = buildPublicStaffFilterHref({ q: longStaffQuery, mode: "intelligent" });
  const parsedLong = new URLSearchParams(encodedLong.split("?")[1]);
  assert.equal(parsedLong.get("q")?.length, 300);

  // Phase 16: collaborator filter URL builder omits default category/page and never embeds subject ID
  assert.equal(buildCollaboratorFilterHref({ category: "all", page: 1 }), "/dashboard/collaborators");
  assert.equal(
    buildCollaboratorFilterHref({
      category: "cross_faculty",
      facultyId: "fac-2",
      publicationResearchAreaId: "area-9",
      page: 2
    }),
    "/dashboard/collaborators?category=cross_faculty&facultyId=fac-2&publicationResearchAreaId=area-9&page=2"
  );
});
