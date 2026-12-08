# Contributing to ASPRAS

This repository uses **GitHub Flow** so all four team members can work in parallel across `apps/web`, `apps/api`, and `apps/intelligence` with minimal merge conflicts.

---

## Core Rules

1. **Never push directly to `main`.** All changes enter `main` via a Pull Request (PR) reviewed and merged by the repo lead.
2. **Branch by task/feature, not by person.** Keep branches short-lived (1–3 days of work) and delete them after merging.
3. **Keep PRs focused.** Avoid mixing unrelated changes across multiple apps unless they belong to the same feature contract.
4. **Never commit secrets or generated files.** Do not commit `.env`, `node_modules/`, `.next/`, `dist/`, `.venv/`, or ML model caches.

---

## Branch Naming Convention

Use `<type>/<area>-<short-description>` in lowercase kebab-case:

- `feat/web-design-system`
- `feat/api-auth-login`
- `feat/intelligence-keyword-extraction`
- `fix/api-cors-origins`
- `chore/docs-update`

---

## Step-by-Step Workflow

### 1. Sync with the latest `main`

```bash
git checkout main
git pull origin main
```

### 2. Create a feature branch

```bash
git checkout -b feat/web-staff-directory
```

### 3. Make changes and run local checks

Before pushing, verify your changes from the repository root:

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test
```

If you only changed Python code, you can also run:

```bash
(cd apps/intelligence && .venv/bin/python -m pytest)
```

### 4. Commit and push your branch

```bash
git status
git add .
git commit -m "Add public academic staff directory filters"
git push -u origin feat/web-staff-directory
```

### 5. Open a Pull Request

1. Open a PR on GitHub targeting `main`.
2. Fill out the Pull Request template completely.
3. Request review from the repository lead.
4. Once approved, merge via **Squash and merge** and delete the branch.

### 6. Stay up to date if `main` moves ahead

If another teammate's PR merges while you are still working:

```bash
git checkout main
git pull origin main
git checkout your-feature-branch
git merge main
```

Resolve any conflicts locally, re-run checks, and push.

---

## Coordinating Shared Areas

Because ASPRAS separates `apps/web`, `apps/api`, and `apps/intelligence`, most feature work will not collide. Coordinate with the team before modifying:

- `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`
- Root `package.json`, `pnpm-workspace.yaml`, and `pnpm-lock.yaml`
- Shared API request/response shapes between `apps/web` and `apps/api`
- `apps/web/src/app/globals.css` design tokens
