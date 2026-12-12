const dashboard = "/dashboard";
const admin = "/admin";

export const routes = {
  home: "/",
  staffDirectory: "/staff",
  publicPublications: "/publications",
  login: "/login",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  activateAccount: "/activate-account",
  dashboard: {
    overview: dashboard,
    profile: `${dashboard}/profile`,
    publications: `${dashboard}/publications`,
    addPublication: `${dashboard}/publications/new`,
    editPublication: `${dashboard}/publications/[id]/edit`,
    collaborators: `${dashboard}/collaborators`,
    analytics: `${dashboard}/analytics`,
    settings: `${dashboard}/settings`
  },
  admin: {
    overview: admin,
    staff: `${admin}/staff`,
    addStaff: `${admin}/staff/new`,
    staffDetails: `${admin}/staff/[id]`,
    departments: `${admin}/departments`,
    publications: `${admin}/publications`,
    publicationReview: `${admin}/publications/[id]`,
    analytics: `${admin}/analytics`,
    settings: `${admin}/settings`
  }
} as const;
