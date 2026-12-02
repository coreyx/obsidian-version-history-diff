// Regression check for spec/diff-pane-layout (sizing logic).
// Run: node scratch/test_diff_pane_layout.js
const esbuild = require('esbuild');
const path = require('path');

let failures = 0;
function check(name, ok) {
	console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}`);
	if (!ok) failures++;
}
const near = (a, b) => Math.abs(a - b) < 1e-9;

(async () => {
	const result = await esbuild.build({
		entryPoints: [path.join(__dirname, '..', 'src', 'pane_sizing.ts')],
		bundle: true, write: false, format: 'cjs', platform: 'node', logLevel: 'silent',
	});
	const mod = { exports: {} };
	new Function('module', 'exports', result.outputFiles[0].text)(mod, mod.exports);
	const { clampFractions, fractionFromDrag, capForPair, DEFAULT_PANE_FRACTION } = mod.exports;

	const inRange = clampFractions(0.2, 0.3);
	check('1a. in-range values pass through', near(inRange.left, 0.2) && near(inRange.right, 0.3));
	const tooSmall = clampFractions(0, -1);
	check('1b. too small is raised to 0.1', near(tooSmall.left, 0.1) && near(tooSmall.right, 0.1));
	const tooBig = clampFractions(0.9, 0.9);
	check('1c. too large is capped, pair sums to at most 0.7',
		tooBig.left <= 0.4 + 1e-9 && tooBig.right <= 0.4 + 1e-9 && tooBig.left + tooBig.right <= 0.7 + 1e-9);
	const asym = clampFractions(0.4, 0.35);
	check('1d. over-sum takes the excess from the larger list, both stay >= 0.1',
		near(asym.left + asym.right, 0.7) && asym.left >= 0.1 && asym.right >= 0.1 && near(asym.right, 0.35));
	const bad = clampFractions(NaN, Infinity);
	check('1e. non-finite input falls back to the default',
		near(bad.left, DEFAULT_PANE_FRACTION) && near(bad.right, DEFAULT_PANE_FRACTION));

	check('2a. left divider dragged right grows its list', near(fractionFromDrag(0.2, 100, 1000, 'left'), 0.3));
	check('2b. right divider dragged left grows its list', near(fractionFromDrag(0.2, -100, 1000, 'right'), 0.3));
	check('2c. drags stay within 0.1-0.4',
		near(fractionFromDrag(0.2, 5000, 1000, 'left'), 0.4) && near(fractionFromDrag(0.2, -5000, 1000, 'left'), 0.1));
	check('2d. zero width leaves the fraction unchanged', near(fractionFromDrag(0.25, 50, 0, 'left'), 0.25));

	check('2e. capForPair stops a list where the diff pane would drop below 30%',
		near(capForPair(0.4, 0.4), 0.3) && near(capForPair(0.25, 0.2), 0.25) && near(capForPair(0.0, 0.4), 0.1));

	const d = clampFractions(DEFAULT_PANE_FRACTION, DEFAULT_PANE_FRACTION);
	check('3. default is 0.2 and survives clamping', near(DEFAULT_PANE_FRACTION, 0.2) && near(d.left, 0.2) && near(d.right, 0.2));

	process.exit(failures ? 1 : 0);
})();
