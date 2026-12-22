// SPDX-License-Identifier: MIT
// El motor de los PDF: dibuja las páginas con pdf.js, como un libro (una o dos, pasando la hoja) o una debajo de otra.
// Lo que todo motor ofrece a lector.js está en docs/arquitectura.md.
import { corridoPdf } from './texto.js';

const PDFJS = new URL('pdfjs/', import.meta.url);
let pdfjs = null;
async function cargarPdfjs() {
  if (!pdfjs) {
    const m = await import(new URL('pdf.min.mjs', PDFJS));
    // El hilo de trabajo no puede venir de otra web: si el lector está en otra dirección, se envuelve
    const suyo = new URL('pdf.worker.min.mjs', PDFJS).href;
    m.GlobalWorkerOptions.workerSrc = PDFJS.origin === location.origin ? suyo : URL.createObjectURL(new Blob([`import ${JSON.stringify(suyo)};`], { type: 'text/javascript' }));
    pdfjs = m;
  }
  return pdfjs;
}

const MAX_ZOOM = 4;
const TOPE_UNO = 12e6;                                                  // píxeles de un dibujo: lo que admiten los móviles
const TOPE = matchMedia('(pointer: coarse)').matches ? 4e7 : 9e7;       // y los de todos los que se guardan
const nuevo = (clase) => { const d = document.createElement('div'); d.className = clase; return d; };

