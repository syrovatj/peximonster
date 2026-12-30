/**
 * Listening game engine — the rules of "hear a word, pick its picture".
 *
 * Pure logic: no DOM, no audio, no timers. Each round shows the target
 * picture plus 3 distractors; the view renders `state`, forwards taps to
 * `answer()`, and schedules the feedback delay itself, calling `advance()`
 * when it elapses.
 *
 * State shape:
 *   items      [{ key, text, src, done }]  every card of the deck
 *   queue      keys still to be asked, in order (the head is the target)
 *   round      the 4 options shown right now
 *   currentKey the word being spoken
 *   results    { key: 'success' | 'fail' } visual feedback for this round
 *   players    [{ name, score, fontColor }]
 *   turn       index of the active player
 *   phase      'answer' | 'feedback' | 'finished'
 *
 * `phase` is the input lock, and `pending` remembers whether the delay that
 * is running ended in a correct or wrong answer — `advance()` needs that to
 * decide between moving on and replaying the same word.
 *
 * NOTE: round selection is a faithful port of the old `nextRound()`, which
 * always asks the head of the queue and never brings a missed word back.
 * Re-queueing misses is a *learning* change (roadmap §4.2), so it is
 * deliberately not bundled into this refactor — see requeueMisses below.
 */

import { randomSeed, shuffled } from './rng.js';
import { cardFrom, defaultPlayers } from './engine-core.js';

/** Delay after a correct answer, before the next word. */
export const CORRECT_DELAY_MS = 1500;
/** Delay after a wrong answer, before the word is replayed. */
export const WRONG_DELAY_MS = 1000;
/** Distractors shown alongside the target. */
export const DISTRACTORS = 3;

/** Build the options for one round: target + distractors, shuffled. */
function buildRound(items, currentKey, seed) {
	const others = shuffled(
		items.filter((i) => i.key !== currentKey),
		seed,
		`distractors:${currentKey}`,
	).slice(0, DISTRACTORS);
	const target = items.find((i) => i.key === currentKey);
	return shuffled([target, ...others], seed, `round:${currentKey}`);
}

/** Start a fresh game. Pass `seed` to make the rounds reproducible. */
export function createGame(deck, { seed = randomSeed() } = {}) {
	const items = shuffled(
		deck.collection.map(([key, text]) => cardFrom(deck, key, text)),
		seed,
		'items',
	).map((c) => ({ ...c, done: false }));

	const queue = items.map((i) => i.key);
	const currentKey = queue[0] ?? '';

	return {
		seed,
		items,
		queue,
		round: currentKey ? buildRound(items, currentKey, seed) : [],
		currentKey,
		results: {},
		players: defaultPlayers(),
		turn: 0,
		phase: currentKey ? 'answer' : 'finished',
		pending: null,
	};
}

/** Index of the player who moves next. */
function nextTurn(state) {
	return (state.turn + 1) % state.players.length;
}

/** True when every word has been answered correctly. */
export function isFinished(state) {
	return state.items.length > 0 && state.items.every((i) => i.done);
}

/**
 * Answer the current round with the picture at `key`.
 *
 * Returns `{ state, effects }`. Clicks are ignored unless the phase is
 * 'answer', so the caller needs no separate guard during the feedback delay.
 */
export function answer(state, key) {
	if (state.phase !== 'answer') return { state, effects: [] };
	if (!state.round.some((c) => c.key === key)) return { state, effects: [] };

	const correct = key === state.currentKey;

	if (!correct) {
		// A wrong answer only marks the picked card (earlier marks in the same
		// round stay visible). The turn passes when the delay elapses.
		return {
			state: {
				...state,
				results: { ...state.results, [key]: 'fail' },
				phase: 'feedback',
				pending: 'wrong',
			},
			effects: ['fail'],
		};
	}

	// Correct: mark the pick 'success' and the other pictures 'fail'.
	const results = {};
	for (const c of state.round) results[c.key] = c.key === key ? 'success' : 'fail';
	const items = state.items.map((i) => (i.key === key ? { ...i, done: true } : i));

	return {
		state: {
			...state,
			items,
			queue: state.queue.filter((k) => k !== key),
			results,
			players: state.players.map((p, i) => (i === state.turn ? { ...p, score: p.score + 1 } : p)),
			phase: 'feedback',
			pending: 'correct',
		},
		effects: ['success'],
	};
}

/**
 * Called by the view once the feedback delay has elapsed. After a correct
 * answer this deals the next round (or finishes); after a wrong one it
 * replays the same word against the same pictures.
 */
export function advance(state) {
	if (state.phase !== 'feedback') return { state, effects: [] };

	if (state.pending === 'wrong') {
		// Same word, same pictures — just replay it to the next player.
		return {
			state: { ...state, turn: nextTurn(state), phase: 'answer', pending: null },
			effects: ['word'],
		};
	}

	const currentKey = state.queue[0] ?? '';
	if (!currentKey) {
		return {
			state: { ...state, round: [], currentKey: '', results: {}, phase: 'finished', pending: null },
			effects: [],
		};
	}

	return {
		state: {
			...state,
			turn: nextTurn(state),
			round: buildRound(state.items, currentKey, state.seed),
			currentKey,
			results: {},
			phase: 'answer',
			pending: null,
		},
		effects: ['word'],
	};
}