import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function audioVersion(root: string): string {
	const digest = createHash('sha256');
	for (const path of globSync('**/*.{json,ogg,mp3,wav}', { cwd: root }).sort()) {
		const bytes = readFileSync(join(root, path));
		digest.update(JSON.stringify([path, bytes.length])).update(bytes);
	}
	return digest.digest('hex').slice(0, 16);
}