export default function motorPdf(casa) {
  const { mesa, marco, hoja, caja, T, quieto, alDia } = casa;
  let doc = null, tarea = null, n = 0, p = 1, dos = false, z = 1, base = null, modo = 'libro';
  let textos = [], indice = [], lengua = '', pidiendoTextos = null;
  let busca = null, aciertos = [], turnoBusca = 0;
  let ocupado = false, pendiente = null, vivo = true;

  let direccion = '';
  // Lo que ocupa, sin bajarlo. Si el servidor lo manda comprimido, esa cifra no es la del archivo
  const pesoDe = (u) => fetch(u, { method: 'HEAD' }).then((r) => (r.ok && !r.headers.get('content-encoding') ? +r.headers.get('content-length') || 0 : 0)).catch(() => 0);
  async function abrir({ archivo, completo, ...d }) {
    lengua = d.lengua || '';
    const pj = await cargarPdfjs();
    if (!vivo) return;
    direccion = typeof archivo === 'string' ? archivo : '';
    const origen = typeof archivo === 'string' ? { url: archivo } : { data: new Uint8Array(archivo.slice(0)) };
    tarea = pj.getDocument({ ...origen, disableRange: completo, disableAutoFetch: !completo, disableStream: !completo, isEvalSupported: false, verbosity: 0 });
    doc = await tarea.promise;
    const una = (await doc.getPage(1)).getViewport({ scale: 1 });
    n = doc.numPages; base = { w: una.width, h: una.height };
    textos = d.textos || [];
    indice = d.indice || await suIndice().catch(() => []);
  }
  // El índice que trae el PDF, si la web no da uno mejor
  async function suIndice() {
    const r = [];
    const recorre = async (items, nivel) => {
      for (const x of items || []) {
        const pag = await paginaDe(x.dest).catch(() => null);
        if (pag && x.title?.trim()) r.push({ t: x.title.trim(), p: pag, n: Math.min(nivel, 3) });
        await recorre(x.items, nivel + 1);
      }
    };
    await recorre(await doc.getOutline(), 1);
    return r;
  }
  async function paginaDe(destino) {
    const d = typeof destino === 'string' ? await doc.getDestination(destino) : destino;
    if (!d) return null;
    return typeof d[0] === 'number' ? d[0] + 1 : await doc.getPageIndex(d[0]) + 1;
  }
  function cerrar() {
    vivo = false; vigia?.disconnect(); aLaVista.clear(); LIENZOS.clear();
    tarea?.destroy().catch(() => {}); tarea = doc = null;
  }

  // --- Medidas: un pliego (dos páginas, si caben) o todas en columna ---
  const pliego = (x) => {
    if (!dos) return [x];
    if (x <= 1) return [null, 1];
    const i = x % 2 ? x - 1 : x;
    return [i, i < n ? i + 1 : null];
  };
  const visibles = () => pliego(p).filter(Boolean);
  function medidas() {
    const W = mesa.clientWidth, H = mesa.clientHeight, r = base.h / base.w;
    if (modo === 'seguida') {
      dos = false;
      const w = Math.min(W - (W < 820 ? 16 : 120), 880);
      return { w: Math.floor(w * z), h: Math.floor(w * r * z) };
    }
    dos = W > 900 && W > H * 1.15 && n > 2;
    const columnas = dos ? 2 : 1, ancho = W - (W < 820 ? 16 : 150), ampliada = caja.classList.contains('max');
    let h = H - (ampliada ? 16 : W < 820 ? 70 : 90), w = h / r;
    if (w * columnas > ancho) { w = ancho / columnas; h = w * r; }
    return { w: Math.floor(w * z), h: Math.floor(h * z) };
  }

  // --- Los dibujos: se guardan mientras no ocupen demasiado ---
  const LIENZOS = new Map();
  function lienzo(num, w) {
    const clave = num + ':' + w, hay = LIENZOS.get(clave);
    if (hay) { LIENZOS.delete(clave); LIENZOS.set(clave, hay); return hay.lienzo; }
    const escala = Math.min(Math.min(2, devicePixelRatio || 1), Math.sqrt(TOPE_UNO / (w * w * base.h / base.w))), suyo = doc;
    const uno = {
      px: w * w * escala * escala * base.h / base.w,
      lienzo: (async () => {
        const pag = await suyo.getPage(num), vp = pag.getViewport({ scale: w / pag.getViewport({ scale: 1 }).width * escala });
        const c = document.createElement('canvas');
        c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        await pag.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp }).promise;
        c.imagenes = await imagenesDe(pag, vp, c).catch(() => []);
        return c;
      })(),
    };
    uno.lienzo.catch(() => LIENZOS.delete(clave));
    LIENZOS.set(clave, uno);
    let total = 0;
    for (const x of LIENZOS.values()) total += x.px;
    for (const [k, x] of LIENZOS) { if (total <= TOPE || LIENZOS.size <= 4) break; LIENZOS.delete(k); total -= x.px; }
    return uno.lienzo;
  }
  // Una copia para la pantalla y, si la página lleva imágenes, otra encima solo con ellas, que en la página oscura conserva su color
  function copia(c) {
    const r = document.createDocumentFragment(), d = document.createElement('canvas');
    d.width = c.width; d.height = c.height; d.getContext('2d').drawImage(c, 0, 0); r.append(d);
    if (c.imagenes?.length) {
      const k = document.createElement('canvas'), x = k.getContext('2d');
      k.className = 'lec-imagenes'; k.width = c.width; k.height = c.height;
      for (const m of c.imagenes) {
        // Un píxel de margen, para que no asome el borde invertido
        const a = Math.floor(m.x) + 1, b = Math.floor(m.y) + 1, w = Math.ceil(m.w) - 2, h = Math.ceil(m.h) - 2;
        if (w > 0 && h > 0) x.drawImage(c, a, b, w, h, a, b, w, h);
      }
      r.append(k);
    }
    return r;
  }
  // Dónde pinta la página sus imágenes: cada una ocupa el cuadrado unidad, así que su sitio sale de la matriz acumulada en ese
  // punto de la lista de operaciones. La que cubre casi toda la página puede ser el papel de un escaneo, que se oscurece
  const por = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  async function imagenesDe(pag, vp, c) {
    const { OPS } = pdfjs, { fnArray, argsArray } = await pag.getOperatorList(), pila = [], r = [];
    const pinta = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);
    let m = vp.transform;
    fnArray.forEach((op, i) => {
      if (op === OPS.save) pila.push(m);
      else if (op === OPS.restore) m = pila.pop() ?? vp.transform;
      else if (op === OPS.transform) m = por(m, argsArray[i]);
      else if (pinta.has(op)) {
        const xs = [m[4], m[0] + m[4], m[2] + m[4], m[0] + m[2] + m[4]], ys = [m[5], m[1] + m[5], m[3] + m[5], m[1] + m[3] + m[5]];
        const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
        if (w >= 4 && h >= 4) r.push({ x, y, w, h });
      }
    });
    const area = (x) => x.w * x.h, toda = c.width * c.height, sueltas = r.filter((x) => area(x) < toda * .7);
    const cubre = sueltas.length < r.length || sueltas.reduce((s, x) => s + area(x), 0) >= toda * .85;
    return !cubre || !(await esPapel(pag, c)) ? r : sueltas.length < r.length ? sueltas : [];
  }
  // Un escaneo es casi todo claro y sin color, o lleva muchas letras encima (medido con 166 páginas de la Sala de lectura)
  async function esPapel(pag, c) {
    const k = document.createElement('canvas');
    k.width = 48; k.height = Math.max(1, Math.round(48 * c.height / c.width));
    const x = k.getContext('2d', { willReadFrequently: true });
    x.drawImage(c, 0, 0, k.width, k.height);
    const d = x.getImageData(0, 0, k.width, k.height).data;
    let claro = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
      if (.2126 * r + .7152 * g + .0722 * b > 170 && Math.max(r, g, b) - Math.min(r, g, b) < 40) claro++;
    }
    const parte = claro / (k.width * k.height);
    if (parte >= .85) return true;
    return parte >= .6 && (await pag.getTextContent()).items.reduce((s, i) => s + (i.str || '').replace(/\s/g, '').length, 0) >= 300;
  }

  // --- Encima del dibujo: lo buscado, los enlaces y, para quien usa un lector de pantalla, el texto ---
  async function vestir(cara, num, w) {
    const suyo = doc, pag = await suyo.getPage(num);
    const sigue = () => suyo === doc && +cara.dataset.n === num;
    if (!sigue()) return;
    const vp = pag.getViewport({ scale: w / pag.getViewport({ scale: 1 }).width });
    const texto = textos[num - 1] || corridoPdf((await pag.getTextContent()).items).s, notas = await pag.getAnnotations();
    if (!sigue()) return;
    cara.querySelectorAll('.lec-enlace, .lec-texto').forEach((x) => x.remove());
    if (texto.trim()) {
      const t = document.createElement('p');
      t.className = 'lec-oculto lec-texto'; t.lang = lengua; t.textContent = texto;
      cara.append(t);
    }
    marcar(cara, num, vp).catch(() => {});
    for (const a of notas) {
      if (a.subtype !== 'Link' || !(a.url || a.dest)) continue;
      const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect), e = document.createElement(a.url ? 'a' : 'button');
      e.className = 'lec-enlace'; e.draggable = false;
      e.style.cssText = `left:${Math.min(x1, x2) / vp.width * 100}%;top:${Math.min(y1, y2) / vp.height * 100}%;width:${Math.abs(x2 - x1) / vp.width * 100}%;height:${Math.abs(y2 - y1) / vp.height * 100}%`;
      if (a.url) { e.href = a.url; e.target = '_blank'; e.rel = 'noopener'; e.title = a.url; e.setAttribute('aria-label', a.url); }
      else { e.type = 'button'; e.setAttribute('aria-label', T('salto')); e.onclick = async () => { const d = await paginaDe(a.dest).catch(() => null); if (d) ir(d); }; }
      cara.append(e);
    }
  }
  const regla = document.createElement('canvas').getContext('2d');
  regla.font = '100px sans-serif';
  async function marcar(cara, num, vp) {
    const suyo = doc, loBuscado = busca;
    cara.querySelectorAll('.lec-marca').forEach((x) => x.remove());
    if (!loBuscado || !aciertos.includes(num)) return;
    const pag = await suyo.getPage(num), { items } = await pag.getTextContent();
    if (suyo !== doc || loBuscado !== busca || +cara.dataset.n !== num) return;
    vp ??= pag.getViewport({ scale: parseFloat(cara.style.width) / pag.getViewport({ scale: 1 }).width });
    cara.querySelectorAll('.lec-marca').forEach((x) => x.remove());
    const { s, trozos } = corridoPdf(items);
    for (const [a, b] of loBuscado(s)) for (const { i, desde } of trozos) {
      const x1 = Math.max(a, desde) - desde, x2 = Math.min(b, desde + i.str.length) - desde;
      if (x1 >= x2 || !i.str.slice(x1, x2).trim()) continue;
      const m = pdfjs.Util.transform(vp.transform, i.transform), alto = Math.hypot(m[2], m[3]), ancho = i.width * vp.scale;
      const todo = regla.measureText(i.str).width || 1;
      const antes = regla.measureText(i.str.slice(0, x1)).width / todo * ancho, largo = regla.measureText(i.str.slice(x1, x2)).width / todo * ancho;
      const e = nuevo('lec-marca');
      e.style.cssText = `left:${m[4] + antes - 1}px;top:${m[5] - alto * .95}px;width:${largo + 2}px;height:${alto * 1.2}px`;
      cara.append(e);
    }
  }
  const mide = (cara, m) => { cara.style.width = m.w + 'px'; cara.style.height = m.h + 'px'; };
  async function pintarCara(cara, num, m) {
    cara.replaceChildren(); cara.classList.toggle('vacia', !num); mide(cara, m);
    if (!num) { delete cara.dataset.n; return; }
    cara.dataset.n = num;
    const c = await lienzo(num, m.w).catch(() => null);
    if (!c || +cara.dataset.n !== num || parseFloat(cara.style.width) !== m.w) return;
    cara.replaceChildren(copia(c)); vestir(cara, num, m.w).catch(() => {});
  }

  // --- De corrido: todas las páginas en columna, pero solo se pintan las que están a la vista o cerca ---
  let vigia = null;
  const aLaVista = new Set();
  const numero = (num) => { const s = document.createElement('span'); s.className = 'lec-numero'; s.textContent = num; return s; };
  function seguida(m) {
    if (hoja.classList.contains('seguida') && hoja.children.length === n) for (const c of hoja.children) mide(c, m);
    else {
      vigia?.disconnect(); aLaVista.clear(); hoja.className = 'lec-hoja seguida'; hoja.replaceChildren();
      for (let i = 1; i <= n; i++) { const c = nuevo('lec-cara'); c.dataset.n = i; mide(c, m); c.append(numero(i)); hoja.append(c); }
      vigia = new IntersectionObserver((es) => {
        for (const { target: c, isIntersecting } of es) {
          if (isIntersecting) { aLaVista.add(c); pintarSeguida(c); }
          else { aLaVista.delete(c); c.replaceChildren(numero(c.dataset.n)); delete c.dataset.pintada; }
        }
      }, { root: mesa, rootMargin: '900px 0px' });
      for (const c of hoja.children) vigia.observe(c);
    }
    for (const c of aLaVista) pintarSeguida(c);
  }
  async function pintarSeguida(cara) {
    const m = medidas(), num = +cara.dataset.n;
    if (+cara.dataset.pintada === m.w) return;
    cara.dataset.pintada = m.w;
    const c = await lienzo(num, m.w).catch(() => null);
    if (!c || +cara.dataset.pintada !== m.w || !cara.isConnected) return;
    cara.replaceChildren(copia(c)); vestir(cara, num, m.w).catch(() => {});
  }
  function bajarA(x, suave) {
    const c = hoja.children[x - 1];
    if (c) mesa.scrollTo({ top: c.getBoundingClientRect().top - mesa.getBoundingClientRect().top + mesa.scrollTop - 12, behavior: suave && !quieto() ? 'smooth' : 'instant' });
  }
  // Al desplazarse, en qué página se está
  function desplazado() {
    const c = hoja.children;
    if (modo !== 'seguida' || !doc || !c.length) return;
    const linea = mesa.getBoundingClientRect().top + mesa.clientHeight * .4;
    let a = 0, b = c.length - 1;
    while (a < b) { const k = (a + b) >> 1; if (c[k].getBoundingClientRect().bottom < linea) a = k + 1; else b = k; }
    if (p !== a + 1) { p = a + 1; alDia(); }
  }

  function ponerModo(cual) {
    modo = cual; vigia?.disconnect(); vigia = null; aLaVista.clear();
    if (!base) return;
    z = 1; hoja.className = 'lec-hoja'; hoja.replaceChildren(); mesa.scrollTo(0, 0); mostrar(p, 0);
  }

  // --- Ir a una página. sentido: 1 adelante, -1 atrás, 0 sin pasar la hoja; quieta: no se desplaza (al cambiar el tamaño) ---
  async function mostrar(x, sentido, quieta) {
    if (!doc) return;
    x = Math.max(1, Math.min(n, x));
    mesa.classList.toggle('ampliada', z > 1);
    if (modo === 'seguida') {
      const antes = p;
      seguida(medidas()); p = x; alDia();
      if (!quieta) bajarA(x, sentido && Math.abs(x - antes) <= 2);
      return;
    }
    if (ocupado) { pendiente = x; return; }
    const antes = pliego(p), m = medidas(), ahora = pliego(x);
    const gira = sentido && !quieto() && hoja.children.length === ahora.length && antes.join() !== ahora.join();
    hoja.className = 'lec-hoja' + (dos ? ' dos' : ''); p = x; alDia();
    if (!gira) {
      // Si son las mismas páginas (otro tamaño), el dibujo de antes se estira hasta que llega el nuevo
      if (hoja.children.length !== ahora.length) hoja.replaceChildren(...ahora.map((_, i) => nuevo('lec-cara' + (dos ? (i ? ' der' : ' izq') : ''))));
      ahora.forEach((num, i) => {
        const c = hoja.children[i];
        if (!num || +c.dataset.n !== num || !c.querySelector('canvas')) { pintarCara(c, num, m); return; }
        mide(c, m); c.querySelectorAll('.lec-marca').forEach((y) => y.remove());
        lienzo(num, m.w).then((d) => {
          if (+c.dataset.n === num && parseFloat(c.style.width) === m.w) { c.replaceChildren(copia(d)); vestir(c, num, m.w).catch(() => {}); }
        }, () => {});
      });
      cercanas(m); return;
    }
    await pasarHoja(antes, ahora, sentido, m);
  }
  async function pasarHoja(antes, ahora, sentido, m) {
    ocupado = true;
    const caras = [...hoja.children], dibujo = (num) => (num ? lienzo(num, m.w).catch(() => null) : null);
    const nuevos = await Promise.all(ahora.map(dibujo));
    if (!vivo) return;
    const hojilla = nuevo('lec-hojilla'), delante = nuevo('delante'), dorso = nuevo('dorso');
    hojilla.append(delante, dorso); mide(hojilla, m);
    const pon = (d, c) => { if (c) d.append(copia(c)); else d.style.background = 'none'; };
    let desde = 'rotateY(0deg)', hasta, queda = null;
    if (dos) {
      const k = sentido > 0 ? 1 : 0;
      pon(delante, await dibujo(antes[k])); pon(dorso, nuevos[1 - k]);
      hojilla.style.left = k * m.w + 'px'; hojilla.style.transformOrigin = k ? 'left center' : 'right center';
      hasta = `rotateY(${k ? -180 : 180}deg)`;
      hoja.append(hojilla); pintarCara(caras[k], ahora[k], m);
      queda = () => pintarCara(caras[1 - k], ahora[1 - k], m);
    } else {
      hojilla.style.transformOrigin = 'left center';
      if (sentido > 0) { pon(delante, await dibujo(antes[0])); hasta = 'rotateY(-100deg)'; hoja.append(hojilla); pintarCara(caras[0], ahora[0], m); }
      else { pon(delante, nuevos[0]); desde = 'rotateY(-100deg)'; hasta = 'rotateY(0deg)'; hoja.append(hojilla); queda = () => pintarCara(caras[0], ahora[0], m); }
    }
    const giro = hojilla.animate([{ transform: desde }, { transform: hasta }], { duration: dos ? 560 : 380, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' });
    giro.onfinish = giro.oncancel = async () => {
      await queda?.(); hojilla.remove();
      if (!vivo) return;
      ocupado = false; cercanas(m);
      if (pendiente) { const x = pendiente; pendiente = null; mostrar(x, 0); }
    };
  }
  const cercanas = (m) => { for (const x of pliego(Math.min(n, p + (dos ? 2 : 1)))) if (x) lienzo(x, m.w).catch(() => {}); };
  const numeroDe = (d) => {
    if (typeof d === 'string' && d.endsWith('%')) return Math.max(1, Math.round(parseFloat(d) / 100 * n));
    return Math.round(+d) || 1;
  };
  const ir = (destino) => { const x = numeroDe(destino); mostrar(x, visibles().includes(x) ? 0 : x > p ? 1 : -1); };
  const siguiente = () => { const u = visibles().at(-1); if (u < n) mostrar(modo === 'seguida' ? p + 1 : u + 1, 1); };
  const anterior = () => { const u = visibles()[0]; if (u > 1) mostrar(u - 1, -1); };

  // --- El tamaño, anclado al punto que hay bajo el dedo o el ratón ---
  function zoom(cuanto, px, py) {
    const otro = Math.max(1, Math.min(MAX_ZOOM, Math.round(cuanto * 20) / 20)), r = mesa.getBoundingClientRect();
    if (otro === z || !doc || ocupado) return;
    px ??= r.left + mesa.clientWidth / 2; py ??= r.top + mesa.clientHeight / 2;
    const a = marco.getBoundingClientRect(), fx = (px - a.left) / a.width, fy = (py - a.top) / a.height;
    z = otro; mostrar(p, 0, true);
    const b = marco.getBoundingClientRect();
    mesa.scrollLeft += b.left + fx * b.width - px; mesa.scrollTop += b.top + fy * b.height - py;
  }

  // --- Buscar. Si la web no ha dado los textos, se sacan del PDF la primera vez ---
  async function buscar(comoBusca) {
    const suTurno = ++turnoBusca;
    if (comoBusca && !textos.length) {
      await (pidiendoTextos ??= (async () => {
        const r = [];
        for (let i = 1; i <= n && vivo; i++) r.push(corridoPdf((await (await doc.getPage(i)).getTextContent()).items).s);
        if (vivo) textos = r;
      })());
      if (suTurno !== turnoBusca || !vivo) return null;
    }
    busca = comoBusca;
    aciertos = busca ? textos.flatMap((t, i) => (busca(t).length ? [i + 1] : [])) : [];
    for (const c of hoja.querySelectorAll('.lec-cara[data-n]')) if (c.querySelector('canvas')) marcar(c, +c.dataset.n).catch(() => {});
    return aciertos.length;
  }
  function acierto(d) {
    const v = visibles();
    if (!aciertos.length) return;
    const x = d > 0 ? aciertos.find((y) => y > v.at(-1)) ?? aciertos[0] : aciertos.findLast((y) => y < v[0]) ?? aciertos.at(-1);
    if (!v.includes(x)) ir(x);
  }

  const parte = (a, total, ver) => (total > ver ? Math.round(a / total * 1e4) / 1e4 : 0);
  return {
    tipo: 'pdf', miniaturas: true, dobleToque: true,
    informe: async () => ({ paginas: n, bytes: direccion ? await pesoDe(direccion) : 0 }),
    abrir, cerrar, ponerModo, siguiente, anterior, ir, zoom, buscar, acierto, desplazado,
    empezar(e, destino) {
      modo = e.m || modo; z = Math.max(1, Math.min(MAX_ZOOM, +e.z || 1));
      p = Math.max(1, Math.min(n, numeroDe(destino ?? e.p ?? 1)));
      mostrar(p, 0);
      // El sitio exacto de la página en que se dejó, si se vuelve a ella
      if (destino == null && (e.x || e.y)) { mesa.scrollLeft = e.x * mesa.scrollWidth; mesa.scrollTop = e.y * mesa.scrollHeight; }
    },
    tema() {},
    redimensionar: () => mostrar(p, 0),
    paso: (d) => zoom(z + d * .1),
    normal: () => zoom(1),
    ampliarEn: (x, y) => (z > 1 ? zoom(1) : zoom(2.5, x, y)),
    fin: () => ir(n),
    arrastra: () => z > 1 || modo === 'seguida',
    enlace: () => null,
    zoomActual: () => z, minimo: 1, maximo: MAX_ZOOM,
    indice: () => indice,
    lugar: () => {
      const v = visibles();
      return { numero: v[0], total: n, principio: v[0] <= 1, final: v.at(-1) >= n, zoom: Math.round(z * 100), porcentaje: Math.round(v.at(-1) / n * 100), vistas: v };
    },
    enIndice: () => { let aqui = -1; indice.forEach((x, i) => { if (x.p <= visibles().at(-1)) aqui = i; }); return aqui; },
    porPaginas: true,
    destinoDe: (entrada) => entrada.p,
    rotuloDe: (entrada) => String(entrada.p),
    estado: () => ({ p: visibles()[0], m: modo, z, x: parte(mesa.scrollLeft, mesa.scrollWidth, mesa.clientWidth), y: parte(mesa.scrollTop, mesa.scrollHeight, mesa.clientHeight) }),
    datos: async () => new Blob([await doc.getData()], { type: 'application/pdf' }),
    // Para imprimir (imprimir.js): cada página, una imagen a 150 puntos por pulgada, del tamaño de la página en el papel
    async paraImprimir({ avance, sigue }) {
      const suyo = doc, urls = [], hojas = [];
      let primera = null;
      try {
        for (let i = 1; i <= n; i++) {
          if (!sigue() || suyo !== doc) throw new Error('cancelado');
          avance(Math.round((i - 1) / n * 100));
          const pag = await suyo.getPage(i), una = pag.getViewport({ scale: 1 }), vp = pag.getViewport({ scale: 150 / 72 }), c = document.createElement('canvas');
          c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          await pag.render({ canvas: c, canvasContext: g, viewport: vp, intent: 'print' }).promise;
          const b = await new Promise((ya) => c.toBlob(ya, 'image/png'));
          c.width = c.height = 0; pag.cleanup();
          urls.push(URL.createObjectURL(b)); primera ??= una;
          hojas.push(`<div class="hoja" style="width: ${una.width}pt; height: ${una.height}pt"><img src="${urls.at(-1)}" alt=""></div>`);
        }
      } catch (e) { urls.forEach((u) => URL.revokeObjectURL(u)); throw e; }
      return {
        cuerpo: hojas.join(''), soltar: () => urls.forEach((u) => URL.revokeObjectURL(u)),
        estilo: `@page { size: ${primera.width}pt ${primera.height}pt; margin: 0; } html, body { margin: 0; padding: 0; background: #fff; }
          .hoja { overflow: hidden; break-after: page; page-break-after: always; } .hoja:last-child { break-after: auto; page-break-after: auto; }
          .hoja img { display: block; width: 100%; height: 100%; }`,
      };
    },
    forma: () => base.w / base.h,
    async miniatura(num) { return copia(await lienzo(num, 110)); },
    ladoIzquierdo: (x) => (dos ? x < hoja.getBoundingClientRect().left + hoja.offsetWidth / 2 : x < mesa.getBoundingClientRect().left + mesa.clientWidth / 3),
  };
}
