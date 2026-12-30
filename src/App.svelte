<script>
	import Router, { push, replace } from 'svelte-spa-router';
	import ViewPickLanguage from './components/ViewPickLanguage.svelte';
	import ViewPickGame from './components/ViewPickGame.svelte';
	import ViewGame from './components/ViewGame.svelte';
	import ViewGameListen from './components/ViewGameListen.svelte';
	import ViewLobby from './components/ViewLobby.svelte';
	import ViewSettings from './components/ViewSettings.svelte';
	import { getLanguage } from './lib/settings.js';

	const routes = {
		'/': ViewPickLanguage,
		'/picklanguage': ViewPickLanguage,
		'/pickgame/:lang': ViewPickGame,
		'/game/:gameid': ViewGame,
		'/listen/:gameid': ViewGameListen,
		'/play': ViewLobby,
		'/play/:roomid': ViewLobby,
		'/settings/:lang': ViewSettings,
	};

	// If a language is already saved, skip the language screen on startup and
	// jump straight to its deck picker.
	const savedLanguage = getLanguage();
	const hash = window.location.hash;
	if (savedLanguage && (hash === '' || hash === '#/' || hash === '#/picklanguage')) {
		replace('/pickgame/' + savedLanguage);
	}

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