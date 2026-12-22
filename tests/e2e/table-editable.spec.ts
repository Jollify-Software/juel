// juel-table editable (night 19 B1), on examples/Data/Table/editable.html.
// Control: CONTROL=1 turns `editable` off after the page loads: all five FAIL (the slots exist only while editable).
import { expect, test, type Page } from '@playwright/test';

const grid = (page: Page) => page.locator('#sales').evaluate((t: any) => t.value);
const cell = (page: Page, row: number, column: number) => page.locator(`#sales input[data-row="${row}"][data-column="${column}"]`);
const focused = (page: Page) => page.locator('#sales').evaluate(t => {
    const input = t.shadowRoot!.activeElement as HTMLInputElement | null;
    return input ? [Number(input.dataset.row), Number(input.dataset.column)] : null;
});

test.beforeEach(async ({ page }) => {
    await page.goto('examples/Data/Table/editable.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    if (process.env.CONTROL) await page.locator('#sales').evaluate((t: any) => { t.editable = false; return t.updateComplete; });
});

test('editable table: typing changes the grid and value-changed says so', async ({ page }) => {
    await cell(page, 1, 1).fill('13');
    expect((await grid(page))[1]).toEqual(['Q1', '13', '8']);
    await expect(page.locator('#log')).toContainText('"Q1","13","8"');
    await cell(page, 0, 2).fill('Spend');
    expect((await grid(page))[0]).toEqual(['Quarter', 'Sales', 'Spend']);
});

test('editable table: Tab, Shift+Tab, Enter and arrows move; Tab on the last cell adds a row', async ({ page }) => {
    await cell(page, 1, 0).click();
    await page.keyboard.press('Tab');
    expect(await focused(page)).toEqual([1, 1]);
    await page.keyboard.press('Shift+Tab');
    expect(await focused(page)).toEqual([1, 0]);
    await page.keyboard.press('Enter');
    expect(await focused(page)).toEqual([2, 0]);
    await page.keyboard.press('ArrowUp');
    expect(await focused(page)).toEqual([1, 0]);
    // The caret is at the end of "Q1": → moves to the next cell, ← (not at the start) stays.
    await page.keyboard.press('ArrowRight');
    expect(await focused(page)).toEqual([1, 1]);
    await page.keyboard.press('ArrowLeft');
    expect(await focused(page)).toEqual([1, 1]);
    await cell(page, 3, 2).click();
    await page.keyboard.press('Tab');
    expect((await grid(page)).length).toBe(5);
    expect(await focused(page)).toEqual([4, 0]);
    await page.keyboard.type('Q4');
    expect((await grid(page))[4]).toEqual(['Q4', '', '']);
});

test('editable table: Tab gets out of it, by way of + column, and leaves no empty row', async ({ page }) => {
    await cell(page, 0, 2).click();
    await page.keyboard.press('Tab');
    await expect(page.locator('#sales button.add-column')).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await focused(page)).toEqual([1, 0]);
    await cell(page, 3, 2).click();
    await page.keyboard.press('Tab'); // a new row, empty
    await page.keyboard.press('Enter'); // no second one
    expect((await grid(page)).length).toBe(5);
    await cell(page, 4, 2).click();
    await page.keyboard.press('Tab');
    await expect(page.locator('#sales input.cell-input:focus')).toHaveCount(0);
    await expect.poll(async () => (await grid(page)).length).toBe(4);
});

test('editable table: Alt+Delete takes a row away, and on a heading its column', async ({ page }) => {
    const before = await grid(page);
    await cell(page, 1, 1).click();
    await page.keyboard.press('Alt+Delete');
    expect(await grid(page)).toEqual(before.filter((_: unknown, i: number) => i !== 1));
    expect(await focused(page)).toEqual([1, 1]);
    await cell(page, 0, 1).click();
    await page.keyboard.press('Alt+Delete');
    expect((await grid(page))[0]).toEqual(['Quarter', 'Costs']);
});

test('editable table: + and − add and remove rows and columns, never the last', async ({ page }) => {
    const table = page.locator('#sales');
    await table.locator('button.add-column').click();
    expect((await grid(page))[0]).toEqual(['Quarter', 'Sales', 'Costs', '']);
    expect(await focused(page)).toEqual([0, 3]);
    await table.locator('button.add-row').click();
    expect((await grid(page)).length).toBe(5);
    // − shows on hover.
    const removeRow = table.locator('tbody tr').nth(0).locator('button.remove-row');
    await expect(removeRow).toBeHidden();
    await table.locator('tbody tr').nth(0).hover();
    await expect(removeRow).toBeVisible();
    await removeRow.click();
    expect((await grid(page)).slice(0, 2)).toEqual([['Quarter', 'Sales', 'Costs', ''], ['Q2', '18', '11', '']]);
    await table.locator('th.edit-heading').nth(3).hover();
    await table.locator('th.edit-heading').nth(3).locator('button.remove-column').click();
    expect((await grid(page))[0]).toEqual(['Quarter', 'Sales', 'Costs']);
    // Down to one body row and one column: their − buttons go.
    await table.evaluate((t: any) => { t.value = [['a', 'b'], ['1', '2']]; });
    await expect(table.locator('button.remove-row')).toHaveCount(1);
    await expect(table.locator('button.remove-row')).toBeDisabled();
    await table.locator('th.edit-heading').nth(1).hover();
    await table.locator('th.edit-heading').nth(1).locator('button.remove-column').click();
    expect(await grid(page)).toEqual([['a'], ['1']]);
    await expect(table.locator('button.remove-column')).toBeDisabled();
});

