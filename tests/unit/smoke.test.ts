import { describe, expect, it } from 'vitest';

describe('testing harness', () => {
	it('runs unit tests in node environment', () => {
		expect(1 + 1).toBe(2);
	});
});
