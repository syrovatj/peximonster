/**
 * Multiplayer regression tests: two real Chrome clients playing each other.
 *
 * Each test starts a host and a guest in separate browser contexts (separate
 * storage, separate Trystero peers) against a Vite dev server this file
 * starts itself, and checks that they find each other over the real public
 * Nostr relays and stay in sync.
 *
 * Why a real browser: Trystero 0.21.2 sent WebRTC offers/answers with zero ICE
 * candidates in Chrome, so peers never connected. Node-based probes did not
 * show it (node-datachannel gathers differently), so only a browser test
 * catches that class of bug. The first test asserts on the candidates directly.
 *
 * Needs: Google Chrome (or CHROME_PATH pointing at a Chromium binary) and
 * internet access (public signaling relays + STUN). Not part of `npm test`,
 * which stays offline and fast.
 *
 * Run with: npm run test:e2e
 */

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';
import { chromium } from 'playwright-core';

import { createGame, MISMATCH_DELAY_MS } from '../src/lib/engine-memory.js';
import { roomSeed } from '../src/lib/net.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CONNECT_TIMEOUT = 20_000;

let server;
let browser;
let baseUrl;
let skipReason = false;

before(async () => {
	try {
		browser = await chromium.launch({
			...(process.env.CHROME_PATH
				? { executablePath: process.env.CHROME_PATH }
				: { channel: 'chrome' }),
			headless: true,
			// Headless Chrome hides local IPs behind mDNS names it cannot
			// resolve itself, so two contexts on one machine would never
			// connect. Real browsers on real devices are unaffected.
			args: ['--disable-features=WebRtcHideLocalIpsWithMdns'],
		});
	} catch (error) {
		skipReason = `Chrome not available (${error.message.split('\n')[0]})`;
		return;
	}
	server = await createServer({ root: ROOT, logLevel: 'silent', server: { port: 5199 } });
	await server.listen();
	baseUrl = server.resolvedUrls.local[0];
});

after(async () => {
	await browser?.close();
	await server?.close();
});

/** A test that is skipped (not failed) when Chrome is missing. */
function e2e(name, fn) {
	test(name, { timeout: 90_000 }, async (t) => {
		if (skipReason) return t.skip(skipReason);
		await fn(t);
	});
}

/**
 * Open one player in a fresh browser context.
 *  - lang: saved language, or null for a device that never picked one
 *  - slowDecks: delay deck JSON by this many ms (simulates a slow guest)
 */
async function openPlayer(name, { lang = 'en', slowDecks = 0 } = {}) {
	const context = await browser.newContext();
	if (lang) {
		await context.addInitScript((l) => {
			if (!localStorage.getItem('peximonster:lang')) {
				localStorage.setItem('peximonster:lang', l);
			}
		}, lang);
	}
	// Record the ICE candidate count of every SDP this client receives.
	await context.addInitScript(() => {
		window.__remoteCandidates = [];
		const original = RTCPeerConnection.prototype.setRemoteDescription;
		RTCPeerConnection.prototype.setRemoteDescription = function (desc) {
			if (desc?.sdp) {
				window.__remoteCandidates.push((desc.sdp.match(/a=candidate/g) || []).length);
			}
			return original.apply(this, arguments);
		};
	});
	if (slowDecks) {
		await context.route(/\/data\/[a-z]{2}[-_][^/]+\.json$/, async (route) => {
			await new Promise((r) => setTimeout(r, slowDecks));
			await route.continue();
		});
	}

	const page = await context.newPage();
	page.errors = [];
	page.on('pageerror', (error) => page.errors.push(`${name}: ${error.message}`));
	return page;
}

/** Host creates a room, guest opens the invite link; resolves once connected. */
async function connect({ guestOptions } = {}) {
	const host = await openPlayer('host');
	const guest = await openPlayer('guest', guestOptions);

	await host.goto(baseUrl + '#/play');
	await host.waitForFunction(() => document.querySelector('#invite')?.value);
	const invite = await host.inputValue('#invite');
	const roomId = invite.split('#/play/')[1];
	await guest.goto(invite);

	await host.waitForSelector('.lobby__games .section-item', { timeout: CONNECT_TIMEOUT });
	return { host, guest, roomId };
}

/** Host picks the first deck; returns its id once the host's board is up. */
async function pickFirstDeck(host) {
	await host.click('.lobby__games .section-item >> nth=0');
	await host.waitForSelector('.game__card');
	return host.url().split('#/game/')[1];
}

/** The board both clients should have, derived exactly like the app does. */
async function expectedBoard(roomId, deckId) {
	const deck = JSON.parse(await readFile(`${ROOT}public/data/${deckId}.json`, 'utf8'));
	return createGame(deck, { seed: roomSeed(roomId, deckId) }).cards;
}

/** Two card indices whose words differ (a guaranteed mismatch). */
function mismatchPair(cards) {
	const second = cards.findIndex((c) => c.key !== cards[0].key);
	return [0, second];
}

/** Indices of the face-up cards on a client's board. */
function faceUp(page) {
	return page.$$eval('.game__card', (cards) =>
		cards.flatMap((card, i) => (card.querySelector('img') ? [i] : [])),
	);
}

/** Index of the player whose turn it is, per the score header. */
function activePlayer(page) {
	return page.$$eval('#score > div', (els) =>
		els.findIndex((el) => el.classList.contains('active_player')),
	);
}

