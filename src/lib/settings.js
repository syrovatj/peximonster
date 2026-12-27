/**
 * App settings, persisted in localStorage.
 *
 * Deliberately minimal for now. As more settings are added (sound, speed,
 * ...), expose them the same way: a small getter/setter pair backed by a
 * namespaced localStorage key.
 */

const LANG_KEY = 'peximonster:lang';

/** The language the user last picked, or null if nothing is saved yet. */
export function getLanguage() {
	return localStorage.getItem(LANG_KEY);
}

/** Remember the language the user picked. */
export function setLanguage(lang) {
	localStorage.setItem(LANG_KEY, lang);
}

/** Forget the saved language (e.g. when its data turns out to be missing). */
export function clearLanguage() {
	localStorage.removeItem(LANG_KEY);
}