// SPDX-License-Identifier: MIT
// Comprueba el lector entero en Chromium, Firefox y WebKit, en ordenador y en móvil: npm run comprobar [navegador…]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import * as pw from 'playwright';
import * as libros from './libros.mjs';
import { MARKDOWN } from './markdown.mjs';

const RAIZ = path.resolve(import.meta.dirname, '..');
const TIPOS = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', pdf: 'application/pdf', epub: 'application/epub+zip', md: 'text/markdown', png: 'image/png' };
const hechos = Object.fromEntries(Object.entries(libros).filter(([k]) => k !== 'zip').map(([k, f]) => [`/hechos/${k}.epub`, f()]));
for (const [k, t] of Object.entries(MARKDOWN)) hechos[`/hechos/${k}.md`] = typeof t === 'string' ? Buffer.from(t) : t;
hechos['/hechos/foto.png'] = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const servidor = http.createServer((q, r) => {
  const ruta = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(RAIZ, ruta);
  const b = hechos[ruta] || (f.startsWith(RAIZ) && fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f) : null);
  r.writeHead(b ? 200 : 404, { 'content-type': TIPOS[ruta.split('.').pop()] || 'text/plain', 'content-length': b ? b.length : 0 }); r.end(b || '');
});
await new Promise((ya) => servidor.listen(0, '127.0.0.1', ya));
const WEB = `http://127.0.0.1:${servidor.address().port}`;
const PDF = '/ejemplos/artificial-intelligence-science-education-en.pdf', EPUB = '/ejemplos/lazarillo-de-tormes-es.epub';
const AXE = fs.readFileSync(path.join(RAIZ, 'node_modules/axe-core/axe.min.js'), 'utf8');
let fallos = 0, bien = 0;

