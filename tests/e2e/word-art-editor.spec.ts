// juel-word-art-editor (WORD-ART-PLAN.md WA2), on examples/Visualization/WordArt/word-art-editor.html. WA2's proof: "Summer
// Fair" on an arch with an outline and a shadow, made by keys only (no click anywhere).
import { expect, test } from '@playwright/test';

const page_ = 'examples/Visualization/WordArt/word-art-editor.html';

test('word art editor: "Summer Fair" on an arch with an outline and a shadow, by keys only', async ({ page }) => {
    await page.goto(page_);
    await page.waitForFunction(() => (window as any).exampleReady);
    const editor = page.locator('#editor');
    await expect(editor.locator('.preview svg')).toHaveCount(1);
    // Words: the first stop on the page.
    await page.keyboard.press('Tab');
    await expect(editor.getByLabel('Words')).toBeFocused();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Summer Fair');
    // Font: keep the first.
    await page.keyboard.press('Tab');
    await expect(editor.getByLabel('Font')).toBeFocused();
    // Shape: one stop for the group, on the chosen one; the arrow moves the choice.
    await page.keyboard.press('Tab');
    await expect(editor.getByRole('radio', { name: 'Straight' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(editor.getByRole('radio', { name: 'Arch up' })).toBeFocused();
    await expect(editor.getByRole('radio', { name: 'Arch up' })).toHaveAttribute('aria-checked', 'true');
    await expect(editor.locator('.shapes button[tabindex="0"]')).toHaveCount(1);
    // How much: two steps up.
    await page.keyboard.press('Tab');
    await expect(editor.getByLabel('How much')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    // Colour, then Outline: Space turns it on.
    await page.keyboard.press('Tab');
    await expect(editor.getByLabel('Colour', { exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(editor.getByLabel('Outline', { exact: true })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(editor.getByLabel('Outline colour')).toBeVisible();
    // Shadow: past the outline's colour; the arrow picks the first kind.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(editor.getByLabel('Shadow', { exact: true })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#log')).toHaveText('Summer Fair: arch-up 0.6, outline, hard shadow, #1f5f8b');

    const made = await page.evaluate(() => {
        const e = document.getElementById('editor') as any;
        return { recipe: e.recipe, svg: e.svg as string, read: (window as any).juel.wordArt.readWordArt(e.svg) };
    });
    expect(made.recipe).toMatchObject({ lines: ['Summer Fair'], font: 'Boxes', shape: 'arch-up', amount: 0.6 });
    expect(made.recipe.outline).toBeTruthy();
    expect(made.recipe.shadow.kind).toBe('hard');
    expect(made.svg).toContain('<title>Summer Fair</title>');
    // The picture carries its recipe: Edit can reopen it.
    expect(made.read).toEqual(made.recipe);
    // The live picture is the one the editor gives.
    const shown = await editor.locator('.preview svg title').textContent();
    expect(shown).toBe('Summer Fair');
});

test('word art editor: the other finishes go on and off from the keyboard, and the picture keeps each', async ({ page }) => {
    await page.goto(page_);
    await page.waitForFunction(() => (window as any).exampleReady);
    const editor = page.locator('#editor');
    await expect(editor.locator('.preview svg')).toHaveCount(1);
    await expect(editor.getByLabel('Second outline')).toHaveCount(0); // only with an outline
    await editor.getByLabel('Outline', { exact: true }).focus();
    await page.keyboard.press('Space');
    for (const name of ['Second outline', 'Blend into a second colour', 'Stripes', 'Glow', '3D edge']) {
        await editor.getByLabel(name, { exact: true }).focus();
        await page.keyboard.press('Space');
        await expect(editor.getByLabel(`${name}: colour`)).toBeVisible();
    }
    const made = await page.evaluate(() => {
        const e = document.getElementById('editor') as any;
        return { recipe: e.recipe, read: (window as any).juel.wordArt.readWordArt(e.svg) };
    });
    expect(made.recipe.secondOutline).toBeTruthy();
    expect(made.recipe.gradient).toEqual({ to: '#ffffff', angle: 90 });
    expect(made.recipe.stripes).toBeTruthy();
    expect(made.recipe.glow).toBeTruthy();
    expect(made.recipe.edge).toBeTruthy();
    expect(made.read).toEqual(made.recipe);
    // Off again: the recipe forgets it.
    await editor.getByLabel('Glow', { exact: true }).focus();
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => (document.getElementById('editor') as any).recipe.glow)).toBeUndefined();
});

test('word art editor: a font with no outlines says so; opening a saved one shows its choices', async ({ page }) => {
    await page.goto(page_);
    await page.waitForFunction(() => (window as any).exampleReady);
    const editor = page.locator('#editor');
    await editor.getByLabel('Font').selectOption('No outlines');
    await expect(editor.locator('.preview')).toContainText("This font can't be used for Word art");
    await page.evaluate(() => {
        const e = document.getElementById('editor') as any;
        e.recipe = { lines: ['Hope', 'Charity Shop'], font: 'Boxes', shape: 'wave', amount: 0.3, fill: '#2e7d32', shadow: { kind: 'soft', colour: '#000000', x: 0.06, y: 0.06 } };
    });
    await expect(editor.getByLabel('Words')).toHaveValue('Hope\nCharity Shop');
    await expect(editor.getByRole('radio', { name: 'Wave' })).toHaveAttribute('aria-checked', 'true');
    await expect(editor.getByLabel('How much')).toHaveValue('30');
    await expect(editor.getByLabel('Shadow', { exact: true })).toHaveValue('soft');
    await expect(editor.getByLabel('Outline', { exact: true })).not.toBeChecked();
    await expect(editor.locator('.preview svg')).toHaveCount(1);
    // Every target is big enough for a finger.
    const small = await page.evaluate(() => {
        const root = (document.getElementById('editor') as any).shadowRoot as ShadowRoot;
        // A tick box counts with its label: the row is what a finger taps.
        return Array.from(root.querySelectorAll('button, select, textarea, input'))
            .map(el => (el as HTMLInputElement).type === 'checkbox' ? el.parentElement! : el)
            .filter(el => el.getBoundingClientRect().height < 44).length;
    });
    expect(small).toBe(0);
});

test('word art editor: a picture fill comes from the host\'s chooser, changes, and goes again (WA3)', async ({ page }) => {
    // CONTROL=1: the page leaves the request unanswered, so the letters never get the picture and this fails.
    await page.goto(page_ + (process.env.CONTROL ? '?nopicture' : ''));
    await page.waitForFunction(() => (window as any).exampleReady);
    const editor = page.locator('#editor');
    await expect(editor.locator('.preview svg')).toHaveCount(1);
    const fill = editor.getByRole('button', { name: 'Fill with a picture…' });
    await fill.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#log')).toHaveAttribute('data-asked', 'new');
    await expect(editor.getByRole('button', { name: 'Change the picture…' })).toBeVisible();
    const made = await page.evaluate(() => {
        const e = document.getElementById('editor') as any;
        return { recipe: e.recipe, svg: e.svg as string, read: (window as any).juel.wordArt.readWordArt(e.svg) };
    });
    expect(made.recipe.picture.href).toMatch(/^data:image\/svg\+xml,/);
    // The picture is in the Word art once, in its <image>, and reading it back gives the same recipe.
    expect(made.svg.split('<image').length - 1).toBe(1);
    expect(made.read).toEqual(made.recipe);
    await expect(editor.locator('.preview svg image')).toHaveCount(1);
    // Change: the host is told which picture is there now.
    await editor.getByRole('button', { name: 'Change the picture…' }).click();
    await expect(page.locator('#log')).toHaveAttribute('data-asked', 'change');
    // Take it away: the letters are their colour again, and the keyboard stays on the fill button.
    await editor.getByRole('button', { name: 'Take the picture away' }).focus();
    await page.keyboard.press('Enter');
    await expect(fill).toBeFocused();
    expect(await page.evaluate(() => (document.getElementById('editor') as any).recipe.picture)).toBeUndefined();
    await expect(editor.locator('.preview svg image')).toHaveCount(0);
});

test('word art editor: the host\'s grouped font list chooses a font by typing (WA3)', async ({ page }) => {
    // CONTROL=1: the plain list (no `?grouped`), which has no field to type a search in: the test must fail.
    await page.goto(page_ + (process.env.CONTROL ? '' : '?grouped'));
    await page.waitForFunction(() => (window as any).exampleReady);
    const editor = page.locator('#editor');
    await expect(editor.locator('.preview svg')).toHaveCount(1);
    const list = editor.locator('juel-select.font-list');
    await expect(list).toHaveCount(1);
    await expect(editor.locator('select#font')).toHaveCount(0);
    // Tab from the words to the list's field, type part of a name, Enter.
    await editor.getByLabel('Words').focus();
    await page.keyboard.press('Tab');
    await page.keyboard.type('outl');
    await page.keyboard.press('Enter');
    await expect(editor.locator('.preview')).toContainText("This font can't be used for Word art");
    await expect.poll(() => page.evaluate(() => (document.getElementById('editor') as any).recipe.font)).toBe('No outlines');
    // Back to the first, the same way: the picture returns.
    await page.keyboard.press('Control+A');
    await page.keyboard.type('box');
    await page.keyboard.press('Enter');
    await expect(editor.locator('.preview svg')).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => (document.getElementById('editor') as any).recipe.font)).toBe('Boxes');
});

// WA5: the ready-made styles and a brand's colours (§3 points 5–6). A style is chosen by keys (one stop, arrows move
// the choice), gives its whole look and keeps the words; changing anything after shows no style as chosen; the brand's
// button sets the fill and the outline.
test('word art editor: a ready-made style by keys keeps the words; a brand\'s colours', async ({ page }) => {
    await page.goto(`${page_}?styles`);
    await page.waitForFunction(() => (window as any).exampleReady);
    const editor = page.locator('#editor');
    await expect(editor.locator('.styles button .thumb svg')).toHaveCount(3);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Summer Fair');
    // The styles' heading (it folds away), then the group: one stop, on the first while none is chosen.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(editor.getByRole('radio', { name: 'Fairground' })).toBeFocused();
    await expect(editor.locator('.styles button[tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press('ArrowRight');
    await expect(editor.getByRole('radio', { name: 'Neon sign' })).toBeFocused();
    await expect(editor.getByRole('radio', { name: 'Neon sign' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#log')).toHaveText('Summer Fair: straight 0.5, glow, #fff0fb');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#log')).toHaveText('Summer Fair: wave 0.3, blend, #7f4f24');
    const saloon = await page.evaluate(() => (document.getElementById('editor') as any).recipe);
    expect(saloon).toEqual({ lines: ['Summer Fair'], font: 'Boxes', shape: 'wave', amount: 0.3, fill: '#7f4f24', gradient: { to: '#e6b566', angle: 90 } });
    // The picture shows it.
    await expect(editor.locator('.preview svg title')).toHaveText('Summer Fair');
    // The brand's colours: fill and outline (on now), the blend's far colour too; no style is chosen after.
    await editor.getByRole('button', { name: 'Colours from Hope' }).click();
    await expect(page.locator('#log')).toHaveText('Summer Fair: wave 0.3, outline, blend, #2a9d8f');
    const branded = await page.evaluate(() => (document.getElementById('editor') as any).recipe);
    expect(branded.outline.colour).toBe('#f4a261');
    expect(branded.gradient.to).toBe('#f4a261');
    await expect(editor.locator('.styles button[aria-checked="true"]')).toHaveCount(0);
    // Choosing a style again gives its look whole (the brand's outline goes).
    await editor.getByRole('radio', { name: 'Fairground' }).click();
    await expect(page.locator('#log')).toHaveText('Summer Fair: arch-up 0.5, outline, block shadow, #e63946');
    await expect(editor.getByRole('radio', { name: 'Fairground' })).toHaveAttribute('aria-checked', 'true');
});
