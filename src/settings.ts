import {
	App,
	Notice,
	PluginSettingTab,
	Setting,
	ToggleComponent,
} from 'obsidian';
import type OpenSyncHistoryPlugin from './main';
import type { RibbonKey } from './main';

export default class OpenSyncHistorySettingTab extends PluginSettingTab {
	plugin: OpenSyncHistoryPlugin;

	constructor(app: App, plugin: OpenSyncHistoryPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		const { settings } = this.plugin;

		containerEl.empty();

		containerEl.createEl('h2', {
			text: 'Version History Diff (Sync, File Recovery & Git)',
		});

		/*
		new Setting(containerEl)
			.setName('Context')
			.setDesc('How many lines of context shall be included')
			.addText((text) => {
				text.setPlaceholder('3')
					.setValue(settings.context)
					.onChange(async (value) => {
						const num = Number.parseInt(value.trim());
						if (Number.isInteger(num) && num >= 0) {
							settings.context = value.trim();
							await this.plugin.saveSettings();
						} else {
							new Notice(
								'Please enter an integer greater or equal to 0.'
							);
						}
					});
			});
		*/

		new Setting(containerEl)
			.setName('Diff style')
			.setDesc('What difference level shall be shown')
			.addDropdown((el) => {
				el.addOption('word', 'Word difference level')
					.addOption('char', 'Character difference level')
					.setValue(settings.diffStyle)
					.onChange(async (value) => {
						settings.diffStyle = value as 'word' | 'char';
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName('Output format')
			.setDesc(
				'Choose line-by-line or side-by-side (only recommended on bigger screens)'
			)
			.addDropdown((el) => {
				el.addOption('line-by-line', 'line-by-line')
					.addOption('side-by-side', 'side-by-side')
					.setValue(settings.outputFormat)
					.onChange(async (value) => {
						settings.outputFormat = value as
							| 'line-by-line'
							| 'side-by-side';
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl)
			.setName('Match words threshold')
			.setDesc('Similarity threshold for word matching, default is 0.25')
			.addText((text) => {
				text.setPlaceholder('0.25')
					.setValue(settings.matchWordsThreshold.toString())
					.onChange(async (value) => {
						const newValue = value.trim();
						const num = Number.parseFloat(newValue);
						if (Number.isNumber(num) && 0 <= num && num <= 1) {
							settings.matchWordsThreshold =
								Number.parseFloat(newValue);
							await this.plugin.saveSettings();
						} else {
							new Notice('Please enter a float between 0 and 1.');
						}
					});
			});

		new Setting(containerEl)
			.setName('Colour blindness')
			.setDesc('Enable colour-blind mode')
			.addToggle((toggle) => {
				toggle
					.setValue(this.plugin.settings.colorBlind)
					.onChange(async (state) => {
						this.plugin.settings.colorBlind = state;
						await this.plugin.saveSettings();
					});
			});

		this.displayRibbonSettings(containerEl);
	}

	/**
	 * Adds the toggles for the three ribbon icons. Each shows whether its icon
	 * is currently visible, which until the user flips it is decided by a
	 * default rule that can only be worked out asynchronously (it looks for a
	 * .git folder), so the toggles are created first and set afterwards.
	 */
	private displayRibbonSettings(containerEl: HTMLElement): void {
		new Setting(containerEl).setName('Ribbon icons').setHeading();

		const rows: {
			key: RibbonKey;
			name: string;
			desc: string;
			toggle?: ToggleComponent;
		}[] = [
			{
				key: 'ribbonGit',
				name: 'Git diff',
				desc: 'Show a ribbon icon that opens the Git diff view. On by default when Obsidian Git is enabled and this vault is a Git repository.',
			},
			{
				key: 'ribbonSync',
				name: 'Sync diff',
				desc: 'Show a ribbon icon that opens the Sync diff view. On by default when Obsidian Sync is on.',
			},
			{
				key: 'ribbonRecovery',
				name: 'File Recovery diff',
				desc: 'Show a ribbon icon that opens the File Recovery diff view. On by default.',
			},
		];
		for (const row of rows) {
			new Setting(containerEl)
				.setName(row.name)
				.setDesc(row.desc)
				.addToggle((toggle) => {
					row.toggle = toggle;
					toggle.onChange(async (state) => {
						this.plugin.settings[row.key] = state;
						await this.plugin.saveSettings();
						await this.plugin.updateRibbonIcons();
					});
				});
		}

		// show what is really visible now, and bring the icons up to date in
		// case Obsidian Git or Sync changed since the last check
		this.plugin.defaultRibbonState().then((defaults) => {
			for (const row of rows) {
				row.toggle?.setValue(
					this.plugin.settings[row.key] ?? defaults[row.key]
				);
			}
		});
		this.plugin.updateRibbonIcons();
	}
}
