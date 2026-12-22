// De aquí sale lector/mathjax/mathjax.js (npm run mathjax): MathJax con todo TeX y la química, sin tocar la página ni crear nada global.
import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';

const adaptador = liteAdaptor();
RegisterHTMLHandler(adaptador);
// Las letras que no están en su tipografía (á, ñ, ç…) las escribe con la del navegador, y a ojo calcularía mal su ancho: se miden
let lienzo;
adaptador.nodeSize = (nodo) => {
  lienzo ??= new OffscreenCanvas(1, 1).getContext('2d');
  const a = (n) => adaptador.getAttribute(nodo, n) || '';
  lienzo.font = `${a('font-style')} ${a('font-weight')} 100px ${a('font-family') || 'serif'}`;
  return [lienzo.measureText(adaptador.textContent(nodo)).width / 100, .8];
};
// Uno por documento: así lo que uno define con \newcommand no pasa a otro
export default function formulas() {
  const doc = mathjax.document('', { InputJax: new TeX({ packages: AllPackages.filter((x) => x !== 'html'), tags: 'ams' }), OutputJax: new SVG({ fontCache: 'none' }) });
  return (tex, aparte) => adaptador.innerHTML(doc.convert(tex, { display: aparte, em: 16, ex: 8, containerWidth: 80 * 16 }));
}
