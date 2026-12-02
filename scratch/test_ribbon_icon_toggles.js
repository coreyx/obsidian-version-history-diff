// Regression check for spec/ribbon-icon-toggles.
// Bundles src/main.ts (and src/settings.ts) against a stub `obsidian` module
// and drives the plugin with a fake app, since the real module only exists
// inside Obsidian.
// Run: node scratch/test_ribbon_icon_toggles.js
const esbuild = require('esbuild');
const path = require('path');

/** Stub of the parts of the `obsidian` API that src/ imports at runtime. */
const OBSIDIAN_STUB = `
	export const notices = [];
	export const opened = [];
	export const Platform = { isMobile: false };
	export class Plugin {
		constructor(app) {
			this.app = app; this.ribbon = []; this.commands = []; this.events = [];
			this.saved = [];
		}
		addCommand(c) { this.commands.push(c); return c; }
		addRibbonIcon(icon, title, cb) {
			const el = { icon, title, cb, removed: false, remove() { this.removed = true; } };
			this.ribbon.push(el);
			return el;
		}
		registerEvent(ref) { this.events.push(ref); }
		addSettingTab() {}
		async loadData() { return globalThis.__data || {}; }
		async saveData(d) { this.saved.push(JSON.parse(JSON.stringify(d))); }
	}
	export class Notice { constructor(msg) { notices.push(msg); } }
	const anyEl = () => new Proxy(function () {}, { get: () => anyEl(), apply: () => anyEl() });
	export class Modal {
		constructor(app) { this.app = app; this.modalEl = anyEl(); this.contentEl = anyEl(); this.containerEl = anyEl(); this.scope = anyEl(); }
		open() { opened.push(this.constructor.name); }
		close() {}
	}
	export class PluginSettingTab { constructor(app, plugin) { this.app = app; this.plugin = plugin; this.containerEl = globalThis.__container; } }
	export class Setting {
		constructor(el) { this.el = el; globalThis.__settings.push(this); }
		setName(n) { this.name = n; return this; }
		setDesc(d) { this.desc = d; return this; }
		setHeading() { this.heading = true; return this; }
		addToggle(cb) {
			const t = {
				value: false,
				setValue(v) { this.value = v; return this; },
				onChange(fn) { this.fn = fn; return this; },
			};
			cb(t); this.toggle = t; return this;
		}
		addDropdown(cb) { const d = { addOption() { return d; }, setValue() { return d; }, onChange() { return d; } }; cb(d); return this; }
		addText(cb) { const t = { setPlaceholder() { return t; }, setValue() { return t; }, onChange() { return t; } }; cb(t); return this; }
	}
	export class Component {}
	export const MarkdownRenderer = {};
	export const sanitizeHTMLToDom = () => null;
	export const setTooltip = () => {};
	export class TFile {}
	export class App {}
`;

const stubPlugin = {
	name: 'obsidian-stub',
	setup(build) {
		build.onResolve({ filter: /^obsidian$/ }, () => ({ path: 'obsidian', namespace: 'stub' }));
		build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: OBSIDIAN_STUB, loader: 'js' }));
	},
};

