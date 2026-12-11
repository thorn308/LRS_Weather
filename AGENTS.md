# LRS_Weather - Agent Working Agreement

This repo hosts the LRS Weather PWA. The whole app is `index.html` (single file, no build step), plus `manifest.json` and icons. GitHub Pages deploys from `main`: **merging to main publishes to production** at https://thorn308.github.io/LRS_Weather/.

## Rules for all agents (Auditor, Forge, Chief)

1. Never push directly to `main`. Every change goes through a branch and a pull request.
2. One change per PR, tied to a GitHub issue (`Fixes #<n>` in the PR body).
3. Branch naming: `forge/<issue-number>-<short-slug>` for implementations; `audit/<slug>` for analysis-only work.
4. CI must pass before merge (required files, manifest JSON, inline JS syntax).
5. Auditor reviews code-changing PRs when asked; Tom approves and merges (squash).
6. After merge, verify the live URL still works before calling the change done.
7. Keep changes minimal and in the existing style: vanilla JS, no frameworks, no build tools, no new dependencies without discussion.

## Standard cycle

issue -> branch -> implement + self-verify -> PR (CI green) -> review -> squash merge -> verify live site.

## Local setup

```sh
git clone https://github.com/thorn308/LRS_Weather.git
cd LRS_Weather
# No build step. Test by opening index.html in a browser, or:
python3 -m http.server 8000
```
