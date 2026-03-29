<script>
	import Router from 'svelte-spa-router';
	import ViewHome from './components/ViewHome.svelte';
	import ViewPickLanguage from './components/ViewPickLanguage.svelte';
	import ViewPickGame from './components/ViewPickGame.svelte';
	import ViewGame from './components/ViewGame.svelte';
	import ViewGameListen from './components/ViewGameListen.svelte';
	import {push} from 'svelte-spa-router'

	//export let name;
	
	let routes = {
		"/": ViewPickLanguage,
		"/picklanguage": ViewPickLanguage,
		"/pickgame/:lang": ViewPickGame,
		"/game/:gameid": ViewGame,
		"/listen/:gameid": ViewGameListen
	}

	function goHome(){
		push('/');
	}

</script>

<main>
<div class="header" on:click="{goHome}"></div>
	<Router {routes} />
</main>