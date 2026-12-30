<script>
	/**
	 * End-of-game celebration panel: mascot, the winner (or a draw), and
	 * both scores. Pure view — it reads the engine's `players` array and
	 * nothing else, so it works unchanged for local and (later) online play.
	 *
	 * The title is localized from the deck id's language prefix
	 * (`cz-…`, `de-…`, `en-…`, `fr-…`); anything unknown falls back to English.
	 */
	let { players = [], gameid = '' } = $props();

	const STRINGS = {
		cz: {
			black: 'černý',
			white: 'bílý',
			win: (w) => `Vyhrál ${w} hráč!`,
			draw: 'Remíza!',
		},
		de: {
			black: 'Schwarz',
			white: 'Weiß',
			win: (w) => `${w} gewinnt!`,
			draw: 'Unentschieden!',
		},
		en: {
			black: 'Black',
			white: 'White',
			win: (w) => `${w} wins!`,
			draw: 'Draw!',
		},
		fr: {
			black: 'Noir',
			white: 'Blanc',
			win: (w) => `${w} gagne !`,
			draw: 'Égalité !',
		},
	};
	const t = $derived(STRINGS[gameid.slice(0, 2)] ?? STRINGS.en);

	const best = $derived(
		players.length ? Math.max(...players.map((p) => p.score)) : 0,
	);
	const isDraw = $derived(
		players.length > 1 && players.every((p) => p.score === best),
	);
	const winner = $derived(players.find((p) => p.score === best));

	const title = $derived(
		isDraw || !winner ? t.draw : t.win(winner.name === 'Black' ? t.black : t.white),
	);
</script>

<div class="winner">
	<img class="winner__mascot" src="./imgs/hlava_zestrany.png" alt="" />
	<p class="winner__title">{title}</p>
	<div class="winner__scores">
		{#each players as p (p.name)}
			<div
				class={['winner__chip', !isDraw && p.score === best && 'winner__chip--winner']}
			>
				<span class="winner__crown" aria-hidden="true">👑</span>
				<span
					class="winner__circle {p.name === 'Black'
						? 'winner__circle--dark'
						: 'winner__circle--light'}">{p.score}</span>
			</div>
		{/each}
	</div>
</div>

<style>
	.winner {
		background: white;
		border-radius: 16px;
		padding: 10px 24px 14px;
		margin: 8px auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		max-width: 480px;
	}

	.winner__mascot {
		width: 70px;
		height: 70px;
	}

	.winner__title {
		font-size: 28px;
		font-weight: bold;
		margin: 0;
	}

	.winner__scores {
		display: flex;
		gap: 32px;
	}

	.winner__chip {
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	/* The crown keeps its space even when hidden, so a draw and a win lay
	   out identically. */
	.winner__crown {
		font-size: 22px;
		line-height: 1;
		visibility: hidden;
	}

	.winner__chip--winner .winner__crown {
		visibility: visible;
	}

	.winner__circle {
		width: 56px;
		height: 56px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 24px;
		font-weight: bold;
		border: 4px solid #bbb;
	}

	.winner__circle--dark {
		background: #222;
		color: white;
		border-color: #222;
	}

	.winner__circle--light {
		background: white;
		color: #222;
	}

	/* The winner's chip grows instead of the board reflowing. */
	.winner__chip--winner .winner__circle {
		width: 72px;
		height: 72px;
		font-size: 32px;
		box-shadow: 0 0 0 4px #f5c542;
	}
</style>