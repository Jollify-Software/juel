// juel-markdown-editor's opt-in writer look, on examples/Editors/MarkdownEditor/writer.html.
import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
    await page.goto('examples/Editors/MarkdownEditor/writer.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.locator('#writer .cm-line').first().waitFor();
}
// The computed style of the innermost element holding `text` in editor `id`.
const styleOf = (page: Page, id: string, text: string) => page.evaluate(([id, text]) => {
    const all = [...document.querySelectorAll(`#${id} .cm-content *`)] as HTMLElement[];
    const el = all.reverse().find(e => e.textContent!.includes(text))!;
    const cs = getComputedStyle(el);
    let underline = false;
    for (let e: HTMLElement | null = el; e && !e.classList.contains('cm-content'); e = e.parentElement)
        if (getComputedStyle(e).textDecorationLine.includes('underline')) underline = true;
    return { underline, weight: cs.fontWeight, family: cs.fontFamily };
}, [id, text]);

test('the text box has a name: "Text" by default, editor-label when set (axe aria-input-field-name)', async ({ page }) => {
    await open(page);
    await expect(page.locator('#plain .cm-content')).toHaveAttribute('aria-label', 'Text');
    await page.evaluate(async () => { const e = document.getElementById('plain') as any; e.editorLabel = 'Notes'; await e.updateComplete; });
    await expect(page.locator('#plain .cm-content')).toHaveAttribute('aria-label', 'Notes');
});

test('by default the heading is underlined, as before', async ({ page }) => {
    await open(page);
    expect((await styleOf(page, 'plain', 'A heading')).underline).toBe(true);
    // ...and so is the front matter's last line, read as a setext heading.
    expect((await styleOf(page, 'plain', 'theme: dark')).underline).toBe(true);
});

test('writer: headings bold, not underlined; front matter is not a heading', async ({ page }) => {
    await open(page);
    const h = await styleOf(page, 'writer', 'A heading');
    expect(h.underline).toBe(false);
    expect(Number(h.weight)).toBeGreaterThanOrEqual(700);
    const fm = await styleOf(page, 'writer', 'theme: dark');
    expect(fm.underline).toBe(false);
    expect(Number(fm.weight)).toBeLessThan(700);
    expect(fm.family).toMatch(/mono|Consolas/i);
});

test('prose: the text is proportional, code stays monospace', async ({ page }) => {
    await open(page);
    expect((await styleOf(page, 'writer', 'Some')).family).not.toMatch(/mono|Consolas/i);
    expect((await styleOf(page, 'writer', 'code')).family).toMatch(/mono|Consolas/i);
    expect((await styleOf(page, 'plain', 'Some')).family).toMatch(/mono|Consolas/i);
});

test('writer can be turned on and off after the editor is made', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { (document.getElementById('plain') as any).writer = true; });
    await expect.poll(async () => (await styleOf(page, 'plain', 'A heading')).underline).toBe(false);
    await page.evaluate(() => { (document.getElementById('plain') as any).writer = false; });
    await expect.poll(async () => (await styleOf(page, 'plain', 'A heading')).underline).toBe(true);
});

test('setDividers: a rule above each slide, its number in the gutter, following edits', async ({ page }) => {
    await open(page);
    const state = () => page.evaluate(() => {
        const ed = document.getElementById('divided')!;
        const lines = [...ed.querySelectorAll('.cm-line')] as HTMLElement[];
        return {
            ruled: lines.filter(l => l.classList.contains('cm-juel-divider')).map(l => l.textContent),
            labels: [...ed.querySelectorAll('.cm-juel-divider-gutter .cm-gutterElement')].map(g => g.textContent).filter(Boolean),
            plainGutter: !!document.querySelector('#plain .cm-juel-divider-gutter'),
        };
    });
    let s = await state();
    expect(s.ruled).toEqual(['# One', '# Two', '# Three']);
    expect(s.labels).toEqual(['1', '2', '3']);
    expect(s.plainGutter).toBe(false); // no gutter until setDividers is called
    // Typing above a divider moves it with its line.
    await page.evaluate(() => (document.getElementById('divided') as any).replaceRange(0, 0, 'Intro\n\n'));
    s = await state();
    expect(s.ruled).toEqual(['# One', '# Two', '# Three']);
    await page.evaluate(() => (document.getElementById('divided') as any).setDividers([{ offset: 0, label: 'A' }]));
    s = await state();
    expect(s.ruled).toEqual(['Intro']);
    expect(s.labels).toEqual(['A']);
});

