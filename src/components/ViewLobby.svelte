<script>
	import { onMount } from 'svelte';
	import { push } from 'svelte-spa-router';
	import { getLanguage } from '../lib/settings.js';
	import {
		joinPlayRoom,
		leavePlayRoom,
		getRoomInfo,
		sendGame,
		setGameHandler,
		clearGameHandler,
		setPresenceHandler,
		clearPresenceHandler,
		setRelayErrorHandler,
		clearRelayErrorHandler,
	} from '../lib/net.js';

	let { params = {} } = $props();

	// The lobby is the only place with UI text beyond icons, so it carries
	// its own small string table. The language comes from the saved setting —
	// by the time anyone reaches here it is always set.
	const STRINGS = {
		cz: {
			title: 'Hraj s kamarádem',
			waiting: 'Čekáme na kamaráda…',
			connectedHost: 'Kamarád je tu! Vyber hru:',
			connectedGuest: 'Počkej, až hostitel vybere hru…',
			share: 'Odkaz pro kamaráda:',
			copy: 'Kopírovat',
			copied: 'Zkopírováno!',
			noConnection:
				'Zatím se nedaří připojit. Zkontroluj, že mají oba zařízení internet.',
			noRelays:
				'Se servery se nepodařilo navázat spojení. Zkus to později nebo jinde.',
			dataError: 'Soubory her se nepodařilo načíst.',
		},
		de: {
			title: 'Spiele mit einem Freund',
			waiting: 'Warte auf Freund:in…',
			connectedHost: 'Freund:in ist da! Wähle ein Spiel:',
			connectedGuest: 'Warte, bis ein Spiel gewählt wird…',
			share: 'Link für Freund:in:',
			copy: 'Kopieren',
			copied: 'Kopiert!',
			noConnection: 'Keine Verbindung. Prüfe, ob Geräte online sind.',
			noRelays: 'Die Server sind nicht erreichbar. Später oder an anderer Stelle erneut versuchen.',
			dataError: 'Spieldaten konnten nicht geladen werden.',
		},
		en: {
			title: 'Play with a friend',
			waiting: 'Waiting for your friend…',
			connectedHost: 'Your friend is here! Pick a game:',
			connectedGuest: 'Waiting for the host to pick a game…',
			share: 'Invite link:',
			copy: 'Copy',
			copied: 'Copied!',
			noConnection: 'Not connecting yet. Make sure both devices are online.',
			noRelays: 'The servers are unreachable. Try again later or from another network.',
			dataError: 'Could not load the game data.',
		},
		fr: {
			title: 'Joue avec un ami',
			waiting: 'En attente de ton ami…',
			connectedHost: 'Ton ami est là ! Choisis un jeu :',
			connectedGuest: 'En attente du choix du jeu…',
			share: "Lien d'invitation :",
			copy: 'Copier',
			copied: 'Copié !',
			noConnection:
				'Pas encore de connexion. Vérifie que les deux appareils sont en ligne.',
			noRelays:
				'Les serveurs sont injoignables. Réessaie plus tard ou depuis un autre réseau.',
			dataError: "Les données de jeu n'ont pas pu être chargées.",
		},
	};

	const lang = getLanguage();
	const t = STRINGS[lang] ?? STRINGS.en;

	let roomId = $state('');
	let isHost = $state(false);
	let connected = $state(false);
	let games = $state([]);
	let copied = $state(false);
	let stillWaiting = $state(false);
	let relayDown = $state(false);
	let loadError = $state(false);

	let waitingTimer = null;
	let copiedTimer = null;
	let onGame = null;
	let onPresence = null;
	let onRelayError = null;
	let destroyed = false;

	const inviteLink = $derived(
		roomId ? `${location.origin}${location.pathname}#/play/${roomId}` : '',
	);

	/** Short, unambiguous, kid-friendly code (no 0/O, 1/I/L). */
	function makeRoomCode() {
		const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
		let code = '';
		for (let i = 0; i < 4; i++) {
			code += alphabet[Math.floor(Math.random() * alphabet.length)];
		}
		return code;
	}

	// onMount must stay synchronous: Svelte ignores the cleanup function an
	// async onMount returns, so the timers and handlers would never be cleared.
	onMount(() => {
		setup();
		return () => {
			destroyed = true;
			clearTimeout(waitingTimer);
			clearTimeout(copiedTimer);
			if (onGame) clearGameHandler(onGame);
			if (onPresence) clearPresenceHandler(onPresence);
			if (onRelayError) clearRelayErrorHandler(onRelayError);
			// Note: no leavePlayRoom() here — navigating to a game (or back
			// from one) keeps the room alive. Only this view's back button
			// (or the home screen) ends the session.
		};
	});

	async function setup() {
		if (!lang && !params.roomid) {
			// Creating a room needs the deck list, which needs a language.
			// A guest opening an invite link on a fresh device does not — the
			// host picks the deck — so it must not be bounced (and lose the
			// room code).
			push('/picklanguage');
			return;
		}

		// A fresh "#/play" creates a room; "#/play/CODE" joins an existing one.
		if (params.roomid) {
			roomId = params.roomid;
		} else {
			roomId = makeRoomCode();
			// Fix the URL without going through the router (no re-render, no
			// hashchange): the address bar now carries the shareable link.
			history.replaceState(null, '', `#/play/${roomId}`);
		}

		// Only the host picks a deck, so only the host needs the deck list.
		if (lang) {
			try {
				const response = await fetch(`./data/${lang}.json`);
				if (!response.ok) {
					throw new Error(`Could not load decks for "${lang}" (${response.status})`);
				}
				games = await response.json();
			} catch (error) {
				console.warn(error);
				loadError = true;
			}
		}

		const info = await joinPlayRoom(roomId, { preferHost: !params.roomid });
		if (destroyed) return; // left the lobby while joining
		isHost = info.isHost;
		// Reconcile after joining: the peer may already be connected (or back
		// from a refresh) before the presence handler below is registered.
		connected = getRoomInfo().peerConnected;

		// The host's deck choice is the one setup message the lobby consumes;
		// it is reliable game-channel input, and both clients navigate on it.
		onGame = (action) => {
			if (action?.t === 'deck' && action.id) push('/game/' + action.id);
		};
		onPresence = (peerId, joined) => {
			connected = joined;
			stillWaiting = false;
		};
		setGameHandler(onGame);
		setPresenceHandler(onPresence);

		// Trystero reports dead relays only to the console. Surface them so a
		// blocked-network failure says "the relays are unreachable" instead of
		// leaving two devices staring at "Waiting…" forever.
		onRelayError = () => {
			relayDown = true;
		};
		setRelayErrorHandler(onRelayError);
		if (getRoomInfo().relayErrors.length) relayDown = true;

		// Trystero gives no "connection failed" event — behind a symmetric NAT
		// the room simply never fills up. After half a minute, say so (the
		// plan accepts this slice of users; a TURN relay would fix it).
		waitingTimer = setTimeout(() => {
			stillWaiting = true;
		}, 30000);
	}

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(inviteLink);
		} catch {
			// Clipboard API unavailable (e.g. plain http) — the input is
			// selected on focus, so the link can still be copied by hand.
		}
		copied = true;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => {
			copied = false;
		}, 2000);
	}

	/** Host only: tell the guest which deck, then both navigate to it. */
	function pickDeck(id) {
		sendGame({ t: 'deck', id });
		push('/game/' + id);
	}

	async function goBack() {
		await leavePlayRoom();
		push(lang ? '/pickgame/' + lang : '/picklanguage');
	}
