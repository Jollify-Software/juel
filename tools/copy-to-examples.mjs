// Copies built files from dist/ into examples/ (flat), for `npm run dev` and `npm run examples`.
// Stands in for copyfiles (its old glob had Dependabot alerts). No dependencies:
//   node tools/copy-to-examples.mjs            every file directly in dist/
//   node tools/copy-to-examples.mjs example.js  only files whose names start with these
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const prefixes = process.argv.slice(2);
const dist = path.join(root, 'dist');
let copied = 0;
for (const entry of fs.readdirSync(dist, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.includes('.')) continue;
    if (prefixes.length && !prefixes.some(p => entry.name.startsWith(p))) continue;
    fs.copyFileSync(path.join(dist, entry.name), path.join(root, 'examples', entry.name));
    copied++;
}
console.log(`Copied ${copied} file${copied == 1 ? '' : 's'} from dist/ to examples/.`);
