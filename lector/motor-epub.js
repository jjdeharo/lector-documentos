// SPDX-License-Identifier: MIT
// El motor de los EPUB: enseña cada capítulo en su propio marco, repartido en páginas (una o dos columnas) o todos de corrido.
// Lo que todo motor ofrece a lector.js está en docs/arquitectura.md.
//
// Un EPUB no tiene páginas fijas: dependen de la pantalla y del tamaño de la letra. Por eso el sitio por el que se va es un punto
// del texto, «capítulo.letra» (12.3450: capítulo 12, letra 3450), y lo que se enseña es la parte del libro que se lleva leída.
import { abrirLibro } from './libro-epub.js';
import { corridoHtml } from './texto.js';

const nuevo = (clase) => { const d = document.createElement('div'); d.className = clase; return d; };
const entre = (a, x, b) => Math.max(a, Math.min(b, x));
const espera = (ms) => new Promise((ya) => setTimeout(ya, ms));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
// El papel: letra corriente en negro sobre blanco, márgenes de libro y cada capítulo en su página. Los estilos del libro van detrás y mandan
const IMPRESO = `@page { margin: 20mm 18mm; } html { background: #fff; color: #000; }
body { margin: 0; font-family: Georgia, "Times New Roman", serif; font-size: 11pt; line-height: 1.5; }
.lec-capitulo + .lec-capitulo { break-before: page; } h1, h2, h3, h4, h5, h6 { break-after: avoid; }
img { max-width: 100%; height: auto; break-inside: avoid; } svg { max-width: 100%; } a { color: inherit; }
`;

const EPUB = { tipo: 'epub', mime: 'application/epub+zip', abrir: abrirLibro };

