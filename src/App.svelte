<script>
	import Router from 'svelte-spa-router';
	import ViewHome from './components/ViewHome.svelte';
	import ViewPickLanguage from './components/ViewPickLanguage.svelte';
	import ViewPickGame from './components/ViewPickGame.svelte';
	import ViewGame from './components/ViewGame.svelte';

	//export let name;
	
	let routes = {
		"/": ViewPickLanguage,
		"/picklanguage": ViewPickLanguage,
		"/pickgame/:lang": ViewPickGame,
		"/game/:gameid": ViewGame
	}

</script>

<main>
<div class="header"></div>
	<Router {routes} />

</main>