/**
 * Memory game engine — the rules of "flip two cards, keep the pair".
 *
 * Pure logic: no DOM, no audio, no timers. The view renders `state`, forwards
 * clicks to `flip()`, and schedules the mismatch delay itself, calling
 * `resolveMismatch()` when the delay elapses.
 *
 * State shape:
 *   cards    [{ id, key, text, src, flipped, matched }]
 *   players  [{ name, score, fontColor }]
 *   turn     index of the active player
 *   first    index of the first flipped card of the current pair, or null
 *   second   index of the second flipped card of the current pair, or null
 *   phase    'play' | 'mismatch' | 'finished'
 *
 * `phase` is the input lock. Anything other than 'play' means the board is
 * showing feedback and clicks must be ignored — this is what stops a word
 * being scored twice during the 1.5 s delay (see FINDINGS_AND_ROADMAP §4.2).
 */

import { randomSeed, shuffled } from './rng.js';
import { cardFrom, defaultPlayers } from './engine-core.js';

/** How long the two mismatched cards stay face-up. */
export const MISMATCH_DELAY_MS = 1500;

/** Every word becomes a pair of face-down cards. */
function buildCards(deck, seed) {
	const cards = [];
	for (const [key, text] of deck.collection) {
		const base = cardFrom(deck, key, text);
		cards.push({ ...base, id: `${base.key}-1`, flipped: false, matched: false });
		cards.push({ ...base, id: `${base.key}-2`, flipped: false, matched: false });
	}
	return shuffled(cards, seed, 'memory');
}

/** Start a fresh game. Pass `seed` to make the board reproducible. */
export function createGame(deck, { seed = randomSeed() } = {}) {
	return {
		seed,
		cards: buildCards(deck, seed),
		players: defaultPlayers(),
		turn: 0,
		first: null,
		second: null,
		phase: 'play',
	};
}

/** True when every card has been matched. */
export function isFinished(state) {
	return state.cards.length > 0 && state.cards.every((c) => c.matched);
}

/**
 * Flip the card at `index`.
 *
 * Returns `{ state, effects }`, where `effects` lists the sounds to play: a
 * word on every flip, plus 'success' when the pair matched. Clicks the rules
 * reject return the untouched state and no effects, so the caller needs no
 * separate guard.
 */
export function flip(state, index) {
	if (state.phase !== 'play') return { state, effects: [] };

	const card = state.cards[index];
	if (!card || card.flipped || card.matched) return { state, effects: [] };

	const flipUp = (c, i) => (i === index ? { ...c, flipped: true } : c);

	if (state.first === null) {
		return {
			state: { ...state, cards: state.cards.map(flipUp), first: index, second: null },
			effects: ['word'],
		};
	}

	// This is the second card of the pair.
	const firstCard = state.cards[state.first];
	const cards = state.cards.map(flipUp);

	if (firstCard.key !== card.key) {
		// Mismatch: hold both cards face-up until the view calls resolveMismatch().
		return { state: { ...state, cards, second: index, phase: 'mismatch' }, effects: ['word'] };
	}

	// Match: cards stay face-up and the scoring player keeps the turn.
	for (const i of [state.first, index]) cards[i] = { ...cards[i], matched: true };
	const next = {
		...state,
		cards,
		players: state.players.map((p, i) => (i === state.turn ? { ...p, score: p.score + 1 } : p)),
		first: null,
		second: null,
	};
	return {
		state: { ...next, phase: isFinished(next) ? 'finished' : 'play' },
		effects: ['word', 'success'],
	};
}

/**
 * Called by the view once the mismatch delay has elapsed: put the pair back
 * face-down and pass the turn.
 */
export function resolveMismatch(state) {
	if (state.phase !== 'mismatch') return { state, effects: [] };

	const held = new Set([state.first, state.second]);
	const cards = state.cards.map((c, i) => (held.has(i) ? { ...c, flipped: false } : c));

	return {
		state: {
			...state,
			cards,
			turn: (state.turn + 1) % state.players.length,
			first: null,
			second: null,
			phase: 'play',
		},
		effects: [],
	};
}