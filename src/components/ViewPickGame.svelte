<script>
	import { onMount } from 'svelte';
	import { push } from 'svelte-spa-router';
	import { clearLanguage } from '../lib/settings.js';

	let { params = {} } = $props();

	let games = $state([]);

	onMount(async () => {
		try {
			const response = await fetch(`./data/${params.lang}.json`);
			if (!response.ok) {
				throw new Error(`Could not load decks for "${params.lang}" (${response.status})`);
			}
			games = await response.json();
		} catch (error) {
			console.warn(error);
			// The saved language has no usable data — don't strand the user on
			// an empty screen. Reset and let them pick again.
			clearLanguage();
			push('/picklanguage');
		}
	});

	function goBack() {
		push('/picklanguage');
	}

	function goSettings() {
		push('/settings/' + params.lang);
	}
</script>

<div class="main_container">
	<div class="content" id="game">
		{#each games as g (g.id)}
			<button type="button" class="section-item" onclick={() => push('/game/' + g.id)}>
				<img class="section-item_img" src={g.img} alt={g.name}>
				{g.name}
			</button>
		{/each}
	</div>

	<div class="footer">
		<button class="footer__back-button" aria-label="Back" onclick={goBack}></button>
		<button
			type="button"
			class="footer__online-button"
			onclick={() => push('/play')}
		>
			Play online
		</button>
		<button
			type="button"
			class="footer__settings-button"
			aria-label="Settings"
			onclick={goSettings}>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 24 24"
				width="46"
				height="46"
				fill="#333"
				aria-hidden="true"
				focusable="false">
				<path
					d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
			</svg>
		</button>
	</div>
</div>

<style>
	/* Deck tiles are buttons now; strip the default button chrome so they
	   look exactly like the old divs. */
	.section-item {
		background: none;
		border: none;
		border-radius: 0;
		padding: 0;
		cursor: pointer;
	}

	/* "Play online" sits between the back button and the settings gear; the
	   two auto margins split the free space evenly. */
	.footer__online-button {
		margin: 0 15px 0 auto;
		height: 70px;
		padding: 0 18px;
		border: none;
		border-radius: 0;
		background: none;
		cursor: pointer;
		font-size: 18px;
		font-weight: bold;
	}

	/* Settings gear, pushed to the right edge of the footer. */
	.footer__settings-button {
		margin: 0 15px 0 auto;
		height: 70px;
		width: 70px;
		padding: 0;
		border: none;
		border-radius: 0;
		cursor: pointer;
		background-color: inherit;
		display: flex;
		align-items: center;
		justify-content: center;
	}
</style>