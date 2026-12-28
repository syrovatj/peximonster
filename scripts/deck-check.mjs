#!/usr/bin/env node
/**
 * Deck data validator — read-only audit of public/data.
 *
 *   npm run deck:check          # validate the real data
 *   npm run deck:check -- path  # validate a different data directory
 *
 * Errors  = the deck would break or play silently in the app.
 * Warnings = playable, but worth fixing (missing labels, unlisted decks,
 *            orphaned assets, ...).
 *
 * Exits 1 when there are errors, 0 otherwise, so CI can gate on it.
 *
 * Deck format (public/data/<gameid>.json):
 *   {
 *     "sound_file": "./data/sounds/cz-fruits.mp3",
 *     "images": "./data/cards/ovoce/",
 *     "collection": [["apple", "jablko", 304, 1521], ...] // [key, text, startMs, endMs]
 *   }
 * Language index (public/data/<lang>.json): [{ "name", "id", "img" }, ...]
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LANG_INDEX_RE = /^[a-z]{2}\.json$/;

function isFile(p) {
	try {
		return statSync(p).isFile();
	} catch {
		return false;
	}
}

function isDir(p) {
	try {
		return statSync(p).isDirectory();
	} catch {
		return false;
	}
}

/** Resolve a "./data/..." asset reference (as stored in JSON) against public/. */
function resolveAsset(publicRoot, ref) {
	const clean = String(ref).split(/[?#]/)[0].replace(/^\.\//, '');
	return join(publicRoot, clean);
}

/** Find a file by basename anywhere under `dir` (for "did you mean" hints). */
function findByBasename(dir, basename, depth = 0) {
	if (depth > 3 || !isDir(dir)) return null;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isFile() && entry.name === basename) return full;
		if (entry.isDirectory()) {
			const found = findByBasename(full, basename, depth + 1);
			if (found) return found;
		}
	}
	return null;
}

function walkFiles(dir, exts, out = []) {
	if (!isDir(dir)) return out;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = join(dir, entry.name);
		if (entry.isDirectory()) walkFiles(full, exts, out);
		else if (exts.includes(entry.name.toLowerCase().slice(entry.name.lastIndexOf('.')))) out.push(full);
	}
	return out;
}

function readJson(file) {
	try {
		return { ok: true, value: JSON.parse(readFileSync(file, 'utf8')) };
	} catch (err) {
		return { ok: false, error: err.message };
	}
}

function langPrefix(id) {
	return String(id).split(/[-_]/)[0];
}

