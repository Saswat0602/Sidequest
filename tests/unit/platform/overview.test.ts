import { afterEach, it, expect, vi } from 'vitest';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

it('rejects a delayed overview even after the original account signs in again', async () => {
	vi.stubGlobal('$state', (value: unknown) => value);
	const { authState } = await import('#lib/platform/auth/client-auth.svelte.js');
	const user = { id: 'a', handle: 'alpha', authProvider: 'local' as const, hasEmail: false };
	authState.user = user;
	authState.online = true;
	const old = Promise.withResolvers<Response>();
	let signal: AbortSignal | null | undefined;
	vi.stubGlobal(
		'fetch',
		vi
			.fn<typeof fetch>()
			.mockImplementation(() =>
				Promise.resolve(Response.json({ globalPoints: authState.user?.id === 'b' ? 20 : 30 }))
			)
			.mockImplementationOnce((_url, init) => {
				signal = init?.signal;
				return old.promise;
			})
	);
	const pending = authState.refreshAccountOverview();
	expect(await authState.logout()).toBe(true);
	expect(signal?.aborted).toBe(true);
	authState.user = { ...user, id: 'b' };
	await authState.refreshAccountOverview();
	expect(authState.globalPoints).toBe(20);
	authState.user = user;
	await authState.refreshAccountOverview();
	old.resolve(Response.json({ globalPoints: 99 }));
	await pending;
	expect(authState.globalPoints).toBe(30);
});
