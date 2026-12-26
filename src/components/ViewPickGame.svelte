<script>
	import { onMount } from 'svelte';
	import { push } from 'svelte-spa-router';

	let { params = {} } = $props();

	let games = $state([]);

	onMount(async () => {
		try {
			const response = await fetch(`./data/${params.lang}.json`);
			games = await response.json();
		} catch (error) {
			console.warn(error);
		}
	});

	function goBack() {
		push('/picklanguage');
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
</style>