// Builds dist/site/<name>.js from each site-elements/<name>.ts (QUESTIONS §103 Q4): one Parcel run per element, one
// after another, with the `elements` target (a classic script, no source map). One run for all of them crashed Parcel
// while bundling (a segfault), and with no workers it failed on DialogManager's bundle-text CSS ("missing dev dep
// request"); one entry at a time builds every time. A run that fails is tried once more (Parcel is flaky here). Then
// tools/site-manifest.mjs writes dist/site/elements.json and puts its guard on each file.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const parcel = path.join(root, 'node_modules', 'parcel', 'lib', 'cli.js');
const entries = fs.readdirSync(path.join(root, 'site-elements')).filter(f => f.endsWith('.ts')).sort();
const only = process.argv.slice(2);
fs.mkdirSync(path.join(root, 'dist', 'site'), { recursive: true });
for (const entry of entries.filter(e => !only.length || only.includes(e.replace(/\.ts$/, '')))) {
    let result;
    for (let attempt = 1; attempt <= 2; attempt++) {
        result = spawnSync(process.execPath, [parcel, 'build', `site-elements/${entry}`, '--target', 'elements', '--no-cache'], { cwd: root, encoding: 'utf8' });
        if (result.status === 0) break;
        console.log(`${entry}: Parcel failed (${result.status ?? result.signal}), ${attempt === 1 ? 'trying again' : 'giving up'}`);
    }
    if (result.status !== 0) {
        console.error(`${result.stdout}\n${result.stderr}`.trim().split('\n').filter(l => !/^\s+at /.test(l)).slice(-20).join('\n'));
        process.exit(1);
    }
    const size = fs.statSync(path.join(root, 'dist', 'site', entry.replace(/\.ts$/, '.js'))).size;
    console.log(`dist/site/${entry.replace(/\.ts$/, '.js')}  ${(size / 1024).toFixed(1)} kB`);
}
const manifest = spawnSync(process.execPath, [path.join(root, 'tools', 'site-manifest.mjs')], { cwd: root, stdio: 'inherit' });
process.exit(manifest.status ?? 1);