let failures = 0;
function check(name, ok) {
	console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}`);
	if (!ok) failures++;
}

/** Bundles one entry point and returns its exports plus the stub's recorders. */
async function bundle(entry) {
	const result = await esbuild.build({
		entryPoints: [path.join(__dirname, '..', 'src', entry)],
		bundle: true, write: false, format: 'cjs', platform: 'node',
		plugins: [stubPlugin], logLevel: 'silent',
	});
	const mod = { exports: {} };
	new Function('module', 'exports', 'require', result.outputFiles[0].text +
		';module.exports.__stub = typeof opened === "undefined" ? null : { notices, opened };')(mod, mod.exports, require);
	return mod.exports;
}

(async () => {
	const main = await bundle('main.ts');
	const Settings = (await bundle('settings.ts')).default;
	const Plugin = main.default;
	const { notices, opened } = main.__stub;
	const activeFile = { path: 'note.md', basename: 'note' };

	/** Builds a loaded plugin with a configurable fake app and saved data. */
	async function load({ git = false, gitDir = false, gitReady, sync = false, syncConnected = sync, data, file = activeFile } = {}) {
		globalThis.__data = data;
		const gitPlugin = git ? { gitReady } : undefined;
		const p = new Plugin({
			workspace: {
				getActiveFile: () => file,
				onLayoutReady: (fn) => { p.layoutReadyFn = fn; },
				on: (name, fn) => { p.leafFn = fn; return { name, fn }; },
			},
			plugins: { plugins: git ? { 'obsidian-git': gitPlugin } : {} },
			internalPlugins: { plugins: { sync: { enabled: sync, instance: { vaultId: syncConnected ? 'remote-vault' : null } } } },
			vault: { adapter: { exists: async (f) => gitDir && f === '.git' } },
		});
		await p.onload();
		if (p.layoutReadyFn) await p.layoutReadyFn();
		return p;
	}
	const live = (p) => p.ribbon.filter((r) => !r.removed).map((r) => r.icon).sort();

	// --- TASK-2: detection helpers and default rule
	let p = await load();
	check('2a. no Obsidian Git: not a Git repo', (await p.isGitRepo()) === false);
	p = await load({ git: true, gitReady: true });
	check('2b. Obsidian Git with gitReady: a Git repo', (await p.isGitRepo()) === true);
	p = await load({ git: true, gitReady: false, gitDir: true });
	check('2c. Obsidian Git still starting but .git exists: a Git repo', (await p.isGitRepo()) === true);
	p = await load({ git: true, gitReady: false, gitDir: false });
	check('2d. Obsidian Git enabled but no repository: not a Git repo', (await p.isGitRepo()) === false);
	p = await load({ gitDir: true });
	check('2e. a .git folder without Obsidian Git: not a Git repo', (await p.isGitRepo()) === false);
	p = await load({ sync: true });
	check('2f. isSyncOn follows the Sync plugin', p.isSyncOn() === true && (await load()).isSyncOn() === false);
	p = await load({ sync: true, syncConnected: false });
	check('2f2. Sync plugin enabled but vault not connected: not "on" (the core plugin is on in every new vault)', p.isSyncOn() === false);
	const d = await (await load({ git: true, gitReady: true, sync: true })).defaultRibbonState();
	const d0 = await (await load()).defaultRibbonState();
	check('2g. default rule: Git/Sync follow the environment, Recovery always on',
		d.ribbonGit && d.ribbonSync && d.ribbonRecovery && !d0.ribbonGit && !d0.ribbonSync && d0.ribbonRecovery);

	// --- TASK-1: settings default to "follow the default rule"
	p = await load();
	check('1. ribbon settings default to null',
		p.settings.ribbonGit === null && p.settings.ribbonSync === null && p.settings.ribbonRecovery === null);

	// --- TASK-3: icons follow settings, falling back to the default rule
	p = await load();
	check('3a. non-Git vault, Sync off, nothing set: only File Recovery shows',
		JSON.stringify(live(p)) === JSON.stringify(['history']));
	p = await load({ git: true, gitReady: true, sync: true });
	check('3b. Git repo and Sync on: all three show, with the right icons and tooltips',
		JSON.stringify(live(p)) === JSON.stringify(['git-compare', 'history', 'refresh-cw']) &&
		p.ribbon.find((r) => r.icon === 'refresh-cw').title === 'Show Sync diff view for active file' &&
		p.ribbon.find((r) => r.icon === 'history').title === 'Show File Recovery diff view for active file');
	p = await load({ git: true, gitReady: true, data: { ribbonRecovery: false, ribbonGit: false } });
	check('3c. an explicit false hides an icon whose default is on',
		JSON.stringify(live(p)) === JSON.stringify([]));
	p = await load({ data: { ribbonGit: true, ribbonSync: true } });
	check('3d. an explicit true shows an icon whose default is off',
		JSON.stringify(live(p)) === JSON.stringify(['git-compare', 'history', 'refresh-cw']));
	p = await load();
	await p.updateRibbonIcons(); await p.updateRibbonIcons();
	check('3e. repeated updates never duplicate an icon', p.ribbon.length === 1);
	p.settings.ribbonRecovery = false;
	await p.updateRibbonIcons();
	check('3f. flipping a setting off removes the icon that was shown',
		live(p).length === 0 && p.ribbon[0].removed === true);
	p.settings.ribbonRecovery = true;
	await p.updateRibbonIcons();
	check('3g. flipping it back on shows it again (as a new icon)',
		JSON.stringify(live(p)) === JSON.stringify(['history']) && p.ribbon.length === 2);
	await Promise.all([p.updateRibbonIcons(), p.updateRibbonIcons(), p.updateRibbonIcons()]);
	check('3h. concurrent updates do not duplicate icons', live(p).length === 1);

	// click handlers
	p = await load({ git: true, gitReady: true, sync: true });
	for (const [icon, view] of [['git-compare', 'GitDiffView'], ['refresh-cw', 'SyncDiffView'], ['history', 'RecoveryDiffView']]) {
		notices.length = 0; opened.length = 0;
		p.ribbon.find((r) => r.icon === icon).cb();
		check(`3i. ${icon} opens ${view} for the active file`,
			opened.length === 1 && opened[0] === view && notices.length === 0);
	}
	p = await load({ git: true, gitReady: true, sync: true, file: null });
	for (const [icon, label] of [['git-compare', 'Git'], ['refresh-cw', 'Sync'], ['history', 'File Recovery']]) {
		notices.length = 0; opened.length = 0;
		p.ribbon.find((r) => r.icon === icon).cb();
		check(`3j. ${icon} with no active file shows a notice and opens nothing`,
			opened.length === 0 && notices[0] === `No active file to show a ${label} diff for`);
	}

	// --- TASK-4: re-evaluating when the workspace is ready or the leaf changes
	p = await load();
	check('4a. onLayoutReady and active-leaf-change handlers are registered',
		typeof p.layoutReadyFn === 'function' && p.events.length === 1 && p.events[0].name === 'active-leaf-change');
	p.app.internalPlugins.plugins.sync.enabled = true;
	p.app.internalPlugins.plugins.sync.instance.vaultId = 'remote-vault';
	await p.leafFn();
	check('4b. turning Sync on is picked up on the next active-leaf-change',
		JSON.stringify(live(p)) === JSON.stringify(['history', 'refresh-cw']));
	p.app.internalPlugins.plugins.sync.instance.vaultId = null;
	await p.layoutReadyFn();
	check('4c. turning Sync off is picked up when the layout is ready',
		JSON.stringify(live(p)) === JSON.stringify(['history']));
	p.onunload();
	check('4d. onunload removes the icons', live(p).length === 0);

	// --- TASK-5: settings tab toggles
	const anyEl = () => new Proxy(function () {}, { get: () => anyEl(), apply: () => anyEl() });
	globalThis.__container = anyEl();
	const tick = () => new Promise((r) => setTimeout(r, 20));
	/** Opens the settings tab for a plugin and returns its three ribbon toggles. */
	async function openTab(pl) {
		globalThis.__settings = [];
		new Settings(pl.app, pl).display();
		await tick();
		const byName = (n) => globalThis.__settings.find((s) => s.name === n);
		return { git: byName('Git diff'), sync: byName('Sync diff'), rec: byName('File Recovery diff'),
			heading: globalThis.__settings.find((s) => s.name === 'Ribbon icons') };
	}
	p = await load({ git: true, gitReady: true });
	let t = await openTab(p);
	check('5a. a "Ribbon icons" heading and the three toggles are shown',
		t.heading && t.heading.heading && t.git && t.sync && t.rec);
	check('5b. toggles show the effective state: Git on, Sync off, File Recovery on',
		t.git.toggle.value === true && t.sync.toggle.value === false && t.rec.toggle.value === true);
	check('5c. each description states its default rule',
		/Git repository/.test(t.git.desc) && /Obsidian Sync is on/.test(t.sync.desc) && /On by default\./.test(t.rec.desc));
	await t.sync.toggle.fn(true);
	check('5d. switching Sync on stores true, saves, and shows the icon at once',
		p.settings.ribbonSync === true && p.saved.at(-1).ribbonSync === true && live(p).includes('refresh-cw'));
	await t.git.toggle.fn(false);
	check('5e. switching Git off stores false, saves, and removes the icon at once',
		p.settings.ribbonGit === false && p.saved.at(-1).ribbonGit === false && !live(p).includes('git-compare'));
	t = await openTab(p);
	check('5f. reopening the tab shows the saved choices',
		t.git.toggle.value === false && t.sync.toggle.value === true);
	p = await load({ data: { ribbonRecovery: false } });
	t = await openTab(p);
	check('5g. a saved false overrides the default-on rule in the tab', t.rec.toggle.value === false);
	p = await load();
	p.app.internalPlugins.plugins.sync.enabled = true;
	p.app.internalPlugins.plugins.sync.instance.vaultId = 'remote-vault';
	t = await openTab(p);
	await tick();
	check('5h. opening the tab refreshes the icons, so Sync turned on since the last check shows',
		live(p).includes('refresh-cw') && t.sync.toggle.value === true);

	// --- existing settings are still built alongside the new ones
	p = await load();
	await openTab(p);
	const names = globalThis.__settings.map((x) => x.name);
	check('6. the existing settings are still shown',
		['Diff style', 'Output format', 'Match words threshold', 'Colour blindness'].every((n) => names.includes(n)));

	globalThis.__data = undefined;
	process.exit(failures ? 1 : 0);
})();
