import { globSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? '.svelte-kit/output/client/_app/immutable';
const limit = 500_000;
const files = globSync('**/*.js', { cwd: root });
if (!files.length) throw new Error('No client chunks found. Run npm run build first.');
let largest = 0;
for (const file of files) {
	const size = statSync(join(root, file)).size;
	largest = Math.max(largest, size);
	if (size > limit) {
		console.error(`${file} exceeds the client chunk budget (${size} > ${limit} bytes).`);
		process.exitCode = 1;
	}
}
console.log(
	`Checked ${files.length} client JS files. Largest ${largest} bytes, limit ${limit} bytes.`
);
