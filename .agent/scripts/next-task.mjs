// Print the first unfinished section without loading the entire backlog into chat.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) throw new Error('Usage: node .agent/scripts/next-task.mjs <checklist.md>');
const [intro, ...sections] = readFileSync(file, 'utf8').split(/(?=^##(?:#)? )/m);
const open = /^\s*- \[ \] /m;
if (!sections.some((section) => /^### (Task|Checkpoint) /.test(section))) {
	throw new Error('Expected level-three Task or Checkpoint headings');
}
let phase = '';
let pending = '';
for (const section of sections) {
	if (section.startsWith('## ')) phase = section.split('\n')[0];
	if (!open.test(section)) continue;
	pending = section.trim();
	break;
}
console.log(intro.trim(), '\n', pending ? phase + '\n' + pending : 'No open checklist items.');
