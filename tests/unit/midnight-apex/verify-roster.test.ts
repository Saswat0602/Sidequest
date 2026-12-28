import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
	buildAvailableManifest,
	validateGlbHeader
} from '../../../scripts/midnight-apex/verify-roster.mjs';

function makeValidGlb(totalBytes = 24): Uint8Array {
	const buf = new Uint8Array(totalBytes);
	const view = new DataView(buf.buffer);
	view.setUint32(0, 0x46546c67, true); // 'glTF'
	view.setUint32(4, 2, true); // version 2
	view.setUint32(8, totalBytes, true);
	return buf;
}

const tempDirs: string[] = [];

function createTempDir(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-verify-roster-'));
	tempDirs.push(dir);
	return dir;
}

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir) fs.rmSync(dir, { recursive: true, force: true });
	}
});

describe('Midnight Apex verify-roster', () => {
	it('accepts valid binary glTF 2.0 headers and rejects HTML/truncated/wrong-version files', () => {
		expect(validateGlbHeader(makeValidGlb(24))).toEqual({ ok: true, byteLength: 24 });

		const html = new TextEncoder().encode('<!DOCTYPE html><html><body>Login</body></html>');
		expect(validateGlbHeader(html).ok).toBe(false);

		const tiny = new Uint8Array(8);
		expect(validateGlbHeader(tiny).ok).toBe(false);

		const wrongVersion = makeValidGlb(24);
		new DataView(wrongVersion.buffer).setUint32(4, 1, true);
		expect(validateGlbHeader(wrongVersion).ok).toBe(false);

		const truncated = makeValidGlb(24);
		new DataView(truncated.buffer).setUint32(8, 100, true);
		expect(validateGlbHeader(truncated).ok).toBe(false);
	});

	it('produces deterministic manifests, filters invalid GLBs, and includes existing thumbs', () => {
		const dir = createTempDir();
		fs.mkdirSync(path.join(dir, 'thumbs'), { recursive: true });
		fs.writeFileSync(path.join(dir, 'car_a.glb'), makeValidGlb(2048));
		fs.writeFileSync(path.join(dir, 'thumbs', 'car_a.png'), new Uint8Array([137, 80, 78, 71]));
		fs.writeFileSync(path.join(dir, 'cop_a.glb'), 'not a glb html page');

		const roster = {
			cars: [
				{ id: 'car_a', file: 'car_a.glb', targetLengthM: 4.71, isF1: false, flipY180: true },
				{ id: 'car_b', file: 'car_b.glb', targetLengthM: 5.55, isF1: true }
			],
			police: [{ id: 'cop_a', file: 'cop_a.glb' }]
		};

		const first = buildAvailableManifest(roster, dir);
		const second = buildAvailableManifest(roster, dir);
		expect(first.manifest).toEqual(second.manifest);
		expect('generatedAt' in first.manifest).toBe(false);
		expect(first.manifest.readyCount).toBe(1);
		expect(first.manifest.missingCount).toBe(1);
		expect(first.invalid).toHaveLength(1);
		expect(first.manifest.cars[0]).toEqual({
			id: 'car_a',
			file: 'car_a.glb',
			fileSizeKB: 2,
			targetLengthM: 4.71,
			isF1: false,
			flipY180: true,
			thumb: '/models/cars/thumbs/car_a.png'
		});
		expect(first.manifest.police).toEqual([]);
	});
});
