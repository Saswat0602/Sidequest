import { createGameProgressClient } from '#lib/platform/progression/game-storage.js';
import {
	getBrowserSessionStorage,
	readRawStorage,
	removeStorageKey,
	writeRawStorage,
	type StorageLike
} from '#lib/platform/storage/json-storage.js';
import { dashSaveDescriptor, type DashSave } from './save.js';

const progress = createGameProgressClient(dashSaveDescriptor);

export function createDashProgress(owner: string | null, isCurrent: () => boolean) {
	const storage = getBrowserSessionStorage();
	const suffix = owner ? '/' + encodeURIComponent(owner) : '/guest';
	const dirtyKey = progress.storageKey + suffix + '/dirty';
	const local: StorageLike = {
		getItem: (key) => readRawStorage(key + suffix, storage),
		setItem: (key, value) => storage?.setItem(key + suffix, value)
	};
	let state = progress.loadLocal(local);
	let dirty = readRawStorage(dirtyKey, storage) === 'true';
	let version = 0;
	let pending: Promise<DashSave | null> = Promise.resolve(null);

	function save(value: DashSave) {
		state = value;
		version++;
		progress.saveLocal(value, local);
		if (owner) {
			dirty = true;
			writeRawStorage(dirtyKey, true, storage);
		}
	}

	async function syncOnce(): Promise<DashSave | null> {
		if (!owner || !isCurrent()) return null;
		const snapshotVersion = version;
		const merged = await progress.syncWithCloud(dirty ? state : null, true, true, local, {
			userId: owner,
			isCurrent: () => isCurrent() && version === snapshotVersion
		});
		if (!merged || version !== snapshotVersion || !isCurrent()) return null;
		dirty = false;
		state = merged;
		removeStorageKey(dirtyKey, storage);
		return merged;
	}

	return {
		load: () => state,
		save,
		sync: () => {
			pending = pending.then(syncOnce);
			return pending;
		}
	};
}
