// juel-frame, buffered: the page waiting behind is shown when it says it's ready, unless the app cancels that message.
import { expect, test } from '@playwright/test';

test('frame: cancelling the ready message keeps the page on show; the next content swaps as usual', async ({ page }) => {
    await page.goto('examples/Display/Frame/frame.html');
    const seen = await page.evaluate(async () => {
        const frame = document.createElement('juel-frame') as HTMLElement & { srcdoc: string; send(data: unknown): void };
        frame.setAttribute('buffered', '');
        frame.setAttribute('ready-type', 'ready');
        document.body.append(frame);
        let hold = false, readies = 0;
        const loads: string[] = [];
        // Which page is on show answers `who`.
        frame.addEventListener('frame-message', e => {
            const { data, pending } = (e as CustomEvent).detail;
            if (data.type === 'ready') { readies++; if (pending && hold) e.preventDefault(); }
            if (data.type === 'me') loads.push(data.name);
        });
        const content = (name: string) => `<script>addEventListener('message', () => parent.postMessage({ type: 'me', name: '${name}' }, '*')); parent.postMessage({ type: 'ready' }, '*');<\/script>`;
        const show = async (name: string) => {
            const was = readies;
            frame.srcdoc = content(name);
            for (let i = 0; i < 100 && readies === was; i++) await new Promise(r => setTimeout(r, 30));
            await new Promise(r => setTimeout(r, 100));
            frame.send('who');
            await new Promise(r => setTimeout(r, 200));
        };
        await show('one');
        hold = true;
        await show('two');
        hold = false;
        await show('three');
        return loads;
    });
    expect(seen).toEqual(['one', 'one', 'three']);
});

test('frame: ask-first hears what the page on show had already said before it swaps', async ({ page }) => {
    await page.goto('examples/Display/Frame/frame.html');
    const seen = await page.evaluate(async () => {
        const run = async (ask: boolean, answers: boolean) => {
            const frame = document.createElement('juel-frame') as HTMLElement & { srcdoc: string };
            frame.setAttribute('buffered', '');
            frame.setAttribute('ready-type', 'ready');
            if (ask) frame.setAttribute('ask-first', '');
            document.body.append(frame);
            const heard: string[] = [];
            let clicked = false;
            frame.addEventListener('frame-message', e => {
                const { data, pending } = (e as CustomEvent).detail;
                heard.push(`${pending ? 'behind' : 'shown'} ${data.type}`);
                if (data.type === 'click' && !pending) clicked = true;
                if (data.type === 'ready' && pending && clicked) { e.preventDefault(); heard.push('kept'); }
            });
            const wait = async (ok: () => boolean) => { for (let i = 0; i < 60 && !ok(); i++) await new Promise(r => setTimeout(r, 25)); };
            const answer = answers ? `addEventListener('message', e => { if (e.data.type === 'juel-frame-ask') parent.postMessage({ type: 'juel-frame-answer', id: e.data.id }, '*'); });` : '';
            frame.srcdoc = `<script>${answer} parent.postMessage({ type: 'ready' }, '*');<\/script>`;
            await wait(() => heard.length > 0);
            const shown = [...frame.shadowRoot!.querySelectorAll('iframe')].find(f => !f.classList.contains('back'))!;
            // The page on show is clicked as the new one says it's ready: its word of it is posted just after, and waits behind it.
            const once = (e: MessageEvent) => {
                if (e.data?.type !== 'ready') return;
                window.removeEventListener('message', once, true);
                window.dispatchEvent(new MessageEvent('message', { data: e.data, source: e.source }));
                e.stopImmediatePropagation();
                window.dispatchEvent(new MessageEvent('message', { data: { type: 'click' }, source: shown.contentWindow }));
            };
            window.addEventListener('message', once, true);
            frame.srcdoc = `<script>parent.postMessage({ type: 'ready' }, '*');<\/script>`;
            await new Promise(r => setTimeout(r, 700));
            const swapped = shown.classList.contains('back');
            frame.remove();
            return { heard, swapped };
        };
        return { asked: await run(true, true), silent: await run(true, false), before: await run(false, true) };
    });
    expect(seen.asked).toEqual({ heard: ['shown ready', 'shown click', 'behind ready', 'kept'], swapped: false });
    // One that never answers is waited for, not for ever.
    expect(seen.silent).toEqual({ heard: ['shown ready', 'shown click', 'behind ready', 'kept'], swapped: false });
    // Without it the swap comes first, and the click is lost.
    expect(seen.before.swapped).toBe(true);
    expect(seen.before.heard).not.toContain('shown click');
});

