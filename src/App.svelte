<script>
	import Router, { push } from 'svelte-spa-router';
	import ViewPickLanguage from './components/ViewPickLanguage.svelte';
	import ViewPickGame from './components/ViewPickGame.svelte';
	import ViewGame from './components/ViewGame.svelte';
	import ViewGameListen from './components/ViewGameListen.svelte';

	const routes = {
		'/': ViewPickLanguage,
		'/picklanguage': ViewPickLanguage,
		'/pickgame/:lang': ViewPickGame,
		'/game/:gameid': ViewGame,
		'/listen/:gameid': ViewGameListen,
	};

	function goHome() {
		push('/');
	}
</script>

<main>
	<button type="button" class="header" aria-label="Home" onclick={goHome}></button>
	<Router {routes} />
</main>

<style>
	/* The header logo is a button now; strip the default button chrome
	   so it looks exactly like the old div (game.css keeps the logo image). */
	.header {
		background-color: transparent;
		border: none;
		border-radius: 0;
		padding: 0;
	}
</style>