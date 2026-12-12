// juel-site.js: the Juel elements a Jollify website's templates put on its pages, and nothing else (no JuelGlobal:
// these three are plain Lit). A website exported from Jollify loads this small file instead of all of juel.js when
// every juel-* element on its pages is one this file defines (dist/juel-site.json lists them); a page with none loads
// no Juel at all. Anything else keeps juel.js. Nadia's review (jollify UX-FIXES-PLAN W5.1): Lighthouse 90+.
import './src/Utilities/SendForm/SendForm';
import './src/Shop/Cart/Cart';
import './src/Shop/BuyButton/BuyButton';
