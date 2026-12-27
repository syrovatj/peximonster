<script>
	import { push } from 'svelte-spa-router';
	import { setLanguage } from '../lib/settings.js';

	let { params = {} } = $props();

	// Languages offered in settings. Add an entry here (and a matching
	// `.vlajka` class in global.css) to offer a new one.
	const languages = [
		{ code: 'cz', name: 'Czech', flag: 'czech' },
		{ code: 'en', name: 'English', flag: 'english' },
		{ code: 'de', name: 'German', flag: 'german' },
	];

	function choose(code) {
		setLanguage(code);
		push('/pickgame/' + code);
	}

	function goBack() {
		push('/pickgame/' + params.lang);
	}
</script>

<div class="welcome_text"><h1>Settings</h1></div>

<div class="vlajky">
	{#each languages as l (l.code)}
		<button
			type="button"
			class="vlajka {l.flag} {l.code === params.lang ? 'vlajka--active' : ''}"
			aria-label={l.name}
			onclick={() => choose(l.code)}></button>
	{/each}
</div>

<div class="footer">
	<button type="button" class="footer__back-button" aria-label="Back" onclick={goBack}></button>
</div>

<style>
	/* Give the flags room: the active outline extends 10px (4px + 6px
	   offset) past each flag, so a gap under 20px would let it overlap
	   the neighbouring flag. */
	.vlajky {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 32px;
	}

	/* Mark the language that is currently saved. */
	.vlajka--active {
		outline: 4px solid rgb(0, 100, 200);
		outline-offset: 6px;
	}
</style>