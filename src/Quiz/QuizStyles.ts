import { css } from 'lit';

// Tokens on the host; every one can be set from outside: `--quiz-color`,
// `-background`, `-border`, `-accent`, `-right`, `-wrong`, `-radius`, `-gap`.
export const QuizStyles = css`
    :host {
        --quiz-color: inherit;
        --quiz-background: transparent;
        /* The text colour, faded: shows on a light page and a dark one alike. */
        --quiz-border: color-mix(in srgb, currentColor 20%, transparent);
        --quiz-accent: #2563eb;
        --quiz-right: #15803d;
        --quiz-wrong: #b91c1c;
        --quiz-radius: 8px;
        --quiz-gap: 0.5em;
        display: block;
        color: var(--quiz-color);
        background: var(--quiz-background);
        text-align: start;
    }
    .question { font-weight: 600; margin: 0 0 var(--quiz-gap); }
    .question > :first-child { margin-top: 0; }
    .question > :last-child { margin-bottom: 0; }
    /* A picture in the question stands on a line of its own, no taller than leaves room for the answers. */
    .question img { display: block; max-width: 100%; max-height: var(--quiz-picture-height, 10em); width: auto; height: auto; margin: 0 0 var(--quiz-gap); }
    /* Check and OK are the buttons everyone presses: at least 44 px tall, a comfortable touch target. */
    juel-button.check, juel-button.ok {
        --button-min-height: 44px;
        /* Darker under the pointer, not paler: juel-button's own gives white words on pale blue (1.6:1), and a tap leaves it so. */
        --hover-background-color: var(--juel-primary-hover, color-mix(in srgb, #007bff 80%, #000));
        --hover-border-color: var(--hover-background-color);
    }
    /* Before there's an answer to check: grey, and still readable (6:1). Faded, its white words were 2.1:1 on pale blue. */
    juel-button.check[disabled] { --button-disabled-opacity: 1; --background-color: #5b6470; --color: #fff; }
    /* Check and Reset take the quiz's text size: juel-button's words are otherwise 1rem whatever the quiz's size. */
    .actions juel-button { --font-size: 1em; }
    .items { display: flex; flex-direction: column; gap: var(--quiz-gap); margin: 0 0 var(--quiz-gap); padding: 0; border: 0; }
    .item {
        display: flex; align-items: center; gap: 0.6em;
        padding: 0.4em 0.7em; border: 2px solid var(--quiz-border); border-radius: var(--quiz-radius);
        cursor: pointer;
    }
    /* font-size: inherit, so 1.1em is the answer's size: a form control otherwise keeps the browser's own (about 13 px). */
    .item input { font-size: inherit; accent-color: var(--quiz-accent); width: 1.1em; height: 1.1em; margin: 0; flex: none; }
    .item:focus-within { outline: 2px solid var(--quiz-accent); outline-offset: 2px; }
    .item .text > p { margin: 0; }
    .item .text img, .chip .text img { display: block; max-width: 100%; width: auto; height: auto; margin: 0 auto; }
    .item .text img { max-height: var(--quiz-answer-picture-height, 6em); }
    .chip .text img { max-height: var(--quiz-chip-picture-height, 3em); }
    /* Answers that are pictures stand side by side, each a card to press, its words under it. */
    .items:has(.text img) { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(7em, 40%), 1fr)); }
    .items:has(.text img) .item { position: relative; flex-direction: column; justify-content: center; text-align: center; padding: 0.7em; }
    .items:has(.text img) .item input { position: absolute; inset: 0.5em auto auto 0.5em; }
    .items:has(.text img) .item .mark { position: absolute; inset: 0.2em 0.5em auto auto; margin: 0; }
    .items:has(.text img) .item:has(input:checked) { border-color: var(--quiz-accent); box-shadow: 0 0 0 2px var(--quiz-accent); }
    .items:has(.text img) .item.right { border-color: var(--quiz-right); box-shadow: 0 0 0 2px var(--quiz-right); }
    .items:has(.text img) .item.wrong { border-color: var(--quiz-wrong); box-shadow: 0 0 0 2px var(--quiz-wrong); }
    .item .mark { margin-inline-start: auto; font-weight: 700; }
    .item.right { border-color: var(--quiz-right); }
    .item.right .mark { color: var(--quiz-right); }
    .item.wrong { border-color: var(--quiz-wrong); }
    .item.wrong .mark { color: var(--quiz-wrong); }
    .actions { display: flex; gap: var(--quiz-gap); }
    /* Sort and match say right or wrong after the buttons, on their line if there's room: above them, it pushed them down as they were pressed. */
    .foot { display: flex; flex-wrap: wrap; align-items: center; gap: var(--quiz-gap) calc(2 * var(--quiz-gap)); }
    .verdict { font-weight: 700; margin: 0 0 0.5em; }
    .foot .verdict { margin: 0; }
    .verdict.right { color: var(--quiz-right); }
    .verdict.wrong { color: var(--quiz-wrong); }
    .explanation > :first-child { margin-top: 0; }
    .explanation blockquote { margin: 0; }
    :host([show-answers]) .actions { display: none; }
    @media print { .actions { display: none; } }

    /* Sort: a pool of chips, then a coloured box per group. */
    .pool, .group-items { display: flex; flex-wrap: wrap; gap: var(--quiz-gap); min-height: 2.6em; }
    .pool {
        margin: 0 0 var(--quiz-gap); padding: var(--quiz-gap);
        border: 2px dashed var(--quiz-border); border-radius: var(--quiz-radius);
    }
    .groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(10em, 1fr)); gap: var(--quiz-gap); margin: 0 0 var(--quiz-gap); }
    .group {
        padding: var(--quiz-gap); border: 2px solid var(--group-colour); border-radius: var(--quiz-radius);
        background: color-mix(in srgb, var(--group-colour) 10%, transparent);
    }
    .group-name { font-weight: 600; color: var(--group-colour); margin: 0 0 var(--quiz-gap); }
    .pool.over, .group.over { outline: 3px solid var(--quiz-accent); outline-offset: 2px; }
    .chip {
        display: inline-flex; align-items: center; gap: 0.4em;
        padding: 0.3em 0.7em; border: 2px solid var(--quiz-border); border-radius: var(--quiz-radius);
        background: Canvas; color: CanvasText; cursor: grab; user-select: none; touch-action: none;
        /* Its marks are read on its own background, not the page's: a dark theme's pale green can't be seen on a white card. */
        --quiz-right: light-dark(#15803d, #4ade80); --quiz-wrong: light-dark(#b91c1c, #f87171);
    }
    /* A placed card keeps room for its mark, so Check's tick or cross can't wrap its words and move the buttons. */
    :is(.group-items, .slot) .chip:not(.right, .wrong)::after { content: '\\2717'; visibility: hidden; }
    .chip.dragging { cursor: grabbing; position: relative; z-index: 1; pointer-events: none; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25); }
    .chip.picked { outline: 3px solid var(--quiz-accent); outline-offset: 2px; }
    .chip .text > p { margin: 0; }
    .chip.right { border-color: var(--quiz-right); }
    .chip.right .mark { color: var(--quiz-right); }
    .chip.wrong { border-color: var(--quiz-wrong); }
    .chip.wrong .mark { color: var(--quiz-wrong); }
    :host([show-answers]) .chip { cursor: default; }
    /* An answer key places every item, so its pool is always empty: don't draw the box. */
    :host([show-answers]) .pool:empty { display: none; }
    .announce { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

    /* Match: each left entry with a slot beside it for one partner. */
    .pairs { display: grid; grid-template-columns: minmax(6em, max-content) 1fr; gap: var(--quiz-gap) 0; margin: 0 0 var(--quiz-gap); align-items: center; }
    /* The pool stands beside the pairs where there's room for both, so Check isn't pushed off the foot of a slide;
       above them, as sort's is, where there isn't (a phone). */
    .board.match { display: flex; flex-wrap: wrap; gap: var(--quiz-gap); margin: 0 0 var(--quiz-gap); }
    .board.match .pool { flex: 1 1 10em; min-width: 10em; box-sizing: border-box; margin: 0; align-content: flex-start; }
    .board.match .pairs { flex: 1 1 13em; margin: 0; }
    .pair { display: contents; }
    /* The words take a tap or a drop too, right up to their slot: people press the word, not the empty box. */
    .left { font-weight: 600; align-self: stretch; display: grid; align-content: center; padding-inline-end: var(--quiz-gap); }
    .left > p { margin: 0; }
    .slot {
        display: flex; align-items: center; min-height: 2.6em; padding: 0 var(--quiz-gap);
        border: 2px dashed var(--quiz-border); border-radius: var(--quiz-radius);
    }
    .left.over + .slot, .slot.over { outline: 3px solid var(--quiz-accent); outline-offset: 2px; }
`;
