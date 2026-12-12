// Writes dist/juel-site.json: every juel-* element juel-site.js defines, found by following juel-site.ts's relative
// imports and reading their @customElement / customElements.define names. Jollify reads it at export to decide
// whether a website's pages can load juel-site.js instead of juel.js.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const seen = new Set(), tags = new Set();
function visit(file) {
    for (const candidate of [file, `${file}.ts`, path.join(file, 'index.ts')]) {
        if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) continue;
        if (seen.has(candidate)) return;
        seen.add(candidate);
        const text = fs.readFileSync(candidate, 'utf8');
        for (const m of text.matchAll(/(?:customElement|customElements\.define)\(\s*['"](juel-[a-z0-9-]+)['"]/g)) tags.add(m[1]);
        for (const m of text.matchAll(/^\s*(?:import|export)\b[^'"]*?['"](\.{1,2}\/[^'"]+)['"]/gm)) visit(path.resolve(path.dirname(candidate), m[1]));
        return;
    }
}
visit(path.join(root, 'juel-site.ts'));
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'juel-site.json'), JSON.stringify({ file: 'juel-site.js', tags: [...tags].sort() }, null, 1) + '\n');
console.log(`dist/juel-site.json: ${[...tags].sort().join(', ')}`);
