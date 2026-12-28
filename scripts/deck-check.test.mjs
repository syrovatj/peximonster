import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkData } from './deck-check.mjs';

/** Minimal valid fixture: public/{data, res} + one deck + one index entry. */
function makeFixture() {
	const publicRoot = mkdtempSync(join(tmpdir(), 'peximonster-'));
	const dataDir = join(publicRoot, 'data');
	mkdirSync(join(dataDir, 'sounds'), { recursive: true });
	mkdirSync(join(dataDir, 'cards', 'fruits'), { recursive: true });
	mkdirSync(join(dataDir, 'cards', 'titulni'), { recursive: true });
	writeFileSync(join(dataDir, 'sounds', 'en-fruits.mp3'), '');
	writeFileSync(join(dataDir, 'cards', 'fruits', 'apple.jpg'), '');
	writeFileSync(join(dataDir, 'cards', 'fruits', 'banana.jpg'), '');
	writeFileSync(join(dataDir, 'cards', 'titulni', 'fruits.jpg'), '');
	writeFileSync(
		join(dataDir, 'en-fruits.json'),
		JSON.stringify({
			sound_file: './data/sounds/en-fruits.mp3',
			images: './data/cards/fruits/',
			collection: [
				['apple', 'apple', 0, 1000],
				['banana', 'banana', 1100, 2100],
			],
		}),
	);
	writeFileSync(
		join(dataDir, 'en.json'),
		JSON.stringify([{ name: 'Fruits', id: 'en-fruits', img: './data/cards/titulni/fruits.jpg' }]),
	);
	return { publicRoot, dataDir };
}

function writeDeck(dataDir, id, deck) {
	writeFileSync(join(dataDir, `${id}.json`), JSON.stringify(deck));
}

test('a valid deck passes with no errors or warnings', () => {
	const { dataDir } = makeFixture();
	assert.deepEqual(checkData(dataDir), { errors: [], warnings: [] });
});

test('missing sound file, missing images field, and missing card image are errors', () => {
	const { dataDir } = makeFixture();
	writeDeck(dataDir, 'en-broken', {
		sound_file: './data/sounds/nope.mp3',
		collection: [['ghost', 'ghost', 0, 500]],
	});
	const { errors } = checkData(dataDir);
	assert.ok(errors.some((e) => e.includes('en-broken.json: sound_file')), errors.join('\n'));
	assert.ok(errors.some((e) => e.includes('missing or empty "images"')), errors.join('\n'));
});

test('duplicate keys, bad intervals, and overlapping sprites are errors', () => {
	const { dataDir } = makeFixture();
	writeDeck(dataDir, 'en-bad', {
		sound_file: './data/sounds/en-fruits.mp3',
		images: './data/cards/fruits/',
		collection: [
			['apple', 'apple', 500, 100],
			['apple', 'apple', 0, 600],
			['banana', 'banana', 400, 900],
		],
	});
	const { errors } = checkData(dataDir);
	assert.ok(errors.some((e) => e.includes('duplicate key "apple"')), errors.join('\n'));
	assert.ok(errors.some((e) => e.includes('must be greater than startMs')), errors.join('\n'));
	assert.ok(errors.some((e) => e.includes('overlap')), errors.join('\n'));
});

test('unlisted deck and empty index name are warnings, not errors', () => {
	const { dataDir } = makeFixture();
	writeDeck(dataDir, 'en-extra', {
		sound_file: './data/sounds/en-fruits.mp3',
		images: './data/cards/fruits/',
		collection: [['apple', 'apple', 0, 1000]],
	});
	writeFileSync(join(dataDir, 'en.json'), JSON.stringify([{ name: '', id: 'en-fruits', img: './data/cards/titulni/fruits.jpg' }]));
	const { errors, warnings } = checkData(dataDir);
	assert.deepEqual(errors, []);
	assert.ok(warnings.some((w) => w.includes('not listed in any language index')), warnings.join('\n'));
	assert.ok(warnings.some((w) => w.includes('empty "name"')), warnings.join('\n'));
});

test('index entry pointing at a missing deck file is an error', () => {
	const { dataDir } = makeFixture();
	writeFileSync(
		join(dataDir, 'en.json'),
		JSON.stringify([{ name: 'Ghost', id: 'en-ghost', img: './data/cards/titulni/fruits.jpg' }]),
	);
	const { errors } = checkData(dataDir);
	assert.ok(errors.some((e) => e.includes('en-ghost.json" not found')), errors.join('\n'));
});