test('frame: ask-first keeps the page swapped out a moment, and a late word from it can bring it back', async ({ page }) => {
    await page.goto('examples/Display/Frame/frame.html');
    const seen = await page.evaluate(async () => {
        const wait = async (ok: () => boolean, ms = 3000) => { for (let i = 0; i < ms / 25 && !ok(); i++) await new Promise(r => setTimeout(r, 25)); return ok(); };
        const run = async (comeBack: boolean) => {
            const frame = document.createElement('juel-frame') as HTMLElement & { srcdoc: string; send(data: unknown): void };
            frame.setAttribute('buffered', '');
            frame.setAttribute('ready-type', 'ready');
            frame.setAttribute('ask-first', '');
            document.body.append(frame);
            const heard: string[] = [];
            let loads = 0;
            frame.addEventListener('frame-load', () => loads++);
            frame.addEventListener('frame-message', e => {
                const { data, pending, late, back } = (e as CustomEvent).detail;
                heard.push(`${late ? 'late ' : pending ? 'behind ' : ''}${data.type}`);
                if (late && comeBack && data.type === 'typed') back();
            });
            const content = (name: string) => `<script>addEventListener('message', e => { if (e.data.type === 'juel-frame-ask') { parent.postMessage({ type: 'juel-frame-answer', id: e.data.id }, '*'); ${name === 'one' ? "setTimeout(() => parent.postMessage({ type: 'typed' }, '*'), 100);" : ''} } if (/away|back/.test(e.data.type)) parent.postMessage({ type: '${name} ' + e.data.type }, '*'); if (e.data === 'who') parent.postMessage({ type: '${name}' }, '*'); }); parent.postMessage({ type: 'ready' }, '*');<\/script>`;
            frame.srcdoc = content('one');
            await wait(() => heard.includes('ready'));
            await new Promise(r => setTimeout(r, 150));
            frame.srcdoc = content('two');
            await wait(() => heard.some(h => h.endsWith('typed')));
            // Longer than it's kept: the one that went is empty by now, and the one on show answers.
            await new Promise(r => setTimeout(r, 700));
            frame.send('who');
            await new Promise(r => setTimeout(r, 200));
            const empty = [...frame.shadowRoot!.querySelectorAll('iframe')].map(f => `${f.classList.contains('back') ? 'back' : 'shown'} ${f.getAttribute('src') ?? 'page'}`).sort();
            frame.remove();
            return { heard, empty };
        };
        return { left: await run(false), back: await run(true) };
    });
    // Each is told as it goes, and as it comes back (its sound stops, and plays on).
    expect(seen.left).toEqual({ heard: ['ready', 'behind ready', 'late one juel-frame-away', 'late typed', 'two'], empty: ['back about:blank', 'shown page'] });
    expect(seen.back).toEqual({ heard: ['ready', 'behind ready', 'late one juel-frame-away', 'late typed', 'one juel-frame-back', 'one'], empty: ['back about:blank', 'shown page'] });
});

test('frame: ask-first empties the page swapped out only once it has answered, so its last word is heard', async ({ page }) => {
    await page.goto('examples/Display/Frame/frame.html');
    const seen = await page.evaluate(async () => {
        const run = async (answers: boolean) => {
            const frame = document.createElement('juel-frame') as HTMLElement & { srcdoc: string };
            frame.setAttribute('buffered', '');
            frame.setAttribute('ready-type', 'ready');
            frame.setAttribute('ask-first', '');
            document.body.append(frame);
            const heard: string[] = [];
            frame.addEventListener('frame-message', e => {
                const { data, late } = (e as CustomEvent).detail;
                heard.push(`${late ? 'late ' : ''}${data.type}`);
            });
            const wait = async (ok: () => boolean) => { for (let i = 0; i < 60 && !ok(); i++) await new Promise(r => setTimeout(r, 25)); };
            // Its last word is on its way as the half second ends: said just before the second answer.
            frame.srcdoc = `<script>let asked = 0; addEventListener('message', e => { if (e.data.type !== 'juel-frame-ask') return; if (++asked === 2) { parent.postMessage({ type: 'last word' }, '*'); if (!${answers}) return; } parent.postMessage({ type: 'juel-frame-answer', id: e.data.id }, '*'); }); parent.postMessage({ type: 'ready' }, '*');<\/script>`;
            await wait(() => heard.includes('ready'));
            const old = [...frame.shadowRoot!.querySelectorAll('iframe')].find(f => !f.classList.contains('back'))!;
            const empty = () => old.getAttribute('src') === 'about:blank';
            frame.srcdoc = `<script>parent.postMessage({ type: 'ready' }, '*');<\/script>`;
            await wait(() => old.classList.contains('back'));
            await new Promise(r => setTimeout(r, 900));
            const soon = empty();
            if (!soon) await new Promise(r => setTimeout(r, 2000));
            const inTheEnd = empty();
            frame.remove();
            return { said: heard.includes('late last word'), soon, inTheEnd };
        };
        return { answers: await run(true), silent: await run(false) };
    });
    expect(seen.answers).toEqual({ said: true, soon: true, inTheEnd: true });
    // One that doesn't answer isn't kept for ever.
    expect(seen.silent).toEqual({ said: true, soon: false, inTheEnd: true });
});
