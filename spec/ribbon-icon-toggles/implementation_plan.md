---
status: approved
---

# Ribbon icons for all three diff views, with on/off toggles

Adds ribbon icons for the Sync and File Recovery diff commands next to the existing Git one, and a toggle for each in the settings tab. Until a toggle is changed, each icon follows a default rule and updates live: Git when Obsidian Git is enabled and the vault is a Git repository, Sync when Obsidian Sync is on, File Recovery always.

**Related documents**
- [Ribbon icon walkthrough](../ribbon-git-diff-icon/walkthrough.md)

## User Review Required

> [!IMPORTANT]
> This changes shipped behavior from [ribbon-git-diff-icon](../ribbon-git-diff-icon/walkthrough.md): the Git ribbon icon is currently always shown, and afterwards it will be hidden in vaults that are not Git repositories unless the user switches it on.

> [!NOTE]
> Each toggle stores `null` (follow the default rule) until the user changes it, then stores `true` or `false`, which wins from then on. There is no "reset to default" control; deleting the key from `data.json` does that.

> [!NOTE]
> Icons: `git-compare` for Git (unchanged), `history` for File Recovery and `refresh-cw` for Sync. Tooltips are the command names without the "Version history diff: " prefix.

## Open Questions

1. **Detecting a Git repository:** the plan treats the vault as a Git repo when the `obsidian-git` plugin is enabled and either its `gitReady` flag is true or a `.git` folder exists at the vault root. `gitReady` is from memory of Obsidian Git's source and could not be checked here, since the plugin is not installed in the test setup. The implementer should confirm it against the real plugin before relying on it; the `.git` check alone is the fallback.
2. **When the defaults are re-evaluated:** Obsidian has no event for a plugin being switched on or off, so the plan re-evaluates on layout ready, on `active-leaf-change`, and whenever the settings tab is opened or a toggle changes. Enabling Obsidian Sync or Obsidian Git may therefore take effect on the next of those events rather than instantly.

## Proposed Changes

### Settings

#### [MODIFY] `src/interfaces.ts`, `src/main.ts`
- [x] **TASK-1:** Add `ribbonGit`, `ribbonSync` and `ribbonRecovery` (each `boolean | null`) to `OpenSyncHistorySettings` and to `DEFAULT_SETTINGS`, all `null`.

### Ribbon management

#### [MODIFY] `src/main.ts`
- [x] **TASK-2:** Add `isGitRepo()` (per Open Question 1) and `isSyncOn()` (`this.app.internalPlugins.plugins.sync?.enabled`), and a `defaultRibbonState()` returning the default rule for each of the three icons (Recovery always true).
- [ ] **TASK-3:** Replace the unconditional `addRibbonIcon` call from the Git icon work with `updateRibbonIcons()`: for each of the three icons compute `setting ?? default`, create the icon with `addRibbonIcon` when it should show and isn't shown, and remove its element when it shouldn't show and is. Keep the created elements in a map so repeated calls never duplicate an icon. Each icon's click handler keeps the existing behavior (active file required, else a notice).
- [ ] **TASK-4:** Call `updateRibbonIcons()` from `this.app.workspace.onLayoutReady` and register it on `active-leaf-change` with `registerEvent`; remove the icons in `onunload`.

### Settings tab

#### [MODIFY] `src/settings.ts`
- [ ] **TASK-5:** Add a "Ribbon icons" heading and three toggles ("Git diff", "Sync diff", "File Recovery diff"). Each shows the effective state (`setting ?? default`), has a description stating its default rule, and on change stores the boolean, saves, and calls `updateRibbonIcons()`. Call `updateRibbonIcons()` and refresh the toggle states when the tab is displayed.

## Verification Plan

### Automated Tests
`scratch/test_ribbon_icon_toggles.js`, run with `node scratch/test_ribbon_icon_toggles.js`. Same approach as `scratch/test_ribbon_git_diff_icon.js` (esbuild bundle of `src/main.ts` against a stub `obsidian` module and a fake app), checking that:

1. With all settings `null`, a non-Git vault and Sync off, only the File Recovery icon is created.
2. With `obsidian-git` present and a `.git` folder, the Git icon is also created; with Sync enabled, the Sync icon is also created.
3. An explicit `false` hides an icon whose default is on, and an explicit `true` shows one whose default is off.
4. Calling `updateRibbonIcons()` repeatedly never creates duplicates, and an icon created earlier is removed when its state flips to off.
5. Each icon's click handler opens the right view for an active file and shows the notice when there is none.
6. The existing three commands and the settings-tab toggles (display, change, save) still work.

Re-run `scratch/test_ribbon_git_diff_icon.js`, updated for the new behavior, and `scratch/test_brat_release.js` as regression checks.

### Manual Verification
Run with the `obsidian-plugin-testing` skill where possible:

1. In a vault without Git, only the File Recovery icon shows. Add Obsidian Git and a repository and the Git icon appears (after the next event in Open Question 2).
2. Open the plugin settings and confirm the three toggles show the effective states and descriptions.
3. Switch each toggle off and on and confirm the icon disappears and returns immediately, without reloading.
4. Reload Obsidian and confirm the choices persist.
5. If you have Obsidian Sync, turn it on and confirm the Sync icon appears by default.
