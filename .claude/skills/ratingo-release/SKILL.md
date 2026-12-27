---
name: ratingo-release
description: Prepare a Ratingo production release or hotfix - the release PR from development to main, deploy notes, back-merge and the GitHub release. Use when asked to release, ship to production or publish a version.
---

# Release

**The owner approves each of these separately, with an explicit yes: merging, releasing, publishing.** Prepare everything, show it, and stop. An earlier yes does not cover the next step.

## 1. Collect

```bash
git fetch origin main development --tags
git log --merges --oneline origin/main..origin/development
git diff --stat origin/main...origin/development -- apps/api/drizzle_v2 '*.env.example' '**/Dockerfile'
```

Read each PR in the range. From its text take what changes for people, migrations, environment variables, post-deploy steps and "not checked". A clean start needs green `ci` on `development`.

## 2. Release PR

Base `main`, head `development`, title `release: <what people get, plain words>`. In the body:

- `Release development → main.` and one bullet per PR with its visible change
- **Deploy**: migrations, new variables and which services need them, order, one-off jobs to start
- What was checked on dev, and what was not

Merge with a merge commit, never squash: a squash makes the branches diverge.

## 3. After the merge

Production deploys from `main`. Check that the API, worker and storefront answer and that the migration ran. Then do the post-deploy steps from the PR.

## 4. Version

The version lives only in the tag and the GitHub release. Major is a redesign, minor has new features, patch has only fixes. Title `v2.27: <short>`, target `main`.

Look at the last release with `gh api repos/eurusik/ratingo/releases/latest` and keep its form: the picture on top, English notes in short paragraphs (**fact in bold**, how it was, how it is now), a list "Also since …", the `ratingo update` line for self-hosting, then `---` and "**Коротко українською.**". Publishing starts the self-host image and the CLI builds.

Cloud sessions cannot create or edit a release, not even a draft (GitHub answers 403). Hand over the finished title and notes, or publish from the owner's computer after their yes.

## Hotfix

Branch from `main`, PR to `main`, and after the merge a back-merge PR `main` → `development`.