</script>

<div class="main_container lobby">
	<div class="lobby__body">
		<h1>{t.title}</h1>

		{#if loadError}
			<p class="lobby__error">{t.dataError}</p>
		{:else}
			<div class="lobby__share">
				<label for="invite">{t.share}</label>
				<div class="lobby__share-row">
					<input
						id="invite"
						readonly
						value={inviteLink}
						onfocus={(e) => e.target.select()}
					/>
					<button type="button" class="lobby__copy" onclick={copyLink}>
						{copied ? t.copied : t.copy}
					</button>
				</div>
			</div>

			<p class={`lobby__status ${connected ? 'lobby__status--connected' : ''}`}>
				{connected ? (isHost ? t.connectedHost : t.connectedGuest) : t.waiting}
			</p>
			{#if !connected && stillWaiting}
				<p class="lobby__hint">
					{relayDown ? t.noRelays : t.noConnection}
				</p>
			{/if}

			{#if isHost && connected}
				<div class="lobby__games">
					{#each games as g (g.id)}
						<button
							type="button"
							class="section-item"
							onclick={() => pickDeck(g.id)}>
							<img class="section-item_img" src={g.img} alt={g.name} />
							{g.name}
						</button>
					{/each}
				</div>
			{/if}
		{/if}
	</div>

	<div class="footer">
		<button class="footer__back-button" aria-label="Back" onclick={goBack}></button>
	</div>
</div>

<style>
	/* The lobby is a flex column: the body scrolls, the footer stays put.
	   Scoped rules outrank the global .main_container / .content ones. */
	.lobby {
		display: flex;
		flex-direction: column;
	}

	.lobby__body {
		flex: 1;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		padding-bottom: 10px;
	}

	.lobby__share-row {
		display: flex;
		gap: 8px;
		justify-content: center;
	}

	.lobby__share input {
		width: min(420px, 60vw);
		margin: 0;
	}

	.lobby__copy {
		margin: 0;
		cursor: pointer;
	}

	.lobby__status {
		font-size: 24px;
		font-weight: bold;
		margin: 0;
	}

	.lobby__status--connected {
		color: #2e7d32;
	}

	.lobby__hint {
		color: #666;
		margin: 0;
	}

	.lobby__error {
		color: #a33;
	}

	/* Deck tiles: same look as the deck picker (global .section-item), with
	   the button chrome stripped exactly like ViewPickGame does. */
	.lobby__games {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-content: flex-start;
		gap: 5px;
	}

	.lobby__games .section-item {
		background: none;
		border: none;
		border-radius: 0;
		padding: 0;
		cursor: pointer;
	}
</style>