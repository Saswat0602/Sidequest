import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { readBoundedJsonBody } from '#lib/server/auth/request-helpers.js';
import { isMongoConfigured } from '#lib/server/config/env.js';
import { getMongoCollections } from '#lib/server/db/mongo.js';
import {
	recordCookielessGameTelemetry,
	validateGameTelemetryPayload
} from '#lib/server/observability/game-telemetry-service.js';

const MAX_TELEMETRY_BYTES = 2048;

export const POST: RequestHandler = async ({ request }) => {
	const bodyResult = await readBoundedJsonBody(request, MAX_TELEMETRY_BYTES);
	if (!bodyResult.ok) {
		return json({ error: bodyResult.error }, { status: bodyResult.status });
	}

	const telemetry = validateGameTelemetryPayload(bodyResult.parsed);
	if (!telemetry) {
		return json({ error: 'Invalid telemetry event payload.' }, { status: 400 });
	}

	let collection = null;
	if (isMongoConfigured()) {
		try {
			const cols = await getMongoCollections();
			collection = cols?.gameTelemetryDaily ?? null;
		} catch {
			collection = null;
		}
	}

	await recordCookielessGameTelemetry({ telemetry, collection }).catch(() => undefined);

	return json(
		{ ok: true },
		{
			status: 202,
			headers: { 'Cache-Control': 'no-store' }
		}
	);
};