async function probar(nav, movil) {
  const donde = `${nav} ${movil ? 'móvil' : 'ordenador'}`;
  const navegador = await pw[nav].launch();
  const contexto = await navegador.newContext({ viewport: movil ? { width: 390, height: 780 } : { width: 1366, height: 800 }, reducedMotion: 'reduce', acceptDownloads: true, ...(movil && nav !== 'firefox' ? { hasTouch: true, isMobile: true } : {}) });
  const p = await contexto.newPage(), errores = [], pedidos = [];
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errores.push(e.message));
  // Lo que la política de seguridad para no llega a salir, aunque algún navegador lo anuncie
  p.on('requestfailed', (r) => { if (/csp|blocked/i.test(r.failure()?.errorText || '')) { const i = pedidos.indexOf(r.url()); if (i >= 0) pedidos.splice(i, 1); } });
  p.on('request', (r) => { if (!r.url().startsWith(WEB) && !/^(blob|data|about):/.test(r.url())) pedidos.push(r.url()); });
  const es = (que, si, vio = '') => { if (si) bien++; else { fallos++; console.error(`✗ ${donde}: ${que}${vio === '' ? '' : ` (${typeof vio === 'string' ? vio : JSON.stringify(vio)})`}`); } };
  const bajar = async () => { if (await p.locator('.lec-bajar').isVisible()) return p.locator('.lec-bajar').click(); await p.locator('.lec-a-info').click(); await p.locator('.lec-bajar-info').click(); await p.keyboard.press('Escape'); };
  const formato = async () => { await p.locator('.lec-a-info').click(); await hasta(() => !document.querySelector('.lec-info').hidden); const t = await p.locator('.lec-info').innerText(), sale = await p.evaluate(() => { const r = document.querySelector('.lec-info').getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }); await axe('información'); await p.keyboard.press('Escape'); return (sale ? 'se sale ' : '') + t.replace(/\s+/g, ' '); };
  // Imprimir sin abrir el cuadro: se mira la página de papel que llega a él
  const imprime = async () => {
    await p.evaluate(async () => { const m = await import('/lector/imprimir.js'); window.impreso = null; m.ajustes.imprimir = (w) => { const d = w.document; window.impreso = { hojas: d.querySelectorAll('.hoja').length, imagenes: d.images.length, vistas: [...d.images].filter((i) => i.naturalWidth > 0).length, capitulos: d.querySelectorAll('.lec-capitulo').length, formulas: d.querySelectorAll('.lec-formula svg').length, letras: d.body.innerText.length, programas: d.querySelectorAll('script, iframe').length }; }; });
    if (await p.locator('.lec-imprimir').isVisible()) await p.locator('.lec-imprimir').click(); else { await p.locator('.lec-a-info').click(); await p.locator('.lec-imprimir-info').click(); }
    await p.waitForFunction(() => window.impreso, null, { timeout: 90000 }); return p.evaluate(() => window.impreso);
  };
  const lugar = () => p.evaluate(() => L.lugar), listo = () => p.waitForFunction(() => L.lugar && (document.querySelector('.lec-cara canvas') || document.querySelector('.a-la-vista iframe')));
  const quieto = (ms = 350) => p.waitForTimeout(ms);
  const hasta = (f, x) => p.waitForFunction(f, x, { timeout: 5000 }).then(() => true, () => false);
  const abrir = async (archivo, mas = {}) => { await p.evaluate((d) => { window.fallo = null; L.abrir(d); }, { archivo, titulo: 'Prueba', ...mas }); await listo(); await quieto(); };
  const nueva = async (o = '{}') => { await p.goto(WEB + '/pruebas/pagina.html'); await p.waitForFunction(() => window.L); await p.evaluate(`crear(${o})`); };
  const axe = async (que) => { await p.evaluate(AXE); const v = await p.evaluate(() => axe.run('.lector-documentos', { iframes: false, resultTypes: ['violations'] }).then((r) => r.violations.map((x) => x.id + ': ' + x.nodes[0].html.slice(0, 120)))); es('accesibilidad, ' + que, !v.length, v); };
  const buscar = async (t) => { if (await p.locator('.lec-a-buscar').isVisible() && !(await p.locator('.lec-buscar').isVisible())) await p.locator('.lec-a-buscar').click(); await p.locator('.lec-buscar input').fill(t); await p.locator('.lec-buscar input').press('Enter'); await hasta(() => /\d|no /.test(document.querySelector('.lec-cuantas').textContent)); await quieto(500); };
  const partes = {
    async pdf() {
      await nueva('{ recordar: "t" }'); await abrir(PDF);
      { const t = await formato(); es('PDF: la información dice el formato, las páginas y el tamaño', /PDF/.test(t) && /MB|kB/.test(t) && !/se sale/.test(t), t); }
      let l = await lugar(); es('PDF: empieza en la 1', l.numero === 1 && l.principio, l);
      await axe('PDF');
      await p.keyboard.press('ArrowRight'); es('PDF: la flecha pasa página', await hasta(() => L.lugar.numero === 2), await lugar());
      await p.evaluate(() => L.ir(5));
      es('PDF: el texto llega al lector de pantalla', await hasta(() => document.querySelector('.lec-texto'))); await quieto();
      await p.locator('.lec-a-indice').click(); await quieto(); await axe('índice del PDF');
      await p.locator('#lec-tab-paginas').click(); es('PDF: miniaturas', await hasta(() => document.querySelector('.lec-mini canvas')));
      await p.locator('.lec-cerrar-indice').click();
      await buscar('intelligence'); es('PDF: señala lo buscado sin que la web dé los textos', await hasta(() => document.querySelector('.lec-marca')));
      await p.evaluate(() => { document.activeElement.blur(); document.querySelector('.lec').focus(); });
      await p.keyboard.press('+'); es('PDF: el tamaño va de 10 en 10', (await lugar()).zoom === 110, (await lugar()).zoom);
      for (let i = 0; i < 9; i++) await p.keyboard.press('+'); await quieto(600);
      await p.evaluate(() => { document.querySelector('.lec-mesa').scrollTop = 260; }); await quieto(500);
      const antes = await lugar(); es('PDF: amplía', antes.zoom === 200, antes.zoom);
      await p.locator('.lec-cerrar').click(); es('al cerrar se vacía', await p.evaluate(() => !L.ventana.open && !L.ventana.childElementCount));
      await abrir(PDF); l = await lugar();
      es('PDF: vuelve a la página, al tamaño y al punto exacto', l.numero === antes.numero && l.zoom === 200 && Math.abs(l.estado.y - antes.estado.y) < .02, [antes.estado, l.estado]);
      await p.locator('[data-modo=seguida]').click(); await quieto(700); await p.evaluate(() => L.ir(4)); await quieto(900);
      es('PDF: lectura continua', (await lugar()).numero === 4, await lugar());
      const [baja] = await Promise.all([p.waitForEvent('download'), bajar()]);
      es('PDF: se descarga con su nombre', baja.suggestedFilename().endsWith('education-en.pdf'), baja.suggestedFilename());
      { const x = await imprime(), total = (await lugar()).total; es('PDF: se imprimen todas las páginas', x.hojas === total && x.vistas === total && !x.programas, [total, x]); }
      es('PDF: tras imprimir, el aviso se va', await hasta(() => document.querySelector('.lec-aviso').hidden));
    },
    async markdown() {
      await nueva(); await abrir('/ejemplos/guia-de-markdown-es.md', { titulo: '' });
      const dentro = (f, x) => p.evaluate(([f, x]) => { const d = document.querySelector('.a-la-vista iframe').contentDocument; return new Function('d', 'x', 'return ' + f)(d, x); }, [f, x]);
      es('Markdown: el título, de sus datos', await p.locator('#lector-titulo').textContent() === 'Guía breve de Markdown');
      { const t = await formato(); es('Markdown: la información', /Formato Markdown/.test(t) && /Autoría Lector/.test(t) && /Español/.test(t) && !/se sale/.test(t), t); }
      es('Markdown: tabla, notas y fórmulas', await dentro("d.querySelectorAll('td').length === 9 && d.querySelectorAll('.notas li').length === 1 && d.querySelectorAll('.lec-formula svg').length >= 9 && !/\\$|\\\\ce\\b(?!\\{\\})/.test(d.body.innerText)"));
      await p.locator('.lec-a-indice').click(); await quieto();
      es('Markdown: índice', (await p.locator('#lec-entradas button').count()) === 5); await axe('Markdown, índice');
      await p.locator('#lec-entradas button', { hasText: 'Química' }).click(); await quieto(600);
      es('Markdown: el índice lleva a su sitio', (await lugar()).porcentaje > 40, await lugar()); if (!movil) await p.locator('.lec-cerrar-indice').click().catch(() => {});
      const [d] = await Promise.all([p.waitForEvent('download'), bajar()]); es('Markdown: se descarga', d.suggestedFilename() === 'guia-de-markdown-es.md', d.suggestedFilename());
      { const x = await imprime(); es('Markdown: se imprime con sus fórmulas y su tabla', x.formulas >= 9 && x.letras > 1000 && !x.programas, x); }
      await p.evaluate(() => L.ponerAspecto({ papel: 'oscuro' })); await quieto(500);
      es('Markdown: fórmulas claras sobre página oscura', await dentro("getComputedStyle(d.querySelector('.lec-formula svg')).filter === 'none' && +getComputedStyle(d.querySelector('.lec-formula svg')).color.match(/\\d+/)[0] > 150"));
      await nueva("{ modo: 'seguida' }"); await abrir('/hechos/casos.md'); await quieto(600);
      const texto = await dentro('d.body.innerText');
      es('Markdown: un precio no es una fórmula', texto.includes('cuesta 5 $ y 10 $') && texto.includes('$5 y $10') && texto.includes('$código$'), texto.slice(0, 300));
      es('Markdown: fórmulas de todas las formas', (await dentro("d.querySelectorAll('.lec-formula > svg').length")) === 9, await dentro("[...d.querySelectorAll('.lec-formula > svg')].map((x) => x.getAttribute('aria-label')).join(' | ')"));
      es('Markdown: nada se sale de la página', await dentro("[...d.querySelectorAll('svg, img, table')].every((e) => e.getBoundingClientRect().right <= d.documentElement.clientWidth + 1)"), await dentro("[...d.querySelectorAll('svg, img, table')].map((e) => Math.round(e.getBoundingClientRect().right)).join() + ' de ' + d.documentElement.clientWidth"));
      const ancho = await dentro("d.querySelector('.lec-aparte svg').getBoundingClientRect().height");
      if (!movil) { await p.locator('.lec-mas').click(); await p.locator('.lec-mas').click(); await quieto(500); es('Markdown: las fórmulas crecen con la letra', await dentro("d.querySelector('.lec-aparte svg').getBoundingClientRect().height") > ancho * 1.1); }
      es('Markdown: imagen de la misma web y no de otra', await dentro("[...d.images].filter((x) => x.src).length === 1 && d.images[0].naturalWidth === 1 && /^blob:/.test(d.images[0].src) && !!d.querySelector('a[href=\"https://otra.example/foto.png\"]')"));
      es('Markdown: enlace a otro archivo', await dentro("!!d.querySelector('a[href$=\"/hechos/otro.md\"]')"));
      es('Markdown: el HTML de dentro no ejecuta nada', await p.evaluate(() => window.MAL === undefined) && await dentro("!d.querySelector('script, iframe, [onclick], [onerror], a[href^=javascript]')"));
      await abrir('/hechos/antiguo.md'); es('Markdown: letras de Windows', /canción/.test(await dentro('d.body.innerText')));
      await abrir('/hechos/vacio.md'); es('Markdown: vacío', (await p.evaluate(() => window.fallo)) === null);
      await abrir('/hechos/largo.md', { destino: '50%' }); await quieto(600); { const l = await lugar(); es('Markdown: uno largo se parte', l.capitulos > 3 && l.porcentaje > 40 && l.porcentaje < 60, l); }
      await nueva(); await p.evaluate(() => L.abrir({ archivo: new File(['# Hola\n\n$x$ ![foto](foto.png)'], 'notas.markdown') })); await listo(); await quieto(500);
      es('Markdown: un archivo propio', await p.locator('#lector-titulo').textContent() === 'Hola' && /foto/.test(await dentro('d.body.innerText')));
    },
    async epub() {
      await nueva('{ recordar: "u" }'); await abrir(EPUB);
      es('EPUB: sin miniaturas', !(await p.locator('#lec-tab-paginas').count()));
      await axe('EPUB'); { const t = await formato(); es('EPUB: la información dice el formato, la autoría y el tamaño', /EPUB/.test(t) && /MB|kB/.test(t) && !/se sale/.test(t), t); }
      // Pasar todo el libro: nunca se atasca ni retrocede, y volver atrás lleva al mismo sitio
      const sitios = [];
      for (let i = 0; i < 14; i++) { sitios.push((await lugar()).estado.p); const a = sitios.at(-1); await p.keyboard.press('ArrowRight'); await hasta((x) => L.lugar.estado.p !== x, a); }
      const valor = (x) => { const [c, o] = x.split('.'); return c * 1e7 + +o; };
      es('EPUB: adelante, siempre avanza', sitios.every((x, i) => !i || valor(x) > valor(sitios[i - 1])), sitios);
      const vuelta = [];
      for (let i = 0; i < 14; i++) { const a = (await lugar()).estado.p; await p.keyboard.press('ArrowLeft'); await hasta((x) => L.lugar.estado.p !== x, a); vuelta.unshift((await lugar()).estado.p); }
      es('EPUB: atrás, por las mismas páginas', JSON.stringify(vuelta) === JSON.stringify(sitios), [sitios, vuelta]);
      await p.keyboard.press('End'); es('EPUB: Fin lleva al final', await hasta(() => L.lugar.final && L.lugar.porcentaje === 100), await lugar());
      await p.evaluate(() => L.ir('50%')); await hasta(() => L.lugar.porcentaje > 45 && L.lugar.porcentaje < 55); const medio = await lugar();
      es('EPUB: al 50 %', Math.abs(medio.porcentaje - 50) < 4, medio);
      // Con las páginas que ponga la web
      await p.locator('.lec-cerrar').click(); await abrir(EPUB, { id: 'conpaginas', paginas: ['1.0', '2.0', '3.0', '4.0', '4.9000', '6.0'], destino: 5 });
      es('EPUB por páginas: abre en la suya', (await lugar()).numero === 5 && (await lugar()).total === 6 && await p.locator('.lec-total').textContent() === '/ 6', await lugar());
      await p.locator('.lec-pie input').fill('2'); await p.locator('.lec-pie input').press('Enter'); es('EPUB por páginas: va a la que se escribe', await hasta(() => L.lugar.capitulo === 2 && L.lugar.numero === 2), await lugar());
      await p.locator('.lec-cerrar').click(); await abrir(EPUB, { id: 'conpaginas', paginas: ['1.0', '4.0', '6.0'], destino: 2, buscar: 'longaniza' });
      es('EPUB: abierto con algo que buscar, llega hasta ello', await hasta(() => { const t = document.querySelector('.lec-mesa').getBoundingClientRect(); return L.lugar.numero === 2 && [...document.querySelectorAll('.a-la-vista .lec-marca')].some((x) => { const r = x.getBoundingClientRect(); return r.left >= t.left && r.right <= t.right; }); }), await lugar());
      await p.locator('.lec-cerrar').click(); await abrir(EPUB, { destino: medio.estado.p, estado: { m: 'libro', z: 1 } });
      for (const s of movil ? ['+', '-'] : ['+', '+', '+', '-', '-', '-']) { await p.keyboard.press(s); await quieto(); }
      es('EPUB: cambiar la letra no mueve el sitio', (await lugar()).estado.p === medio.estado.p, [medio.estado, (await lugar()).estado]);
      if (!movil) {
        const hoja = () => p.evaluate(() => { const h = document.querySelector('.lec-hoja'); return { w: h.offsetWidth, dos: h.classList.contains('dos') }; }), una = await hoja();
        for (let i = 0; i < 8; i++) await p.keyboard.press('+'); await quieto(600); const grande = await hoja();
        es('EPUB: con la letra grande, la hoja se ensancha y pasa a una página', una.dos && !grande.dos && grande.w > una.w, [una, grande]);
        for (let i = 0; i < 8; i++) await p.keyboard.press('-'); await quieto(600);
        es('EPUB: y al volver, como estaba', JSON.stringify(await hoja()) === JSON.stringify(una), [una, await hoja()]);
      }
      await p.locator('[data-modo=seguida]').click(); await quieto(900);
      const s = await lugar(); es('EPUB: al pasar a continua, el mismo sitio', Math.abs(valor(s.estado.p) - valor(medio.estado.p)) < 150, [medio.estado.p, s.estado.p]);
      await p.evaluate(() => { document.querySelector('.lec-mesa').scrollTop += 5000; }); await quieto(900);
      const abajo = await lugar(); es('EPUB: bajar avanza', valor(abajo.estado.p) > valor(s.estado.p), [s.estado.p, abajo.estado.p]);
      await quieto(500); es('EPUB: lo que se lee no se mueve al cargar lo demás', Math.abs(valor((await lugar()).estado.p) - valor(abajo.estado.p)) < 150, (await lugar()).estado.p);
      await p.locator('.lec-cerrar').click(); await abrir(EPUB);
      es('EPUB: vuelve donde se dejó', Math.abs(valor((await lugar()).estado.p) - valor(abajo.estado.p)) < 150 && (await lugar()).estado.m === 'seguida', [abajo.estado, (await lugar()).estado]);
      await p.locator('[data-modo=libro]').click(); await quieto(600);
      await buscar('longaniza'); es('EPUB: encuentra y señala', await hasta(() => { const t = document.querySelector('.lec-mesa').getBoundingClientRect(); return [...document.querySelectorAll('.a-la-vista .lec-marca')].some((x) => { const r = x.getBoundingClientRect(); return r.left >= t.left && r.right <= t.right && r.width > 10; }); }), await p.locator('.lec-cuantas').textContent());
      es('EPUB: lo señalado es la palabra', await p.evaluate(() => { const t = document.querySelector('.lec-mesa').getBoundingClientRect(), f = document.querySelector('.a-la-vista iframe'), o = f.getBoundingClientRect(); const m = [...document.querySelectorAll('.a-la-vista .lec-marca')].map((x) => x.getBoundingClientRect()).find((r) => r.left >= t.left && r.right <= t.right); const e = m && f.contentDocument.elementFromPoint(m.left + 5 - o.left, m.top + m.height / 2 - o.top); return !!e && /longaniza/i.test(e.textContent); }));
      await p.locator('.lec-a-aspecto').click(); await p.locator('[data-papel=oscuro]').click(); await quieto(500);
      es('EPUB: página oscura', await p.evaluate(() => { const d = document.querySelector('.a-la-vista iframe').contentDocument; return getComputedStyle(d.querySelector('p')).color === 'rgb(228, 228, 224)' && getComputedStyle(d.documentElement).backgroundColor === 'rgb(18, 18, 18)'; }));
      await axe('aspecto en oscuro'); await p.keyboard.press('Escape'); es('Escape cierra primero el panel', await p.evaluate(() => L.ventana.open));
      const [baja] = await Promise.all([p.waitForEvent('download'), bajar()]);
      es('EPUB: se descarga entero', fs.statSync(await baja.path()).size === fs.statSync(path.join(RAIZ, EPUB)).size);
      { const x = await imprime(); es('EPUB: se imprime entero, con sus imágenes', x.capitulos > 5 && x.letras > 100000 && x.vistas === x.imagenes && !x.programas, x); }
    },
    async enlaces() {
      await nueva(); await abrir('/hechos/conEnlaces.epub');
      const pulsa = async (texto) => { const c = await p.evaluate((t) => { const f = document.querySelector('.a-la-vista iframe'), a = [...f.contentDocument.querySelectorAll('a')].find((x) => x.textContent === t), r = a.getClientRects()[0], o = f.getBoundingClientRect(); return [o.left + r.left + 8, o.top + r.top + r.height / 2]; }, texto); await p.mouse.click(...c); };
      await pulsa('Ver la nota'); es('un enlace de dentro lleva a su sitio', await hasta(() => L.lugar.capitulo === 2), await lugar()); await quieto();
      const visible = () => p.evaluate(() => { const f = document.querySelector('.a-la-vista iframe'), r = f.contentDocument.getElementById('nota').getClientRects()[0]; return r.left >= 0 && r.right <= f.offsetWidth; });
      es('la nota queda a la vista', await visible());
      await pulsa('Volver'); es('y se vuelve', await hasta(() => L.lugar.capitulo === 1));
      await p.locator('.lec-a-indice').click(); await p.locator('#lec-entradas button', { hasText: 'La nota' }).click(); await hasta(() => L.lugar.capitulo === 2); await quieto();
      es('el índice lleva dentro de un capítulo', await visible());
      if (await p.locator('.lec-indice').isHidden()) await p.locator('.lec-a-indice').click();
      es('la entrada de dentro de un capítulo dice por dónde cae', await hasta(() => { const [, dos, nota] = [...document.querySelectorAll('#lec-entradas small')].map((x) => parseInt(x.textContent)); return nota > dos + 15 && nota < 90; }), await p.locator('#lec-entradas').innerText());
      es('el índice marca la entrada en que se está', (await p.locator('#lec-entradas [aria-current]').textContent()).startsWith('La nota'), await p.locator('#lec-entradas').textContent());
      await p.locator('.lec-cerrar-indice').click(); await p.evaluate(() => L.ir(1)); await quieto(500);
      // El tamaño de la letra vale también cuando el libro la da en píxeles
      const letra = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.a-la-vista iframe').contentDocument.querySelector('p')).fontSize)), una = await letra();
      await p.locator('.lec').focus(); await p.keyboard.press('+'); await p.keyboard.press('+'); await quieto(500); es('la letra crece aunque el libro la dé en píxeles', await letra() > una * 1.15, [una, await letra()]);
      // Con el teclado, desde dentro del marco
      await p.locator('.a-la-vista .lec-salto').first().focus();
      await p.keyboard.press('Enter'); es('con el teclado se abre un enlace', await hasta(() => L.lugar.capitulo === 2), await lugar());
      if (movil) {
        const M = await p.locator('.lec-mesa').boundingBox(), y = M.y + M.height * .7, antes = (await lugar()).estado.p;
        await p.mouse.move(300, y); await p.mouse.down(); await p.mouse.move(100, y, { steps: 5 }); await p.mouse.up();
        es('deslizar pasa la página', await hasta((x) => L.lugar.estado.p !== x, antes));
      } else {
        const antes = (await lugar()).estado.p; await p.mouse.move(500, 500); await p.mouse.wheel(0, 120);
        es('la rueda pasa la página', await hasta((x) => L.lugar.estado.p !== x, antes));
      }
      // Lo que se busca se busca en el mismo texto que se enseña
      es('el texto en que se busca es el que se ve', await p.evaluate(async () => {
        const [{ abrirLibro }, { corridoHtml }] = await Promise.all([import('/lector/libro-epub.js'), import('/lector/texto.js')]);
        const b = await abrirLibro(await (await fetch('/ejemplos/lazarillo-de-tormes-es.epub')).arrayBuffer());
        for (let i = 0; i < b.capitulos.length; i++) { const { doc } = await b.capitulo(i), otro = new DOMParser().parseFromString('<!DOCTYPE html>' + doc.documentElement.outerHTML, 'text/html'); if (corridoHtml(doc.body).s !== corridoHtml(otro.body).s) return false; }
        return true;
      }));
    },
    async raros() {
      await nueva('{ imagenesEnColor: false }'); await abrir('/hechos/malicioso.epub'); await quieto(900);
      await p.evaluate(() => { const d = document.querySelector('.a-la-vista iframe').contentDocument; for (const a of d.querySelectorAll('a, p, button, mi')) a.dispatchEvent(new d.defaultView.MouseEvent('click', { bubbles: true, cancelable: true })); }); await quieto(300);
      es('un EPUB no ejecuta nada', await p.evaluate(() => window.MAL === undefined), await p.evaluate(() => window.MAL));
      es('un EPUB no pide nada a internet', !pedidos.length, pedidos);
      es('no queda ni rastro en el marco', await p.evaluate(() => { const h = document.querySelector('.a-la-vista iframe').srcdoc; return !/<script|onerror|onload|onclick|javascript:|<iframe|<object|<form [^>]*action/i.test(h.replace(/<style>[\s\S]*?<\/style>/g, '')); }));
      await abrir('/hechos/fijo.epub'); await p.keyboard.press('ArrowRight');
      es('diseño fijo: pasa página', await hasta(() => L.lugar.capitulo === 2)); await quieto();
      es('diseño fijo: cabe entera', await p.evaluate(() => { const r = document.querySelector('.a-la-vista iframe').getBoundingClientRect(), t = document.querySelector('.lec-mesa').getBoundingClientRect(); return Math.abs(r.width / r.height - .75) < .01 && r.height <= t.height && r.width > 200; }));
      await p.evaluate(() => { window.fallo = null; L.abrir({ archivo: '/hechos/protegido.epub', titulo: 'P' }); });
      es('un libro protegido lo dice', await hasta(() => /protección/.test(document.querySelector('.lec-aviso')?.textContent)));
      await p.evaluate(() => { L.abrir({ archivo: '/no-esta.pdf', titulo: 'P' }); });
      es('si no se abre, ofrece el archivo', await hasta(() => document.querySelector('.lec-aviso a')?.href.endsWith('/no-esta.pdf')));
      await p.locator('.lec-cerrar').click(); es('y se cierra', await p.evaluate(() => !L.ventana.open));
      // Un archivo del disco, sin extensión que diga qué es
      await p.evaluate(async () => { L.abrir({ archivo: new Blob([await (await fetch('/ejemplos/lazarillo-de-tormes-es.epub')).arrayBuffer()]) }); }); await listo(); await quieto();
      es('abre un archivo sin saber su tipo y toma su título', /LAZARILLO/i.test(await p.locator('#lector-titulo').textContent()), await p.locator('#lector-titulo').textContent());
      const T = await p.evaluate(async () => { const { TEXTOS: t } = await import('/lector/textos.js'), k = Object.keys(t.es).sort().join(); return Object.keys(t).filter((l) => Object.keys(t[l]).sort().join() !== k); });
      es('todos los textos están en todos los idiomas', !T.length, T);
    },
  };
  for (const [nombre, f] of Object.entries(partes)) await f().catch((e) => es(nombre, false, e.message.split('\n')[0]));
  es('sin errores de JavaScript', !errores.length, errores);
  await navegador.close();
}
const cuales = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'firefox', 'webkit'];
const ALTO = setTimeout(() => { console.error('Demasiado tiempo'); process.exit(1); }, 170000); ALTO.unref();
await Promise.all(cuales.flatMap((n) => [probar(n, false), probar(n, true)]));
servidor.close();
console.log(`${bien} comprobaciones bien, ${fallos} mal`);
process.exit(fallos ? 1 : 0);
