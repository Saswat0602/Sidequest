import {
	createCipheriv,
	createDecipheriv,
	createHash,
	createHmac,
	randomBytes,
	scrypt,
	timingSafeEqual,
	type ScryptOptions
} from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LEN = 64;
const AES_ALGO = 'aes-256-gcm';

function deriveAesKey(secret: string): Buffer {
	return createHash('sha256').update(`sq-aes-key:${secret}`).digest();
}

function safeEqualUtf8(a: string, b: string): boolean {
	const bufA = Buffer.from(a, 'utf8');
	const bufB = Buffer.from(b, 'utf8');
	if (bufA.length !== bufB.length) return false;
	return timingSafeEqual(bufA, bufB);
}

function scryptAsync(
	password: string,
	salt: Buffer,
	keylen: number,
	options: ScryptOptions
): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scrypt(password, salt, keylen, options, (err, derivedKey) => {
			if (err) reject(err);
			else resolve(derivedKey);
		});
	});
}

/**
 * Hashes a user password asynchronously with a per-user 16-byte CSPRNG salt and scrypt.
 */
export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(16);
	const derived = await scryptAsync(password, salt, SCRYPT_KEY_LEN, {
		N: SCRYPT_N,
		r: SCRYPT_R,
		p: SCRYPT_P
	});
	return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

/**
 * Verifies a plaintext password asynchronously against a stored scrypt hash in constant time.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
	const parts = storedHash.split('$');
	if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

	const n = Number(parts[1]);
	const r = Number(parts[2]);
	const p = Number(parts[3]);
	if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p) || n < 1024) {
		return false;
	}

	try {
		const salt = Buffer.from(parts[4], 'base64url');
		const expected = Buffer.from(parts[5], 'base64url');
		if (salt.length < 8 || expected.length !== SCRYPT_KEY_LEN) return false;

		const candidate = await scryptAsync(password, salt, SCRYPT_KEY_LEN, { N: n, r, p });
		return timingSafeEqual(candidate, expected);
	} catch {
		return false;
	}
}

/**
 * Encrypts sensitive PII (e.g. OAuth email) at rest with AES-256-GCM authenticated encryption.
 */
export function encryptSensitiveText(plaintext: string, encryptionKey: string): string {
	const key = deriveAesKey(encryptionKey);
	const iv = randomBytes(12);
	const cipher = createCipheriv(AES_ALGO, key, iv);
	const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
	const authTag = cipher.getAuthTag();
	return `v1:${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypts AES-256-GCM encrypted fields; returns null on tampering or invalid key.
 */
export function decryptSensitiveText(ciphertext: string, encryptionKey: string): string | null {
	const parts = ciphertext.split(':');
	if (parts.length !== 4 || parts[0] !== 'v1') return null;

	try {
		const key = deriveAesKey(encryptionKey);
		const iv = Buffer.from(parts[1], 'base64url');
		const authTag = Buffer.from(parts[2], 'base64url');
		const payload = Buffer.from(parts[3], 'base64url');
		if (iv.length !== 12 || authTag.length !== 16) return null;

		const decipher = createDecipheriv(AES_ALGO, key, iv);
		decipher.setAuthTag(authTag);
		const decrypted = Buffer.concat([decipher.update(payload), decipher.final()]);
		return decrypted.toString('utf8');
	} catch {
		return null;
	}
}

/**
 * Keyed HMAC-SHA256 blind index so emails/OAuth IDs can be uniquely indexed without plaintext exposure.
 */
export function hmacBlindIndex(value: string, secret: string): string {
	return createHmac('sha256', `sq-idx:${secret}`)
		.update(value.trim().toLowerCase())
		.digest('base64url');
}

export function generateOpaqueToken(): string {
	return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
	return createHash('sha256').update(token).digest('base64url');
}

export function signCookieValue(payload: string, secret: string): string {
	const encoded = Buffer.from(payload, 'utf8').toString('base64url');
	const sig = createHmac('sha256', `sq-cookie:${secret}`).update(encoded).digest('base64url');
	return `${encoded}.${sig}`;
}

export function verifySignedCookieValue(signedValue: string, secret: string): string | null {
	const dotIdx = signedValue.indexOf('.');
	if (dotIdx <= 0) return null;
	const encoded = signedValue.slice(0, dotIdx);
	const sig = signedValue.slice(dotIdx + 1);
	const expectedSig = createHmac('sha256', `sq-cookie:${secret}`)
		.update(encoded)
		.digest('base64url');
	if (!safeEqualUtf8(sig, expectedSig)) return null;
	try {
		return Buffer.from(encoded, 'base64url').toString('utf8');
	} catch {
		return null;
	}
}

export function generatePkcePair(): { readonly verifier: string; readonly challenge: string } {
	const verifier = randomBytes(32).toString('base64url');
	const challenge = createHash('sha256').update(verifier).digest('base64url');
	return { verifier, challenge };
}
