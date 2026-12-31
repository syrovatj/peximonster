/**
 * Tests for the game engines.
 *
 * These pin down the rules as they behaved in the old view components, plus
 * the two fixes the refactor makes possible: the input lock during feedback
 * delays, and reproducible shuffling from a seed.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as memory from '../src/lib/engine-memory.js';
import * as listen from '../src/lib/engine-listen.js';
import { deriveSeed, shuffle } from '../src/lib/rng.js';
import { roomSeed } from '../src/lib/net.js';

/** A minimal deck: four words, no audio timings needed by the engines. */
const DECK = {
	images: './data/cards/test/',
	collection: [
		['apple', 'jablko', 0, 100],
		['pear', 'hruška', 100, 200],
		['plum', 'švestka', 200, 300],
		['lemon', 'citron', 300, 400],
	],
};

/** Index of the card whose key is `key` and which is not yet matched. */
function indexOfUnmatched(state, key) {
	return state.cards.findIndex((c) => c.key === key && !c.matched);
}

test('memory: creates a pair of cards per word', () => {
	const state = memory.createGame(DECK, { seed: 1 });
	assert.equal(state.cards.length, 8);
	assert.equal(new Set(state.cards.map((c) => c.key)).size, 4);
	assert.ok(state.cards.every((c) => !c.flipped && !c.matched));
	assert.equal(state.turn, 0);
	assert.equal(state.phase, 'play');
});

test('memory: a seed reproduces the same board', () => {
	const a = memory.createGame(DECK, { seed: 42 });
	const b = memory.createGame(DECK, { seed: 42 });
	assert.deepEqual(a.cards.map((c) => c.id), b.cards.map((c) => c.id));

	const c = memory.createGame(DECK, { seed: 43 });
	assert.notDeepEqual(a.cards.map((c) => c.id), c.cards.map((c) => c.id));
});

test('memory: first flip reveals a card and plays the word', () => {
	const state = memory.createGame(DECK, { seed: 1 });
	const { state: next, effects } = memory.flip(state, 0);

	assert.equal(next.cards[0].flipped, true);
	assert.equal(next.first, 0);
	assert.deepEqual(effects, ['word']);
	// The original state is not mutated.
	assert.equal(state.cards[0].flipped, false);
});

test('memory: matching a pair scores and keeps the turn', () => {
	const state = memory.createGame(DECK, { seed: 1 });
	const key = state.cards[0].key;
	const partner = state.cards.findIndex((c, i) => c.key === key && i !== 0);

	const { state: oneFlipped } = memory.flip(state, 0);
	const { state: next, effects } = memory.flip(oneFlipped, partner);

	assert.equal(next.players[0].score, 1);
	assert.equal(next.turn, 0, 'the scoring player keeps the turn');
	assert.equal(next.cards[0].matched, true);
	assert.equal(next.cards[partner].matched, true);
	assert.equal(next.phase, 'play');
	assert.deepEqual(effects, ['word', 'success']);
});

test('memory: a mismatch holds both cards and passes the turn', () => {
	const state = memory.createGame(DECK, { seed: 1 });
	const other = state.cards.findIndex((c) => c.key !== state.cards[0].key);

	const { state: oneFlipped } = memory.flip(state, 0);
	const { state: next, effects } = memory.flip(oneFlipped, other);

	assert.equal(next.phase, 'mismatch', 'board is locked while feedback shows');
	assert.equal(next.cards[0].flipped, true);
	assert.equal(next.cards[other].flipped, true);
	assert.equal(next.players[0].score, 0);
	assert.deepEqual(effects, ['word'], 'no success sound on a mismatch');

	const { state: resolved } = memory.resolveMismatch(next);
	assert.equal(resolved.phase, 'play');
	assert.equal(resolved.turn, 1, 'the turn passes after a mismatch');
	assert.equal(resolved.cards[0].flipped, false);
	assert.equal(resolved.cards[other].flipped, false);
});

