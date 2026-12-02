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
	async function load({ git = false, gitDir = false, gitReady, sync = false, data, file = activeFile } = {}) {
		globalThis.__data = data;
		const gitPlugin = git ? { gitReady } : undefined;
		const p = new Plugin({
			workspace: {
				getActiveFile: () => file,
				onLayoutReady: (fn) => { p.layoutReadyFn = fn; },
				on: (name, fn) => { p.leafFn = fn; return { name, fn }; },
			},
			plugins: { plugins: git ? { 'obsidian-git': gitPlugin } : {} },
			internalPlugins: { plugins: { sync: { enabled: sync, instance: {} } } },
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
	const d = await (await load({ git: true, gitReady: true, sync: true })).defaultRibbonState();
	const d0 = await (await load()).defaultRibbonState();
	check('2g. default rule: Git/Sync follow the environment, Recovery always on',
		d.ribbonGit && d.ribbonSync && d.ribbonRecovery && !d0.ribbonGit && !d0.ribbonSync && d0.ribbonRecovery);

	globalThis.__data = undefined;
	process.exit(failures ? 1 : 0);
})();
