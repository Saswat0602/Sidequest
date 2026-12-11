export interface SafeErrorSummary {
	readonly errorType: string;
	readonly message: string;
}

const URI_CREDENTIALS_PATTERN = /([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi;
const BEARER_PATTERN = /(Bearer\s+)[a-zA-Z0-9._~+/=-]+/gi;
const QUERY_SECRET_PATTERN = /([?&](?:token|code|secret|password|key|state|session)=)[^\s&#]+/gi;
const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

/**
 * Redacts connection strings, bearer headers, query secrets, and email addresses
 * before log or telemetry emission.
 */
export function scrubSensitiveText(input: string): string {
	return input
		.replace(URI_CREDENTIALS_PATTERN, '$1[REDACTED]@')
		.replace(BEARER_PATTERN, '$1[REDACTED]')
		.replace(QUERY_SECRET_PATTERN, '$1[REDACTED]')
		.replace(EMAIL_PATTERN, '[REDACTED_EMAIL]');
}

export function getSafeErrorType(error: unknown): string {
	if (error instanceof Error && error.name.trim().length > 0) {
		return error.name.slice(0, 64);
	}
	if (
		typeof error === 'object' &&
		error !== null &&
		'status' in error &&
		typeof error.status === 'number'
	) {
		return `HttpError(${error.status})`;
	}
	return 'UnknownError';
}

export function summarizeSafeError(error: unknown, maxLength = 160): SafeErrorSummary {
	const errorType = getSafeErrorType(error);
	const rawMessage =
		error instanceof Error ? error.message : typeof error === 'string' ? error : '';
	const scrubbed = scrubSensitiveText(rawMessage).replace(/\s+/g, ' ').trim();
	const message = scrubbed.length > maxLength ? `${scrubbed.slice(0, maxLength - 3)}...` : scrubbed;
	return { errorType, message: message || errorType };
}
