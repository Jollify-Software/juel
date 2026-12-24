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
