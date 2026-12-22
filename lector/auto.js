// SPDX-License-Identifier: AGPL-3.0-or-later
// La forma más corta de usar el lector: con esta línea en la página,
//   <script type="module" src="lector/auto.js"></script>
// los enlaces a un PDF o un EPUB que lleven «data-lector» se abren en él. Si algo falla o no hay JavaScript, siguen siendo enlaces.
// Lo que se quiera cambiar se escribe en la propia etiqueta: data-tema, data-modo, data-idioma, data-recordar="no", data-rueda.
import { crearLector } from './lector.js';

const suya = document.querySelector('script[src*="auto.js"][type=module]')?.dataset || {};
const lector = crearLector({
  ...(suya.idioma && { idioma: suya.idioma }), ...(suya.tema && { tema: suya.tema }), ...(suya.modo && { modo: suya.modo }), ...(suya.rueda && { rueda: suya.rueda }),
  recordar: suya.recordar !== 'no',
});
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[data-lector]');
  if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  lector.abrir({ archivo: a.href, titulo: a.dataset.titulo || a.textContent.trim(), tipo: a.dataset.lector || '', lengua: a.hreflang, nombre: a.download, destino: a.dataset.destino || null });
});
export default lector;