test('memory: input is locked during the mismatch delay (fixes double-scoring)', () => {
	const state = memory.createGame(DECK, { seed: 1 });
	const other = state.cards.findIndex((c) => c.key !== state.cards[0].key);
	memory.flip(state, 0);
	const { state: locked } = memory.flip(state, other);

	// Clicking anywhere while the mismatch is showing does nothing.
	const { state: after, effects } = memory.flip(locked, 1);
	assert.equal(after, locked, 'state is returned untouched');
	assert.deepEqual(effects, []);

	// Re-resolving is a no-op too.
	const again = memory.resolveMismatch(locked);
	assert.equal(again.state, locked);
});

test('memory: clicking an already-flipped or matched card is ignored', () => {
	const state = memory.createGame(DECK, { seed: 1 });
	const { state: next } = memory.flip(state, 0);
	const { state: after } = memory.flip(next, 0);
	assert.equal(after, next);
});

test('memory: finishes when the last pair is matched', () => {
	let state = memory.createGame(DECK, { seed: 7 });

	for (let guard = 0; state.phase !== 'finished' && guard < 50; guard++) {
		// Deliberately play it perfectly: match every pair.
		const open = state.cards.find((c) => !c.matched && state.first === null);
		const key = open.key;
		const partner = state.cards.findIndex((c) => c.key === key && !c.matched && c !== open);

		state = memory.flip(state, state.cards.indexOf(open)).state;
		state = memory.flip(state, partner).state;
	}

	assert.equal(state.phase, 'finished');
	assert.equal(memory.isFinished(state), true);
	assert.equal(state.players[0].score, 4);
});

test('listen: deals a target plus three distractors', () => {
	const state = listen.createGame(DECK, { seed: 1 });
	assert.equal(state.round.length, 4);
	assert.equal(state.round.filter((c) => c.key === state.currentKey).length, 1);
	assert.equal(new Set(state.round.map((c) => c.key)).size, 4);
	assert.equal(state.phase, 'answer');
});

test('listen: a correct answer scores, marks the word done, moves on', () => {
	const state = listen.createGame(DECK, { seed: 1 });
	const { state: next, effects } = listen.answer(state, state.currentKey);

	assert.equal(next.players[0].score, 1);
	assert.equal(next.phase, 'feedback');
	assert.equal(next.pending, 'correct');
	assert.equal(next.items.find((i) => i.key === state.currentKey).done, true);
	assert.equal(next.queue.length, 3);
	assert.equal(next.results[state.currentKey], 'success');
	assert.equal(
		Object.values(next.results).filter((r) => r === 'fail').length,
		3,
		'the other pictures are marked',
	);
	assert.deepEqual(effects, ['success']);
});

test('listen: a wrong answer only marks the picked card and passes the turn', () => {
	const state = listen.createGame(DECK, { seed: 1 });
	const wrong = state.round.find((c) => c.key !== state.currentKey).key;
	const { state: next, effects } = listen.answer(state, wrong);

	assert.equal(next.players[0].score, 0);
	assert.equal(next.phase, 'feedback');
	assert.equal(next.pending, 'wrong');
	assert.equal(next.turn, 0, 'the turn holds while the feedback shows');
	assert.equal(next.items.find((i) => i.key === wrong).done, false);
	assert.deepEqual(next.results, { [wrong]: 'fail' }, 'only the pick is marked');
	assert.deepEqual(effects, ['fail']);

	// The turn passes when the delay elapses and the word is replayed.
	const { state: replayed } = listen.advance(next);
	assert.equal(replayed.turn, 1);
});

test('listen: input is locked during the feedback delay', () => {
	const state = listen.createGame(DECK, { seed: 1 });
	const { state: locked } = listen.answer(state, state.currentKey);

	// Answering again while the feedback shows does nothing.
	const { state: after, effects } = listen.answer(locked, locked.currentKey);
	assert.equal(after, locked);
	assert.deepEqual(effects, []);

	// And once the answer phase is back, advance() is the no-op.
	const { state: answered } = listen.advance(locked);
	const again = listen.advance(answered);
	assert.equal(again.state, answered);
	assert.deepEqual(again.effects, []);
});

