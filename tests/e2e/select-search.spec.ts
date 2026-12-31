// juel-select with enable-search is one control (jollify P1 #9, Nadia's round 1 #9: a search box plus a list was two):
// a combobox field that shows the choice and filters a list under it. On examples/Editors/Select/select-elements.html.
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.goto('examples/Editors/Select/select-elements.html');
    await page.waitForFunction(() => (window as any).exampleReady);
});

test('select search: one field, no separate search box or native list', async ({ page }) => {
    const font = page.locator('#font-select');
    await expect(font.getByRole('combobox')).toHaveCount(1);
    await expect(font.locator('select')).toHaveCount(0);
    await expect(font.locator('input')).toHaveCount(1);
    await expect(font.getByRole('combobox')).toHaveAccessibleName('Font');
    await expect(font.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false');
    // A list without enable-search is still the native one.
    await expect(page.locator('#drink-select select')).toHaveCount(1);
});

test('select search: typing filters the list, Enter chooses the first match and the field shows it in its font', async ({ page }) => {
    const font = page.locator('#font-select');
    const field = font.getByRole('combobox');
    await field.click();
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    await expect(font.getByRole('listbox')).toBeVisible();
    await expect(font.getByRole('option')).toHaveCount(6); // the placeholder and five fonts
    await field.fill('geo');
    await expect(font.getByRole('option')).toHaveText(['Georgia']);
    await expect(font.getByRole('option').first()).toHaveAttribute('style', 'font-family: Georgia, serif');
    await field.press('Enter');
    await expect(page.locator('#font-selected')).toHaveText('Georgia, serif');
    await expect(field).toHaveValue('Georgia');
    await expect(field).toHaveAttribute('style', 'font-family: Georgia, serif');
    await expect(field).toHaveAttribute('aria-expanded', 'false');
});

test('select search: the arrow keys move through the options and the groups, Enter chooses', async ({ page }) => {
    const font = page.locator('#font-select');
    const field = font.getByRole('combobox');
    await field.focus();
    await field.press('ArrowDown'); // opens on the chosen one: the placeholder
    await expect(field).toHaveAttribute('aria-expanded', 'true');
    await field.press('ArrowDown');
    await field.press('ArrowDown');
    await expect(font.locator('[role="option"].active')).toHaveText('Verdana');
    await expect(field).toHaveAttribute('aria-activedescendant', await font.locator('[role="option"].active').getAttribute('id') ?? '');
    await expect(font.getByRole('group', { name: 'With serifs' }).getByRole('option')).toHaveCount(2);
    await field.press('Enter');
    await expect(page.locator('#font-selected')).toHaveText('Verdana, sans-serif');
    await expect(field).toHaveValue('Verdana');
});

test('select search: Escape shuts the list without choosing; nothing matching says so', async ({ page }) => {
    const font = page.locator('#font-select');
    const field = font.getByRole('combobox');
    await field.click();
    await field.fill('zzz');
    await expect(font.getByRole('option')).toHaveCount(0);
    await expect(font.getByRole('listbox')).toContainText('No matches found');
    await field.press('Escape');
    await expect(field).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#font-selected')).toHaveText('(none)');
    await expect(field).toHaveValue('');
});

test('select search: a click on an option chooses it', async ({ page }) => {
    const font = page.locator('#font-select');
    await font.getByRole('combobox').click();
    await font.getByRole('option', { name: 'Monospace' }).click();
    await expect(page.locator('#font-selected')).toHaveText('monospace');
    await expect(font.getByRole('combobox')).toHaveValue('Monospace');
});

test('select search: a click on a chosen name picks it all out, so typing takes its place; a second click places the cursor', async ({ page }) => {
    const font = page.locator('#font-select');
    const field = font.getByRole('combobox');
    await field.click();
    await page.keyboard.type('geo');
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue('Georgia');
    await field.blur();
    await field.click();
    await page.keyboard.type('g');
    await expect(field).toHaveValue('g');
    await page.keyboard.press('Escape');
    await field.blur();
    await field.click();
    await field.click();
    await page.keyboard.press('End');
    await page.keyboard.type('x');
    await expect(field).toHaveValue('Georgiax');
});

test('select search: something typed that isn\'t in the list is said when the field is left, and Enter tells the page', async ({ page }) => {
    const font = page.locator('#font-select');
    const field = font.getByRole('combobox');
    await page.evaluate(() => { (window as any).missed = []; document.addEventListener('search-missed', e => (window as any).missed.push((e as CustomEvent).detail.text)); });
    await field.click();
    await field.fill('Papyrus');
    await field.press('Enter');
    expect(await page.evaluate(() => (window as any).missed)).toEqual(['Papyrus']);
    await field.press('Tab');
    await expect(font.locator('.missed')).toContainText('“Papyrus” isn\'t in this list');
    // Typing again takes the message away, and a match chooses as before.
    await field.fill('geo');
    await expect(font.locator('.missed')).toHaveCount(0);
    await field.press('Enter');
    await expect(page.locator('#font-selected')).toHaveText('Georgia, serif');
});
