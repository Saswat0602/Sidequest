import { createAccountStateController } from '#lib/platform/progression/game-storage.js';
import { dashSaveDescriptor, type DashSave } from './save.js';

export function createDashProgress(owner: string | null, isCurrent: () => boolean) {
	return createAccountStateController<DashSave>(dashSaveDescriptor, owner, isCurrent);
}
