import type { ClientSession } from 'mongodb';
import type { SideQuestCollections } from '#lib/server/db/mongo.js';
import { InactiveAccountError } from '#lib/server/repositories/types.js';

export const ACTIVE_ACCOUNT = { deletionRequestedAt: { $exists: false } } as const;

export async function fenceAccountWrite(
	cols: SideQuestCollections,
	userId: string,
	session: ClientSession
): Promise<void> {
	const account = await cols.users.updateOne(
		{ _id: userId, ...ACTIVE_ACCOUNT },
		{ $inc: { writeFence: 1 } },
		{ session }
	);
	if (account.matchedCount === 0) throw new InactiveAccountError();
}

export function writeForActiveAccount<T>(
	cols: SideQuestCollections,
	userId: string,
	write: (session: ClientSession) => Promise<T>
): Promise<T> {
	return cols.db.client.withSession((session) =>
		session.withTransaction(
			async () => {
				await fenceAccountWrite(cols, userId, session);
				return write(session);
			},
			{ timeoutMS: 5_000, writeConcern: { w: 'majority' } }
		)
	);
}
