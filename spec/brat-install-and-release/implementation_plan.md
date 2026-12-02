---
status: approved
---

# BRAT install instructions and a 2.4.0 release

Documents how to install this fork's plugin through BRAT (Beta Reviewers Auto-update Tester) in the README, then releases version 2.4.0 on the fork so BRAT can install it. 2.4.0 is the next semver minor, because the commits since 2.3.11 include a `feat:` (the ribbon icon, see [ribbon-git-diff-icon](../ribbon-git-diff-icon/walkthrough.md)).

**Related documents**
- [Ribbon icon walkthrough](../ribbon-git-diff-icon/walkthrough.md)

## User Review Required

> [!IMPORTANT]
> The release step is outward-facing and hard to reverse: it pushes `main` and the tag `2.4.0` to `origin` (the fork), which triggers `.github/workflows/releases.yml` and publishes a public GitHub release. A pushed tag and a published release can be deleted, but BRAT clients may already have fetched them. Confirm the fork as the target and 2.4.0 as the version before TASK-3 runs.

> [!NOTE]
> BRAT installs from a GitHub release on the repository you give it, using the release's `main.js`, `manifest.json` and `styles.css` assets and the `version` in the release's `manifest.json`. The existing workflow already uploads exactly those three files from `build/` when a tag is pushed, so no workflow change is planned.

> [!NOTE]
> The plugin id stays `obsidian-version-history-diff`, the same as upstream. A vault that already has the upstream plugin installed from the community directory must remove it, or BRAT will overwrite it. The README instructions will say so.

## Open Questions

1. **`versions.json` entry:** the file maps plugin versions to the minimum Obsidian version, and its last entry (`2.3.9: 1.13.7`) disagrees with `minAppVersion: 1.6.0` in `manifest.json`. Which should the `2.4.0` entry use? Proposed: `1.6.0` if that is the real minimum, otherwise `1.13.7` to match the previous entry. The verification run loaded the plugin in Obsidian 1.13.7 only.
2. **Pre-release flag:** publish as a normal release (the workflow's default) rather than a pre-release? Proposed: normal release.

## Proposed Changes

### Documentation

#### [MODIFY] `README.md`
- [x] **TASK-1:** Add an "Install with BRAT" section after the Features list: install the BRAT plugin, run "BRAT: Add a beta plugin for testing", paste `https://github.com/coreyx/obsidian-version-history-diff`, enable the plugin under Community plugins, plus a note that an upstream copy of the plugin must be removed first and that the plugin uses private Obsidian APIs.

### Release

#### [MODIFY] `package.json`, `manifest.json`, `versions.json`, `CHANGELOG.md`; [NEW] `RELEASE_NOTES.md`
- [x] **TASK-2:** Run the `prepare-release` skill: derive the bump from Conventional Commits since `2.3.11` (expected 2.4.0), bump `version` in `package.json` and `manifest.json`, add the `versions.json` entry from Open Question 1, finalize `CHANGELOG.md` through `standard-version`, and write `RELEASE_NOTES.md`. The release commit uses the repo's configured message, `Version history diff: 2.4.0`.

#### Publish
- [x] **TASK-3:** After a final scan of the outgoing commits and diffs for private details and a check that `git config user.email` is the GitHub noreply address, push `main` and tag `2.4.0` to `origin`, then confirm the workflow run succeeds and the release has `main.js`, `manifest.json` and `styles.css` attached.

## Verification Plan

### Automated Tests
`scratch/test_brat_release.js`, run with `node scratch/test_brat_release.js` after TASK-2. It checks:

1. `package.json`, `manifest.json` and the newest `versions.json` key all carry the same version.
2. `README.md` contains the fork's BRAT repository URL and the BRAT command name.
3. `build/main.js`, `build/manifest.json` and `build/styles.css` exist after `npm run build` and `build/manifest.json` matches `manifest.json`.

Re-run `node scratch/test_ribbon_git_diff_icon.js` as a regression check.

### Manual Verification
1. After TASK-3, open the release page of the fork and confirm tag `2.4.0` lists the three assets.
2. In a throwaway vault, install BRAT, add the fork's URL as described in the new README section, and confirm the plugin installs at version 2.4.0 and the ribbon icon appears.
