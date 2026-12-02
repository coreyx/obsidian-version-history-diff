// Regression check for spec/ribbon-git-diff-icon.
// Bundles src/main.ts against a stub `obsidian` module and drives the plugin
// with a fake app, since the real module only exists inside Obsidian.
// Run: node scratch/test_ribbon_git_diff_icon.js
const esbuild = require('esbuild');
const path = require('path');

/** Stub of the parts of the `obsidian` API that src/ imports at runtime. */
const OBSIDIAN_STUB = `
	export const notices = [];
	export const opened = [];
	export class Plugin {
		constructor(app) { this.app = app; this.ribbon = []; this.commands = []; }
		addCommand(c) { this.commands.push(c); return c; }
		addRibbonIcon(icon, title, cb) { this.ribbon.push({ icon, title, cb }); return { remove() {} }; }
		registerEvent() {}
		addSettingTab() {}
		async loadData() { return globalThis.__data || {}; }
		async saveData() {}
	}
	export class Notice { constructor(msg) { notices.push(msg); } }
	const anyEl = () => new Proxy(function () {}, { get: () => anyEl(), apply: () => anyEl() });
	export class Modal {
		constructor(app) { this.app = app; this.modalEl = anyEl(); this.contentEl = anyEl(); this.containerEl = anyEl(); this.scope = anyEl(); }
		open() { opened.push(this.constructor.name); }
		close() {}
	}
	export class PluginSettingTab {}
	export class Setting {}
	export class Component {}
	export const MarkdownRenderer = {};
	export const sanitizeHTMLToDom = () => null;
	export const setTooltip = () => {};
	export class TFile {}
	export class App {}
	export const Platform = { isMobile: false };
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

(async () => {
	const result = await esbuild.build({
		entryPoints: [path.join(__dirname, '..', 'src', 'main.ts')],
		bundle: true,
		write: false,
		format: 'cjs',
		platform: 'node',
		plugins: [stubPlugin],
		logLevel: 'silent',
	});
	// Expose the stub's recording arrays by evaluating the bundle in a sandbox.
	const mod = { exports: {} };
	new Function('module', 'exports', 'require', result.outputFiles[0].text +
		';module.exports.__stub = { notices, opened };')(mod, mod.exports, require);
	const Plugin = mod.exports.default;
	const { notices, opened } = mod.exports.__stub;

	/** Builds a loaded plugin instance with a configurable fake app. */
	async function load({ activeFile, hasGit }) {
		const p = new Plugin({
			workspace: {
				getActiveFile: () => activeFile,
				onLayoutReady: () => {},
				on: (name) => ({ name }),
			},
			plugins: { plugins: hasGit ? { 'obsidian-git': {} } : {} },
			internalPlugins: { plugins: { sync: { instance: {} } } },
			vault: { adapter: { exists: async () => false } },
		});
		// the Git icon only shows by default in a Git repo (see
		// spec/ribbon-icon-toggles); this script tests the icon itself, so
		// switch it on explicitly
		globalThis.__data = Object.assign({ ribbonGit: true }, globalThis.__data);
		await p.onload();
		return p;
	}

	const git = (pl) => pl.ribbon.find((r) => r.icon === 'git-compare');
	let p = await load({ activeFile: { path: 'note.md' }, hasGit: true });
	check('1. addRibbonIcon called once with git-compare and short tooltip',
		p.ribbon.filter((r) => r.icon === 'git-compare').length === 1 &&
		git(p).title === 'Show Git Diff view for active file');

	notices.length = 0; opened.length = 0;
	git(p).cb();
	check('2. active file + obsidian-git opens GitDiffView', opened.length === 1 && notices.length === 0);

	p = await load({ activeFile: { path: 'note.md' }, hasGit: false });
	notices.length = 0; opened.length = 0;
	git(p).cb();
	check('3. no obsidian-git shows "Obsidian Git is not enabled"',
		notices[0] === 'Obsidian Git is not enabled' && opened.length === 0);

	p = await load({ activeFile: null, hasGit: true });
	notices.length = 0; opened.length = 0;
	git(p).cb();
	check('4. no active file shows notice and opens nothing',
		notices[0] === 'No active file to show a Git diff for' && opened.length === 0);

	check('5. existing three commands still registered with prefix',
		p.commands.length === 3 && p.commands.every((c) => c.name.startsWith('Version history diff: ')));

	// pane-fraction settings: defaults, and hand-edited values are clamped on load
	check('6a. pane fractions default to 0.2',
		p.settings.leftPaneFraction === 0.2 && p.settings.rightPaneFraction === 0.2);
	globalThis.__data = { leftPaneFraction: 9, rightPaneFraction: 'x' };
	p = await load({ activeFile: null, hasGit: true });
	check('6b. out-of-range or invalid saved fractions are clamped on load',
		p.settings.leftPaneFraction === 0.4 && p.settings.rightPaneFraction === 0.2);
	globalThis.__data = undefined;

	console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
	process.exit(failures ? 1 : 0);
})();