test('editable table: a pasted block of cells spreads and grows the grid', async ({ page }) => {
    await cell(page, 3, 1).click();
    await cell(page, 3, 1).evaluate(input => {
        const data = new DataTransfer();
        data.setData('text/plain', '20\ta\r\n30\tb\r\n');
        input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true, composed: true }));
    });
    expect(await grid(page)).toEqual([
        ['Quarter', 'Sales', 'Costs'], ['Q1', '12', '8'], ['Q2', '18', '11'], ['Q3', '20', 'a'], ['', '30', 'b'],
    ]);
    expect(await focused(page)).toEqual([4, 2]);
});

test('editable table: the page\'s controls sit in the column slots; plain tables are unchanged', async ({ page }) => {
    const slotted = await page.locator('#sales').evaluate(t =>
        [...t.shadowRoot!.querySelectorAll('slot[name^="column-"]')].map(s => [s.getAttribute('name'), (s as HTMLSlotElement).assignedElements().length]));
    expect(slotted).toEqual([['column-0', 0], ['column-1', 1], ['column-2', 1]]);
    await page.goto('examples/Data/Table/selection.html');
    await expect(page.locator('juel-table').first().locator('input.cell-input')).toHaveCount(0);
});

// Lists for websites (L2): `wrap` cells wrap and grow, Shift+Enter is a new line, Enter still moves down.
// Control: CONTROL=1 also turns `wrap` off on #people: each of these FAILs (one-line inputs).
const person = (page: Page, row: number, column: number) => page.locator(`#people .cell-input[data-row="${row}"][data-column="${column}"]`);
const people = (page: Page) => page.locator('#people').evaluate((t: any) => t.value);
const focusedIn = (page: Page) => page.locator('#people').evaluate(t => {
    const el = t.shadowRoot!.activeElement as HTMLElement | null;
    return el ? [Number(el.dataset.row), Number(el.dataset.column)] : null;
});

test.describe('editable table with wrap', () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 800 });
        if (process.env.CONTROL) await page.locator('#people').evaluate((t: any) => { t.wrap = false; return t.updateComplete; });
    });

    test('a long cell wraps and grows to its text; a short one stays one line', async ({ page }) => {
        expect(await person(page, 1, 2).evaluate(el => el.tagName)).toBe('TEXTAREA');
        const long = (await person(page, 1, 2).boundingBox())!.height;
        const short = (await person(page, 2, 2).boundingBox())!.height;
        expect(long).toBeGreaterThan(short * 1.5);
        expect(await person(page, 1, 2).evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    });

    test('Shift+Enter is a new line in the cell; Enter moves down', async ({ page }) => {
        await person(page, 2, 2).click();
        await page.keyboard.press('End');
        await page.keyboard.press('Control+End');
        await page.keyboard.press('Shift+Enter');
        await page.keyboard.type('And the garden.');
        expect((await people(page))[2][2]).toBe('Runs the chess club.\nAnd the garden.');
        expect(await focusedIn(page)).toEqual([2, 2]);
        await person(page, 1, 0).click();
        await page.keyboard.press('Enter');
        expect(await focusedIn(page)).toEqual([2, 0]);
    });

    test('up and down leave a cell only from the start or end of its text', async ({ page }) => {
        await person(page, 1, 2).click();
        await person(page, 1, 2).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(10, 10));
        await page.keyboard.press('ArrowDown');
        expect(await focusedIn(page)).toEqual([1, 2]);
        await person(page, 1, 2).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(el.value.length, el.value.length));
        await page.keyboard.press('ArrowDown');
        expect(await focusedIn(page)).toEqual([2, 2]);
    });
});

