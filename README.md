# Version History Diff (for Sync and File Recovery Core plugins and Git)

## Note

This plugin uses private APIs, so it may break at any time. Use at your own risk.

## Features

It can 

1. display diffs of the **Sync** 
2. and the **File Recovery** 
3. and **Git** version history for the currently active file, 
   - For this to work, the [Obsidian Git](https://obsidian.md/plugins?id=obsidian-git) plugin needs to be installed.
4. open a selected version in a modal and 
5. render it as either markdown or 
6. plain text and 
7. you can overwrite the file with this version as well. 
8. There is a colour-blind mode
9. And you can switch between `line-by-line` and `side-by-side` view in the settings. The latter is only recommended on bigger screens.
10. There are ribbon icons that open the Git, Sync and File Recovery diff views for the active file. Each can be switched on or off in the settings. Until you change a toggle, the Git icon shows when Obsidian Git is enabled and the vault is a Git repository, the Sync icon shows when the vault is connected to Obsidian Sync, and the File Recovery icon always shows.
11. You can drag the dividers between the version lists and the diff to resize them (arrow keys work too, and a double-click resets them).

The reason for showing you the note before you revert to this state is that the diffs can be misleading.

### Sync Diff example

![Sync Diff changes modal](https://raw.githubusercontent.com/kometenstaub/obsidian-version-history-diff/main/demo/sync-diff.png)

![Sync Diff rendered version](https://raw.githubusercontent.com/kometenstaub/obsidian-version-history-diff/main/demo/sync-diff-2.png)

![Sync Diff plain text version](https://raw.githubusercontent.com/kometenstaub/obsidian-version-history-diff/main/demo/sync-diff-3.png)

### Git Diff example with colour-blind mode

![Git Diff dark mode colourblind mode deletion](https://raw.githubusercontent.com/kometenstaub/obsidian-version-history-diff/main/demo/git-diff-colorblind.png)

![Git Diff light mode colourblind mode addition](https://raw.githubusercontent.com/kometenstaub/obsidian-version-history-diff/main/demo/git-diff-colorblind-light.png)

## Install with BRAT

This fork is not in the Obsidian community plugin directory. You can install and auto-update it with [BRAT](https://github.com/TfTHacker/obsidian42-brat) (Beta Reviewers Auto-update Tester):

1. Install and enable **BRAT** from Settings → Community plugins → Browse.
2. Open the command palette and run **BRAT: Plugins: Add a beta plugin for testing**.
3. Paste the repository URL `https://github.com/coreyx/obsidian-version-history-diff` and confirm. Leave the version on the latest release.
4. Enable **Version History Diff** under Settings → Community plugins.

BRAT checks for new releases on startup and updates the plugin for you.

If you already have the original plugin installed from the community directory, uninstall it first: both use the same plugin id, so BRAT would overwrite it.

## Usage

There are two columns. The chosen version on the right side should be newer than the one on the left side for the diffs to make sense.

I personally find the file recovery diffs better as they are less frequent, but the Sync diffs might be helpful as well.

For *Sync*, it only displays the Sync versions. For *File Recovery* and *Git*, it also shows the current state of the file from disk as latest version.

The Git diff lets you copy the hash by clicking on it. By default, only the first seven characters are copied. `Shift-click` to copy the full hash.

## Contributing

**Please open an issue before you make a PR.**

## Credits

All licenses and attributions can be found in the `esbuild.mjs` file for the code (and therefore in the `main.js` release), the CSS license is in `src/styles.scss`. Should any license/attribution be missing, please let me know, and I will look into it.


Special thanks to @SlRvb for adapting the CSS to Obsidian and making the colour-blind mode and to @Vinzent03 for creating the necessary APIs in the Obsidian Git plugin.
