---
status: approved
---

# Fix the diff view pane widths and add draggable pane dividers

In the Git (and likely Sync) diff view the two version lists grow to the width of their longest line and squeeze the diff pane, and none of the three views lets you resize the panes. This gives the lists a bounded default width, lets their text wrap, and adds draggable dividers whose positions are remembered.

**Related documents**
- [Investigation findings](../../investigations/diff-view-pane-widths/findings.md)

## User Review Required

> [!IMPORTANT]
> The default pane proportions change for every user of all three views: each version list defaults to 20% of the modal content width (the diff pane takes the rest), instead of whatever width its longest line happens to need. Long commit messages and refs will wrap instead of widening the list.

> [!NOTE]
> The divider positions are saved in the plugin's `data.json` as two numbers (`leftPaneFraction`, `rightPaneFraction`, each a share of the modal width). They are not shown in the settings tab; double-clicking a divider resets both to the defaults.

> [!NOTE]
> The dividers are not shown on mobile, where the existing stacked layout is kept. The Sync view could not be tested in the investigation because it needs Obsidian Sync; it shares this code and CSS with the other two views, but its look is unverified.

## Open Questions

None at this time. Resolved with the user: fix the default widths and add resize handles.

## Proposed Changes

### Sizing logic

#### [NEW] `src/pane_sizing.ts`
- [ ] **TASK-1:** Add pure functions `clampFractions(left, right)` (each list between 10% and 40%, and together at most 70% so the diff pane keeps at least 30%), `fractionFromDrag(startFraction, deltaPx, totalPx, side)` and `DEFAULT_PANE_FRACTION = 0.2`, with a doc comment explaining the limits.

### Settings

#### [MODIFY] `src/interfaces.ts`, `src/main.ts`
- [ ] **TASK-2:** Add `leftPaneFraction` and `rightPaneFraction` (numbers) to `OpenSyncHistorySettings` and to `DEFAULT_SETTINGS` in `src/main.ts` with the default fraction; `loadSettings` already merges defaults, and the loaded values are passed through `clampFractions` so a hand-edited `data.json` can't break the layout.

### Views

#### [MODIFY] `src/abstract_diff_view.ts`
- [ ] **TASK-3:** In the code that appends the three panes to `contentEl`, insert two divider elements (`div.diff-pane-divider`, `role="separator"`, `aria-orientation="vertical"`, `tabindex="0"`) between the left list and the diff pane and between the diff pane and the right list; apply the stored fractions to the list containers as inline `flex: 0 0 <n>%`.
- [ ] **TASK-4:** Wire the dividers: pointer drag (pointer capture, guarded so a missing capture doesn't throw) updates the fraction live through `fractionFromDrag`/`clampFractions`; ArrowLeft/ArrowRight move it by 2%; double-click resets both fractions. Save through `plugin.saveSettings()` on drag end, key release and reset only, not on every move.
- [ ] **TASK-5:** Skip creating the dividers when `Platform.isMobile`.

### Styles

#### [MODIFY] `src/styles.scss`
- [ ] **TASK-6:** In `.diff .sync-history-list-container`, replace the content-sized sizing with a fixed `flex-grow: 0; flex-shrink: 0` and `min-width: 0` (the width itself comes from the inline `flex-basis` of TASK-3), use `overflow-x: hidden; overflow-y: auto`, and add `overflow-wrap: anywhere` to `.sync-history-list-item-header` so long messages, refs and names wrap. Give `.sync-history-content-container` `min-width: 0`.
- [ ] **TASK-7:** Style `.diff-pane-divider`: a narrow (about 6px) column with `cursor: col-resize`, a visible hover/focus/active state using `--background-modifier-border-hover` and `--interactive-accent`, and `touch-action: none`; hide it under `.is-mobile`.

## Verification Plan

### Automated Tests
`scratch/test_diff_pane_layout.js`, run with `node scratch/test_diff_pane_layout.js`. It bundles `src/pane_sizing.ts` with esbuild and checks that:

1. `clampFractions` keeps each side between 0.1 and 0.4, and the pair at most 0.7, for in-range, too-small, too-large and non-finite inputs.
2. `fractionFromDrag` moves the left divider right and the right divider left by the right fraction for a given pixel delta, and never leaves the clamped range.
3. The default fraction is 0.2 and passes through `clampFractions` unchanged.

Re-run `scratch/test_ribbon_git_diff_icon.js` and `scratch/test_brat_release.js` as regression checks.

### Manual Verification
Run these with the `obsidian-plugin-testing` skill in a maximized (at least 1920 px wide) throwaway Obsidian window, using stand-in Git and File Recovery histories as in the investigation:

1. Git view with short, typical and long commit messages plus refs: each list is about 20% of the modal and the diff pane at least 50%, in all three cases (before the fix the long case left the diff pane at 99 px).
2. File Recovery view looks the same as before or better.
3. Drag each divider with the mouse: the pane resizes live and stops at its limits. Reopen the view: the positions are remembered.
4. Focus a divider with Tab and use the arrow keys; double-click it and confirm the defaults return.
5. Resize the window narrower and confirm the diff pane stays usable.
6. If you have Obsidian Sync, open the Sync view and confirm it looks right; this could not be tested here.
