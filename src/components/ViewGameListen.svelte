<script>
	import { onMount } from 'svelte';
	import { push } from 'svelte-spa-router';
	import { sounds } from '../lib/audio';
	import { loadDeck } from '../lib/deck';
	import { computeTileLayout } from '../lib/layout';
	import {
		createGame,
		answer,
		advance,
		CORRECT_DELAY_MS,
		WRONG_DELAY_MS,
	} from '../lib/engine-listen';

	let { params = {} } = $props();

	let deck = null; // not rendered, so no $state needed
	let game = $state(null); // engine state; null until the deck has loaded
	let timer = null; // pending feedback delay, cleared on restart/unmount

	let finished = $derived(game?.phase === 'finished');

	// Board pixel size, updated live by a ResizeObserver (the old
	// computeSquare() was only run once, at creation).
	let boardEl;
	let boardSize = $state({ w: 0, h: 0 });
	let layout = $derived(
		computeTileLayout(boardSize.w, boardSize.h, game?.round.length ?? 0),
	);

	onMount(() => {
		startGame();
		const observer = new ResizeObserver(([entry]) => {
			boardSize = { w: entry.contentRect.width, h: entry.contentRect.height };
		});
		if (boardEl) observer.observe(boardEl);
		return () => {
			observer.disconnect();
			clearTimeout(timer);
		};
	});

	async function startGame() {
		clearTimeout(timer);
		timer = null;
		deck = await loadDeck(params.gameid);
		sounds.loadDeck(deck.sound_file, deck.collection);
		const next = createGame(deck);
		game = next;
		// The first word is spoken as the board appears.
		if (next.currentKey) sounds.playWord(next.currentKey);
	}

	function onCardClick(key) {
		// The engine rejects taps unless it is this player's turn to answer,
		// so there is no guard here.
		const { state, effects } = answer(game, key);
		game = state;
		play(effects, game.currentKey);

		if (state.phase === 'feedback') {
			clearTimeout(timer);
			timer = setTimeout(() => {
				timer = null;
				const { state: next, effects: after } = advance(game);
				game = next;
				play(after, next.currentKey);
			}, state.pending === 'correct' ? CORRECT_DELAY_MS : WRONG_DELAY_MS);
		}
	}

	function play(effects, key) {
		for (const effect of effects) {
			if (effect === 'word') sounds.playWord(key);
			else if (effect === 'success') sounds.playSuccess();
			else if (effect === 'fail') sounds.playFail();
		}
	}

	function replay() {
		sounds.playWord(game?.currentKey);
	}

	function goBack() {
		push('/pickgame/' + params.gameid.substring(0, 2));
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

	<div class="control-bar">
		<button class="control-bar__replay-btn" aria-label="Replay sound" onclick={replay}></button>
	</div>

	{#if finished}
		<p class="finished">Done!</p>
	{/if}

	<div
		id="game-listen"
		class="board"
		bind:this={boardEl}
		style={layout ? `grid-template-columns: repeat(${layout.cols}, ${layout.tile}px)` : undefined}
	>
		{#each game?.round ?? [] as card (card.key)}
			<button
				class="game__card {game.results[card.key] === 'success' ? 'card-success' : ''} {game.results[card.key] === 'fail' ? 'card-fail' : ''}"
				onclick={() => onCardClick(card.key)}>
				<img class="cardImg" src={card.src} alt={card.text}>
			</button>
		{/each}
	</div>

	<div class="footer">
		<button class="footer__back-button" aria-label="Back" onclick={goBack}></button>
		<button class="footer__refresh-button" aria-label="Restart" onclick={startGame}></button>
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
		float: none; /* grid items can't float; undo game.css */
		margin: 0;
		width: 100%;
		aspect-ratio: 1;
	}

	.board .cardImg {
		display: block;
	}

	.finished {
		font-size: 28px;
		margin: 10px 0;
	}
</style>