/** Wait until both clients show exactly `indices` face up. */
async function expectFaceUp(pages, indices) {
	for (const page of pages) {
		await page.waitForFunction(
			(want) => {
				const got = [...document.querySelectorAll('.game__card')].flatMap((c, i) =>
					c.querySelector('img') ? [i] : [],
				);
				return JSON.stringify(got) === JSON.stringify(want);
			},
			indices,
			{ timeout: 5000 },
		).catch(async () => {
			assert.deepEqual(await faceUp(page), indices, 'boards out of sync');
		});
	}
}

e2e('host and guest connect; WebRTC offers carry ICE candidates', async () => {
	const { host, guest } = await connect();

	assert.equal(await host.textContent('.lobby__status'), 'Your friend is here! Pick a game:');
	assert.equal(await guest.textContent('.lobby__status'), 'Waiting for the host to pick a game…');

	// Regression guard for Trystero 0.21.2: SDPs without candidates can
	// never connect across real networks.
	for (const page of [host, guest]) {
		const counts = await page.evaluate(() => window.__remoteCandidates);
		assert.ok(counts.length > 0, 'no SDP was exchanged');
		assert.ok(counts.every((n) => n > 0), `SDP without ICE candidates: ${counts}`);
	}
	assert.deepEqual([...host.errors, ...guest.errors], []);
});

e2e('deck choice, flips and turn handover stay in sync', async () => {
	const { host, guest, roomId } = await connect();
	const deckId = await pickFirstDeck(host);

	await guest.waitForURL(`**/#/game/${deckId}`);
	await guest.waitForSelector('.game__card');

	const board = await expectedBoard(roomId, deckId);
	assert.equal(await host.locator('.game__card').count(), board.length);
	assert.equal(await guest.locator('.game__card').count(), board.length);

	// Host's turn: a mismatching pair shows on both boards, then flips back
	// and the turn passes to the guest.
	const [a, b] = mismatchPair(board);
	await host.click(`.game__card >> nth=${a}`);
	await host.click(`.game__card >> nth=${b}`);
	await expectFaceUp([host, guest], [a, b].sort((x, y) => x - y));
	await host.waitForTimeout(MISMATCH_DELAY_MS + 500);
	await expectFaceUp([host, guest], []);
	assert.equal(await activePlayer(host), 1);
	assert.equal(await activePlayer(guest), 1);

	// Not the host's turn any more: its click must be ignored everywhere.
	await host.click(`.game__card >> nth=${a}`);
	await host.waitForTimeout(500);
	await expectFaceUp([host, guest], []);

	// The guest's flip shows up on the host.
	await guest.click(`.game__card >> nth=${b}`);
	await expectFaceUp([host, guest], [b]);

	assert.deepEqual([...host.errors, ...guest.errors], []);
});

e2e('back from a game returns both players to the lobby, room intact', async () => {
	const { host, guest, roomId } = await connect();
	const firstDeckId = await pickFirstDeck(host);
	await guest.waitForURL(`**/#/game/${firstDeckId}`);
	await guest.waitForSelector('.game__card');

	// Either player may go back; the other is pulled along, and neither
	// leaves the room (the guest clicks here, the host follows).
	await guest.click('.footer__back-button');
	await guest.waitForURL(`**/#/play/${roomId}`);
	await host.waitForURL(`**/#/play/${roomId}`, { timeout: CONNECT_TIMEOUT });
	await host.waitForSelector('.lobby__games .section-item');
	assert.equal(await host.textContent('.lobby__status'), 'Your friend is here! Pick a game:');
	assert.equal(await guest.textContent('.lobby__status'), 'Waiting for the host to pick a game…');

	// The host picks a different deck; both derive the same new board from
	// the same room, so no re-invite or re-join was needed.
	await host.click('.lobby__games .section-item >> nth=1');
	const secondDeckId = host.url().split('#/game/')[1];
	assert.notEqual(secondDeckId, firstDeckId);
	await guest.waitForURL(`**/#/game/${secondDeckId}`);
	await guest.waitForSelector('.game__card');
	const board = await expectedBoard(roomId, secondDeckId);
	assert.equal(await host.locator('.game__card').count(), board.length);
	assert.equal(await guest.locator('.game__card').count(), board.length);

	assert.deepEqual([...host.errors, ...guest.errors], []);
});

e2e('moves made before the guest has loaded the deck are not lost', async () => {
	const { host, guest } = await connect({ guestOptions: { slowDecks: 1500 } });
	await pickFirstDeck(host);

	// The guest is still fetching the deck while this flip arrives.
	await host.click('.game__card >> nth=0');
	await guest.waitForSelector('.game__card');
	await expectFaceUp([host, guest], [0]);

	assert.deepEqual([...host.errors, ...guest.errors], []);
});

e2e('a guest on a fresh device (no language saved) can join via the link', async () => {
	const { host, guest } = await connect({ guestOptions: { lang: null } });

	assert.match(guest.url(), /#\/play\//, 'guest was bounced out of the lobby');
	const deckId = await pickFirstDeck(host);
	await guest.waitForURL(`**/#/game/${deckId}`);
	await guest.waitForSelector('.game__card');

	assert.deepEqual([...host.errors, ...guest.errors], []);
});
