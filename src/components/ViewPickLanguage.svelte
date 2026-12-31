<script>
	import { onMount } from 'svelte';
	import { push } from 'svelte-spa-router';
	import { setLanguage } from '../lib/settings.js';
	import { leavePlayRoom } from '../lib/net.js';

	// Reaching the home screen always ends a play session, however the user
	// got here (the header logo, a direct hash edit). The room is module
	// state in net.js, so this is the one place that can clean it up.
	onMount(() => {
		leavePlayRoom();
	});

	function pick(lang) {
		setLanguage(lang);
		push('/pickgame/' + lang);
	}
</script>

<div class="peximonster-img"></div>

<div class="welcome_text"><h1>Play, listen, learn!</h1></div>
<div class="vlajky">
	<button type="button" class="vlajka czech" aria-label="Czech" onclick={() => pick('cz')}></button>
	<button type="button" class="vlajka english" aria-label="English" onclick={() => pick('en')}></button>
	<button type="button" class="vlajka german" aria-label="German" onclick={() => pick('de')}></button>
	<!--<button type="button" class="vlajka french" aria-label="French" onclick={() => pick('fr')}></button>-->
</div>