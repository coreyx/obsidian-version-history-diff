import { Command, Notice, Plugin, TFile } from 'obsidian';
import type { OpenSyncHistorySettings } from './interfaces';
import OpenSyncHistorySettingTab from './settings';
import DiffUtils from './diff_utils';
import SyncDiffView from './diff_view';
import RecoveryDiffView from './recovery_diff_view';
import GitDiffView from './git_diff_view';
import { clampFractions, DEFAULT_PANE_FRACTION } from './pane_sizing';

/** The settings keys that switch the three ribbon icons on and off. */
export type RibbonKey = 'ribbonGit' | 'ribbonSync' | 'ribbonRecovery';

/** Appearance and behavior of one ribbon icon. */
interface RibbonIconSpec {
	icon: string;
	title: string;
	/** Names the view in the "no active file" notice. */
	label: string;
	open: (file: TFile) => void;
}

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
	/** The ribbon icons currently shown, so they can be removed again. */
	private ribbonEls: Partial<Record<RibbonKey, HTMLElement>> = {};

	addCommand = (command: Command): Command => {
		const commandName = command.name;
		const newCommand = super.addCommand(command);
		newCommand.name = 'Version history diff: ' + commandName;
		return newCommand;
	};

	/**
	 * Whether the vault is a Git repository that Obsidian Git can work with.
	 * Obsidian Git has to be enabled; its gitReady flag says it found a
	 * repository, but it is still false while the plugin starts up, so a .git
	 * folder at the vault root counts as well.
	 */
	async isGitRepo(): Promise<boolean> {
		const git = this.app.plugins.plugins['obsidian-git'];
		if (!git) {
			return false;
		}
		return (
			git.gitReady === true ||
			(await this.app.vault.adapter.exists('.git'))
		);
	}

	/**
	 * Whether this vault uses Obsidian Sync. The core Sync plugin is enabled
	 * in every new vault whether or not anyone has an account, so being
	 * enabled isn't enough: the vault must also be connected to a remote vault.
	 */
	isSyncOn(): boolean {
		const sync = this.app.internalPlugins.plugins.sync;
		return sync?.enabled === true && !!sync.instance?.vaultId;
	}

	/**
	 * The default visibility of each ribbon icon, used until the user has set
	 * a toggle: the Git icon needs a Git repository, the Sync icon needs
	 * Obsidian Sync, and File Recovery is a core plugin that is always there.
	 */
	async defaultRibbonState(): Promise<Record<RibbonKey, boolean>> {
		return {
			ribbonGit: await this.isGitRepo(),
			ribbonSync: this.isSyncOn(),
			ribbonRecovery: true,
		};
	}

	/**
	 * What each ribbon icon looks like and does. The titles match the command
	 * names (without the "Version history diff: " prefix) so an icon and its
	 * command read the same.
	 */
	private ribbonSpecs(): Record<RibbonKey, RibbonIconSpec> {
		return {
			ribbonGit: {
				icon: 'git-compare',
				title: 'Show Git Diff view for active file',
				label: 'Git',
				open: (file) => this.openGitDiffModal(file),
			},
			ribbonSync: {
				icon: 'refresh-cw',
				title: 'Show Sync diff view for active file',
				label: 'Sync',
				open: (file) => this.openDiffModal(file),
			},
			ribbonRecovery: {
				icon: 'history',
				title: 'Show File Recovery diff view for active file',
				label: 'File Recovery',
				open: (file) => this.openRecoveryDiffModal(file),
			},
		};
	}

	/**
	 * Adds or removes each ribbon icon so it matches the user's toggle, or
	 * the default rule while the toggle is unset. Safe to call at any time
	 * and from several places: the decisions are applied in one synchronous
	 * pass against the icons already shown, so an icon is never added twice.
	 */
	async updateRibbonIcons(): Promise<void> {
		const defaults = await this.defaultRibbonState();
		const specs = this.ribbonSpecs();
		for (const key of Object.keys(specs) as RibbonKey[]) {
			const show = this.settings[key] ?? defaults[key];
			const shown = this.ribbonEls[key];
			if (show && !shown) {
				const { icon, title, label, open } = specs[key];
				// A ribbon icon can't be hidden while unavailable the way a
				// command can, so say why nothing happened without a file.
				this.ribbonEls[key] = this.addRibbonIcon(icon, title, () => {
					const file = this.app.workspace.getActiveFile();
					if (file) {
						open(file);
					} else {
						new Notice(
							`No active file to show a ${label} diff for`
						);
					}
				});
			} else if (!show && shown) {
				shown.remove();
				delete this.ribbonEls[key];
			}
		}
	}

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

		await this.loadSettings();
		await this.updateRibbonIcons();
		// Obsidian Git and Sync can finish starting, or be switched on, after
		// this plugin loads and there is no event for that, so look again once
		// the workspace is ready and whenever the user moves between notes.
		this.app.workspace.onLayoutReady(() => this.updateRibbonIcons());
		this.registerEvent(
			this.app.workspace.on('active-leaf-change', () =>
				this.updateRibbonIcons()
			)
		);

		this.addSettingTab(new OpenSyncHistorySettingTab(this.app, this));
	}

	onunload() {
		console.log('unloading Version History Diff plugin');
		for (const el of Object.values(this.ribbonEls)) {
			el.remove();
		}
		this.ribbonEls = {};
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
