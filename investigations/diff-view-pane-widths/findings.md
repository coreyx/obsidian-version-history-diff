# Findings: Git diff view middle pane is squeezed and there are no resize handles

## Problem
In the Git Diff view the middle (diff) pane is small while the left and right version lists are wider than they need to be. There is no way to drag the panes to resize them. The File Recovery view did not appear to show the problem. The Sync view could not be compared because the reporter does not use Obsidian Sync.

## Investigation
- Read the three views (`src/abstract_diff_view.ts`, `src/git_diff_view.ts`, `src/recovery_diff_view.ts`) and `src/styles.scss`. All three share one layout: a flex row `.modal-content` holding a list container, the diff container, and a second list container.
- Searched `src/` for resize, drag, handle and splitter code: none exists in any view, so no view has resize handles. The File Recovery view only looks better because its lists are narrower.
- Reproduced in a throwaway Obsidian 1.13.7 instance (window 1920 px wide, modal at 80vw = 1536 px) with stand-in Git and File Recovery histories and the real built plugin. A first attempt at 1024 px wide was discarded: the window was smaller than the reporter's, and stale modals had also contaminated one measurement. The numbers below come from a clean re-run after a reload, one modal at a time.
- Measured pane widths in px (left list / diff / right list), plus the width each list would take unwrapped:

| Case | Left list | Diff pane | Right list | List unwrapped |
|---|---|---|---|---|
| Git, very short messages | 128 | 1246 | 128 | 116 |
| Git, typical messages with refs | 490 | 521 | 490 | 478 |
| Git, long messages with refs | 701 | 99 | 701 | 689 |
| File Recovery (date text only) | 218 | 1067 | 218 | 206 |

## Root Cause(s)
1. **The lists size themselves to their content.** `.diff .sync-history-list-container` sets only `flex-shrink: unset; overflow: scroll` (`src/styles.scss`, the `.sync-history-list-container` rule near line 441). With no `flex-basis` or `width`, each list's basis is its unwrapped content width, so a long commit message or a refs line widens it. The measured list widths track the unwrapped width almost exactly (for example 689 unwrapped gives 701 laid out).
2. **The diff pane cannot push back.** Obsidian's own stylesheet gives `.sync-history-content-container` `width: 0; flex: 1 1 auto`, so its basis is 0. The plugin only adds padding and a radius to it (`src/styles.scss`, near line 435). With a basis of 0 it can shrink no further and only receives whatever the two lists leave over, down to its padding alone. The Obsidian rule is app CSS, not in this repository.
3. **Git items are much wider than File Recovery items.** `appendGitVersions` in `src/git_diff_view.ts` renders a commit message, date, time, author, hash and refs per item. `appendRecoveryVersions` in `src/recovery_diff_view.ts` renders one date line. So the effect is strongest in the Git view, and likely appears in the Sync view whenever its entries are wide too (not tested).
4. **No resize handles exist.** Nothing in `src/` implements dragging; the layout is fixed by CSS alone. This is a missing capability, not a regression.

```mermaid
flowchart LR
  A[Long commit message / refs] --> B[List max-content width grows]
  B --> C[flex-basis auto uses that width]
  C --> D[Both lists take space first]
  E[Diff pane basis is 0 from Obsidian CSS] --> F[Diff pane gets only leftover space]
  D --> F
```

## Recommended Fix
- Give the list containers a bounded basis that does not depend on their content (for example a fixed share of the modal with `min-width`/`max-width`) and let their text wrap or truncate, and give the diff pane `flex: 1 1 0` with `min-width: 0` so it takes the remaining space.
- Resize handles are a separate feature: draggable splitters between the three panes, probably with the widths remembered in the plugin settings. Whether to build them is the reporter's decision; a sensible default width alone may remove most of the need.
- Check the fix at several window widths (including maximized) and on the Sync view, which could not be tested here.
