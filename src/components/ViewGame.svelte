<script>
	import { onMount } from 'svelte';
	import { push } from 'svelte-spa-router';
	import { sounds } from '../lib/audio';
	import { loadDeck, buildMemoryCards } from '../lib/deck';
	import { computeTileLayout } from '../lib/layout';

	let { params = {} } = $props();

	let deck = null;             // not rendered, so no $state needed
	let cards = $state([]);      // [{id, key, text, src, flipped, matched}, ...]
	let players = $state([
		{ name: 'Black', score: 0, fontColor: 'white' },
		{ name: 'White', score: 0, fontColor: 'black' },
	]);
	let turn = $state(0);        // index of the active player
	let first = $state(null);    // first flipped card of the current pair
	let second = $state(null);
	let locked = $state(false);  // input locked while two mismatched cards show

	let finished = $derived(cards.length > 0 && cards.every((c) => c.matched));

	// Board pixel size, updated live by a ResizeObserver (the old
	// computeSquare() was only run once, at creation).
	let boardEl;
	let boardSize = $state({ w: 0, h: 0 });
	let layout = $derived(computeTileLayout(boardSize.w, boardSize.h, cards.length));

	onMount(() => {
		startGame();
		const observer = new ResizeObserver(([entry]) => {
			boardSize = { w: entry.contentRect.width, h: entry.contentRect.height };
		});
		if (boardEl) observer.observe(boardEl);
		return () => observer.disconnect();
	});

	async function startGame() {
		deck = await loadDeck(params.gameid);
		sounds.loadDeck(deck.sound_file, deck.collection);
		cards = buildMemoryCards(deck);
	}

	function restart() {
		if (!deck) return;
		cards = buildMemoryCards(deck);
		players.forEach((p) => (p.score = 0));
		turn = 0;
		first = second = null;
		locked = false;
	}

	function onCardClick(card) {
		if (locked || card.flipped || card.matched) return;

		card.flipped = true;
		sounds.playWord(card.key);

		if (!first) {
			first = card;
			return;
		}
		second = card;

		if (first.key === second.key) {
			// Match: cards stay face-up, the scoring player keeps the turn.
			first.matched = second.matched = true;
			players[turn].score += 1;
			sounds.playSuccess();
			first = second = null;
		} else {
			// Mismatch: flip back after a moment, then pass the turn.
			locked = true;
			setTimeout(() => {
				first.flipped = second.flipped = false;
				first = second = null;
				turn = (turn + 1) % players.length;
				locked = false;
			}, 1500);
		}
	}

	function goBack() {
		push('/pickgame/' + params.gameid.substring(0, 2));
	}

	function goListen() {
		push('/listen/' + params.gameid);
	}
</script>

<div class="main_container">
	<div id="score">
		{#each players as p, i (p.name)}
			<div
				id={p.name}
				class={i === turn ? 'active_player' : 'inactive_player'}
				style="color: {p.fontColor}"
			>{p.score}</div>
		{/each}
	</div>

	{#if finished}
		<p class="finished">Done!</p>
	{/if}

	<div
		id="game"
		class="board"
		bind:this={boardEl}
		style={layout ? `grid-template-columns: repeat(${layout.cols}, ${layout.tile}px)` : undefined}
	>
		{#each cards as card (card.id)}
			<button class="game__card" onclick={() => onCardClick(card)}>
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

	.finished {
		font-size: 28px;
		margin: 10px 0;
	}
</style>