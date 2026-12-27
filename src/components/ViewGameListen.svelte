<script>
	import { onMount } from 'svelte';
	import { push } from 'svelte-spa-router';
	import { sounds } from '../lib/audio';
	import { loadDeck, buildListenItems, shuffle } from '../lib/deck';
	import { computeTileLayout } from '../lib/layout';

	let { params = {} } = $props();

	let items = $state([]);       // all cards of the deck: {key, text, src, done}
	let round = $state([]);       // the cards shown right now (target + 3 distractors)
	let currentKey = $state('');  // the word that is being spoken
	let results = $state({});     // key -> 'success' | 'fail', for visual feedback
	let players = $state([
		{ name: 'Black', score: 0, fontColor: 'white' },
		{ name: 'White', score: 0, fontColor: 'black' },
	]);
	let turn = $state(0);

	let finished = $derived(
		items.length > 0 && round.length === 0 && items.every((i) => i.done),
	);

	// Board pixel size, updated live by a ResizeObserver (the old
	// computeSquare() was only run once, at creation).
	let boardEl;
	let boardSize = $state({ w: 0, h: 0 });
	let layout = $derived(computeTileLayout(boardSize.w, boardSize.h, round.length));

	onMount(() => {
		startGame();
		const observer = new ResizeObserver(([entry]) => {
			boardSize = { w: entry.contentRect.width, h: entry.contentRect.height };
		});
		if (boardEl) observer.observe(boardEl);
		return () => observer.disconnect();
	});

	async function startGame() {
		const deck = await loadDeck(params.gameid);
		sounds.loadDeck(deck.sound_file, deck.collection);
		items = buildListenItems(deck);
		players.forEach((p) => (p.score = 0));
		turn = 0;
		nextRound();
	}

	function nextRound() {
		results = {};
		const active = items.filter((i) => !i.done);
		if (active.length === 0) {
			round = [];
			currentKey = '';
			return;
		}
		const current = active[0];
		currentKey = current.key;
		// 3 distractors (any other card, like the original game), then shuffle.
		const others = shuffle(items.filter((i) => i.key !== current.key)).slice(0, 3);
		round = shuffle([current, ...others]);
		sounds.playWord(current.key);
	}

	function onCardClick(card) {
		if (card.key === currentKey) {
			// Correct: mark it done, show success/fail, move on after a beat.
			card.done = true;
			results[card.key] = 'success';
			for (const c of round) {
				if (c.key !== card.key) results[c.key] = 'fail';
			}
			players[turn].score += 1;
			sounds.playSuccess();
			setTimeout(() => {
				turn = (turn + 1) % players.length;
				nextRound();
			}, 1500);
		} else {
			// Wrong: mark the pick, replay the word, pass the turn.
			results[card.key] = 'fail';
			sounds.playFail();
			setTimeout(() => {
				turn = (turn + 1) % players.length;
				sounds.playWord(currentKey);
			}, 1000);
		}
	}

	function replay() {
		sounds.playWord(currentKey);
	}

	function goBack() {
		push('/pickgame/' + params.gameid.substring(0, 2));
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
		{#each round as card (card.key)}
			<button
				class="game__card {results[card.key] === 'success' ? 'card-success' : ''} {results[card.key] === 'fail' ? 'card-fail' : ''}"
				onclick={() => onCardClick(card)}
			>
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