#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GLB_MAGIC_GLTF = 0x46546c67; // ASCII 'glTF' little-endian
const GLB_SUPPORTED_VERSION = 2;
const GLB_HEADER_BYTES = 12;
const OVERSIZED_KB_LIMIT = 2500;

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..');
const DEFAULT_ROSTER_PATH = path.join(SCRIPT_DIR, 'cars-43-roster.json');
const DEFAULT_MODELS_DIR = path.join(REPO_ROOT, 'static/models/cars');

/**
 * @typedef {{
 *   id: string;
 *   file: string;
 *   targetLengthM?: number;
 *   isF1?: boolean;
 *   flipY180?: boolean;
 * }} RosterModelEntry
 *
 * @typedef {{
 *   cars?: RosterModelEntry[];
 *   police?: RosterModelEntry[];
 * }} RosterFile
 *
 * @typedef {{
 *   id: string;
 *   file: string;
 *   fileSizeKB: number;
 *   targetLengthM: number;
 *   isF1: boolean;
 *   flipY180?: true;
 *   thumb?: string;
 * }} ManifestModelEntry
 *
 * @typedef {{
 *   schemaVersion: 1;
 *   readyCount: number;
 *   missingCount: number;
 *   cars: ManifestModelEntry[];
 *   police: ManifestModelEntry[];
 * }} AvailableCarsManifest
 */

/**
 * Validate binary glTF 2.0 (.glb) header so renamed HTML login pages or truncated
 * downloads never slip into available-cars.json.
 * @param {Uint8Array} bytes
 * @returns {{ ok: true, byteLength: number } | { ok: false, reason: string }}
 */
export function validateGlbHeader(bytes) {
	if (!bytes || bytes.byteLength < GLB_HEADER_BYTES) {
		return { ok: false, reason: `file too small (${bytes ? bytes.byteLength : 0} bytes)` };
	}
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const magic = view.getUint32(0, true);
	if (magic !== GLB_MAGIC_GLTF) {
		return {
			ok: false,
			reason: `invalid magic 0x${magic.toString(16)} (expected glTF/0x46546c67)`
		};
	}
	const version = view.getUint32(4, true);
	if (version !== GLB_SUPPORTED_VERSION) {
		return { ok: false, reason: `unsupported glTF version ${version} (expected 2)` };
	}
	const declaredLength = view.getUint32(8, true);
	if (declaredLength !== bytes.byteLength) {
		return {
			ok: false,
			reason: `truncated or trailing bytes (header=${declaredLength}, disk=${bytes.byteLength})`
		};
	}
	return { ok: true, byteLength: bytes.byteLength };
}

/**
 * Build deterministic runtime manifest from the roster and files on disk.
 * Omits volatile timestamps so repeated runs produce zero git diff noise.
 * @param {RosterFile} roster
 * @param {string} modelsDir
 * @returns {{
 *   manifest: AvailableCarsManifest;
 *   missing: string[];
 *   invalid: Array<{ file: string; reason: string }>;
 *   oversized: Array<{ file: string; kb: number }>;
 * }}
 */
