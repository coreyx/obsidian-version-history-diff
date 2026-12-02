// Regression check for spec/brat-install-and-release.
// Run: node scratch/test_brat_release.js  (after `npm run build` for check 3)
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let failures = 0;
function check(name, ok) {
	console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}`);
	if (!ok) failures++;
}

const pkg = JSON.parse(read('package.json')).version;
const manifest = JSON.parse(read('manifest.json')).version;
const versions = Object.keys(JSON.parse(read('versions.json')));
const newest = versions[versions.length - 1];
check(`1. package.json (${pkg}), manifest.json (${manifest}) and newest versions.json key (${newest}) agree`,
	pkg === manifest && manifest === newest);

const readme = read('README.md');
check('2. README has the fork BRAT URL and BRAT command name',
	readme.includes('https://github.com/coreyx/obsidian-version-history-diff') &&
	/BRAT: Plugins: Add a beta plugin for testing/.test(readme));

const built = ['main.js', 'manifest.json', 'styles.css'].every((f) => fs.existsSync(path.join(root, 'build', f)));
check('3. build/ has main.js, manifest.json and styles.css', built);
check('3b. build/manifest.json matches manifest.json',
	built && read('build/manifest.json') === read('manifest.json'));

process.exit(failures ? 1 : 0);
