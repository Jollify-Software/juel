import { DefaultThanks, FailedReason, OfflineReason, RefusedReason, formBody, refusalIn, send, sendAddress } from '../../src/Utilities/SendForm/FormSending';

type Call = { url: string; init?: RequestInit };

function fakeFetch(status: number, body: unknown, calls: Call[] = []) {
    return async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        return {
            ok: status >= 200 && status < 300,
            status,
            json: async () => {
                if (body === undefined) throw new SyntaxError('not JSON');
                return body;
            },
        };
    };
}

function contactForm(html: string): HTMLFormElement {
    document.body.innerHTML = html;
    return document.querySelector('form')!;
}

describe('sendAddress', () => {
    test("a FormSubmit address sends to its AJAX twin", () => {
        expect(sendAddress('https://formsubmit.co/hello@example.com')).toBe('https://formsubmit.co/ajax/hello@example.com');
        expect(sendAddress('https://formsubmit.co/3f9a8b')).toBe('https://formsubmit.co/ajax/3f9a8b');
    });
    test('an AJAX address, or another service, is used as it is', () => {
        expect(sendAddress('https://formsubmit.co/ajax/3f9a8b')).toBe('https://formsubmit.co/ajax/3f9a8b');
        expect(sendAddress('https://forms.example.org/in?x=1')).toBe('https://forms.example.org/in?x=1');
    });
    test('nothing usable means no sending in place', () => {
        expect(sendAddress(null)).toBeNull();
        expect(sendAddress('')).toBeNull();
        expect(sendAddress('not a url')).toBeNull();
        expect(sendAddress('mailto:hello@example.com')).toBeNull();
    });
});

describe('formBody', () => {
    test('the fields as posted, with the email field as the reply-to', () => {
        const form = contactForm(`<form data-replyto="email">
            <input name="name" value="Sue"><input name="email" value=" sue@example.com ">
            <textarea name="message">Hello</textarea><input type="hidden" name="_subject" value="New message"></form>`);
        const body = formBody(form);
        expect(body.get('name')).toBe('Sue');
        expect(body.get('message')).toBe('Hello');
        expect(body.get('_subject')).toBe('New message');
        expect(body.get('_replyto')).toBe('sue@example.com');
    });
    test('no reply-to when the email field is empty or not named', () => {
        expect(formBody(contactForm('<form data-replyto="email"><input name="email" value=""></form>')).has('_replyto')).toBe(false);
        expect(formBody(contactForm('<form><input name="email" value="a@b.c"></form>')).has('_replyto')).toBe(false);
    });
    test('a file field is sent with the rest, under its own name', () => {
        const form = contactForm('<form><input name="name" value="Sue"><input type="file" name="photo"></form>');
        expect(formBody(form).has('photo')).toBe(true);
    });
});

describe('refusalIn', () => {
    test("FormSubmit's no, with or without a reason", () => {
        expect(refusalIn({ success: 'false', message: 'Form should be confirmed.' })).toBe('Form should be confirmed.');
        expect(refusalIn({ success: false })).toBe(RefusedReason);
    });
    test('a yes, or no JSON, is not a refusal', () => {
        expect(refusalIn({ success: 'true', message: 'The form was submitted successfully.' })).toBeNull();
        expect(refusalIn(null)).toBeNull();
        expect(refusalIn('ok')).toBeNull();
    });
});

describe('send', () => {
    test('posts the body as JSON-answered AJAX and reports a yes', async () => {
        const calls: Call[] = [];
        const body = new FormData();
        body.set('name', 'Sue');
        const result = await send('https://formsubmit.co/ajax/x', body, fakeFetch(200, { success: 'true' }, calls));
        expect(result).toEqual({ ok: true });
        expect(calls).toHaveLength(1);
        expect(calls[0].init?.method).toBe('POST');
        expect(calls[0].init?.body).toBe(body);
        expect((calls[0].init?.headers as Record<string, string>).Accept).toBe('application/json');
    });
    test("a 2xx that says no is refused, with the service's reason", async () => {
        const result = await send('u', new FormData(), fakeFetch(200, { success: 'false', message: 'This form needs Activation.' }));
        expect(result).toEqual({ ok: false, refused: true, reason: 'This form needs Activation.' });
    });
    test('a 4xx is refused; a 5xx or a reply that is not JSON is a failure', async () => {
        expect(await send('u', new FormData(), fakeFetch(422, { message: 'Too large.' }))).toEqual({ ok: false, refused: true, reason: 'Too large.' });
        expect(await send('u', new FormData(), fakeFetch(500, undefined))).toEqual({ ok: false, refused: false, reason: FailedReason });
        expect(await send('u', new FormData(), fakeFetch(200, undefined))).toEqual({ ok: true });
    });
    test('no connection says so and never throws', async () => {
        const offline = async () => { throw new TypeError('Failed to fetch'); };
        expect(await send('u', new FormData(), offline)).toEqual({ ok: false, refused: false, reason: OfflineReason });
    });
    test('the plain thank-you words', () => {
        expect(DefaultThanks).toBe('Thank you: your message has been sent.');
    });
});
