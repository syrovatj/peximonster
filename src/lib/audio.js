import { Howl } from 'howler';

// One MP3 per deck, with a sprite (start/end time) per word.
let wordSound = null;

const success = new Howl({ src: ['./res/success.mp3'] });
const fail = new Howl({ src: ['./res/fail2.mp3'] });

export const sounds = {
	/**
	 * Load a deck's audio sprite sheet.
	 * @param {string} soundFile  e.g. './data/sounds/cz-fruits.mp3'
	 * @param {Array} collection  deck rows: [key, text, startMs, endMs]
	 */
	loadDeck(soundFile, collection) {
		const sprite = {};
		for (const [key, , start, end] of collection) {
			sprite[key.trim()] = [start, end - start];
		}
		wordSound?.unload();
		wordSound = new Howl({ src: [soundFile], sprite });
	},
	playWord(key) {
		wordSound?.play(key);
	},
	playSuccess() {
		success.play();
	},
	playFail() {
		fail.play();
	},
};