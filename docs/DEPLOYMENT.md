# Peximonster — Deployment (GitHub Pages)

Status: **live** at <https://syrovatj.github.io/peximonster/>, deployed from
`feature/game-engine` on 2026-12-31.

This document covers how the app is hosted, how to deploy, and the one-time
setup that moved the repository from Azure DevOps to GitHub.

---

## At a glance

| What | Where |
|---|---|
| Live site | <https://syrovatj.github.io/peximonster/> |
| Repository | <https://github.com/syrovatj/peximonster> (public) |
| Workflow | `.github/workflows/deploy.yml` ("Deploy to GitHub Pages") |
| Runs | <https://github.com/syrovatj/peximonster/actions> |
| Default branch | `master` |
| Branches allowed to deploy | `master`, `feature/game-engine` |
| Local remotes | `github` → GitHub; `origin` → Azure DevOps (old history, see below) |

---

## Why GitHub Pages

Online play needs **HTTPS**. Trystero hashes and encrypts its signaling with
`crypto.subtle`, which browsers only expose in a secure context (`https://` or
`localhost`). Opening a LAN address such as `http://192.168.0.104:5173` on a
phone loads the app, but the lobby can never connect.

GitHub Pages gives a permanent HTTPS URL that any device on any network can
open, which is what the cross-network device tests (Stage 3 in
`MULTIPLAYER_PLAN.md`) need. It also fits the "no backend" goal: the app is
static files, and signaling goes through public Nostr relays.

The build was already host-agnostic: `vite.config.js` sets `base: './'` and
all runtime paths (`./data`, `./res`, `./imgs`) are document-relative, so the
same `dist/` works at the `/peximonster/` subpath.

---

## How a deploy works

`dist/` is not committed (`.gitignore`); CI builds it. The workflow:

1. **build** job (ubuntu-latest, Node 24): `npm ci` → `npm test` → `npm run build`
   → uploads `dist/` as the Pages artifact.
2. **deploy** job: publishes the artifact to the `github-pages` environment.

Triggers:

- **push to `master`** — deploys automatically;
- **manual run** (`workflow_dispatch`) — from any branch the `github-pages`
  environment allows.

Only the offline unit tests run in CI. The multiplayer e2e tests
(`npm run test:e2e`) need Chrome and the public relays, so they run locally.

A deploy takes about a minute end to end.

### Deploying a feature branch

1. Push the branch to GitHub: `git push github <branch>`.
2. Make sure the branch is allowed to deploy: Settings → Environments →
   `github-pages` → Deployment branches. (`feature/game-engine` already is.)
3. Actions → "Deploy to GitHub Pages" → **Run workflow** → pick the branch.

Or, with a token that has Actions write access:

```bash
curl -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/syrovatj/peximonster/actions/workflows/deploy.yml/dispatches \
  -d '{"ref":"feature/game-engine"}'
```

The site shows whichever branch deployed **last**. A later push to `master`
replaces a feature-branch deploy.

### After a deploy

- Devices that played before have the app cached by the service worker
  (`public/sw.js`): page loads are network-first, assets cache-first. **Reload
  twice** to pick up a new version. Bump `CACHE` in `sw.js` if a deploy must
  invalidate everything.
- Quick smoke check:

  ```bash
  U=https://syrovatj.github.io/peximonster/
  for p in "" sw.js manifest.webmanifest data/en.json; do
    echo "$(curl -s -o /dev/null -w '%{http_code}' $U$p) $p"
  done
  ```

- Real check: open the site on two devices, **Play online** on one, send the
  invite link to the other. Test at least once with one phone on mobile data
  (Wi-Fi off).

---

## One-time setup (done 2026-12-31)

Recorded so it can be repeated or undone.

### 1. Commit identity rewrite

The repository on Azure DevOps had 17 of 19 commits authored as the work
address `jan.syrovatka@toyota-ce.com`. Because the GitHub repo and site are
public, all history was rewritten to `Jan Syrovatka <syrovatj@yahoo.com>`
**before the first push**:

