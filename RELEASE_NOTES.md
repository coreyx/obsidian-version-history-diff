# Release notes

## 2.5.0

### Highlights

- **Diff views are easier to read.** The version lists used to grow to fit their longest line, so long commit messages could squeeze the diff down to almost nothing. Each list now takes a fixed share of the window (20% by default) and its text wraps.
- **Resizable panes.** Drag the dividers between the version lists and the diff to resize them. The arrow keys work too, a double-click resets them, and your sizes are remembered. Mobile keeps its existing layout.
- **Ribbon icons for all three views.** Besides the Git diff icon there are now icons for the Sync and File Recovery diffs, and a toggle for each in the plugin settings.
- **Sensible defaults.** Until you change a toggle, the Git icon shows when Obsidian Git is enabled and the vault is a Git repository, the Sync icon shows when the vault is connected to Obsidian Sync, and the File Recovery icon always shows. If you used the 2.4.0 Git icon in a vault that is not a Git repository, switch it on in the settings.

## 2.4.0

### Highlights

- **Ribbon icon for the Git diff view.** A new icon in the left ribbon opens the Git diff view for the active file, the same as the "Show Git Diff view for active file" command. If no note is open, or Obsidian Git isn't enabled, it tells you so with a notice.
- **Install with BRAT.** The README now explains how to install and auto-update this fork through BRAT.
