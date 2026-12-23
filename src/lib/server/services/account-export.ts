import { DEFAULT_ACCOUNT_PREFERENCES, type AccountProfile } from '#lib/platform/profile/types.js';
import { decryptSensitiveText } from '#lib/server/auth/crypto.js';
import type { ServerAuthConfig } from '#lib/server/config/env.js';
import type {
	AccountRawExportSnapshot,
	AccountProfileRepository
} from '#lib/server/repositories/types.js';

export interface ExportedAccountArchive {
	readonly exportedAt: string;
	readonly account: {
		readonly id: string;
		readonly handle: string;
		readonly authProvider: 'local' | 'google';
		readonly email: string | null;
		readonly emailVerified: boolean;
		readonly bio: string;
		readonly avatarEmblem: string;
		readonly accentPreset: string;
		readonly preferences: AccountProfile['preferences'];
		readonly createdAt: string;
		readonly updatedAt: string;
	};
	readonly globalRanking: {
		readonly arcadePoints: number;
		readonly goldMedals: number;
		readonly silverMedals: number;
		readonly bronzeMedals: number;
		readonly raceWins: number;
		readonly gamesPlayed: number;
	} | null;
	readonly gameStates: ReadonlyArray<{
		readonly gameSlug: string;
		readonly schemaVersion: number;
		readonly resumeSummary: string;
		readonly updatedAt: string;
		readonly state: Readonly<Record<string, unknown>>;
	}>;
	readonly gameScores: ReadonlyArray<{
		readonly gameSlug: string;
		readonly boardKey: string;
		readonly direction: 'asc' | 'desc';
		readonly value: number;
		readonly formattedValue: string;
		readonly pointsEarned: number;
		readonly meta: Readonly<Record<string, string | number | boolean>>;
		readonly updatedAt: string;
	}>;
	readonly scoreReceipts: ReadonlyArray<{
		readonly gameSlug: string;
		readonly boardKey: string;
		readonly submissionId: string;
		readonly isNewBest: boolean;
		readonly acceptedAt: string;
		readonly dailyBucketKey: string;
		readonly weeklyBucketKey: string;
	}>;
	readonly progressWrites: ReadonlyArray<{
		readonly gameSlug: string;
		readonly streamId: string;
		readonly sequence: number;
		readonly counters: Readonly<Record<string, number>>;
	}>;
	readonly supportTickets: ReadonlyArray<{
		readonly id: string;
		readonly category: string;
		readonly subject: string;
		readonly replyEmail: string | null;
		readonly message: string;
		readonly createdAt: string;
	}>;
}

interface ExportRequest {
	readonly profileRepo: AccountProfileRepository;
	readonly config: Pick<ServerAuthConfig, 'encryptionKey'>;
	readonly userId: string;
}

async function* projectRows<T, U>(rows: AsyncIterable<T> | readonly T[], project: (row: T) => U) {
	for await (const row of rows) yield project(row);
}

async function openArchive(input: ExportRequest) {
	const raw = await input.profileRepo.exportAccountData?.(input.userId);
	if (!raw) return null;

	const { user, globalRanking } = raw;
	const email = user.emailEncrypted
		? decryptSensitiveText(user.emailEncrypted, input.config.encryptionKey)
		: null;

	return {
		exportedAt: new Date().toISOString(),
		account: {
			id: user._id,
			handle: user.handle,
			authProvider: user.authProvider,
			email,
			emailVerified: Boolean(user.emailVerified),
			bio: user.bio ?? '',
			avatarEmblem: user.avatarEmblem ?? 'apex',
			accentPreset: user.accentPreset ?? 'crimson',
			preferences: user.preferences ?? DEFAULT_ACCOUNT_PREFERENCES,
			createdAt: user.createdAt.toISOString(),
			updatedAt: user.updatedAt.toISOString()
		},
		globalRanking: globalRanking
			? {
					arcadePoints: globalRanking.arcadePoints,
					goldMedals: globalRanking.goldMedals,
					silverMedals: globalRanking.silverMedals,
					bronzeMedals: globalRanking.bronzeMedals,
					raceWins: globalRanking.raceWins,
					gamesPlayed: globalRanking.gamesPlayed ?? 0
				}
			: null,
		...archiveRows(raw, input.config.encryptionKey)
	};
}

function archiveRows(raw: AccountRawExportSnapshot, key: string) {
	const { gameStates, gameScores, scoreReceipts, progressWrites, supportTickets } = raw;
	return {
		gameStates: projectRows(gameStates, (st) => ({
			gameSlug: st.gameSlug,
			schemaVersion: st.schemaVersion,
			resumeSummary: st.resumeSummary,
			updatedAt: st.updatedAt.toISOString(),
			state: st.state
		})),
		gameScores: projectRows(gameScores, (sc) => ({
			gameSlug: sc.gameSlug,
			boardKey: sc.boardKey,
			direction: sc.direction,
			value: sc.value,
			formattedValue: sc.formattedValue,
			pointsEarned: sc.pointsEarned,
			meta: sc.meta,
			updatedAt: sc.updatedAt.toISOString()
		})),
		scoreReceipts: projectRows(scoreReceipts, (receipt) => ({
			gameSlug: receipt.gameSlug,
			boardKey: receipt.boardKey,
			submissionId: receipt.submissionId,
			isNewBest: receipt.isNewBest,
			acceptedAt: receipt.acceptedAt.toISOString(),
			dailyBucketKey: receipt.dailyBucketKey,
			weeklyBucketKey: receipt.weeklyBucketKey
		})),
		progressWrites: projectRows(
			progressWrites ?? [],
			({ gameSlug, streamId, sequence, counters }) => ({
				gameSlug,
				streamId,
				sequence,
				counters
			})
		),
		supportTickets: projectRows(supportTickets, (t) => ({
			id: t._id,
			category: t.category,
			subject: t.subject,
			replyEmail: decryptSensitiveText(t.replyEmailEncrypted, key),
			message: t.message,
			createdAt: t.createdAt.toISOString()
		}))
	};
}

export async function exportUserAccountData(
	input: ExportRequest
): Promise<ExportedAccountArchive | null> {
	const archive = await openArchive(input);
	if (!archive) return null;
	return {
		...archive,
		gameStates: await Array.fromAsync(archive.gameStates),
		gameScores: await Array.fromAsync(archive.gameScores),
		scoreReceipts: await Array.fromAsync(archive.scoreReceipts),
		progressWrites: await Array.fromAsync(archive.progressWrites),
		supportTickets: await Array.fromAsync(archive.supportTickets)
	};
}

async function* encodeArchive(archive: NonNullable<Awaited<ReturnType<typeof openArchive>>>) {
	const { account, exportedAt, globalRanking, ...sections } = archive;
	yield JSON.stringify({ exportedAt, account, globalRanking }).slice(0, -1);
	for (const [name, rows] of Object.entries(sections)) {
		yield ',' + JSON.stringify(name) + ':[';
		let separator = '';
		for await (const row of rows) {
			yield separator + JSON.stringify(row);
			separator = ',';
		}
		yield ']';
	}
	yield '}';
}

export async function streamUserAccountData(input: ExportRequest) {
	const archive = await openArchive(input);
	if (!archive) return null;
	const chunks = encodeArchive(archive);
	const encoder = new TextEncoder();
	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			const next = await chunks.next();
			if (next.done) controller.close();
			else controller.enqueue(encoder.encode(next.value));
		},
		async cancel() {
			await chunks.return(undefined);
		}
	});
}
