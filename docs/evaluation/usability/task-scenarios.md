# Usability Evaluation Task Scenarios (By Role)

## Cohort A — Public Visitor (`/`, `/staff`, `/publications`)
- **T-PUB-01 (Staff-First Discovery)**: Starting on `/`, find an academic staff member specializing in *machine learning* or *distributed computing* and open their individual profile (`/staff/[id]`).
- **T-PUB-02 (Zero-Publication Expertise Check)**: Locate an academic staff member using teaching interests or academic rank/faculty filters, and inspect their qualifications, teaching, and experience sections.
- **T-PUB-03 (Verified Publication Reference)**: Navigate to `/publications`, open a verified publication detail page (`/publications/[id]`), inspect ordered authors, and copy the formatted bibliographic reference.

## Cohort B — Academic Staff (`/dashboard/*`)
- **T-STF-01 (Profile Completeness & Update)**: Sign in at `/login`, inspect your profile completeness score on `/dashboard`, open `/dashboard/profile`, and add or update a specialization or qualification.
- **T-STF-02 (Contact & Directory Privacy)**: Open `/dashboard/settings`, inspect public directory visibility and institutional email/office visibility toggles, and verify saving changes.
- **T-STF-03 (Publication Submission Workflow)**: Open `/dashboard/publications/new`, fill required publication metadata, check duplicate guidance, and save a draft or submit for review.
- **T-STF-04 (Collaborator Discovery & Analytics)**: Open `/dashboard/collaborators`, inspect match evidence distinguishing co-authorship vs. shared interests, and inspect personal analytics + CSV export under `/dashboard/analytics`.

## Cohort C — University Administrator (`/admin/*`)
- **T-ADM-01 (Faculty & Department Setup)**: Open `/admin/departments`, switch between Departments and Faculties tabs, and verify inspecting/adding an organizational unit.
- **T-ADM-02 (Publication Verification & Taxonomy Review)**: Open `/admin/publications`, inspect a pending or verified submission under `/admin/publications/[id]`, and review classification area suggestions.
- **T-ADM-03 (Institutional Analytics & CSV Export)**: Open `/admin/analytics`, inspect staff profiling vs. research participation tabs, apply a filter, and trigger an institutional CSV export.
