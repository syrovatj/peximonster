/**
 * Board layout, ported from the old solution's `computeSquare()`
 * (Peximonster_bckp/src/lib/game.js).
 *
 * Given a board's pixel size and a card count, pick the integer
 * rows/cols grid whose squares are as large as possible while still
 * fitting entirely inside the board (no scrolling).
 */

export function computeSquare(x, y, n) {
	const ratio = x / y;
	const ncols_float = Math.sqrt(n * ratio);
	const nrows_float = n / ncols_float;

	// Find best option filling the whole height
	let nrows1 = Math.ceil(nrows_float);
	let ncols1 = Math.ceil(n / nrows1);
	while (nrows1 * ratio < ncols1) {
		nrows1++;
		ncols1 = Math.ceil(n / nrows1);
	}
	const cell_size1 = y / nrows1;

	// Find best option filling the whole width
	let ncols2 = Math.ceil(ncols_float);
	let nrows2 = Math.ceil(n / ncols2);
	while (ncols2 < nrows2 * ratio) {
		ncols2++;
		nrows2 = Math.ceil(n / ncols2);
	}
	const cell_size2 = x / ncols2;

	// Find the best values
	if (cell_size1 < cell_size2) {
		return { rows: nrows2, cols: ncols2, size: cell_size2 };
	}
	return { rows: nrows1, cols: ncols1, size: cell_size1 };
}

/**
 * Tile layout for a board of `w` x `h` px showing `n` square tiles
 * with `gap` px between them.
 *
 * Returns `{ rows, cols, tile }` where `tile` is the square side in px.
 * The tile is shrunk to fit all `n` tiles in the board, but never below
 * `minSize`: below the floor the tile stays at `minSize`, columns are
 * reduced to what fits the width, and extra rows scroll vertically.
 * Returns null when there is nothing to lay out.
 */
export function computeTileLayout(w, h, n, { gap = 4, minSize = 48 } = {}) {
	if (!w || !h || !n) return null;

	const { rows, cols, size } = computeSquare(w, h, n);
	// `size` is the cell footprint (including its share of the gap), so
	// the actual tile is the smaller of the width/height allowances.
	const tile = Math.floor(
		Math.min((w - (cols - 1) * gap) / cols, (h - (rows - 1) * gap) / rows),
	);
	if (tile >= minSize) {
		return { rows, cols, tile, size };
	}
	const flooredCols = Math.max(1, Math.floor((w + gap) / (minSize + gap)));
	return { rows: Math.ceil(n / flooredCols), cols: flooredCols, tile: minSize, size };
}
