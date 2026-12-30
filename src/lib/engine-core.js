/**
 * Pieces shared by both game engines.
 *
 * An "engine" here is a plain module that owns the rules of one game mode:
 * it holds state, accepts actions, and reports which sounds the view should
 * play. It never touches the DOM, Howler, Svelte or setTimeout — the view
 * schedules the delays, the engine only decides what happens when they fire.
 *
 * Every action returns `{ state, effects }`, where `effects` is the list of
 * sounds to play ('word' | 'success' | 'fail'). Keeping sounds as data (rather
 * than calling `sounds.playWord()` from in here) is what makes the engines
 * testable under plain `node --test`.
 */

/** The two hard-coded players. Names double as DOM ids in the score header. */
export function defaultPlayers() {
	return [
		{ name: 'Black', score: 0, fontColor: 'white' },
		{ name: 'White', score: 0, fontColor: 'black' },
	];
}

/**
 * Build a card/image descriptor from a deck row `[key, text, startMs, endMs]`.
 * `key` is the stable slug shared by the image filename and the audio sprite.
 */
export function cardFrom(deck, key, text) {
	const k = String(key).trim();
	return { key: k, text: String(text).trim(), src: `${deck.images}${k}.jpg` };
}