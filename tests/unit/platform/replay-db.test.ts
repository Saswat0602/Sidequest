import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	REPLAY_SCHEMA_VERSION,
	clearAccountReplays,
	loadReplayRecord,
	saveReplayRecord
} from '#lib/platform/storage/replay-db.js';

function stubIndexedDbMode(mode: 'blocked' | 'abort' | 'legacy') {
	const storeData = new Map<string, unknown>();

	if (mode === 'legacy') {
		storeData.set('acct-legacy::kerb-racing::club:time-trial', {
			key: 'acct-legacy::kerb-racing::club:time-trial',
			ownerId: 'acct-legacy',
			gameSlug: 'kerb-racing',
			boardKey: 'club:time-trial',
			lapTimeSeconds: 48.12,
			samples: [{ t: 0, x: 1, z: 2 }]
		});
	}

	const fakeIndexedDb = {
		open: vi.fn(() => {
			const req: {
				result: unknown;
				onupgradeneeded: (() => void) | null;
				onsuccess: (() => void) | null;
				onerror: (() => void) | null;
				onblocked: (() => void) | null;
			} = {
				result: null,
				onupgradeneeded: null,
				onsuccess: null,
				onerror: null,
				onblocked: null
			};
			queueMicrotask(() => {
				if (mode === 'blocked') {
					req.onblocked?.();
					return;
				}
				const db = {
					objectStoreNames: { contains: () => true },
					close: vi.fn(),
					onversionchange: null as (() => void) | null,
					transaction: vi.fn(() => {
						const tx: {
							oncomplete: (() => void) | null;
							onerror: (() => void) | null;
							onabort: (() => void) | null;
							objectStore: () => unknown;
						} = {
							oncomplete: null,
							onerror: null,
							onabort: null,
							objectStore: () => ({
								put: (value: { key: string }) => {
									queueMicrotask(() => {
										if (mode === 'abort') {
											tx.onabort?.();
											return;
										}
										storeData.set(value.key, value);
										tx.oncomplete?.();
									});
								},
								get: (key: string) => {
									const getReq = {
										result: undefined as unknown,
										onsuccess: null as (() => void) | null,
										onerror: null as (() => void) | null
									};
									queueMicrotask(() => {
										if (mode === 'abort') {
											tx.onabort?.();
											return;
										}
										getReq.result = storeData.get(key);
										getReq.onsuccess?.();
									});
									return getReq;
								},
								index: () => ({
									openCursor: () => {
										const curReq = {
											result: null,
											onsuccess: null as (() => void) | null
										};
										queueMicrotask(() => {
											if (mode === 'abort') {
												tx.onabort?.();
												return;
											}
											curReq.onsuccess?.();
											tx.oncomplete?.();
										});
										return curReq;
									}
								})
							})
						};
						return tx;
					})
				};
				req.result = db;
				req.onsuccess?.();
			});
			return req;
		})
	};

	vi.stubGlobal('indexedDB', fakeIndexedDb);
	vi.stubGlobal('IDBKeyRange', { only: (value: unknown) => value });
}

describe('Platform ReplayDB IndexedDB fallbacks and schema migration', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('falls back cleanly to owner-scoped in-memory storage when IndexedDB is blocked or aborted', async () => {
		stubIndexedDbMode('blocked');
		const savedBlocked = await saveReplayRecord({
			ownerId: 'acct-blocked',
			gameSlug: 'kerb-racing',
			boardKey: 'club:time-trial',
			lapTimeSeconds: 44.5,
			samples: [{ t: 0, x: 1 }]
		});
		expect(savedBlocked).toBe(true);
		const loadedBlocked = await loadReplayRecord<{ t: number; x: number }>(
			'acct-blocked',
			'kerb-racing',
			'club:time-trial'
		);
		expect(loadedBlocked?.schemaVersion).toBe(REPLAY_SCHEMA_VERSION);
		expect(loadedBlocked?.lapTimeSeconds).toBe(44.5);
		await clearAccountReplays('acct-blocked');
		expect(await loadReplayRecord('acct-blocked', 'kerb-racing', 'club:time-trial')).toBeNull();

		stubIndexedDbMode('abort');
		const savedAborted = await saveReplayRecord({
			ownerId: 'acct-abort',
			gameSlug: 'kerb-racing',
			boardKey: 'coastal:time-trial',
			lapTimeSeconds: 51.2,
			samples: [{ t: 0.2, x: 5 }]
		});
		expect(savedAborted).toBe(true);
		const loadedAborted = await loadReplayRecord<{ t: number; x: number }>(
			'acct-abort',
			'kerb-racing',
			'coastal:time-trial'
		);
		expect(loadedAborted?.lapTimeSeconds).toBe(51.2);
		await clearAccountReplays('acct-abort');
	});

	it('migrates legacy unversioned IndexedDB replay records seamlessly', async () => {
		stubIndexedDbMode('legacy');
		const migrated = await loadReplayRecord<{ t: number; x: number; z: number }>(
			'acct-legacy',
			'kerb-racing',
			'club:time-trial'
		);
		expect(migrated).not.toBeNull();
		expect(migrated?.schemaVersion).toBe(REPLAY_SCHEMA_VERSION);
		expect(migrated?.lapTimeSeconds).toBe(48.12);
		expect(typeof migrated?.updatedAt).toBe('number');
	});
});
