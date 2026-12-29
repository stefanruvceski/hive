# Branch rulesets

`main.json` is the source of truth for protecting `main`. GitHub does not read this folder —
apply it after every change from a machine where `gh` is logged in as the repo owner:

```bash
# First time: creates the ruleset.
gh api repos/{owner}/{repo}/rulesets --method POST --input .github/rulesets/main.json
# After a change: updates it (a second POST would add a duplicate). List ids: gh api repos/{owner}/{repo}/rulesets
gh api repos/{owner}/{repo}/rulesets/<id> --method PUT --input .github/rulesets/main.json
```

What it enforces:

- No direct pushes, force pushes or deletion of `main`; linear history; squash merges only.
- Every change goes through a PR, with review threads resolved. No approval is required: there is
  one maintainer, and GitHub does not let authors approve their own PR, so code-owner review or
  last-push approval would block every merge. `CODEOWNERS` only requests the review.
- `require_extra_approval_for_unattributed_changes` is written out because GitHub turns it on when
  it is missing.
- The human in the loop is the merge itself: agents never merge (AGENTS.md § Git).
- Required checks: CI and the security workflow. Context names must match the job `name:`
  fields in `.github/workflows/`; keep them in sync when renaming jobs.
- The repository admin role (`actor_id: 5`) may bypass via PR only, never by pushing directly.

Notes:

- Rulesets on **private** repos of a free personal account may require GitHub Pro (not
  verified); on public repos they are free.
- `actor_id: 5` for the admin role is from GitHub's docs examples (not verified here); check
  the created ruleset in Settings → Rules after applying.
