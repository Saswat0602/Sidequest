import { MongoServerError, type UpdateResult } from 'mongodb';
import type { DuplicateKeyField } from '#lib/server/repositories/types.js';

export function isMongoDuplicateKeyError(error: unknown): boolean {
	if (error instanceof MongoServerError) return error.code === 11000;
	return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

export function resolveDuplicateKeyField(err: unknown): DuplicateKeyField | null {
	if (!isMongoDuplicateKeyError(err)) return null;
	if (
		typeof err === 'object' &&
		err !== null &&
		'keyPattern' in err &&
		typeof err.keyPattern === 'object' &&
		err.keyPattern !== null
	) {
		if ('handleLower' in err.keyPattern) return 'handle';
		if ('emailHash' in err.keyPattern) return 'email';
		if ('googleSubHash' in err.keyPattern) return 'googleSub';
	}
	if (err instanceof Error) {
		if (err.message.includes('handleLower')) return 'handle';
		if (err.message.includes('emailHash')) return 'email';
		if (err.message.includes('googleSubHash')) return 'googleSub';
	}
	return 'unknown';
}

export async function tryRevisionWrite(
	write: Promise<UpdateResult>,
	handleDuplicateKey = true
): Promise<boolean> {
	try {
		const result = await write;
		return result.matchedCount > 0 || result.upsertedCount > 0;
	} catch (error) {
		if (handleDuplicateKey && isMongoDuplicateKeyError(error)) return false;
		throw error;
	}
}
