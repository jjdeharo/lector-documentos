// SPDX-License-Identifier: MIT
// Imprimir lo que se lee. El motor prepara una página para el papel y aquí se manda al cuadro de impresión del navegador:
// - un PDF, con cada página dibujada por PDF.js a 150 puntos por pulgada, como hace el visor de Firefox. Imprimir el archivo
//   dentro de un marco no sirve: Firefox no deja llamar a su visor desde fuera y los móviles descargan el PDF en vez de enseñarlo;
// - un EPUB o un Markdown, con todos sus capítulos seguidos, ya limpios y con sus imágenes y sus fórmulas.
// En un ordenador se imprime desde un marco escondido. En un móvil o una tableta, desde una pestaña nueva, porque allí imprimir
// un marco imprime la página entera que lo contiene; la pestaña se abre antes de esperar nada, o el navegador la bloquea.

// Lo que se hace con la página ya preparada. Las pruebas lo cambian para no abrir el cuadro de impresión
export const ajustes = { imprimir: (w) => w.print() };

// La página de papel solo carga lo que trae dentro: imágenes, letras y estilos, sin programas ni nada de fuera
const POLITICA = "default-src 'none'; img-src blob: data:; font-src blob: data:; style-src 'unsafe-inline'";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
let previa = null; // la impresión anterior, que se recoge al empezar otra

export async function imprimir({ motor, titulo = '', lengua = '', avance = () => {}, sigue = () => true }) {
  previa?.();
  const tactil = matchMedia('(pointer: coarse)').matches, w = tactil ? open('', '_blank') : null;
  let hecho;
  try { hecho = await motor.paraImprimir({ avance, sigue }); } catch (e) { w?.close(); throw e; }
  if (!sigue()) { w?.close(); hecho.soltar(); return false; }
  const html = `<!DOCTYPE html><html${lengua ? ` lang="${esc(lengua)}"` : ''}><head><meta charset="utf-8">`
    + `<meta http-equiv="Content-Security-Policy" content="${POLITICA}"><title>${esc(titulo)}</title>`
    + `<style>${hecho.estilo.replace(/<\/style/gi, '')}</style></head><body>${hecho.cuerpo}</body></html>`;
  let ventana, marco = null;
  if (w) {
    w.document.open(); w.document.write(html); w.document.close(); ventana = w;
  } else {
    marco = document.createElement('iframe');
    // Sin programas, como los capítulos; «allow-modals» es lo que deja abrir el cuadro de impresión
    marco.setAttribute('sandbox', 'allow-same-origin allow-modals');
    marco.setAttribute('aria-hidden', 'true'); marco.tabIndex = -1; marco.className = 'lec-impresion';
    marco.style.cssText = 'position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0;';
    const cargado = new Promise((ya) => { marco.onload = ya; });
    marco.srcdoc = html; document.body.append(marco); await cargado; ventana = marco.contentWindow;
  }
  // Se espera a que estén las imágenes, también las de dentro de un dibujo SVG, como la portada de muchos libros
  const d = ventana.document, dibujos = [...d.querySelectorAll('image')].map((e) => e.getAttribute('href') || e.getAttribute('xlink:href')).filter(Boolean);
  await Promise.all([...[...d.images].map((i) => i.decode()), ...dibujos.map((u) => { const i = new Image(); i.src = u; return i.decode(); })].map((x) => x.catch(() => {})));
  // Se recoge un minuto después, o al imprimir otra cosa: Safari sigue preparando el papel cuando print() ya ha vuelto
  let reloj = 0;
  const recoger = () => { clearTimeout(reloj); clearInterval(reloj); marco?.remove(); hecho.soltar(); if (previa === recoger) previa = null; };
  previa = recoger;
  ventana.focus(); ajustes.imprimir(ventana);
  // La pestaña se queda abierta para quien quiera volver a imprimir; lo suyo se suelta al cerrarla
  reloj = marco ? setTimeout(recoger, 60000) : setInterval(() => { if (w.closed) recoger(); }, 5000);
  return true;
}
