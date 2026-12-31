/**
 * Trystero room wrapper — the whole of Stage 2's networking.
 *
 * One module-level room per tab. The lobby joins it; the game views reuse it
 * through `getRoomInfo()` / `sendGame()`. Trystero itself is loaded lazily
 * (dynamic import inside `joinPlayRoom`), so single-player never downloads
 * it and stays exactly as light as before.
 *
 * Two message paths leave this module, on purpose:
 *
 *   - **game actions** (`sendGame` / `setGameHandler`) — reliable, ordered
 *     engine input, plus the one setup message the lobby consumes before any
 *     engine exists (`{t:'deck'}`). SCTP over the data channel is reliable
 *     and ordered, so state cannot silently diverge.
 *   - **channel messages** (`sendChannel` / `setChannelHandler`) — reserved
 *     for Stage 4 reactions: ephemeral, best-effort, never enter engine
 *     state. Keeping the two apart is what lets reactions be added later
 *     without touching the engine at all.
 *
 * The host role (player 0, "Black") is the one who created the room; whoever
 * opens the invite link is the guest (player 1, "White"). The role is kept in
 * sessionStorage so a page refresh does not flip it.
 */

import { deriveSeed } from './rng.js';

/** Trystero namespaces rooms by app id; this identifies Peximonster play. */
const APP_ID = 'peximonster-play-v1';

/**
 * Signaling relays, probed 2026-01-03: of Trystero's 16 default relays only
 * 6 answer anonymously, and the 5 it picks for our appId were 3 dead/walled
 * (auth-required or unreachable) — rooms never filled up. These four accept
 * anonymous publishes and were verified end-to-end with two clients finding
 * each other and exchanging a data-channel message. Trystero reorders and
 * uses them all; if one dies later, swap it here — nothing else changes.
 */
const RELAY_URLS = [
	'wss://nostr.data.haus',
	'wss://nostr.sathoarder.com',
	'wss://relay.snort.social',
	'wss://yabu.me/v2',
];

/** Remembers the room + role across a page refresh (per tab). */
const SESSION_KEY = 'peximonster:room';

let room = null; // trystero Room instance, null when playing locally
let roomId = null;
let isHost = false;
let peerConnected = false;
let relayErrors = []; // relays that failed to connect, newest first
let warnHooked = false;

let sendGameAction = null;
let sendChannelMessage = null;
let gameHandler = null;
let channelHandler = null;
let presenceHandler = null;
let relayErrorHandler = null;

/**
 * A seed both players derive locally from the room code and the deck id —
 * no card data ever crosses the wire for setup. Same inputs, same board.
 */
export function roomSeed(roomId, deckId) {
	return deriveSeed(deriveSeed(0, roomId), deckId);
}

function readSavedRoom() {
	try {
		const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
		return saved && typeof saved.roomId === 'string' ? saved : null;
	} catch {
		return null;
	}
}

/**
 * Join (or re-enter) a play room. Idempotent: joining the room you are
 * already in returns the existing connection.
 *
 * `preferHost` decides the role only on a fresh join — a refresh restores
 * the saved role instead, so the two players never both think they are the
 * host.
 */
export async function joinPlayRoom(id, { preferHost = true } = {}) {
	if (room && roomId === id) return getRoomInfo();
	if (room) await leavePlayRoom();

	const saved = readSavedRoom();
	isHost = saved && saved.roomId === id ? saved.isHost : !!preferHost;

	const { joinRoom } = await import('trystero');
	relayErrors = [];

	// Trystero reports dead relays only to the console (`Trystero: relay
	// failure from <url>`). Capture that so the lobby can say "the relays are
	// unreachable" instead of leaving two devices staring at "Waiting…".
	// Installed once: re-wrapping on every join would stack the wrappers.
	if (!warnHooked) {
		warnHooked = true;
		const realWarn = console.warn;
		console.warn = (...args) => {
			const first = args[0];
			if (room && typeof first === 'string' && first.startsWith('Trystero: relay failure')) {
				relayErrors.push(first);
				relayErrorHandler?.(relayErrors.slice());
			}
			realWarn.apply(console, args);
		};
	}

	room = joinRoom({ appId: APP_ID, relayUrls: RELAY_URLS }, id);
	roomId = id;
	peerConnected = false;

	const [sendG, receiveG] = room.makeAction('game');
	const [sendC, receiveC] = room.makeAction('channel');
	sendGameAction = sendG;
	sendChannelMessage = sendC;
	receiveG((data) => gameHandler?.(data));
	receiveC((data) => channelHandler?.(data));

	room.onPeerJoin((peerId) => {
		peerConnected = true;
		presenceHandler?.(peerId, true);
	});
	room.onPeerLeave((peerId) => {
		peerConnected = false;
		presenceHandler?.(peerId, false);
	});

	sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomId: id, isHost }));
	return getRoomInfo();
}

/** Leave the room and forget the role. Safe to call when not joined. */
export async function leavePlayRoom() {
	const leaving = room;
	room = null;
	roomId = null;
	isHost = false;
	peerConnected = false;
	sendGameAction = null;
	sendChannelMessage = null;
	gameHandler = null;
	channelHandler = null;
	presenceHandler = null;
	sessionStorage.removeItem(SESSION_KEY);
	if (leaving) await leaving.leave();
}

/** What the mounted views need to know: null when playing locally. */
export function getRoomInfo() {
	if (!room) return null;
	return { roomId, isHost, peerConnected, relayErrors: relayErrors.slice() };
}

/** Called with the list of dead relay URLs (newest first) as they fail. */
export function setRelayErrorHandler(fn) {
	relayErrorHandler = fn;
}

export function clearRelayErrorHandler(fn) {
	if (!fn || relayErrorHandler === fn) relayErrorHandler = null;
}

/** Send a game action (engine input). No-op in single-player. */
export function sendGame(action) {
	sendGameAction?.(action);
}

/** Send an ephemeral channel message (Stage 4 reactions). No-op locally. */
export function sendChannel(message) {
	sendChannelMessage?.(message);
}

/** Register the game-action handler for whichever view is mounted. */
export function setGameHandler(fn) {
	gameHandler = fn;
}

/** Clear the game handler, but only if it is still the one you set. */
export function clearGameHandler(fn) {
	if (!fn || gameHandler === fn) gameHandler = null;
}

export function setChannelHandler(fn) {
	channelHandler = fn;
}

export function clearChannelHandler(fn) {
	if (!fn || channelHandler === fn) channelHandler = null;
}

/** Presence: called with (peerId, joined) while a view is mounted. */
export function setPresenceHandler(fn) {
	presenceHandler = fn;
}

export function clearPresenceHandler(fn) {
	if (!fn || presenceHandler === fn) presenceHandler = null;
}