import type { Collection, Db, Document, Filter, MongoClient } from 'mongodb';

interface RankCount {
	readonly expires: number;
	readonly count: Promise<number>;
}

const counts = new WeakMap<MongoClient, Map<string, RankCount>>();
const MAX_ENTRIES = 512;

// Each request still reads the player's current score. Changing its sort tuple
// changes the key immediately. Other players' moves can take up to five seconds.
export function countAhead<T extends Document>(
	db: Db,
	collection: Collection<T>,
	filter: Filter<T>
): Promise<number> {
	const cache = counts.get(db.client) ?? new Map<string, RankCount>();
	counts.set(db.client, cache);
	const key = JSON.stringify([collection.namespace, filter]);
	const now = Date.now();
	const hit = cache.get(key);
	if (hit && hit.expires > now) return hit.count;
	cache.delete(key);
	const oldest = cache.keys().next().value;
	if (cache.size >= MAX_ENTRIES && oldest !== undefined) cache.delete(oldest);
	const count = collection.countDocuments(filter).catch((error: unknown) => {
		if (cache.get(key)?.count === count) cache.delete(key);
		throw error;
	});
	cache.set(key, { expires: now + 5000, count });
	return count;
}
