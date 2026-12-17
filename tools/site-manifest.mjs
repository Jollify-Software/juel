// Writes dist/juel-site.json (and dist/site/elements.json, below): every juel-* element juel-site.js defines, found by following juel-site.ts's relative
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
/** The juel-* elements an entry defines, following its relative imports. */
function tagsOf(entry) {
    seen.clear(); tags.clear();
    visit(entry);
    return [...tags].sort();
}

// A site page may load several of these files (juel-site.js and one per element, below), and two can define the same
// element (juel-quiz and juel-tabs both bring juel-button): each file starts with this, so a second definition of an
// element the page already has is skipped instead of throwing and stopping the rest of that file. Same Juel, same
// element, so the first is as good as the second.
const Guard = '/* Juel site files: an element already defined by another Juel file on this page is not defined again. */\n'
    + '(function(r){if(!r||r.__juelOnce)return;var d=r.define;r.define=function(n,c,o){if(!r.get(n))return d.call(r,n,c,o)};r.__juelOnce=true})(window.customElements);\n';
function guard(file) {
    if (!fs.existsSync(file)) return false;
    const text = fs.readFileSync(file, 'utf8');
    if (!text.replace(/\r\n/g, '\n').startsWith(Guard)) fs.writeFileSync(file, Guard + text);
    return true;
}

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const siteTags = tagsOf(path.join(root, 'juel-site.ts'));
fs.writeFileSync(path.join(root, 'dist', 'juel-site.json'), JSON.stringify({ file: 'juel-site.js', tags: siteTags }, null, 1) + '\n');
guard(path.join(root, 'dist', 'juel-site.js'));
console.log(`dist/juel-site.json: ${siteTags.join(', ')}`);

// dist/site/ (QUESTIONS §103 Q4, jollify W12.16): one file per element a generated page can hold (site-elements/*.ts,
// built by the `elements` target), and dist/site/elements.json saying which elements each defines. Jollify gives a
// page only the files for the elements on it, and a package carries only the files its pages use, instead of all
// of juel.js. A page with an element none of them defines still gets juel.js.
const elementsDir = path.join(root, 'site-elements');
const built = path.join(root, 'dist', 'site');
if (fs.existsSync(elementsDir) && fs.existsSync(built)) {
    const files = {};
    for (const entry of fs.readdirSync(elementsDir).filter(f => f.endsWith('.ts')).sort()) {
        const file = entry.replace(/\.ts$/, '.js');
        if (!guard(path.join(built, file))) throw new Error(`dist/site/${file} is missing: run npm run build:elements`);
        files[file] = tagsOf(path.join(elementsDir, entry));
        if (!files[file].length) throw new Error(`site-elements/${entry} defines no juel-* element`);
    }
    fs.writeFileSync(path.join(built, 'elements.json'), JSON.stringify({ folder: 'site', files }, null, 1) + '\n');
    console.log(`dist/site/elements.json: ${Object.keys(files).length} files, ${new Set(Object.values(files).flat()).size} elements`);
}
