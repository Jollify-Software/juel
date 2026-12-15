import { VisualGuide } from '../../src/_Modules/Guide/Guide';
import { toGuideStep } from '../../src/_Modules/Guide/GuideStep';

// A step's `act` (SHOW-ME-PLAN SM3b): a "Show me" button that hides the guide,
// runs the act, waits for it, and shows the same step again.

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const overlay = () => document.querySelector<HTMLElement>('.visual-guide-overlay');
const button = (klass: string) => document.querySelector<HTMLElement>(`.visual-guide-tooltip .${klass}`);
const press = (klass: string) => button(klass)!.dispatchEvent(new CustomEvent('button-clicked'));
const title = () => document.querySelector('.visual-guide-tooltip .guide-title')?.textContent;

describe('toGuideStep: act', () => {
    it('keeps a function act, with "Show me" unless a label is given', () => {
        const act = () => {};
        expect(toGuideStep({ target: '#a', act }).act).toBe(act);
        expect(toGuideStep({ target: '#a', act }).actLabel).toBe('Show me');
        expect(toGuideStep({ target: '#a', act, actLabel: ' Watch ' }).actLabel).toBe('Watch');
    });

    it('drops an act that is not a function, and its label', () => {
        const step = toGuideStep({ target: '#a', act: 'play' as any, actLabel: 'Watch' });
        expect(step.act).toBeUndefined();
        expect(step.actLabel).toBeUndefined();
    });
});

describe('VisualGuide: act', () => {
    let guide: VisualGuide | null = null;

    beforeEach(() => {
        document.body.innerHTML = '<button id="one">One</button><button id="two">Two</button>';
    });

    afterEach(() => {
        guide?.end();
        guide = null;
        document.body.innerHTML = '';
    });

    it('shows no act button on a step without one', async () => {
        guide = new VisualGuide([{ target: '#one', title: 'One', html: 'Words' }]);
        guide.start();
        await tick();
        expect(title()).toBe('One');
        expect(button('guide-act')).toBeNull();
    });

    it('hides the guide while acting, then shows the same step again', async () => {
        let finish!: () => void;
        const seen: (string | undefined)[] = [];
        const act = jest.fn(() => new Promise<void>(resolve => {
            seen.push(overlay()?.style.display);
            finish = resolve;
        }));
        guide = new VisualGuide([
            { target: '#one', title: 'One', html: 'Words', act },
            { target: '#two', title: 'Two', html: 'More' },
        ]);
        guide.start();
        await tick();
        expect(button('guide-act')).not.toBeNull();
        expect((button('guide-act') as any).label).toBe('Show me');

        press('guide-act');
        await tick();
        expect(act).toHaveBeenCalledTimes(1);
        expect(seen).toEqual(['none']);
        expect(guide.active).toBe(true);

        // A second press while acting does nothing; the arrow keys are the act's.
        press('guide-act');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        await tick();
        expect(act).toHaveBeenCalledTimes(1);

        finish();
        await tick();
        await tick();
        expect(overlay()!.style.display).toBe('');
        expect(title()).toBe('One');

        // The keys are the guide's again.
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
        await tick();
        expect(title()).toBe('Two');
    });

    it('comes back after an act that fails', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        guide = new VisualGuide([{ target: '#one', title: 'One', html: '', act: () => Promise.reject(new Error('no')) }]);
        guide.start();
        await tick();
        press('guide-act');
        await tick();
        await tick();
        expect(overlay()!.style.display).toBe('');
        expect(title()).toBe('One');
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it('stays ended if the guide ends while acting', async () => {
        let finish!: () => void;
        guide = new VisualGuide([{ target: '#one', title: 'One', html: '', act: () => new Promise<void>(r => (finish = r)) }]);
        guide.start();
        await tick();
        press('guide-act');
        await tick();
        guide.end();
        finish();
        await tick();
        await tick();
        expect(overlay()).toBeNull();
        expect(guide.active).toBe(false);
    });
});