// Lists for websites (L2): a picture cell is a button that asks the page for a picture; she never types a file's name.
// Control: CONTROL=1 also takes `cellKind` off #people: each of these FAILs (the Photo cells are text boxes again).
test.describe('editable table with a picture column', () => {
    test.beforeEach(async ({ page }) => {
        if (process.env.CONTROL) await page.locator('#people').evaluate((t: any) => { t.cellKind = null; return t.updateComplete; });
    });

    test('a picture cell is a button with the picture and plain words; the heading stays text', async ({ page }) => {
        expect(await person(page, 1, 3).evaluate(el => el.tagName)).toBe('BUTTON');
        await expect(person(page, 1, 3)).toHaveAttribute('aria-label', 'Row 1, column 4: Change the picture');
        await expect(person(page, 2, 3)).toHaveAttribute('aria-label', 'Row 2, column 4: Choose a picture');
        expect(await person(page, 1, 3).locator('img').getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
        expect(await person(page, 2, 3).locator('img').count()).toBe(0);
        expect(await person(page, 0, 3).evaluate(el => el.tagName)).toBe('TEXTAREA');
    });

    test('a click asks for a picture and the answer lands in the grid', async ({ page }) => {
        await person(page, 2, 3).click();
        await expect(page.locator('#log')).toContainText('pictures/tom.svg');
        expect((await people(page))[2][3]).toBe('pictures/tom.svg');
        await expect(person(page, 2, 3)).toHaveAttribute('aria-label', 'Row 2, column 4: Change the picture');
        expect(await person(page, 2, 3).locator('img').count()).toBe(1);
    });

    test('Enter on a picture cell asks for a picture; Tab and the arrows move through it', async ({ page }) => {
        await person(page, 1, 2).click();
        await person(page, 1, 2).evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(el.value.length, el.value.length));
        await page.keyboard.press('Tab');
        expect(await focusedIn(page)).toEqual([1, 3]);
        await page.keyboard.press('Enter');
        expect((await people(page))[1][3]).toBe('pictures/tom.svg');
        expect(await focusedIn(page)).toEqual([1, 3]);
        await page.keyboard.press('ArrowLeft');
        expect(await focusedIn(page)).toEqual([1, 2]);
        await page.keyboard.press('ArrowRight');
        expect(await focusedIn(page)).toEqual([1, 3]);
        await page.keyboard.press('ArrowDown');
        expect(await focusedIn(page)).toEqual([2, 3]);
    });
});

// Lists for websites (L2): rows reorder by their grip (drag) or Alt+Up / Alt+Down; the headings never move.
// Control: CONTROL=1 also disables #people's grips and swallows Alt+arrows: each of these FAILs (the rows stay put).
test.describe('editable table: moving rows', () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 900, height: 800 });
        if (process.env.CONTROL) await page.locator('#people').evaluate((t: any) => {
            t.shadowRoot.addEventListener('keydown', (e: KeyboardEvent) => { if (e.altKey) e.stopImmediatePropagation(); }, true);
            t.shadowRoot.addEventListener('pointerdown', (e: Event) => e.stopImmediatePropagation(), true);
        });
        await page.locator('#people').evaluate((t: any) => { t.value = [...t.value, ['Mr Ravi Patel', 'Year 3', 'New this term.', '']]; return t.updateComplete; });
    });

    test('dragging a row by its grip moves it', async ({ page }) => {
        const grip = page.locator('#people').locator('button.move-row').nth(2);
        // mouse.move doesn't scroll: bring the whole table into view first (CI's fonts put it lower than a desk's).
        await page.setViewportSize({ width: 900, height: 1400 });
        await page.locator('#people').evaluate(el => el.scrollIntoView({ block: 'start' }));
        await expect(grip).toHaveAttribute('aria-label', /^Drag to move this row/);
        const from = (await grip.boundingBox())!;
        const target = (await person(page, 1, 0).boundingBox())!;
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(from.x + from.width / 2, target.y + 4, { steps: 5 });
        await page.mouse.up();
        expect((await people(page)).map((r: string[]) => r[0])).toEqual(['Name', 'Mr Ravi Patel', 'Ms Amara Okafor', 'Mr Tom Hughes']);
    });

    test('Alt+Up and Alt+Down move the row and the cursor with it', async ({ page }) => {
        await person(page, 1, 1).click();
        await page.keyboard.press('Alt+ArrowDown');
        expect((await people(page)).map((r: string[]) => r[0])).toEqual(['Name', 'Mr Tom Hughes', 'Ms Amara Okafor', 'Mr Ravi Patel']);
        expect(await focusedIn(page)).toEqual([2, 1]);
        await page.keyboard.press('Alt+ArrowDown');
        await page.keyboard.press('Alt+ArrowDown'); // already last: stays
        expect((await people(page)).map((r: string[]) => r[0])).toEqual(['Name', 'Mr Tom Hughes', 'Mr Ravi Patel', 'Ms Amara Okafor']);
        await page.keyboard.press('Alt+ArrowUp');
        expect((await people(page)).map((r: string[]) => r[0])).toEqual(['Name', 'Mr Tom Hughes', 'Ms Amara Okafor', 'Mr Ravi Patel']);
        expect(await focusedIn(page)).toEqual([2, 1]);
    });
});