// «formato» deja leer con él otros textos que se amoldan a la pantalla (motor-md.js): dice cómo se abre el libro
export default function motorEpub(casa, formato = EPUB) {
  const { mesa, marco, hoja, caja, T, quieto, alDia } = casa;
  let libro = null, bytes = null, vivo = true, modo = 'libro', z = 1, dos = false, turno = 0, recolocando = 0;
  let c = 0, pag = 0;                    // capítulo y página dentro de él
  let punto = { c: 0, o: 0 };            // el sitio del texto por el que se va; solo cambia cuando se mueve quien lee
  let busca = null, aciertos = [];
  const N = () => libro.capitulos.length;

  async function abrir({ archivo, paginas, lengua, direccion }) {
    if (paginas?.length > 1) hojas = paginas.map((x) => { const [k, o] = String(x).split('.').map(Number); return { c: k - 1, o: o || 0 }; });
    bytes = archivo;
    libro = await formato.abrir(archivo, { lengua, direccion });
    if (!vivo) libro.cerrar();
  }
  // Un EPUB no tiene páginas. Si la web se las ha puesto (dónde empieza cada una, «capítulo.letra»), se cuenta por páginas, y si no, por porcentaje
  let hojas = null;
  const paginaEn = (k, o) => Math.max(1, hojas.findLastIndex((x) => x.c < k || (x.c === k && x.o <= o)) + 1);
  // La página pedida puede empezar a media pantalla: mientras no se pase de ahí, es la que se dice
  let pedida = null;
  async function irAPagina(d, suave) {
    await ir(destinoDe(d), suave);
    const n = !hojas ? 0 : typeof d === 'number' ? entre(1, Math.round(d), hojas.length) : d?.o !== undefined ? paginaEn(d.c, d.o) : 0;
    if (n) { pedida = { n, c: punto.c, o: punto.o }; alDia(); }
  }
  const pagina = () => (pedida?.c === punto.c && pedida.o === punto.o ? pedida.n : paginaEn(punto.c, punto.o));
  function cerrar() { vivo = false; turno++; vigia?.disconnect(); soltarTodo(); libro?.cerrar(); }

  // --- Un capítulo en su marco ---
  // El marco no deja ejecutar nada (no lleva allow-scripts) y no recibe el ratón ni el dedo: los gestos son los mismos que en un PDF
  // y los atiende lector.js, que pregunta aquí si donde se ha pulsado hay un enlace
  const marcos = new Map();              // capítulo → promesa del marco
  const listos = new Map();              // capítulo → marco ya cargado
  function traer(i, padre) {
    if (marcos.has(i)) return marcos.get(i);
    const promesa = (async () => {
      const { doc, vista } = await libro.capitulo(i), f = document.createElement('iframe'), capa = nuevo('lec-capa'), dentro = nuevo('');
      f.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
      f.title = T('capitulo', i + 1);
      f.srcdoc = '<!DOCTYPE html>' + doc.documentElement.outerHTML;
      capa.append(dentro);
      const cargado = new Promise((ya) => { f.onload = ya; });
      if (!vivo) throw new Error('cerrado');
      padre.append(f, capa);
      await Promise.race([cargado, espera(10000)]);
      const d = f.contentDocument;
      if (!d?.body) throw new Error('cerrado');
      const base = d.createElement('style'), estilo = d.createElement('style');
      base.textContent = 'html { font-family: Georgia, "Times New Roman", serif; line-height: 1.55; } body { font-size: 1.1rem; }';
      d.head.prepend(base); d.head.append(estilo);
      await Promise.race([d.fonts?.ready, espera(3000)]);
      const m = { i, padre, f, d, capa: dentro, estilo, vista: libro.fijo ? vista || { w: 600, h: 800 } : null, ...corridoHtml(d.body), forma: '', paginas: 1 };
      m.llenos = m.nodos.filter((x) => /\S/.test(x.n.data));
      // Los enlaces de dentro: con el ratón y el dedo, en enlace(); con el teclado, en enlazar(); con un lector de pantalla, aquí
      for (const a of d.querySelectorAll('a[href]')) a.tabIndex = -1;
      d.addEventListener('click', (e) => { const salto = saltoDe(e.target); if (salto) { e.preventDefault(); salto(); } });
      if (marcos.get(i) !== promesa) throw new Error('ya no hace falta');
      listos.set(i, m);
      return m;
    })();
    promesa.catch(() => { if (marcos.get(i) === promesa) marcos.delete(i); });
    marcos.set(i, promesa);
    return promesa;
  }
  function soltar(i) { listos.get(i)?.padre.replaceChildren(); listos.delete(i); marcos.delete(i); }
  function soltarTodo() { listos.clear(); marcos.clear(); hoja.replaceChildren(); }

  // --- El estilo que se pone encima del que trae el libro ---
  function colores() {
    const e = getComputedStyle(caja), v = (n) => e.getPropertyValue(n).trim(), oscura = caja.classList.contains('oscura');
    return { oscura, papel: v(oscura ? '--lector-papel-oscuro' : '--lector-papel'), tinta: v(oscura ? '--lector-tinta-oscura' : '--lector-tinta'), enlace: v('--lector-enlace-oscuro'), enColor: caja.classList.contains('en-color') };
  }
  function vestir(m, w, h) {
    const k = colores(), forma = [modo, w, h, z, dos, ...Object.values(k)].join();
    if (m.forma === forma) return false;
    m.forma = forma;
    const oscuro = k.oscura ? `html, body { background: ${k.papel} !important; } body, body :not(svg *) { color: ${k.tinta} !important; background-color: transparent !important; border-color: currentColor; text-shadow: none !important; }
      a[href], a[href] :not(svg *) { color: ${k.enlace} !important; } ${k.enColor ? '' : 'img, svg, video { filter: invert(.93) hue-rotate(180deg); } .lec-formula svg { filter: none; }'}` : `html { background: ${k.papel}; color: ${k.tinta}; }`;
    if (m.vista) {
      m.estilo.textContent = `html, body { margin: 0 !important; overflow: hidden !important; width: ${m.vista.w}px; height: ${m.vista.h}px; }`;
      Object.assign(m.f.style, { width: m.vista.w + 'px', height: m.vista.h + 'px', transformOrigin: '0 0', transform: `scale(${w / m.vista.w})` });
      m.paginas = 1; m.alto = h; marcar(m); return true;
    }
    const enPaginas = modo === 'libro', lado = Math.round(entre(16, w * (dos ? .045 : .08), 64)), arriba = Math.round(entre(20, h * .06, 48));
    m.estilo.textContent = `html { margin: 0 !important; padding: 0 !important; font-size: ${z * 100}% !important; -webkit-text-size-adjust: none; text-size-adjust: none; overflow: hidden !important; }
      body { display: block !important; position: static !important; float: none !important; box-sizing: border-box !important; margin: 0 !important; min-width: 0 !important; max-width: none !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; overflow-wrap: break-word;
        ${enPaginas ? `width: ${w}px !important; height: ${h}px !important; padding: ${arriba}px ${lado}px !important; column-count: ${dos ? 2 : 1} !important; column-width: auto !important; column-gap: ${lado * 2}px !important; column-fill: auto !important;`
    : `width: ${w}px !important; height: auto !important; display: flow-root !important; padding: 24px ${lado}px !important; column-count: auto !important;`} }
      img, svg, video { max-width: 100% !important; ${enPaginas ? `max-height: ${h - arriba * 2}px !important;` : ''} object-fit: contain; break-inside: avoid; } img { height: auto; }
      body, p, li, dd, blockquote { -webkit-hyphens: auto !important; hyphens: auto !important; } h1, h2, h3, h4, h5, h6, pre, code, th { -webkit-hyphens: manual !important; hyphens: manual !important; }
      pre { white-space: pre-wrap !important; } table { max-width: 100% !important; } h1, h2, h3, h4, h5, h6 { break-after: avoid; } p { orphans: 2; widows: 2; } ${oscuro}`;
    Object.assign(m.f.style, { width: w + 'px', height: enPaginas ? h + 'px' : '10px', transform: '', transformOrigin: '' });
    m.d.documentElement.scrollLeft = m.d.documentElement.scrollTop = 0;
    if (enPaginas) {
      m.w = w; mover(m, 0);
      const r = m.d.createRange(); r.selectNodeContents(m.d.body);
      const fin = Math.max(r.getBoundingClientRect().right, ultimo(m));
      m.paginas = Math.max(1, Math.floor((fin - 2) / w) + 1);
    } else { m.d.body.style.transform = ''; m.capa.style.transform = ''; m.alto = Math.ceil(m.d.body.getBoundingClientRect().height); m.pag = 0; m.f.style.height = m.alto + 'px'; }
    m.capa.replaceChildren(); enlazar(m); marcar(m);
    return true;
  }
  function mover(m, p) {
    m.pag = p; m.d.body.style.transform = m.capa.style.transform = p ? `translateX(${-p * m.w}px)` : '';
    for (const e of m.capa.querySelectorAll('.lec-salto')) e.hidden = +e.dataset.pagina !== p;
  }
  // Para el teclado, encima de cada enlace va otro que solo se nota al llegar a él con el tabulador. Hace falta porque Safari no
  // deja atender las teclas dentro de un marco sin permiso para ejecutar
  function enlazar(m) {
    if (m.vista) return;
    for (const a of m.d.querySelectorAll('a[href]')) {
      const r = a.getClientRects()[0], salto = r?.width && saltoDe(a), e = document.createElement('a');
      if (!r?.width) continue;
      e.className = 'lec-salto'; e.href = salto ? '#' : a.href; e.setAttribute('aria-label', a.textContent.trim() || T('salto'));
      if (salto) e.onclick = (x) => { x.preventDefault(); salto(); caja.focus({ preventScroll: true }); }; else { e.target = '_blank'; e.rel = 'noopener noreferrer'; }
      const p = modo === 'libro' ? paginaDe(m, r) : 0;
      e.dataset.pagina = p; e.hidden = p !== (m.pag || 0);
      e.style.cssText = `left:${r.left + (modo === 'libro' ? m.pag * m.w : 0)}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
      m.capa.append(e);
    }
  }

  // --- Del texto a la pantalla y al revés ---
  const rango = (m, x, a, b) => { const r = m.d.createRange(); r.setStart(x.n, a); r.setEnd(x.n, b); return r; };
  const ultimo = (m) => { const x = m.llenos.at(-1); return x ? rango(m, x, 0, x.n.data.length).getBoundingClientRect().right : 0; };
  function nodoDe(m, o) { let a = 0, b = m.nodos.length - 1; while (a < b) { const k = (a + b + 1) >> 1; if (m.nodos[k].desde <= o) a = k; else b = k - 1; } return a; }
  // El recuadro de una letra; si no se ve (un espacio que el navegador se come), el de la siguiente
  function recuadro(m, o) {
    for (let k = nodoDe(m, o); k < m.nodos.length; k++) {
      const x = m.nodos[k];
      for (let i = Math.max(0, o - x.desde); i < x.n.data.length; i++) {
        if (/\s/.test(x.n.data[i])) continue;
        const r = rango(m, x, i, i + 1).getClientRects()[0];
        if (r?.height) return r;
        break;
      }
    }
    return null;
  }
  // En qué página cae un recuadro, contando con lo que esté desplazado el capítulo
  const paginaDe = (m, r) => (r ? entre(0, Math.floor((r.left + 1 + (m.pag || 0) * m.w) / m.w), m.paginas - 1) : 0);
  // La primera letra que cumple algo, sabiendo que desde ella lo cumplen todas (el texto va en orden)
  function primera(m, cumple) {
    const L = m.llenos;
    if (!L.length) return 0;
    let a = 0, b = L.length - 1;
    while (a < b) { const k = (a + b) >> 1, largo = L[k].n.data.trimEnd().length, r = [...rango(m, L[k], 0, largo).getClientRects()].at(-1); if (r && cumple(r)) b = k; else a = k + 1; }
    const x = L[a];
    let i = 0, j = x.n.data.length - 1;
    while (i < j) { const k = (i + j) >> 1, r = recuadroEn(m, x, k); if (!r || cumple(r)) j = k; else i = k + 1; }
    return x.desde + i;
  }
  const recuadroEn = (m, x, i) => { for (; i < x.n.data.length; i++) { const r = rango(m, x, i, i + 1).getClientRects()[0]; if (r?.width) return r; } return null; };
  const elementoDe = (m, ancla) => (ancla ? m.d.getElementById(ancla) || m.d.getElementsByName(ancla)[0] : null);

  // Los destinos: 12 (un capítulo, o una página si las hay), «12.3450» (una letra), «37%» o { c, ancla } (el índice y los enlaces del libro)
  function destinoDe(d) {
    if (d && typeof d === 'object') return d;
    if (hojas && typeof d === 'number') { const x = hojas[entre(1, Math.round(d), hojas.length) - 1]; return { c: entre(0, x.c, N() - 1), o: x.o }; }
    if (typeof d === 'string' && d.endsWith('%')) {
      const x = entre(0, parseFloat(d) / 100 || 0, 1), k = Math.max(0, libro.capitulos.findLastIndex((y) => y.antes <= x));
      return { c: k, f: entre(0, (x - libro.capitulos[k].antes) / libro.capitulos[k].parte, 1) };
    }
    const [k, o] = String(d ?? 1).split('.');
    return { c: entre(0, (parseInt(k, 10) || 1) - 1, N() - 1), o: +o || 0 };
  }

  // --- Como un libro: el capítulo que se lee y, preparados y sin verse, los de al lado ---
  function medidas() {
    const W = mesa.clientWidth, H = mesa.clientHeight, movil = W < 820, ampliada = caja.classList.contains('max');
    // Con la letra grande se ensancha también la hoja, hasta donde llegue la ventana (la de diseño fijo ya crece entera en «hueco»)
    const mas = libro.fijo ? 1 : Math.max(1, z);
    if (modo === 'seguida') return { w: Math.floor(Math.min(W - (movil ? 0 : 120), 860 * mas)), h: H };
    const h = H - (ampliada ? 16 : caja.classList.contains('pie-arriba') ? 60 : 76), ancho = W - (movil ? 16 : 150);
    const doble = Math.min(ancho, Math.min(h * 1.7, 1500) * mas);
    // Dos páginas solo mientras, con la letra agrandada, en cada renglón sigan cabiendo unas 40 letras (una mide unos 8,5 px al 100 %)
    dos = !libro.fijo && W > 900 && W > H * 1.15 && (z <= 1 || (doble / 2 - 2 * entre(16, doble * .045, 64)) / (8.5 * z) >= 40);
    return { w: 2 * Math.floor((dos ? doble : Math.min(ancho, 780 * mas)) / 2), h: Math.floor(h) };
  }
  // El hueco de una página de diseño fijo: lo que cabe, por el tamaño elegido
  function hueco(m, { w, h }) {
    if (!m.vista) return { w, h };
    const ancho = modo === 'seguida' ? w : mesa.clientWidth - (mesa.clientWidth < 820 ? 16 : 150), k = Math.min(ancho / m.vista.w, modo === 'seguida' ? Infinity : h / m.vista.h) * z;
    return { w: Math.floor(m.vista.w * k), h: Math.floor(m.vista.h * k) };
  }
  const pliegoDe = (i) => { let p = hoja.querySelector(`[data-c="${i}"]`); if (!p) { p = nuevo('lec-pliego'); p.dataset.c = i; hoja.append(p); } return p; };
  async function verCapitulo(i, donde, sentido = 0, quieta = false) {
    const suTurno = ++turno, m = await traer(i, pliegoDe(i)).catch(() => null);
    if (!vivo || suTurno !== turno) return;
    if (!m) { if (sentido && i + sentido >= 0 && i + sentido < N()) return verCapitulo(i + sentido, donde, sentido); return; }
    const h = hueco(m, medidas());
    hoja.className = 'lec-hoja texto' + (dos ? ' dos' : ''); hoja.style.width = h.w + 'px'; hoja.style.height = h.h + 'px';
    mesa.classList.toggle('ampliada', libro.fijo && z > 1);
    vestir(m, h.w, h.h);
    c = i;
    for (const x of hoja.children) x.classList.toggle('a-la-vista', +x.dataset.c === i);
    aPagina(donde(m), sentido, quieta);
    for (const k of [...marcos.keys()]) if (Math.abs(k - i) > 1) { soltar(k); hoja.querySelector(`[data-c="${k}"]`)?.remove(); }
    for (const k of [i + 1, i - 1]) if (k >= 0 && k < N()) traer(k, pliegoDe(k)).then((x) => { if (vivo && modo === 'libro') { const y = hueco(x, medidas()); vestir(x, y.w, y.h); } }, () => {});
  }
  // «quieta»: se vuelve a colocar lo mismo (otro tamaño), así que el punto de lectura no cambia
  function aPagina(p, sentido = 0, quieta = false) {
    const m = listos.get(c);
    if (!vivo || !m || modo !== 'libro') return;
    pag = entre(0, p, m.paginas - 1);
    if (!m.vista) mover(m, pag);
    if (sentido && !quieto()) m.padre.animate([{ opacity: .2, transform: `translateX(${sentido * 26}px)` }, { opacity: 1, transform: 'none' }], { duration: 190, easing: 'ease-out' });
    if (!quieta) punto = { c, o: m.vista || !pag ? 0 : primera(m, (r) => paginaDe(m, r) >= pag) };
    alDia();
  }
  const enPagina = (d) => (m) => {
    if (m.vista) return 0;
    if (d.fin) return m.paginas - 1;
    if (d.f != null) return Math.min(m.paginas - 1, Math.floor(d.f * m.paginas));
    if (d.ancla) { const e = elementoDe(m, d.ancla); return e ? paginaDe(m, e.getClientRects()[0] || recuadroTras(m, e)) : 0; }
    return d.o ? paginaDe(m, recuadro(m, d.o)) : 0;
  };
  // Un ancla vacía no ocupa sitio: vale lo primero que haya detrás
  const recuadroTras = (m, e) => { const x = m.llenos.find(({ n }) => e.compareDocumentPosition(n) & 4); return x && rango(m, x, 0, x.n.data.length).getClientRects()[0]; };

  // --- De corrido: los capítulos uno debajo de otro; se cargan los que están cerca de lo que se ve ---
  let vigia = null, fijado = NaN;        // «fijado»: dónde se ha dejado la columna al volver a colocar lo mismo
  // Lo que medirá un capítulo que aún no se ha cargado, a ojo
  const calculo = (i, w) => Math.round(Math.max(300, libro.capitulos[i].peso * .8 / (w / (9 * z)) * 28 * z));
  function columna() {
    const { w } = medidas();
    vigia?.disconnect(); soltarTodo(); hoja.className = 'lec-hoja seguida texto'; hoja.style.width = hoja.style.height = '';
    for (let i = 0; i < N(); i++) { const d = nuevo('lec-pliego a-la-vista'); d.dataset.c = i; d.style.width = w + 'px'; d.style.height = calculo(i, w) + 'px'; hoja.append(d); }
    vigia = new IntersectionObserver((es) => {
      for (const { target: d, isIntersecting } of es) { const i = +d.dataset.c; if (isIntersecting) cargar(i); else if (i !== punto.c) soltar(i); }
    }, { root: mesa, rootMargin: '1500px 0px' });
    for (const d of hoja.children) vigia.observe(d);
  }
  async function cargar(i) {
    const d = hoja.children[i], m = await traer(i, d).catch(() => null);
    if (!m || !vivo || modo !== 'seguida' || !d.isConnected) return null;
    const h = hueco(m, medidas());
    vestir(m, h.w, h.h);
    const alto = m.vista ? h.h : m.alto, antes = d.offsetHeight, arriba = d.getBoundingClientRect().top < mesa.getBoundingClientRect().top;
    d.style.width = h.w + 'px';
    if (alto !== antes) { d.style.height = alto + 'px'; if (arriba && !recolocando) { mesa.scrollTop += alto - antes; fijado += alto - antes; } } // lo que se lee no se mueve
    return m;
  }
  async function bajarA(d, suave, quieta = false) {
    const suTurno = ++turno;
    recolocando++;
    try {
      hoja.children[d.c].scrollIntoView({ block: 'start', behavior: 'instant' });
      const m = await cargar(d.c);
      if (!m || suTurno !== turno) return;
      const r = m.vista ? null : d.ancla ? elementoDe(m, d.ancla)?.getClientRects()[0] || (elementoDe(m, d.ancla) && recuadroTras(m, elementoDe(m, d.ancla))) : d.o ? recuadro(m, d.o) : null;
      const y = d.fin ? m.padre.offsetHeight : d.f != null ? d.f * m.padre.offsetHeight : r ? r.top - (d.o && !d.ancla && suave ? mesa.clientHeight / 3 : 2) : 0;
      mesa.scrollTop += m.padre.getBoundingClientRect().top + y - mesa.getBoundingClientRect().top;
    } finally { recolocando--; }
    if (suTurno !== turno) return;
    fijado = NaN; desplazado();
    if (quieta) { punto = { c: d.c, o: d.o || 0 }; fijado = mesa.scrollTop; }
  }
  function desplazado() {
    if (modo !== 'seguida' || !libro || recolocando || !hoja.children.length) return;
    const t = mesa.getBoundingClientRect(), linea = t.top + 8;
    let a = 0, b = hoja.children.length - 1;
    while (a < b) { const k = (a + b) >> 1; if (hoja.children[k].getBoundingClientRect().bottom <= linea) a = k + 1; else b = k; }
    c = a;
    const m = listos.get(a);
    // Si no se ha movido quien lee, el punto es el mismo: si no, cada cambio de letra lo correría un renglón
    if (m && !(Math.abs(mesa.scrollTop - fijado) < 3)) {
      fijado = NaN;
      const arriba = m.f.getBoundingClientRect().top;
      punto = { c: a, o: m.vista || arriba >= t.top ? 0 : primera(m, (r) => r.bottom + arriba > linea) };
    }
    alDia();
  }

  // --- Moverse ---
  function ir(destino, suave) {
    const d = destinoDe(destino);
    if (modo === 'seguida') return bajarA(d, suave);
    const sentido = d.c === c ? 0 : d.c > c ? 1 : -1;
    return verCapitulo(d.c, enPagina(d), sentido);
  }
  function pasar(d) {
    if (modo === 'seguida') { mesa.scrollBy({ top: d * mesa.clientHeight * .9, behavior: quieto() ? 'instant' : 'smooth' }); return; }
    const m = listos.get(c), p = pag + d;
    if (!m) return;
    if (p >= 0 && p < m.paginas) aPagina(p, d);
    else if (c + d >= 0 && c + d < N()) verCapitulo(c + d, d > 0 ? () => 0 : enPagina({ fin: true }), d);
  }
  // Otra pantalla, otra letra o otros colores: todo se vuelve a repartir y se sigue por el mismo punto
  function rehacer() {
    if (!libro) return;
    const d = { ...punto };
    if (modo === 'seguida') { const { w } = medidas(); recolocando++; for (const x of hoja.children) if (!marcos.has(+x.dataset.c)) { x.style.width = w + 'px'; x.style.height = calculo(+x.dataset.c, w) + 'px'; } Promise.all([...marcos.keys()].map(cargar)).finally(() => { recolocando--; bajarA(d, false, true); }); return; }
    verCapitulo(d.c, enPagina(d), 0, true);
  }
  function ponerModo(cual) {
    modo = cual;
    if (!libro) return;
    const d = { ...punto };
    vigia?.disconnect(); vigia = null; turno++; soltarTodo(); mesa.scrollTo(0, 0);
    if (modo === 'seguida') { columna(); bajarA(d, false, true); } else ir(d);
  }
  const limites = () => (libro?.fijo ? [1, 4] : [.7, 2.5]);
  function zoom(cuanto) { const [a, b] = limites(), otro = entre(a, Math.round(cuanto * 20) / 20, b); if (otro === z) return; z = otro; rehacer(); alDia(); }

  // --- Enlaces: qué hay donde se ha pulsado ---
  function saltoDe(nodo) {
    const a = nodo?.closest?.('a[href]');
    if (!a) return null;
    if (a.dataset.lecIr) return () => ir(JSON.parse(a.dataset.lecIr));
    return null;
  }
  function enlace(x, y) {
    const f = [...hoja.querySelectorAll('.a-la-vista > iframe')].find((e) => { const r = e.getBoundingClientRect(); return x >= r.left && x < r.right && y >= r.top && y < r.bottom; });
    if (!f?.contentDocument) return null;
    const r = f.getBoundingClientRect(), k = r.width / f.offsetWidth || 1, a = f.contentDocument.elementFromPoint((x - r.left) / k, (y - r.top) / k)?.closest('a[href]');
    if (!a) return null;
    return saltoDe(a) || (/^(https?|mailto):/i.test(a.getAttribute('href')) ? () => window.open(a.href, '_blank', 'noopener') : null);
  }

  // --- Buscar: en el texto de todos los capítulos, tal como se enseñan ---
  let textos = null, turnoBusca = 0;
  async function buscar(comoBusca) {
    const suTurno = ++turnoBusca;
    if (comoBusca) textos ??= Promise.all(libro.capitulos.map((_, i) => libro.capitulo(i).then(({ doc }) => corridoHtml(doc.body).s, () => '')));
    const t = comoBusca ? await textos : [];
    if (suTurno !== turnoBusca || !vivo) return null;
    busca = comoBusca;
    aciertos = t.flatMap((s, i) => comoBusca(s).map(([a]) => ({ c: i, o: a })));
    for (const m of listos.values()) marcar(m);
    return aciertos.length;
  }
  function marcar(m) {
    m.capa.querySelectorAll('.lec-marca').forEach((x) => x.remove());
    if (!busca || m.vista) return;
    const giro = (m.pag || 0) * (modo === 'libro' ? m.w : 0);
    for (const [a, b] of busca(m.s)) {
      for (let k = nodoDe(m, a); k < m.nodos.length && m.nodos[k].desde < b; k++) {
        const x = m.nodos[k], i = Math.max(0, a - x.desde), j = Math.min(x.n.data.length, b - x.desde);
        if (i >= j) continue;
        for (const r of rango(m, x, i, j).getClientRects()) {
          const e = nuevo('lec-marca');
          e.style.cssText = `left:${r.left + giro - 1}px;top:${r.top - 1}px;width:${r.width + 2}px;height:${r.height + 2}px`;
          m.capa.append(e);
        }
      }
    }
  }
  // Lo primero que se encuentra desde el sitio en que se ha abierto
  async function acercar() {
    const x = aciertos.find((y) => y.c > punto.c || (y.c === punto.c && y.o >= punto.o));
    if (!x) return;
    await ir(x);
    if (hojas) { pedida = { n: paginaEn(x.c, x.o), c: punto.c, o: punto.o }; alDia(); }
  }
  function acierto(d) {
    const m = listos.get(c);
    if (!aciertos.length || !m) return;
    // -1 antes de lo que se ve, 0 a la vista, 1 después
    const t = mesa.getBoundingClientRect();
    const sitio = (x) => {
      if (x.c !== c) return x.c < c ? -1 : 1;
      const r = recuadro(m, x.o);
      if (!r) return 0;
      if (modo === 'libro') return Math.sign(paginaDe(m, r) - pag);
      const y = r.top + m.f.getBoundingClientRect().top;
      return y < t.top ? -1 : y > t.bottom - 20 ? 1 : 0;
    };
    ir(d > 0 ? aciertos.find((x) => sitio(x) > 0) || aciertos[0] : aciertos.findLast((x) => sitio(x) < 0) || aciertos.at(-1), true);
  }

  // --- Por dónde se va ---
  function lugar() {
    const k = libro.capitulos[c], paginas = listos.get(c)?.paginas || 1;
    let f, principio, final;
    if (modo === 'seguida') {
      const d = hoja.children[c], t = mesa.getBoundingClientRect(), r = d?.getBoundingClientRect();
      // Lo que aún no se ha cargado ocupa un alto calculado, que puede quedarse corto: llegar abajo del todo no basta para dar el
      // libro por acabado (salía «Seguir por el 100 %» en el capítulo 4 de 18). Tiene que verse además el último capítulo
      principio = !c && mesa.scrollTop < 8; final = c === N() - 1 && mesa.scrollTop + mesa.clientHeight >= mesa.scrollHeight - 8;
      f = r?.height ? entre(0, (t.top + 8 - r.top) / r.height, 1) : 0;
    } else { principio = !c && !pag; final = c === N() - 1 && pag >= paginas - 1; f = (pag + 1) / paginas; }
    const porcentaje = final ? 100 : principio ? 0 : Math.min(99, Math.round((k.antes + k.parte * f) * 100));
    return { numero: hojas ? (final ? hojas.length : principio ? 1 : pagina()) : porcentaje, total: hojas ? hojas.length : 100, principio, final, zoom: Math.round(z * 100), porcentaje, capitulo: c + 1, capitulos: N() };
  }

  return {
    tipo: formato.tipo, miniaturas: false,
    get dobleToque() { return !!libro?.fijo; },
    abrir, cerrar, ponerModo, zoom, buscar, acierto, acercar, desplazado, enlace,
    empezar(e, destino) {
      const [a, b] = limites();
      modo = e.m || modo; z = entre(a, +e.z || 1, b);
      const que = destino ?? e.p ?? 1, d = destinoDe(que);
      punto = { c: d.c, o: d.o || 0 };
      if (modo === 'seguida') columna();
      return irAPagina(que);
    },
    ir: (d) => irAPagina(d, true),
    tema: rehacer, redimensionar: rehacer,
    siguiente: () => pasar(1), anterior: () => pasar(-1),
    paso: (d) => zoom(z + d * .1), normal: () => zoom(1),
    ampliarEn: () => zoom(z > 1 ? 1 : 2.5),
    fin: () => ir({ c: N() - 1, fin: true }),
    arrastra: () => modo === 'seguida' || (libro.fijo && z > 1),
    zoomActual: () => z,
    get minimo() { return limites()[0]; }, get maximo() { return limites()[1]; },
    titulo: () => libro.titulo, lengua: () => libro.lengua,
    indice: () => libro.indice,
    lugar,
    // La entrada del índice por la que se va. Dentro de un capítulo con varias, la última que queda antes de lo que se ve
    enIndice() {
      let aqui = -1;
      libro.indice.forEach((x, i) => { if (x.c < c || (x.c === c && (!x.ancla || yaPasada(x)))) aqui = i; });
      return aqui;
    },
    destinoDe: (x) => ({ c: x.c, ancla: x.ancla, ...(x.ancla && x.o !== undefined && { o: x.o }) }),
    get porPaginas() { return !!hojas; },
    rotuloDe: (x) => (hojas ? String(paginaEn(x.c, x.o || 0)) : Math.round((libro.capitulos[x.c].antes + libro.capitulos[x.c].parte * (x.f || 0)) * 100) + ' %'),
    // En qué letra (o) y en qué parte (f) de su capítulo empieza cada entrada que apunta dentro de él. Hay que leer esos capítulos
    async situarIndice() {
      const dentro = libro.indice.filter((x) => x.ancla && x.o === undefined);
      for (const k of new Set(dentro.map((x) => x.c))) {
        const d = await libro.capitulo(k).then((x) => x.doc, () => null), { s, nodos } = d ? corridoHtml(d.body) : { s: '', nodos: [] };
        for (const x of dentro) if (x.c === k) {
          const e = d && elementoDe({ d }, x.ancla), n = e && nodos.find(({ n }) => e.contains(n) || e.compareDocumentPosition(n) & 4);
          x.o = n ? n.desde : e ? s.length : 0; x.f = s ? x.o / s.length : 0;
        }
      }
      return dentro.length > 0;
    },
    estado: () => ({ p: `${punto.c + 1}.${punto.o}`, m: modo, z }),
    informe: async () => ({ autoria: libro.autor, lengua: libro.lengua, bytes: bytes.byteLength, ...(hojas ? { paginas: hojas.length } : { capitulos: libro.indice.length || N() }) }),
    datos: async () => new Blob([bytes], { type: formato.mime }),
    // Para imprimir (imprimir.js): los capítulos seguidos, cada uno en su página, con los estilos del libro detrás de los nuestros
    async paraImprimir({ avance, sigue }) {
      const suyo = libro, estilos = new Set(), partes = [];
      for (let i = 0; i < N(); i++) {
        if (!sigue() || suyo !== libro) throw new Error('cancelado');
        avance(Math.round(i / N() * 100));
        const { doc } = await libro.capitulo(i), b = doc.body, css = doc.head.querySelector('style')?.textContent;
        if (css) estilos.add(css);
        const mas = ['dir', 'lang'].filter((a) => b.hasAttribute(a)).map((a) => ` ${a}="${esc(b.getAttribute(a))}"`).join('');
        partes.push(`<section class="lec-capitulo ${esc(b.className || '')}"${mas}>${b.innerHTML}</section>`);
      }
      return { cuerpo: partes.join(''), estilo: IMPRESO + [...estilos].join('\n'), soltar: () => {} };
    },
    ladoIzquierdo: (x) => { const r = mesa.getBoundingClientRect(); return x < r.left + r.width * (dos ? .5 : 1 / 3); },
  };
  function yaPasada(x) {
    const m = listos.get(c), e = m && elementoDe(m, x.ancla), r = e && (e.getClientRects()[0] || recuadroTras(m, e));
    if (!r) return false;
    return modo === 'libro' ? paginaDe(m, r) <= pag : r.top + m.f.getBoundingClientRect().top < mesa.getBoundingClientRect().top + mesa.clientHeight * .4;
  }
}
