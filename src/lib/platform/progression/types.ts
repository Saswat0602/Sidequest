export interface UnifiedGameMetrics {
	readonly bestScore: string | null;
	readonly stars: number;
	readonly unlockedLevel: number;
	readonly plays: number;
	readonly lastPlayed: string | null;
}

export interface GameSaveDescriptor<TState> {
	readonly slug: string;
	readonly schemaVersion: number;
	readonly createDefault: () => TState;
	readonly parse: (raw: unknown) => TState;
	readonly merge: (local: TState, cloud: TState) => TState;
	readonly summarize: (state: TState) => string;
	readonly extractMetrics?: (state: TState) => UnifiedGameMetrics;
}

export interface GameScoreSubmission {
	readonly submissionId?: string;
	readonly boardKey: string;
	readonly direction: 'asc' | 'desc';
	readonly value: number;
	readonly formattedValue: string;
	readonly runToken?: string;
	readonly replay?: readonly number[];
	readonly meta?: Readonly<Record<string, string | number | boolean>>;
}

export interface GameProgressEnvelope<TState> {
	readonly gameSlug: string;
	readonly schemaVersion: number;
	readonly resumeSummary: string;
	readonly updatedAt: string;
	readonly state: TState;
}
