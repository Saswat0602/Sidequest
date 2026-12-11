import type { CreateIndexesOptions, Db, IndexSpecification } from 'mongodb';

export interface CollectionIndexSpec {
	readonly collection: string;
	readonly key: IndexSpecification;
	readonly options: CreateIndexesOptions;
}

export const SUPPORT_TICKET_TTL_SECONDS: number;

export const SIDEQUEST_INDEX_SPECS: readonly CollectionIndexSpec[];

export function ensureSideQuestIndexes(db: Db): Promise<{
	readonly collectionCount: number;
	readonly indexCount: number;
}>;
