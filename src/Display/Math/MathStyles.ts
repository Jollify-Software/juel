// The look <juel-math> adds to a document once (a <style id="juel-math-styles">), so it reaches MathML in the light
// DOM: a deck's slides, a report's pages, a website's page.
//
// Most of it is Temml 0.14.0's `dist/Temml-Local.css` (MIT, https://temml.org), cut down: the system's math font
// (Cambria Math on Windows, Noto Sans Math on Android, STIX Two on a Mac) and no font files of ours, so nothing is
// fetched; the base rules and the Chromium/WebKit corrections only (Jollify runs in Chromium: Chrome, Edge, WebView2,
// Android's WebView); no `body { counter-reset }` or `.tml-eqn` numbering, because a report's pages (Paged.js) read
// every style in the document and equation numbers are the generator's job (PAPERS-PLAN PA2). `\mathscr` falls
// back to the math font's own script letters (Temml.woff2 isn't shipped).
export const MathStyles = `
juel-math { display: inline; }
juel-math[display] { display: block; margin: 0.6em 0; text-align: center; overflow-x: auto; overflow-y: hidden; }
juel-math.juel-math--error { color: #b00020; font-family: ui-monospace, Consolas, monospace; white-space: pre-wrap; }

math {
  font-family: "Cambria Math", "STIX Two Math", STIXTwoMath-Regular, "Noto Sans Math", NotoSansMath-Regular, math;
  font-style: normal;
  font-weight: normal;
  line-height: normal;
  font-size-adjust: none;
  text-indent: 0;
  text-transform: none;
  letter-spacing: normal;
  word-wrap: normal;
  direction: ltr;
}
math * { border-color: currentColor; }
math.tml-display { display: block; width: 100%; }

mfrac > :nth-child(2), msqrt, mover > :first-child { math-shift: compact; }

.menclose { display: inline-block; position: relative; padding: 0.5ex 0ex; }
.tml-cancelto {
  display: inline-block; position: absolute; top: 0; left: 0; padding: 0.5ex 0ex;
  background-color: currentColor;
  -webkit-mask-image: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><defs><marker id='a' markerHeight='5' markerUnits='strokeWidth' markerWidth='7' orient='auto' refX='7' refY='2.5'><path fill='black' d='m0 0 7 2.5L0 5z'/></marker></defs><line x2='100%25' y1='100%25' stroke='black' stroke-width='.06em' marker-end='url(%23a)' vector-effect='non-scaling-stroke'/></svg>");
  mask-image: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><defs><marker id='a' markerHeight='5' markerUnits='strokeWidth' markerWidth='7' orient='auto' refX='7' refY='2.5'><path fill='black' d='m0 0 7 2.5L0 5z'/></marker></defs><line x2='100%25' y1='100%25' stroke='black' stroke-width='.06em' marker-end='url(%23a)' vector-effect='non-scaling-stroke'/></svg>");
  -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
  -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
  -webkit-mask-position: 0 0; mask-position: 0 0;
}

.tml-sml-pad { padding-left: 0.05em; }
.tml-med-pad { padding-left: 0.10em; }
.tml-lrg-pad { padding-left: 0.15em; }

.wbk-acc { transform: translate(0em, 0.431em); }

menclose { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

.tml-right { text-align: right; }
.tml-left { text-align: left; }
.tml-shift-left { margin-left: -100%; }

.chr-sml { transform: translate(0.07em, 0); }
.chr-sml-vec { transform: scale(0.75) translate(0.07em, 0); }
.chr-med { transform: translate(0.14em, 0); }
.chr-med-vec { transform: scale(0.75) translate(0.14em, 0); }
.chr-lrg { transform: translate(0.21em, 0); }
.chr-lrg-vec { transform: scale(0.75) translate(0.21em, 0); }

menclose { position: relative; padding: 0.5ex 0ex; }
.tml-overline { padding: 0.1em 0 0 0; border-top: 0.065em solid; }
.tml-underline { padding: 0 0 0.1em 0; border-bottom: 0.065em solid; }
.tml-cancel { display: inline-block; position: absolute; left: 0.5px; bottom: 0; width: 100%; height: 100%; background-color: currentColor; }
.upstrike { clip-path: polygon(0.05em 100%, 0em calc(100% - 0.05em), calc(100% - 0.05em) 0em, 100% 0.05em); }
.downstrike { clip-path: polygon(0em 0.05em, 0.05em 0em, 100% calc(100% - 0.05em), calc(100% - 0.05em) 100%); }
.sout { clip-path: polygon(0em calc(55% + 0.0333em), 0em calc(55% - 0.0333em), 100% calc(55% - 0.0333em), 100% calc(55% + 0.0333em)); }
.tml-xcancel { clip-path: polygon(0.05em 0em, 0em 0.05em, calc(50% - 0.05em) 50%, 0em calc(100% - 0.05em), 0.05em 100%, 50% calc(50% + 0.05em), calc(100% - 0.05em) 100%, 100% calc(100% - 0.05em), calc(50% + 0.05em) 50%, 100% 0.05em, calc(100% - 0.05em) 0%, 50% calc(50% - 0.05em)); }
.longdiv-top { border-top: 0.067em solid; padding: 0.1em 0.2em 0.2em 0.433em; }
.longdiv-arc { position: absolute; top: 0; bottom: 0.1em; left: -0.4em; width: 0.7em; border: 0.067em solid; transform: translateY(-0.067em); border-radius: 70%; clip-path: inset(0 0 0 0.4em); box-sizing: border-box; }
.phasor-bottom { border-bottom: 0.067em solid; padding: 0.2em 0.2em 0.1em 0.6em; }
.phasor-angle { display: inline-block; position: absolute; left: 0.5px; bottom: -0.04em; height: 100%; aspect-ratio: 0.5; background-color: currentColor; clip-path: polygon(0.05em 100%, 0em calc(100% - 0.05em), calc(100% - 0.05em) 0em, 100% 0.05em); }
.tml-fbox { padding: 3pt; border: 1px solid; }
.circle-pad { padding: 0.267em; }
.textcircle { position: absolute; top: 0; bottom: 0; right: 0; left: 0; border: 0.067em solid; border-radius: 50%; }
.actuarial { padding: 0.03889em 0.03889em 0 0.03889em; border-width: 0.08em 0.08em 0em 0em; border-style: solid; margin-right: 0.03889em; }
.tml-tilde-2 { transform: scale(2.0, 1.1); }
.tml-tilde-3 { transform: scale(3.0, 1.1); }
.tml-tilde-4 { transform: scale(4.0, 1.1); }
.tml-hat-1 { transform: scale(1.9, 1.0); }
.tml-hat-2 { transform: scale(3.9, 1.0); }
.tml-hat-3 { transform: scale(5.8, 1.0); }
.tml-hat-4 { transform: scale(7.8, 1.0); }

.special-fraction { font-family: "STIX Two Text", "Times New Roman", Times, Tinos, serif; }

math { display: inline-flex; flex-wrap: wrap; align-items: baseline; }
math > mrow { padding: 0.5ex 0ex; }
mtable.tml-jot > mtr > mtd { padding-top: 0.7ex; padding-bottom: 0.7ex; }
mtable.tml-small mtd { padding-top: 0.35ex; padding-bottom: 0.35ex; }
`;