```bash
# backup first
git bundle create ../Peximonster-backup-before-github.bundle --all

git filter-branch -f --env-filter '
if [ "$GIT_AUTHOR_EMAIL" = "jan.syrovatka@toyota-ce.com" ]; then export GIT_AUTHOR_EMAIL=syrovatj@yahoo.com; fi
if [ "$GIT_COMMITTER_EMAIL" = "jan.syrovatka@toyota-ce.com" ]; then export GIT_COMMITTER_EMAIL=syrovatj@yahoo.com; fi
' -- master feature/game-engine migration/sveltekit-capacitor
```

- Only emails changed. File contents, messages and dates are identical (the
  tip tree hash is unchanged); the work address appears nowhere in files or
  messages.
- The repo is configured to commit as `syrovatj@yahoo.com` from now on
  (`git config user.email`).
- **Backup** of the pre-rewrite history: `../Peximonster-backup-before-github.bundle`
  (59 MB). It can be deleted once the GitHub repo is trusted.

**Consequence:** local branches no longer share commit ids with Azure DevOps.
Do **not** `git pull` from or `git push` to `origin` — a pull would merge the
old history (and the work address) back in. To make GitHub the only remote:

```bash
git remote remove origin
git remote rename github origin
```

### 2. Push

```bash
git remote add github https://github.com/syrovatj/peximonster.git
git push github master            # first, so it becomes the default branch
git push github feature/game-engine migration/sveltekit-capacitor
```

### 3. Pages, environment, default branch

Done through the REST API with the personal access token:

- **Pages enabled** with the workflow as source:
  `POST /repos/syrovatj/peximonster/pages` with `{"build_type":"workflow"}`.
- **`github-pages` environment** switched to custom branch policies, and both
  `master` and `feature/game-engine` added. By default only the default branch
  may deploy, so a manual run from a feature branch would be rejected.
- **Default branch** set to `master` (the new repo had `main`).

### 4. Workflow on `master`

GitHub only registers a workflow, and only allows manual runs of it, once the
file exists on the **default branch**. The workflow first lived only on
`feature/game-engine`, so the dispatch API returned 404 and the workflow list
was empty.

Fix: commit `a535d84` on `master` adds the **identical** `deploy.yml` with
`[skip ci]` in the message, so the push did not deploy the old `master` code.
Because the file is byte-for-byte the same on both branches, merging
`feature/game-engine` into `master` will not conflict.

---

## Access token

Git and the API calls use a fine-grained personal access token stored in the
macOS keychain (`git credential-osxkeychain`). For `syrovatj/peximonster` it
needs:

| Permission | Level | Needed for |
|---|---|---|
| Contents | Read and write | `git push` |
| Workflows | Read and write | pushing anything under `.github/workflows/` |
| Pages | Read and write | enabling / configuring Pages |
| Administration | Read and write | environment branch policies, default branch |
| Actions | Read and write | starting a workflow run via the API |

Once setup is done, **Contents** + **Workflows** are enough for day-to-day
pushes; **Actions** is only for starting deploys from the command line.
Pages and Administration can be removed until the setup needs changing.

---

## Troubleshooting

Errors met during setup, and what they mean:

| Symptom | Cause | Fix |
|---|---|---|
| `git push` → `403 Permission … denied` | Token not granted this repository | Add the repo under the token's *Repository access* |
| Push rejected: `refusing to allow a Personal Access Token to create or update workflow … without workflow scope` | Token lacks **Workflows** write | Add Workflows: Read and write |
| `POST /pages` → `403 Resource not accessible by personal access token` | Needs **Pages** *and* **Administration** write (the `x-accepted-github-permissions` response header says which) | Add the missing permission, or enable in Settings → Pages → Source: GitHub Actions |
| Dispatch → `404 Not Found`; workflow list empty | Workflow file not on the default branch | Put `deploy.yml` on `master` |
| Dispatch → `403` | Token lacks **Actions** write | Add it, or use Run workflow in the web UI |
| Deploy job fails with a branch-protection error | Branch not allowed by the `github-pages` environment | Add it under Settings → Environments → `github-pages` |
| Site updated but a phone shows the old version | Service worker cache | Reload twice |
| Lobby never connects on a device | Opened over plain `http://` (no `crypto.subtle`), or the networks need TURN | Use the HTTPS Pages URL; see the NAT note in `MULTIPLAYER_PLAN.md` |
