import type { PublicUser } from '#lib/platform/leaderboard/types.js';

declare global {
	interface ImportMetaEnv {
		readonly VITE_CAR_MODELS_URL?: string;
	}

	interface ImportMeta {
		readonly env: ImportMetaEnv;
	}

	namespace App {
		interface Locals {
			user: PublicUser | null;
			dbOnline: boolean;
			googleEnabled: boolean;
		}
	}
}

export {};
