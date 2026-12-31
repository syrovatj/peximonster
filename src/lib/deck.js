/**
 * Deck loading.
 *
 * Deck JSON format (public/data/<gameid>.json):
 * {
 *   "sound_file": "./data/sounds/cz-fruits.mp3",
 *   "images": "./data/cards/ovoce/",
 *   "collection": [["apple", "jablko", 304, 1521], ...]  // [key, text, startMs, endMs]
 * }
 *
 * Turning a deck into cards/items is the game engines' job:
 * see src/lib/engine-memory.js and src/lib/engine-listen.js.
 */

export async function loadDeck(gameId) {
	const response = await fetch(`./data/${gameId}.json`);
	if (!response.ok) {
		throw new Error(`Could not load deck "${gameId}" (${response.status})`);
	}
	return response.json();
}