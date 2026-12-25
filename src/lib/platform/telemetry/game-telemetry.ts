import { scrubSensitiveText } from '#lib/platform/observability/error-sanitizer.js';

export type ClientTelemetryEventKind =
	'game_start' | 'game_load_ms' | 'game_crash' | 'level_up' | 'purchase_item' | 'unlock_item';

export interface ClientGameTelemetryInput {
	readonly gameSlug: string;
	readonly event: ClientTelemetryEventKind;
	readonly durationMs?: number;
	readonly errorType?: string;
}

/**
 * Sends cookieless, PII-free per-game lifecycle telemetry without blocking gameplay or frame pacing.
 */
export function reportGameTelemetry(input: ClientGameTelemetryInput): void {
	if (typeof window === 'undefined') return;

	const cleanErrorType = input.errorType
		? scrubSensitiveText(input.errorType).slice(0, 64)
		: undefined;
	const body = JSON.stringify({
		gameSlug: input.gameSlug,
		event: input.event,
		...(typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)
			? { durationMs: Math.max(0, Math.min(120_000, Math.round(input.durationMs))) }
			: {}),
		...(cleanErrorType ? { errorType: cleanErrorType } : {})
	});

	try {
		if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
			const blob = new Blob([body], { type: 'application/json' });
			if (navigator.sendBeacon('/api/telemetry/game', blob)) {
				return;
			}
		}
		if (typeof fetch === 'function') {
			void fetch('/api/telemetry/game', {
				method: 'POST',
				credentials: 'omit',
				keepalive: true,
				headers: { 'Content-Type': 'application/json' },
				body
			}).catch(() => undefined);
		}
	} catch {
		// Never allow telemetry failure to interfere with gameplay
	}
}