test('listen: advancing after a wrong answer replays the same word', () => {
	const state = listen.createGame(DECK, { seed: 1 });
	const wrong = state.round.find((c) => c.key !== state.currentKey).key;
	const { state: feedback } = listen.answer(state, wrong);

	const { state: next, effects } = listen.advance(feedback);
	assert.equal(next.phase, 'answer');
	assert.equal(next.currentKey, state.currentKey, 'same word');
	assert.deepEqual(next.round.map((c) => c.key).sort(), state.round.map((c) => c.key).sort());
	assert.deepEqual(effects, ['word'], 'the word is replayed');
});

test('listen: advancing after a correct answer deals the next word', () => {
	const state = listen.createGame(DECK, { seed: 1 });
	const first = state.currentKey;
	const { state: feedback } = listen.answer(state, first);

	const { state: next, effects } = listen.advance(feedback);
	assert.equal(next.phase, 'answer');
	assert.notEqual(next.currentKey, first);
	assert.equal(next.turn, 1);
	assert.equal(next.round.length, 4);
	assert.deepEqual(effects, ['word']);
});

test('listen: finishes after the last word', () => {
	let state = listen.createGame(DECK, { seed: 3 });

	for (let guard = 0; state.phase !== 'finished' && guard < 50; guard++) {
		state = listen.answer(state, state.currentKey).state;
		state = listen.advance(state).state;
	}

	assert.equal(state.phase, 'finished');
	assert.equal(listen.isFinished(state), true);
	assert.equal(state.round.length, 0);
	// The turn alternates on every correct answer, so the points split.
	assert.equal(state.players[0].score, 2);
	assert.equal(state.players[1].score, 2);
});

test('listen: a seed reproduces the rounds', () => {
	const a = listen.createGame(DECK, { seed: 99 });
	const b = listen.createGame(DECK, { seed: 99 });
	assert.deepEqual(a.items.map((i) => i.key), b.items.map((i) => i.key));
	assert.deepEqual(a.round.map((c) => c.key), b.round.map((c) => c.key));
});

test('rng: shuffle does not mutate its input and covers every element', () => {
	const input = [1, 2, 3, 4, 5];
	const out = shuffle(input, () => 0.5);
	assert.deepEqual(input, [1, 2, 3, 4, 5], 'input untouched');
	assert.deepEqual(out.slice().sort(), [1, 2, 3, 4, 5]);
});

test('rng: deriveSeed is stable and salt-sensitive', () => {
	assert.equal(deriveSeed(42, 'a'), deriveSeed(42, 'a'));
	assert.notEqual(deriveSeed(42, 'a'), deriveSeed(42, 'b'));
	assert.notEqual(deriveSeed(42, 'a'), deriveSeed(43, 'a'));
});

test('net: roomSeed is stable and differs per room or deck', () => {
	assert.equal(roomSeed('KATY', 'cz-fruits'), roomSeed('KATY', 'cz-fruits'));
	assert.notEqual(roomSeed('KATY', 'cz-fruits'), roomSeed('KATY', 'cz-vegetables'));
	assert.notEqual(roomSeed('KATY', 'cz-fruits'), roomSeed('MAYA', 'cz-fruits'));
});

test('net: two players on the same room+deck derive the same board', () => {
	// This is the whole Stage 2 setup trick: both clients compute the seed
	// locally from the room code + deck id, so no card data crosses the wire.
	const a = memory.createGame(DECK, { seed: roomSeed('KATY', 'test-deck') });
	const b = memory.createGame(DECK, { seed: roomSeed('KATY', 'test-deck') });
	assert.deepEqual(a.cards.map((c) => c.id), b.cards.map((c) => c.id));

	const ra = listen.createGame(DECK, { seed: roomSeed('KATY', 'test-deck') });
	const rb = listen.createGame(DECK, { seed: roomSeed('KATY', 'test-deck') });
	assert.deepEqual(ra.items.map((i) => i.key), rb.items.map((i) => i.key));
	assert.deepEqual(ra.round.map((c) => c.key), rb.round.map((c) => c.key));
});