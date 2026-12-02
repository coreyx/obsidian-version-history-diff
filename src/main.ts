import { Command, Notice, Plugin, TFile } from 'obsidian';
import type { OpenSyncHistorySettings } from './interfaces';
import OpenSyncHistorySettingTab from './settings';
import DiffUtils from './diff_utils';
import SyncDiffView from './diff_view';
import RecoveryDiffView from './recovery_diff_view';
import GitDiffView from './git_diff_view';
import { clampFractions, DEFAULT_PANE_FRACTION } from './pane_sizing';

const DEFAULT_SETTINGS: OpenSyncHistorySettings = {
	//context: '3',
	diffStyle: 'word',
	matchWordsThreshold: 0.25,
	colorBlind: false,
	outputFormat: 'line-by-line',
	leftPaneFraction: DEFAULT_PANE_FRACTION,
	rightPaneFraction: DEFAULT_PANE_FRACTION,
	ribbonGit: null,
	ribbonSync: null,
	ribbonRecovery: null,
};

export default class OpenSyncHistoryPlugin extends Plugin {
	//@ts-ignore
	settings: OpenSyncHistorySettings;
	diff_utils = new DiffUtils(this, this.app);

	addCommand = (command: Command): Command => {
		const commandName = command.name;
		const newCommand = super.addCommand(command);
		newCommand.name = 'Version history diff: ' + commandName;
		return newCommand;
	};

	openGitDiffModal(file: TFile): void {
		if (this.app.plugins.plugins['obsidian-git']) {
			new GitDiffView(this, this.app, file).open();
		} else {
			new Notice('Obsidian Git is not enabled');
		}
	}

	openRecoveryDiffModal(file: TFile): void {
		new RecoveryDiffView(this, this.app, file).open();
	}

	openDiffModal(file: TFile): void {
		new SyncDiffView(this, this.app, file).open();
	}

	giveCallback(
		fn: (file: TFile) => Promise<void> | void
	): Command['checkCallback'] {
		return (checking: boolean): boolean => {
			const tfile: TFile | null = this.app.workspace.getActiveFile();
			if (tfile) {
				if (!checking) {
					fn(tfile);
				}
				return true;
			} else {
				return false;
			}
		};
	}

	returnDiffCommand(): Command {
		return {
			id: 'open-sync-diff-view',
			name: 'Show Sync diff view for active file',
			checkCallback: this.giveCallback(this.openDiffModal.bind(this)),
		};
	}

	returnRecoveryDiffCommand(): Command {
		return {
			id: 'open-recovery-diff-view',
			name: 'Show File Recovery diff view for active file',
			checkCallback: this.giveCallback(
				this.openRecoveryDiffModal.bind(this)
			),
		};
	}

	returnGitDiffCommand(): Command {
		return {
			id: 'open-git-diff-view',
			name: 'Show Git Diff view for active file',
			checkCallback: this.giveCallback(this.openGitDiffModal.bind(this)),
		};
	}

	async onload() {
		console.log('loading Version History Diff plugin');

		// if (this.app.internalPlugins.plugins.sync.enabled) {
		this.addCommand(this.returnDiffCommand());
		// }
		this.addCommand(this.returnRecoveryDiffCommand());
		// if (this.app.plugins.getPlugin('obsidian-git')) {
		this.addCommand(this.returnGitDiffCommand());
		// }

		// Ribbon shortcut for the Git diff command. Unlike the command palette,
		// a ribbon icon can't be hidden when unavailable, so tell the user why
		// nothing happened when there's no active file.
		this.addRibbonIcon(
			'git-compare',
			'Show Git Diff view for active file',
			() => {
				const file = this.app.workspace.getActiveFile();
				if (file) {
					this.openGitDiffModal(file);
				} else {
					new Notice('No active file to show a Git diff for');
				}
			}
		);

		await this.loadSettings();

		this.addSettingTab(new OpenSyncHistorySettingTab(this.app, this));
	}

	onunload() {
		console.log('unloading Version History Diff plugin');
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData()
		);
		// data.json can be edited by hand; keep the layout within its limits
		const { left, right } = clampFractions(
			this.settings.leftPaneFraction,
			this.settings.rightPaneFraction
		);
		this.settings.leftPaneFraction = left;
		this.settings.rightPaneFraction = right;
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
