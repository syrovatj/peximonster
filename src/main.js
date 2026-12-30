import { mount } from 'svelte';
import App from './App.svelte';

const app = mount(App, {
	target: document.body,
});

// Offline play: the service worker is registered in production builds only,
// where it would otherwise fight the dev server's hot reloads.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
	window.addEventListener('load', () => {
		navigator.serviceWorker.register('./sw.js');
	});
}

export default app;