/**
 * Validate all data under `dataDir` (the public/data directory).
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function checkData(dataDir) {
	const errors = [];
	const warnings = [];
	const publicRoot = dirname(resolve(dataDir));
	const err = (msg) => errors.push(msg);
	const warn = (msg) => warnings.push(msg);

	if (!isDir(dataDir)) {
		return { errors: [`data directory not found: ${dataDir}`], warnings: [] };
	}

	const files = readdirSync(dataDir).filter((f) => f.endsWith('.json')).sort();
	const decks = new Map(); // gameid -> { file, deck, parsed }
	const listedIds = new Set();

	// ---- Pass 1: classify and parse every JSON file -----------------------
	for (const file of files) {
		const full = join(dataDir, file);
		const parsed = readJson(full);
		if (!parsed.ok) {
			err(`${file}: invalid JSON (${parsed.error})`);
			continue;
		}
		if (LANG_INDEX_RE.test(file)) continue; // handled in pass 3
		if (Array.isArray(parsed.value)) {
			warn(`${file}: array JSON that is not a 2-letter language index — stray/backup file?`);
			continue;
		}
		if (parsed.value && typeof parsed.value === 'object' && 'collection' in parsed.value) {
			decks.set(file.slice(0, -'.json'.length), { file, deck: parsed.value });
		} else {
			err(`${file}: not a deck (no "collection") and not a language index`);
		}
	}

	// ---- Pass 2: validate each deck --------------------------------------
	const referencedSounds = new Set();
	const referencedImages = new Set(); // absolute paths

	for (const [gameid, { file, deck }] of decks) {
		const at = `${file}`;

		if (typeof deck.sound_file !== 'string' || !deck.sound_file) {
			err(`${at}: missing or empty "sound_file"`);
		} else {
			const soundPath = resolveAsset(publicRoot, deck.sound_file);
			referencedSounds.add(soundPath);
			if (!isFile(soundPath)) {
				const hint = findByBasename(dataDir, deck.sound_file.split(/[?#/]/).pop());
				err(
					`${at}: sound_file "${deck.sound_file}" not found` +
						(hint ? ` (a file with that name exists at ${hint.replace(publicRoot + '/', '')})` : ''),
				);
			}
		}

		if (typeof deck.images !== 'string' || !deck.images) {
			err(`${at}: missing or empty "images" — card images would resolve to "undefined<key>.jpg"`);
		} else {
			if (!deck.images.endsWith('/')) {
				warn(`${at}: "images" should end with "/" (deck.js concatenates key + ".jpg" directly)`);
			}
			if (!isDir(resolveAsset(publicRoot, deck.images))) {
				err(`${at}: images directory "${deck.images}" not found`);
			}
		}

		if (!Array.isArray(deck.collection) || deck.collection.length === 0) {
			err(`${at}: "collection" must be a non-empty array`);
			continue;
		}

		const seenKeys = new Map(); // trimmed key -> first row index
		const seenKeysLower = new Map();
		const intervals = [];

		deck.collection.forEach((row, i) => {
			const where = `${at} collection[${i}]`;
			if (!Array.isArray(row) || row.length !== 4) {
				err(`${where}: expected [key, text, startMs, endMs] (4 items), got ${JSON.stringify(row)}`);
				return;
			}
			const [key, text, start, end] = row;

			if (typeof key !== 'string' || !key.trim()) {
				err(`${where}: key must be a non-empty string`);
			} else {
				if (key !== key.trim()) warn(`${where}: key ${JSON.stringify(key)} has surrounding whitespace`);
				if (seenKeys.has(key.trim())) err(`${where}: duplicate key "${key.trim()}" (first at collection[${seenKeys.get(key.trim())}])`);
				else seenKeys.set(key.trim(), i);
				if (seenKeysLower.has(key.trim().toLowerCase()) && !seenKeys.has(key.trim())) {
					warn(`${where}: key "${key.trim()}" differs only by case from "${seenKeysLower.get(key.trim().toLowerCase())}"`);
				}
				seenKeysLower.set(key.trim().toLowerCase(), key.trim());
				if (deck.images) {
					const imgPath = resolveAsset(publicRoot, deck.images + key.trim() + '.jpg');
					referencedImages.add(imgPath);
					if (!isFile(imgPath)) err(`${where}: card image not found: ${deck.images}${key.trim()}.jpg`);
				}
			}

			if (typeof text !== 'string' || !text.trim()) {
				err(`${where}: text must be a non-empty string`);
			} else if (text !== text.trim() && text !== key) {
				// Skip when text === key (same-language decks): already warned on the key.
				warn(`${where}: text ${JSON.stringify(text)} has surrounding whitespace`);
			}

			if (typeof start !== 'number' || typeof end !== 'number' || !Number.isFinite(start) || !Number.isFinite(end)) {
				err(`${where}: start/end must be numbers, got [${JSON.stringify(start)}, ${JSON.stringify(end)}]`);
			} else {
				if (!Number.isInteger(start) || !Number.isInteger(end)) {
					warn(`${where}: start/end should be whole milliseconds`);
				}
				if (start < 0) err(`${where}: startMs is negative (${start})`);
				if (end <= start) err(`${where}: endMs (${end}) must be greater than startMs (${start})`);
				else intervals.push({ start, end, i });
			}
		});

		intervals.sort((a, b) => a.start - b.start);
		for (let j = 1; j < intervals.length; j++) {
			if (intervals[j].start < intervals[j - 1].end) {
				err(
					`${at}: audio sprites overlap — collection[${intervals[j - 1].i}] ends at ${intervals[j - 1].end}ms ` +
						`but collection[${intervals[j].i}] starts at ${intervals[j].start}ms`,
				);
			}
		}

		if (!/^[a-z]{2}[-_]/.test(gameid)) {
			warn(`${at}: id does not start with a 2-letter language prefix (e.g. "cz-fruits")`);
		}
	}

	// ---- Pass 3: validate language indexes --------------------------------
	for (const file of files.filter((f) => LANG_INDEX_RE.test(f))) {
		const lang = file.slice(0, -'.json'.length);
		const parsed = readJson(join(dataDir, file));
		if (!parsed.ok) {
			err(`${file}: invalid JSON (${parsed.error})`);
			continue;
		}
		if (!Array.isArray(parsed.value)) {
			err(`${file}: language index must be an array`);
			continue;
		}
		if (parsed.value.length === 0) {
			warn(`${file}: no decks listed for "${lang}"`);
			continue;
		}
		const seen = new Set();
		parsed.value.forEach((entry, i) => {
			const where = `${file}[${i}]`;
			if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
				err(`${where}: expected an object with id/name/img`);
				return;
			}
			if (typeof entry.id !== 'string' || !entry.id) {
				err(`${where}: missing or empty "id"`);
			} else {
				if (seen.has(entry.id)) err(`${where}: duplicate deck id "${entry.id}" in this index`);
				seen.add(entry.id);
				if (listedIds.has(entry.id)) warn(`${where}: deck "${entry.id}" is listed in more than one language index`);
				listedIds.add(entry.id);
				if (!decks.has(entry.id)) {
					err(`${where}: deck file "${entry.id}.json" not found`);
				} else if (langPrefix(entry.id) !== lang) {
					warn(`${where}: deck id "${entry.id}" has prefix "${langPrefix(entry.id)}" but is listed under "${lang}"`);
				}
			}
			if (typeof entry.name !== 'string') err(`${where}: "name" must be a string`);
			else if (!entry.name.trim()) warn(`${where}: empty "name" for deck "${entry.id}" — picker shows only the picture`);
			if (typeof entry.img !== 'string' || !entry.img) {
				err(`${where}: missing or empty "img"`);
			} else {
				const imgPath = resolveAsset(publicRoot, entry.img);
				referencedImages.add(imgPath);
				if (!isFile(imgPath)) err(`${where}: title image not found: ${entry.img}`);
			}
		});
	}

	// ---- Pass 4: unlisted decks & orphaned assets -------------------------
	for (const gameid of decks.keys()) {
		if (!listedIds.has(gameid)) {
			warn(`${gameid}.json: deck is not listed in any language index — unreachable from the app`);
		}
	}
	for (const mp3 of walkFiles(dataDir, ['.mp3'])) {
		if (!referencedSounds.has(mp3)) warn(`${mp3.replace(publicRoot + '/', '')}: sound file is not referenced by any deck`);
	}
	for (const img of walkFiles(join(dataDir, 'cards'), ['.jpg', '.jpeg', '.png'])) {
		if (!referencedImages.has(img)) warn(`${img.replace(publicRoot + '/', '')}: card image is not referenced by any deck or index`);
	}

	return { errors, warnings };
}

function main() {
	const dataDir = resolve(process.argv[2] ?? 'public/data');
	const { errors, warnings } = checkData(dataDir);

	if (warnings.length) {
		console.log(`⚠️  ${warnings.length} warning(s):`);
		for (const w of warnings) console.log(`   - ${w}`);
		console.log();
	}
	if (errors.length) {
		console.log(`❌ ${errors.length} error(s):`);
		for (const e of errors) console.log(`   - ${e}`);
		console.log(`\nDeck check FAILED (${errors.length} errors, ${warnings.length} warnings).`);
		process.exit(1);
	}
	console.log(`✅ Deck check passed (${warnings.length} warning(s)).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	main();
}
