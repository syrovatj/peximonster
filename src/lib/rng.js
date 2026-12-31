/**
 * Seeded random number generation.
 *
 * The game logic must be reproducible: two players playing the same deck
 * need to see the same shuffled board. Every shuffle therefore goes through
 * an explicit seed instead of Math.random().
 *
 * Pass no seed and you get a fresh random one (single-player behaviour);
 * pass a seed and the same sequence comes out every time.
 */

/** mulberry32 — small, fast, good enough for shuffling cards. */
function mulberry32(seed) {
	let a = seed >>> 0;
	return function () {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A fresh 32-bit seed. */
export function randomSeed() {
	return Math.floor(Math.random() * 0x100000000) >>> 0;
}

/**
 * Derive an independent seed from a game seed and a salt.
 *
 * Used to give each listening round its own reproducible shuffle without
 * having to carry RNG state around: round 3 of seed 42 always picks the
 * same distractors, no matter what happened in rounds 1 and 2.
 */
export function deriveSeed(seed, salt) {
	let h = 2166136261 ^ (seed >>> 0);
	const text = `:${salt}`;
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

/**
 * Fisher-Yates shuffle driven by an explicit RNG. Returns a new array;
 * the input is left untouched.
 */
export function shuffle(arr, rng) {
	const out = arr.slice();
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** Shuffle `arr` reproducibly from a seed and salt. */
export function shuffled(arr, seed, salt) {
	return shuffle(arr, mulberry32(deriveSeed(seed, salt)));
}