export function buildAvailableManifest(roster, modelsDir) {
	/** @type {ManifestModelEntry[]} */
	const cars = [];
	/** @type {ManifestModelEntry[]} */
	const police = [];
	/** @type {string[]} */
	const missing = [];
	/** @type {Array<{ file: string; reason: string }>} */
	const invalid = [];
	/** @type {Array<{ file: string; kb: number }>} */
	const oversized = [];
	const thumbsDir = path.join(modelsDir, 'thumbs');

	/**
	 * @param {RosterModelEntry[]} entries
	 * @param {boolean} isPolice
	 */
	const scanList = (entries, isPolice) => {
		const sorted = [...entries].sort((a, b) => a.file.localeCompare(b.file));
		for (const entry of sorted) {
			const fullPath = path.join(modelsDir, entry.file);
			if (!fs.existsSync(fullPath)) {
				missing.push(entry.file);
				continue;
			}
			const raw = fs.readFileSync(fullPath);
			const check = validateGlbHeader(raw);
			if (!check.ok) {
				invalid.push({ file: entry.file, reason: check.reason });
				continue;
			}
			const fileSizeKB = Math.max(1, Math.round(check.byteLength / 1024));
			if (fileSizeKB > OVERSIZED_KB_LIMIT) {
				oversized.push({ file: entry.file, kb: fileSizeKB });
			}
			const thumbFile = `${entry.id}.png`;
			const hasThumb = fs.existsSync(path.join(thumbsDir, thumbFile));
			/** @type {ManifestModelEntry} */
			const record = {
				id: entry.id,
				file: entry.file,
				fileSizeKB,
				targetLengthM:
					typeof entry.targetLengthM === 'number' ? entry.targetLengthM : entry.isF1 ? 5.55 : 4.7,
				isF1: Boolean(entry.isF1),
				...(entry.flipY180 === true ? { flipY180: true } : {}),
				...(hasThumb ? { thumb: `/models/cars/thumbs/${thumbFile}` } : {})
			};
			if (isPolice) police.push(record);
			else cars.push(record);
		}
	};

	scanList(roster.cars ?? [], false);
	scanList(roster.police ?? [], true);

	return {
		manifest: {
			schemaVersion: 1,
			readyCount: cars.length + police.length,
			missingCount: missing.length,
			cars,
			police
		},
		missing,
		invalid,
		oversized
	};
}

/**
 * Narrow raw JSON parsed from cars-43-roster.json.
 * @param {unknown} raw
 * @returns {RosterFile}
 */
function parseRoster(raw) {
	if (!raw || typeof raw !== 'object') {
		throw new Error('Roster JSON must be an object.');
	}
	const obj = /** @type {Record<string, unknown>} */ (raw);
	/**
	 * @param {unknown} val
	 * @returns {RosterModelEntry[]}
	 */
	const toEntries = (val) => {
		if (!Array.isArray(val)) return [];
		/** @type {RosterModelEntry[]} */
		const out = [];
		const items = /** @type {unknown[]} */ (val);
		for (const item of items) {
			if (!item || typeof item !== 'object') continue;
			const rec = /** @type {Record<string, unknown>} */ (item);
			if (typeof rec.id !== 'string' || typeof rec.file !== 'string') continue;
			out.push({
				id: rec.id,
				file: rec.file,
				targetLengthM: typeof rec.targetLengthM === 'number' ? rec.targetLengthM : undefined,
				isF1: typeof rec.isF1 === 'boolean' ? rec.isF1 : undefined,
				flipY180: rec.flipY180 === true ? true : undefined
			});
		}
		return out;
	};
	return {
		cars: toEntries(obj.cars),
		police: toEntries(obj.police)
	};
}

function main() {
	const modelsDir = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_MODELS_DIR;
	const rosterPath = process.argv[3] ? path.resolve(process.argv[3]) : DEFAULT_ROSTER_PATH;
	const roster = parseRoster(JSON.parse(fs.readFileSync(rosterPath, 'utf8')));
	const { manifest, missing, invalid, oversized } = buildAvailableManifest(roster, modelsDir);

	fs.mkdirSync(modelsDir, { recursive: true });
	const outManifest = path.join(modelsDir, 'available-cars.json');
	fs.writeFileSync(outManifest, `${JSON.stringify(manifest, null, 2)}\n`);

	console.log('\n=== MIDNIGHT APEX 3D — MODEL AUDIT ===');
	console.log(`Ready models:   ${manifest.readyCount}`);
	console.log(`Missing models: ${missing.length}`);
	if (oversized.length > 0) {
		console.log(`\nOversized (>${OVERSIZED_KB_LIMIT} KB — re-run with simplifyRatio 0.12):`);
		for (const o of oversized) console.log(`  - ${o.file}: ${o.kb} KB`);
	}
	if (invalid.length > 0) {
		console.error('\nInvalid GLB files rejected:');
		for (const bad of invalid) console.error(`  - ${bad.file}: ${bad.reason}`);
		console.log(`\nWrote manifest (excluding invalid files): ${outManifest}\n`);
		process.exitCode = 1;
		return;
	}
	console.log(`\nWrote deterministic manifest: ${outManifest}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
	main();
}
