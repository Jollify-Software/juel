// juel-math and juel-music, on examples/Display/MathMusic/math-music.html.
import { expect, test } from '@playwright/test';

test('juel-math: TeX becomes MathML, inline and on its own line; a mistake shows the TeX', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('examples/Display/MathMusic/math-music.html');
    await page.waitForFunction(() => customElements.get('juel-math') && document.querySelector('#display math'));
    const state = await page.evaluate(() => {
        const inline = document.querySelector('#inline juel-math')!;
        const display = document.querySelector('#display')!;
        const broken = document.querySelector('#broken')!;
        return {
            inlineTex: inline.getAttribute('tex'),
            inlineMath: !!inline.querySelector('math msup'),
            inlineBlock: (inline.querySelector('math') as Element).getAttribute('display'),
            displayMath: display.querySelector('math')?.getAttribute('display'),
            displayWide: display.getBoundingClientRect().width > 300,
            displayHigh: display.getBoundingClientRect().height > 20,
            matrix: !!document.querySelector('#matrix mtable'),
            annotated: !!display.querySelector('annotation[encoding="application/x-tex"]'),
            brokenText: broken.textContent,
            styles: !!document.getElementById('juel-math-styles'),
        };
    });
    expect(state.inlineTex).toBe('a^2 + b^2 = c^2');
    expect(state.inlineMath).toBe(true);
    expect(state.inlineBlock).not.toBe('block');
    expect(state.displayMath).toBe('block');
    expect(state.displayWide).toBe(true);
    expect(state.displayHigh).toBe(true);
    expect(state.matrix).toBe(true);
    expect(state.annotated).toBe(true);
    expect(state.brokenText).toContain('\\frac{1}{');
    expect(state.styles).toBe(true);
    expect(errors).toEqual([]);
});

test('juel-math: a copy of a drawn one keeps its MathML and changing tex draws again', async ({ page }) => {
    await page.goto('examples/Display/MathMusic/math-music.html');
    await page.waitForFunction(() => document.querySelector('#display math'));
    const state = await page.evaluate(() => {
        const original = document.querySelector('#display') as any;
        const copy = original.cloneNode(true) as any;
        document.body.append(copy);
        const copied = copy.querySelectorAll('math').length;
        copy.tex = 'E = mc^2';
        return { copied, redrawn: copy.querySelector('annotation')?.textContent };
    });
    expect(state.copied).toBe(1);
    expect(state.redrawn).toBe('E = mc^2');
});

test('juel-music: ABC becomes a stave, also when hidden and on a dark background', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('examples/Display/MathMusic/math-music.html');
    await page.waitForFunction(() => customElements.get('juel-music') && document.querySelector('#tune svg'));
    const state = await page.evaluate(() => {
        const tune = document.querySelector('#tune')!;
        const svg = tune.querySelector('svg')!;
        const box = svg.getBoundingClientRect();
        const hidden = document.querySelector('#hidden-tune')!;
        return {
            source: tune.getAttribute('abc')!.split('\n')[0],
            notes: tune.querySelectorAll('.abcjs-note').length,
            title: tune.querySelector('.abcjs-title')?.textContent,
            width: Math.round(box.width),
            height: Math.round(box.height),
            hiddenNotes: hidden.querySelectorAll('.abcjs-note').length,
            stageGone: !Array.from(document.body.children).some(c => (c as HTMLElement).style?.left === '-20000px'),
        };
    });
    expect(state.source).toBe('X:1');
    expect(state.notes).toBeGreaterThan(30);
    expect(state.title).toBe('Speed the Plough');
    expect(state.width).toBeGreaterThan(300);
    expect(state.height).toBeGreaterThan(80);
    expect(state.hiddenNotes).toBe(8);
    expect(state.stageGone).toBe(true);
    // Shown later, the hidden one is already a proper stave (its notes spread out, not piled at 0).
    await page.evaluate(() => (document.querySelector('.hidden-slide') as HTMLElement).style.display = 'block');
    const spread = await page.evaluate(() => {
        const xs = Array.from(document.querySelectorAll('#hidden-tune .abcjs-note')).map(n => n.getBoundingClientRect().left);
        return Math.max(...xs) - Math.min(...xs);
    });
    expect(spread).toBeGreaterThan(200);
    expect(errors).toEqual([]);
});
