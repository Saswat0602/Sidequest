import { MongoServerError, type UpdateResult } from 'mongodb';

export async function tryRevisionWrite(write: Promise<UpdateResult>): Promise<boolean> {
	try {
		const result = await write;
		return result.matchedCount > 0 || result.upsertedCount > 0;
	} catch (error) {
		if (error instanceof MongoServerError && error.code === 11000) return false;
		throw error;
	}
}
