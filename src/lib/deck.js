/**
 * Deck loading + card-model builders shared by both game views.
 *
 * Deck JSON format (public/data/<gameid>.json):
 * {
 *   "sound_file": "./data/sounds/cz-fruits.mp3",
 *   "images": "./data/cards/ovoce/",
 *   "collection": [["apple", "jablko", 304, 1521], ...]  // [key, text, startMs, endMs]
 * }
 */

export async function loadDeck(gameId) {
	const response = await fetch(`./data/${gameId}.json`);
	if (!response.ok) {
		throw new Error(`Could not load deck "${gameId}" (${response.status})`);
	}
	return response.json();
}

export function shuffle(arr) {
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[arr[i], arr[j]] = [arr[j], arr[i]];
	}
	return arr;
}

/** Memory game: every word becomes a pair of face-down cards. */
export function buildMemoryCards(deck) {
	const cards = [];
	for (const [key, text] of deck.collection) {
		const k = key.trim();
		const base = { key: k, text: text.trim(), src: deck.images + k + '.jpg' };
		cards.push({ ...base, id: k + '-1', flipped: false, matched: false });
		cards.push({ ...base, id: k + '-2', flipped: false, matched: false });
	}
	return shuffle(cards);
}

/** Listening game: one card per word, plus a `done` flag. */
export function buildListenItems(deck) {
	const items = deck.collection.map(([key, text]) => {
		const k = key.trim();
		return { key: k, text: text.trim(), src: deck.images + k + '.jpg', done: false };
	});
	return shuffle(items);
}