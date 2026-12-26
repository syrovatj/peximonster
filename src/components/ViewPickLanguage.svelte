<script>
	import { push } from 'svelte-spa-router';
</script>

<div class="peximonster-img"></div>

<div class="welcome_text"><h1>Play, listen, learn!</h1></div>
<div class="vlajky">
	<button class="vlajka czech" aria-label="Czech" onclick={() => push('/pickgame/cz')}></button>
	<button class="vlajka english" aria-label="English" onclick={() => push('/pickgame/en')}></button>
	<!--<button class="vlajka german" aria-label="German" onclick={() => push('/pickgame/de')}></button>-->
	<!--<button class="vlajka french" aria-label="French" onclick={() => push('/pickgame/fr')}></button>-->
</div>