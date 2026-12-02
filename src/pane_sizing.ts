/**
 * Sizing rules for the two version lists in the diff modals. Kept free of any
 * DOM or Obsidian imports so the limits can be tested on their own.
 *
 * Sizes are fractions (0-1) of the modal content width. The diff pane takes
 * whatever the two lists leave over.
 */

/** Share of the modal width each version list gets until the user drags it. */
export const DEFAULT_PANE_FRACTION = 0.2;

/** Smallest share a list may have; below this its entries become unreadable. */
export const MIN_PANE_FRACTION = 0.1;

/** Largest share a single list may have. */
export const MAX_PANE_FRACTION = 0.4;

/**
 * Largest combined share of both lists, so the diff pane always keeps at
 * least 30% of the modal. Without it two lists at their individual maximum
 * would leave the diff only 20%.
 */
export const MAX_COMBINED_FRACTION = 0.7;

/** Which divider is being dragged: the left list's or the right list's. */
export type PaneSide = 'left' | 'right';

/** Left and right list widths as fractions of the modal content width. */
export interface PaneFractions {
	left: number;
	right: number;
}

/**
 * Clamps one list's fraction into its allowed range.
 * Non-finite input (for example from a hand-edited data.json) falls back to
 * the default instead of propagating NaN into the layout.
 */
function clampOne(value: number): number {
	if (!Number.isFinite(value)) {
		return DEFAULT_PANE_FRACTION;
	}
	return Math.min(MAX_PANE_FRACTION, Math.max(MIN_PANE_FRACTION, value));
}

/**
 * Brings both list fractions into their allowed ranges and makes sure the
 * diff pane keeps its minimum share.
 *
 * @param left - requested left list fraction
 * @param right - requested right list fraction
 * @returns fractions that are each within 0.1-0.4 and sum to at most 0.7
 */
export function clampFractions(left: number, right: number): PaneFractions {
	let l = clampOne(left);
	let r = clampOne(right);
	const excess = l + r - MAX_COMBINED_FRACTION;
	if (excess > 0) {
		// take the excess from the larger list; it is always at least 0.35, so
		// it stays above the minimum after losing at most 0.1
		if (l >= r) {
			l -= excess;
		} else {
			r -= excess;
		}
	}
	return { left: l, right: r };
}

/**
 * Limits a list's fraction so that, together with the other list, the diff
 * pane keeps its minimum share. Used while dragging so the list under the
 * pointer stops at the limit instead of squeezing the other list.
 *
 * @param fraction - the dragged list's requested fraction
 * @param otherFraction - the other list's current fraction
 */
export function capForPair(fraction: number, otherFraction: number): number {
	return Math.max(
		MIN_PANE_FRACTION,
		Math.min(fraction, MAX_COMBINED_FRACTION - otherFraction)
	);
}

/**
 * Works out a list's new fraction while its divider is dragged.
 *
 * @param startFraction - the list's fraction when the drag began
 * @param deltaPx - pointer movement since then, positive to the right
 * @param totalPx - width of the modal content in pixels
 * @param side - the left divider grows its list when dragged right, the
 *   right divider grows its list when dragged left
 * @returns the new fraction, limited to the single-list range; the caller
 *   still passes both lists through {@link clampFractions}
 */
export function fractionFromDrag(
	startFraction: number,
	deltaPx: number,
	totalPx: number,
	side: PaneSide
): number {
	if (!(totalPx > 0)) {
		return clampOne(startFraction);
	}
	const delta = deltaPx / totalPx;
	return clampOne(
		side === 'left' ? startFraction + delta : startFraction - delta
	);
}