test('front-matter-chip: the front matter folds into a named chip; it opens and expands', async ({ page }) => {
    await open(page);
    const chip = page.locator('#chip .cm-juel-fm-chip');
    await expect(chip).toHaveCount(1);
    await expect(chip.locator('.cm-juel-fm-name')).toHaveText('Deck settings');
    // Collapsed: the YAML isn't drawn, the rest of the text is.
    await expect(page.locator('#chip .cm-content')).not.toContainText('theme: dark');
    await expect(page.locator('#chip .cm-content')).toContainText('A heading');
    // The other editors have no chip.
    await expect(page.locator('#writer .cm-juel-fm-chip')).toHaveCount(0);
    // The name fires front-matter-open.
    await chip.locator('.cm-juel-fm-name').click();
    await expect(page.locator('#chip-log')).toHaveText('front-matter-open 1');
    // The chevron shows the YAML (with the chip still above it), and hides it again.
    await chip.locator('.cm-juel-fm-toggle').click();
    await expect(page.locator('#chip .cm-content')).toContainText('theme: dark');
    await expect(page.locator('#chip .cm-juel-fm-toggle')).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#chip .cm-juel-fm-toggle').click();
    await expect(page.locator('#chip .cm-content')).not.toContainText('theme: dark');
    // The text itself is unchanged by all this.
    expect(await page.evaluate(() => (document.getElementById('chip') as any).content)).toContain('theme: dark\n---\n');
    // Without a closing ---, there's no chip.
    await page.evaluate(() => { (document.getElementById('chip') as any).content = '---\ntitle: x\n\n# A\n'; });
    await expect(page.locator('#chip .cm-juel-fm-chip')).toHaveCount(0);
});

test('front-matter-chip: Select all (Ctrl+A or selectAll()) and typing keep the folded front matter', async ({ page }) => {
    await open(page);
    const content = () => page.evaluate(() => (document.getElementById('chip') as any).content as string);
    const fm = (await content()).match(/^---\n[\s\S]*?\n---\n/)![0];
    // Ctrl+A with the cursor in the body, then typing over the selection.
    await page.locator('#chip .cm-content').getByText('A heading').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('New words');
    expect(await content()).toBe(`${fm}New words`);
    // The method too.
    await page.evaluate(() => { const ed = document.getElementById('chip') as any; ed.content = ed.content + '\n\nMore.\n'; });
    await expect.poll(() => page.evaluate(() => (document.getElementById('chip') as any).editorView.state.doc.toString())).toContain('More.');
    await page.evaluate(() => (document.getElementById('chip') as any).selectAll());
    await page.keyboard.type('Again');
    expect(await content()).toBe(`${fm}Again`);
    // With no chip (the writer editor), Select all is the whole text, as before.
    await page.evaluate(() => { (document.getElementById('writer') as any).content = '---\ntheme: dark\n---\n\n# A\n'; });
    await expect.poll(() => page.evaluate(() => (document.getElementById('writer') as any).editorView.state.doc.toString())).toContain('# A');
    await page.evaluate(() => (document.getElementById('writer') as any).selectAll());
    await page.keyboard.type('All');
    expect(await page.evaluate(() => (document.getElementById('writer') as any).content)).toBe('All');
});

