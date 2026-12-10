// <juel-send-form> (src/Utilities/SendForm) on its example page (examples/Utilities/SendForm/send-form.html): it sends
// in place to FormSubmit's AJAX address, shows the thank-you, says plainly when it was refused or couldn't be sent and
// keeps what was typed, and sends a file field. FormSubmit is faked with page.route: nothing is posted to a real service.
import { expect, Page, Route, test } from '@playwright/test';

const AJAX = 'https://formsubmit.co/ajax/your-code-here';

async function open(page: Page) {
    await page.goto('examples/Utilities/SendForm/send-form.html');
    await page.waitForFunction(() => customElements.get('juel-send-form'));
}

async function fill(page: Page) {
    await page.fill('#form-contact-name', 'Sue');
    await page.fill('#form-contact-email', 'sue@example.com');
    await page.check('input[name=about][value="A visit"]');
    await page.fill('#form-contact-message', 'Can we visit on Friday?');
}

function fake(page: Page, answer: (route: Route) => Promise<void>) {
    const posts: { url: string; body: string; accept: string | undefined }[] = [];
    // Every FormSubmit address is caught, so a mistake can't reach the real service.
    return page.route('https://formsubmit.co/**', async route => {
        const request = route.request();
        posts.push({ url: request.url(), body: request.postDataBuffer()?.toString('latin1') ?? '', accept: request.headers()['accept'] });
        await answer(route);
    }).then(() => posts);
}

test('sends in place and shows the thank-you', async ({ page }) => {
    const posts = await fake(page, route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":"true","message":"The form was submitted successfully."}' }));
    await open(page);
    await fill(page);
    await page.setInputFiles('#form-contact-photo', { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not really a jpeg') });
    await page.click('button[type=submit]');
    await expect(page.locator('.form-thanks')).toBeVisible();
    await expect(page.locator('.form-thanks')).toContainText("We'll reply within two working days.");
    await expect(page.locator('#form-contact-name')).toBeHidden();
    expect(page.url()).toContain('send-form.html'); // never left the page
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toBe(AJAX);
    expect(posts[0].accept).toBe('application/json');
    expect(posts[0].body).toContain('name="_replyto"');
    expect(posts[0].body).toContain('sue@example.com');
    expect(posts[0].body).toContain('filename="photo.jpg"');
    expect(posts[0].body).toContain('not really a jpeg');
});

test('a refusal is said plainly and what was typed is kept', async ({ page }) => {
    await fake(page, route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":"false","message":"This form needs Activation."}' }));
    await open(page);
    await fill(page);
    await page.click('button[type=submit]');
    await expect(page.locator('.form-error')).toHaveText('This form needs Activation.');
    await expect(page.locator('.form-thanks')).toBeHidden();
    await expect(page.locator('#form-contact-message')).toHaveValue('Can we visit on Friday?');
    await expect(page.locator('button[type=submit]')).toBeEnabled();
});

test("when it can't be reached it says so, and sending again works", async ({ page }) => {
    let fail = true;
    await fake(page, route => fail ? route.abort('internetdisconnected')
        : route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":"true"}' }));
    await open(page);
    await fill(page);
    await page.click('button[type=submit]');
    await expect(page.locator('.form-error')).toContainText('check your connection');
    await expect(page.locator('#form-contact-name')).toHaveValue('Sue');
    fail = false;
    await page.click('button[type=submit]');
    await expect(page.locator('.form-thanks')).toBeVisible();
    await expect(page.locator('.form-error')).toHaveCount(0);
});
