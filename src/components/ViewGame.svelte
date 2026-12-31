<script>
	import { onMount } from 'svelte';
	import { push } from 'svelte-spa-router';
	import { sounds } from '../lib/audio';
	import { loadDeck } from '../lib/deck';
	import { computeTileLayout } from '../lib/layout';
	import {
		createGame,
		flip,
		resolveMismatch,
		MISMATCH_DELAY_MS,
	} from '../lib/engine-memory';
	import {
		getRoomInfo,
		sendGame,
		setGameHandler,
		clearGameHandler,
		setPresenceHandler,
		clearPresenceHandler,
		roomSeed,
	} from '../lib/net.js';
	import WinnerPanel from './WinnerPanel.svelte';

	let { params = {} } = $props();

	let deck = null; // not rendered, so no $state needed
	let game = $state(null); // engine state; null until the deck has loaded
	let timer = null; // pending mismatch delay, cleared on restart/unmount

	// Multiplayer, when a play room is open: the host is player 0 ("Black"),
	// the guest is player 1 ("White"). Both clients derive the same board from
	// the room code + deck id, so no card data crosses the wire. Plain lets:
	// the handlers read them, the template never does.
	let online = false;
	let myTurn = 0;

	// Actions from the other player that arrive before the deck has loaded
	// (the host can flip the instant it navigates, while the guest is still
	// fetching). Applying them to a null game would crash and drop them, and
	// the two boards would silently diverge — so queue and replay instead.
	let pendingActions = [];

	// Board pixel size, updated live by a ResizeObserver (the old
	// computeSquare() was only run once, at creation).
	let boardEl;
	let boardSize = $state({ w: 0, h: 0 });
	let layout = $derived(
		computeTileLayout(boardSize.w, boardSize.h, game?.cards.length ?? 0),
	);

	onMount(() => {
		startGame();
		const observer = new ResizeObserver(([entry]) => {
			boardSize = { w: entry.contentRect.width, h: entry.contentRect.height };
		});
		if (boardEl) observer.observe(boardEl);

		// Apply the other player's actions as they arrive, and notice when
		// they leave. Handlers are identity-cleared, so a fast route change
		// cannot wipe the incoming view's handler.
		const onGame = (action) => {
			if (!game) pendingActions.push(action);
			else handleAction(action);
		};
		const onPresence = (peerId, joined) => {
			if (!joined) {
				const info = getRoomInfo();
				if (info) push('/play/' + info.roomId);
			}
		};
		setGameHandler(onGame);
		setPresenceHandler(onPresence);

		return () => {
			observer.disconnect();
			clearTimeout(timer);
			clearGameHandler(onGame);
			clearPresenceHandler(onPresence);
		};
	});

	/** Apply one action received from the other player. */
	function handleAction(action) {
		if (action?.t === 'flip') applyFlip(action.i);
		else if (action?.t === 'restart') applyRestart();
		else if (action?.t === 'lobby') {
			const info = getRoomInfo();
			if (info) push('/play/' + info.roomId);
		}
	}

	/** A fresh game: locally seeded, or seeded from the room when online. */
	function freshGame() {
		const info = getRoomInfo();
		online = info !== null;
		myTurn = info?.isHost ? 0 : 1;
		if (!online) return createGame(deck);
		return createGame(deck, { seed: roomSeed(info.roomId, params.gameid) });
	}

	async function startGame() {
		clearTimeout(timer);
		timer = null;
		if (!deck) deck = await loadDeck(params.gameid);
		sounds.loadDeck(deck.sound_file, deck.collection);
		game = freshGame();
		const queued = pendingActions;
		pendingActions = [];
		queued.forEach(handleAction);
	}

	/** Restart without broadcasting — this is the other player's action. */
	function applyRestart() {
		clearTimeout(timer);
		timer = null;
		game = freshGame();
	}

	function restart() {
		if (!deck) return;
		applyRestart();
		if (online) sendGame({ t: 'restart' });
	}

	function onCardClick(index) {
		if (!game) return;
		// In multiplayer only the player whose turn it is may act — the engine
		// has no turn lock, because single-player shares one screen. It still
		// rejects clicks the rules do not allow (already flipped, or the board
		// is showing feedback), so there is no other guard here.
		if (online && game.turn !== myTurn) return;
		applyFlip(index);
		if (online) sendGame({ t: 'flip', i: index });
	}

	/** Flip locally and schedule the mismatch delay; used for both players. */
	function applyFlip(index) {
		const { state, effects } = flip(game, index);
		game = state;
		play(effects, game.cards[index]?.key);

		if (state.phase === 'mismatch') {
			clearTimeout(timer);
			timer = setTimeout(() => {
				timer = null;
				game = resolveMismatch(game).state;
			}, MISMATCH_DELAY_MS);
		}
	}

	function play(effects, key) {
		for (const effect of effects) {
			if (effect === 'word') sounds.playWord(key);
			else if (effect === 'success') sounds.playSuccess();
			else if (effect === 'fail') sounds.playFail();
		}
	}

	function goBack() {
		// Online, back ends this deck but keeps the room: both players land
		// in the lobby, where the host picks the next deck. The other
		// player is pulled along with the 'lobby' message. The room itself
		// only ends from the lobby's back button (or the home screen).
		const info = getRoomInfo();
		if (info) {
			sendGame({ t: 'lobby' });
			push('/play/' + info.roomId);
			return;
		}
		push('/pickgame/' + params.gameid.substring(0, 2));
	}

	function goListen() {
		push('/listen/' + params.gameid);
	}