test('front-matter-chip: the writer\'s own edits can\'t delete the folded chip; the app\'s writes still can', async ({ page }) => {
    await open(page);
    const content = () => page.evaluate(() => (document.getElementById('chip') as any).content as string);
    const start = await content();
    const fm = start.match(/^---\n[\s\S]*?\n---\n/)![0];
    const body = start.slice(fm.length);
    // Backspace at the body's very start would join the body to the closing ---: nothing happens.
    await page.evaluate(n => { const ed = document.getElementById('chip') as any; ed.setCursor(n); ed.focus(); }, fm.length);
    await page.keyboard.press('Backspace');
    expect(await content()).toBe(start);
    // A selection from the top into the body (as a drag or Shift+Up makes it), typed over: only the body's part goes.
    const select = () => page.evaluate(n => {
        const ed = document.getElementById('chip') as any;
        ed.editorView.dispatch({ selection: { anchor: 0, head: n } });
        ed.focus();
    }, fm.length + 4);
    await select();
    await page.keyboard.type('X');
    expect(await content()).toBe(`${fm}X${body.slice(4)}`);
    await select();
    await page.keyboard.press('Delete');
    const rest = `X${body.slice(4)}`.slice(4);
    expect(await content()).toBe(`${fm}${rest}`);
    // The app's own write (a settings form) still changes the front matter.
    await page.evaluate(n => (document.getElementById('chip') as any).replaceRange(0, n, '---\ntheme: light\n---\n'), fm.length);
    expect(await content()).toBe(`---\ntheme: light\n---\n${rest}`);
});

const long = 'This paragraph is long enough to need several visual lines in an editor of ordinary width, '.repeat(4);
// Fills editor `id` with one long line, puts the cursor at its start and focuses it.
async function fillLong(page: Page, id: string) {
    await page.evaluate(([id, long]) => {
        const ed = document.getElementById(id) as any;
        ed.content = long;
    }, [id, long]);
    await expect.poll(() => page.evaluate(id => (document.getElementById(id) as any).editorView.state.doc.length, id)).toBe(long.length);
    await page.evaluate(id => { const ed = document.getElementById(id) as any; ed.setCursor(0); ed.focus(); }, id);
}
const overflows = (page: Page, id: string) => page.evaluate(id => {
    const s = document.querySelector(`#${id} .cm-scroller`) as HTMLElement;
    return s.scrollWidth > s.clientWidth + 1;
}, id);

test('writer: long lines soft-wrap; by default they run off the edge, as before', async ({ page }) => {
    await open(page);
    await fillLong(page, 'writer');
    await fillLong(page, 'plain');
    expect(await overflows(page, 'writer')).toBe(false);
    expect(await overflows(page, 'plain')).toBe(true);
});

test('writer: End and ArrowDown move by visual line inside a wrapped paragraph', async ({ page }) => {
    await open(page);
    await fillLong(page, 'writer');
    const cursor = () => page.evaluate(() => (document.getElementById('writer') as any).cursor as number);
    await page.keyboard.press('End');
    const end = await cursor();
    expect(end).toBeGreaterThan(0);
    expect(end).toBeLessThan(long.length);
    await page.keyboard.press('Home');
    expect(await cursor()).toBe(0);
    await page.keyboard.press('ArrowDown');
    const down = await cursor();
    expect(down).toBeGreaterThan(0);
    expect(down).toBeLessThan(long.length);
});

// W1.3a (jollify DOCUMENT-ROUNDS-FIXES-PLAN): a list typed the ordinary way after Enter carried it on.
const typeAfter = async (page: Page, id: string, start: string, keys: string) => {
    await page.evaluate(([id, start]) => { (document.getElementById(id) as any).content = start; }, [id, start]);
    await expect.poll(() => page.evaluate(id => (document.getElementById(id) as any).editorView.state.doc.length, id)).toBe(start.length);
    await page.evaluate(([id, at]) => { const ed = document.getElementById(id) as any; ed.setCursor(Number(at)); ed.focus(); }, [id, String(start.length)]);
    await page.keyboard.press('Enter');
    await page.keyboard.type(keys);
    return page.evaluate(id => (document.getElementById(id) as any).editorView.state.doc.toString(), id);
};

test('a list typed the ordinary way after Enter keeps one marker', async ({ page }) => {
    await open(page);
    for (const id of ['writer', 'plain']) {
        expect(await typeAfter(page, id, '- one', '- two')).toBe('- one\n- two');
        expect(await typeAfter(page, id, '* one', '- two')).toBe('* one\n* two');
        expect(await typeAfter(page, id, '1. one', '2. two')).toBe('1. one\n2. two');
        expect(await typeAfter(page, id, '- one\n  - inner', '- two')).toBe('- one\n  - inner\n  - two');
        // The carry-on itself, and a dash inside the words, are as before.
        expect(await typeAfter(page, id, '- one', 'two - three')).toBe('- one\n- two - three');
    }
});

