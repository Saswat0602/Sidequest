import type { HandleClientError } from '@sveltejs/kit/hooks';
import {
	scrubSensitiveText,
	summarizeSafeError
} from '#lib/platform/observability/error-sanitizer.js';

export const handleError: HandleClientError = ({ error, event, status }) => {
	if (status === 404) {
		return { message: 'Page not found.' };
	}

	const summary = summarizeSafeError(error);
	const errorId =
		typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
			? crypto.randomUUID()
			: `cli-${Date.now()}`;

	console.error(
		JSON.stringify({
			level: 'error',
			source: 'client',
			errorId,
			status,
			path: scrubSensitiveText(event.url.pathname),
			errorType: summary.errorType,
			message: summary.message
		})
	);

	return {
		message: 'Something went wrong. Please reload or return to the Hub.'
	};
};
