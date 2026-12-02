# Walkthrough: Ribbon icons for all three diff views, with toggles

Added ribbon icons for the Sync and File Recovery diff views next to the Git one, and a toggle for each in the settings tab. Until a toggle is changed, each icon follows a default rule and updates as the vault changes.

## What Was Implemented

### 1. Settings
- **`src/interfaces.ts`, `src/main.ts`**: `ribbonGit`, `ribbonSync` and `ribbonRecovery` settings, each `boolean | null`. `null` (the default) means follow the default rule; `true` or `false` is the user's choice and always wins.

### 2. Ribbon management
- **`src/main.ts`**:
  - `isGitRepo()`: Obsidian Git is enabled and either reports `gitReady` or a `.git` folder exists at the vault root.
  - `isSyncOn()`: the core Sync plugin is enabled and the vault is connected to a remote vault.
  - `defaultRibbonState()`: Git and Sync follow those two checks; File Recovery is always on.
  - `updateRibbonIcons()` replaces the single hard-coded Git icon. It adds or removes each icon (`git-compare`, `refresh-cw`, `history`) so it matches `setting ?? default`, keeps the elements it created so it never adds one twice, and is safe to call concurrently. With no active file an icon shows "No active file to show a Git/Sync/File Recovery diff for".
  - It runs after settings load, when the workspace layout is ready, and on every `active-leaf-change`, because Obsidian has no event for Obsidian Git or Sync starting up or being switched on. `onunload` removes the icons.

### 3. Settings tab
- **`src/settings.ts`**: a "Ribbon icons" heading and three toggles (Git diff, Sync diff, File Recovery diff), each with a description of its default rule. They show the effective state (the default rule is worked out asynchronously, so the toggles are set once it resolves), store the user's choice, save, and update the icons at once. Opening the tab also refreshes the icons.

### Deviation from the plan
The plan's `isSyncOn()` checked only that the core Sync plugin is enabled. In a fresh Obsidian vault with no Sync account that plugin is already enabled, so the Sync icon would have shown for people who don't use Sync. It now also requires the vault to be connected to a remote vault (`instance.vaultId` is set), which is what "Obsidian Sync is on" means in practice. The plan document was left as approved.

## Verification & Test Results

### Automated Tests
Ran `node scratch/test_ribbon_icon_toggles.js` (36 checks, all **Passed**):
- Default rule: Git repo and Sync detection (including Obsidian Git still starting, a `.git` folder without Obsidian Git, and Sync enabled but not connected): **Passed**
- With nothing set only File Recovery shows; with a Git repo and Sync all three show with the right icons and tooltips: **Passed**
- An explicit `false` hides an icon whose default is on and an explicit `true` shows one whose default is off: **Passed**
- Repeated and concurrent updates never duplicate an icon; flipping a setting off removes it and back on shows it again: **Passed**
- Each icon opens the right view for the active file, and shows the right notice with none: **Passed**
- Layout-ready and active-leaf-change handlers pick up Sync turning on and off; `onunload` removes the icons: **Passed**
- The settings tab shows the heading, three toggles and their descriptions, shows effective and saved states, saves choices and updates the icons at once; the existing settings are still shown: **Passed**

### Regression Testing
`scratch/test_ribbon_git_diff_icon.js` (updated so its fake app has the Git icon switched on explicitly, since it no longer always shows), `scratch/test_diff_pane_layout.js` and `scratch/test_brat_release.js`: all **Passed**.

### In-app checks
Run automatically in a throwaway Obsidian 1.13.7 instance, maximized, with a stand-in for Obsidian Git:
- Fresh vault with no `data.json`: only the File Recovery icon shows, even though the core Sync plugin is enabled: **Passed**
- Making Obsidian Git look present and moving to another note adds the Git icon; connecting the vault to a remote vault adds the Sync icon; removing both takes them away again: **Passed**
- The settings tab shows the "Ribbon icons" heading and the three toggles; switching each toggle changed the ribbon at once and `data.json` stored `ribbonGit: true`, `ribbonSync: false`, `ribbonRecovery: true`: **Passed**
- Hiding the File Recovery icon and reloading Obsidian kept it hidden: **Passed**

## Manual Verification
Not automated, because they need real Obsidian Git or Obsidian Sync:
1. In a vault with the real Obsidian Git plugin and a repository, confirm the Git icon shows by default, and that `gitReady` or the `.git` check is what makes it appear (the plugin could not be installed in the test setup).
2. With a real Obsidian Sync subscription, connect a vault and confirm the Sync icon appears by default after the next note change or when the settings tab is opened.
3. Check the three icons look right in the ribbon in light and dark themes.

## Follow-ups
- There is no "reset to default" control: a saved `true` or `false` stays until the key is removed from `data.json`.
- The icons update on layout ready, on switching notes and when the settings tab opens, so enabling Obsidian Git or connecting Sync may take effect on the next of those events.