test('code typed with its own spaces in a fenced block stays as typed', async ({ page }) => {
    await open(page);
    const lines = ['function total(items) {', '  let sum = 0;', '  for (const i of items) {', '    sum += i;', '  }', '  return sum;', '}'];
    for (const id of ['writer', 'plain']) {
        // Dev's keys: each line with its own leading spaces, Enter after each, the closing fence, then words.
        const got = await typeAfter(page, id, '```js', [...lines, '```', 'After the code.'].join('\n'));
        expect(got).toBe(['```js', ...lines, '```', 'After the code.'].join('\n'));
        // Typing no spaces keeps the indent Enter carried on; a closing fence after it goes back to the fence's own.
        expect(await typeAfter(page, id, '```\n    a', 'b\n```')).toBe('```\n    a\n    b\n```');
        // Outside a code block, brackets still close themselves, as before.
        expect(await typeAfter(page, id, 'Words', '(x')).toBe('Words\n(x)');
    }
});

// Link text's contrast on `bg` with the app's light orange accent and the theme's text colour `text`.
const linkContrast = (page: Page, text: string, bg: string) => page.evaluate(async ([text, bg]) => {
    document.documentElement.style.setProperty('--juel-accent', '#F4803C');
    document.documentElement.style.setProperty('--juel-text', text);
    const ed = document.getElementById('writer') as any;
    ed.content = 'See [a link](https://example.com) here.\n';
    await new Promise(r => setTimeout(r, 100));
    const all = [...document.querySelectorAll('#writer .cm-content *')] as HTMLElement[];
    const el = all.reverse().find(e => e.textContent === 'a link')!;
    // The canvas turns any computed colour (color-mix gives color(srgb ...)) into bytes.
    const rgb = (c: string) => {
        const x = document.createElement('canvas').getContext('2d')!;
        x.fillStyle = c; x.fillRect(0, 0, 1, 1);
        return [...x.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const lum = (c: number[]) => c.map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const [a, b] = [lum(rgb(getComputedStyle(el).color)), lum(rgb(bg))];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}, [text, bg]);

test('writer: link text keeps WCAG AA contrast with a light accent, light and dark', async ({ page }) => {
    await open(page);
    expect(await linkContrast(page, '#1d1f23', '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(await linkContrast(page, '#e8e9ec', '#1e1f22')).toBeGreaterThanOrEqual(4.5);
});

test('replaceRange with joinLast: letters that arrive one at a time are one undo step; without it, each its own', async ({ page }) => {
    await open(page);
    const type = (join: boolean) => page.evaluate(async join => {
        const ed = document.getElementById('plain') as any;
        ed.content = 'One';
        await ed.updateComplete;
        const from = ed.undoDepth;
        ed.replaceRange(3, 3, '\n\nT');
        for (const letter of 'wo') {
            await new Promise(r => setTimeout(r, 650)); // past the editor's own half second for typing
            ed.replaceRange(ed.content.length, ed.content.length, letter, join);
        }
        const steps = ed.undoDepth - from, typed = ed.content;
        ed.undo();
        const undone = ed.content;
        ed.redo();
        return { steps, typed, undone, redone: ed.content };
    }, join);
    expect(await type(true)).toEqual({ steps: 1, typed: 'One\n\nTwo', undone: 'One', redone: 'One\n\nTwo' });
    expect(await type(false)).toEqual({ steps: 3, typed: 'One\n\nTwo', undone: 'One\n\nTw', redone: 'One\n\nTwo' });
});

test('replaceRange with joinLast can change the folded front matter, in the last edit\'s undo step', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(async () => {
        const ed = document.querySelector('juel-markdown-editor[front-matter-chip]') as any;
        ed.content = '---\ntitle: Rivers\n---\n\n# Rivers\n';
        await ed.updateComplete;
        ed.replaceRange(25, 31, 'Canals');
        ed.replaceRange(0, 22, '---\ntitle: Canals\n---\n', true);
        const both = ed.content;
        ed.undo();
        return [both, ed.content];
    })).toEqual(['---\ntitle: Canals\n---\n\n# Canals\n', '---\ntitle: Rivers\n---\n\n# Rivers\n']);
});