</script>

<div class="main_container">
	<div id="score">
		{#each game?.players ?? [] as p, i (p.name)}
			<div
				id={p.name}
				class={i === game.turn ? 'active_player' : 'inactive_player'}
				style="color: {p.fontColor}"
			>{p.score}</div>
		{/each}
	</div>

	{#if game?.phase === 'finished'}
		<WinnerPanel players={game.players} gameid={params.gameid} />
	{/if}

	<div
		id="game"
		class="board"
		bind:this={boardEl}
		style={layout ? `grid-template-columns: repeat(${layout.cols}, ${layout.tile}px)` : undefined}
	>
		{#each game?.cards ?? [] as card, index (card.id)}
			<button class="game__card" onclick={() => onCardClick(index)}>
				{#if card.flipped || card.matched}
					<img class="cardImg" src={card.src} alt={card.text}>
					<span class="word" class:word-mid={card.text.length > 12} class:word-long={card.text.length > 20}>{card.text}</span>
				{/if}
			</button>
		{/each}
	</div>

	<div class="footer">
		<button class="footer__back-button" aria-label="Back" onclick={goBack}></button>
		<button class="footer__refresh-button" aria-label="Restart" onclick={restart}></button>
		<button class="footer__forward-button" aria-label="Listening game" onclick={goListen}></button>
	</div>
</div>

<style>
	/* Tile size is computed from the board size + card count by
	   computeTileLayout() (ported from the old computeSquare())
	   and applied inline; the auto-fill rule below is only the
	   pre-measurement fallback. */
	.board {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
		gap: 4px;
		align-content: start;
		overflow-y: auto;
	}

	.board .game__card {
		position: relative;
		float: none; /* grid items can't float; undo game.css */
		margin: 0;
		width: 100%;
		aspect-ratio: 1;
	}

	.board .cardImg {
		display: block;
	}

	.board .word {
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		background: rgba(255, 255, 255, 0.85);
		font-size: 16px;
		line-height: 1.2;
		padding: 2px 4px;
		/* Wrap long words instead of cutting them; clamp so very
		   long ones never overflow the card. */
		white-space: normal;
		overflow-wrap: break-word;
		overflow: hidden;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}

	.board .word-mid {
		font-size: 13px;
	}

	.board .word-long {
		font-size: 10px;
	}
</style>