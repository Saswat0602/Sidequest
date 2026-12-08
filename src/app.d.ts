import type { PublicUser } from '#lib/platform/leaderboard/types.js';

declare global {
	namespace App {
		interface Locals {
			user: PublicUser | null;
			dbOnline: boolean;
			googleEnabled: boolean;
		}
	}
}

export {};
