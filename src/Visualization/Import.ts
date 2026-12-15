import "./Chart/Chart";
import "./Chart/ChartSeries";
import "./Timeline/Timeline";
import './Progress/Progress';
import './Progress/ProgressCircle';
import './Map/Map';
import './Map/MapMarker';
import './Map/MapJson';
import './Map/MapCircle';
import './Map/MapPoint';
import './Map/MapPolygon';
import './WordCloud/WordCloud';
import './Diagram/Diagram';
import './Diagram/DiagramEditor';

// The diagram model and layout on `window.juel.diagram`, for apps on the CDN build (the
// Jollify editor parses, validates and lays out diagram assets with the same code the
// element draws with).
import { diagramText, parseDiagram, starterDiagram } from './Diagram/diagramModel';
import { layoutDiagram } from './Diagram/diagramLayout';
const g = globalThis as any;
g.juel ??= {};
g.juel.diagram = { parseDiagram, diagramText, starterDiagram, layoutDiagram };

// Word art (WORD-ART-PLAN WA1) on `window.juel.wordArt`: the app gives it HarfBuzz's glyph outlines and saves the
// picture as a library asset; Edit reads the recipe back.
import { bendContours, layoutWords, pathContours, readWordArt, renderWordArt, simplifyContour, WordArtShapes } from './WordArt/wordArt';
g.juel.wordArt = { renderWordArt, readWordArt, WordArtShapes, layoutWords, bendContours, pathContours, simplifyContour,
    applyWordArtStyle, wordArtHasStyle, applyBrandColours };
// Its editor, `<juel-word-art-editor>` (WA2): the Word art dialog's body.
import { applyBrandColours, applyWordArtStyle, wordArtHasStyle } from './WordArt/WordArtEditor';
