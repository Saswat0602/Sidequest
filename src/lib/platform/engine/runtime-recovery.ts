export const GAME_RUNTIME_FAILURE = 'sidequest:runtimeFailure';

export type RuntimeFailureHandler = (error: unknown) => void;

/** Wrap a browser callback once so the frame path does not allocate a closure each tick. */
export function guardGameCallback<T>(
	callback: (value: T) => void,
	onFailure?: RuntimeFailureHandler
): (value: T) => void {
	if (!onFailure) return callback;
	return (value) => {
		try {
			callback(value);
		} catch (error: unknown) {
			onFailure(error);
		}
	};
}
