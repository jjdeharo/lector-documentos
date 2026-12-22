// SPDX-License-Identifier: MIT
// Lo que hay dentro de un EPUB: sus capítulos, su índice y sus recursos. No dibuja nada: de eso se ocupa motor-epub.js.
//
// Un EPUB es HTML ajeno, así que cada capítulo se limpia antes de enseñarlo: se le quitan los programas, lo que se ejecuta solo
// y todo lo que venga de internet. Además se enseña en un marco que no deja ejecutar nada (motor-epub.js) y con una política de
// seguridad que no deja pedir nada fuera. Son tres barreras: si una falla, quedan las otras.
import { abrirZip } from './zip.js';

const POLITICA = "default-src 'none'; img-src blob: data:; media-src blob: data:; font-src blob: data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'";
const FUERA = 'script, iframe, frame, frameset, object, embed, applet, base, meta, link, noscript, template, portal';
const XLINK = 'http://www.w3.org/1999/xlink';
const TIPOS = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', avif: 'image/avif', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'video/mp4', ogg: 'audio/ogg' };

const deFuera = (u) => /^[a-z][a-z0-9+.-]*:|^\/\//i.test(u);
const sinCodigo = (u) => { try { return decodeURIComponent(u); } catch { return u; } };
// La ruta dentro del EPUB de algo que se nombra desde otro archivo suyo
export function ruta(desde, u) {
  const r = u.startsWith('/') ? [] : desde.split('/').slice(0, -1);
  for (const x of sinCodigo(u).replace(/^\//, '').split('/')) { if (x === '..') r.pop(); else if (x && x !== '.') r.push(x); }
  return r.join('/');
}
const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const todos = (nodo, nombre) => [...nodo.getElementsByTagNameNS('*', nombre)];

export async function abrirLibro(datos) {
  // libro-md.js da ya los archivos, con las mismas funciones que un ZIP abierto
  const zip = datos.leer ? datos : abrirZip(datos), urls = new Map(), preparados = new Map();
  const contenedor = await zip.texto('META-INF/container.xml');
  const opf = contenedor && todos(xml(contenedor), 'rootfile')[0]?.getAttribute('full-path');
  if (!opf || !zip.hay(opf)) throw new Error('No es un EPUB');
  const paquete = xml(await zip.texto(opf));

  // Lo cifrado: si son capítulos, el libro lleva protección y no se puede leer; si son letras, se prescinde de ellas
  const cifrado = new Set();
  if (zip.hay('META-INF/encryption.xml')) for (const x of todos(xml(await zip.texto('META-INF/encryption.xml')), 'CipherReference')) cifrado.add(sinCodigo(x.getAttribute('URI') || ''));

  const piezas = new Map();
  for (const x of todos(paquete, 'item')) piezas.set(x.getAttribute('id'), { ruta: ruta(opf, x.getAttribute('href') || ''), tipo: x.getAttribute('media-type') || '', es: (x.getAttribute('properties') || '').split(/\s+/) });
  const porRuta = new Map([...piezas.values()].map((x) => [x.ruta, x]));
  const lomo = todos(paquete, 'spine')[0];
  const capitulos = todos(lomo || paquete, 'itemref').map((x) => piezas.get(x.getAttribute('idref'))).filter((x) => x && zip.hay(x.ruta) && /html|xml|svg/.test(x.tipo))
    .map((x) => ({ ruta: x.ruta, tipo: x.tipo, peso: Math.max(300, zip.tamano(x.ruta)) }));
  if (!capitulos.length) throw new Error('El EPUB no tiene capítulos');
  if (capitulos.some((c) => cifrado.has(c.ruta))) throw Object.assign(new Error('EPUB con protección'), { protegido: true });
  const total = capitulos.reduce((s, c) => s + c.peso, 0);
  let suma = 0;
  for (const c of capitulos) { c.antes = suma / total; c.parte = c.peso / total; suma += c.peso; }
  const numero = new Map(capitulos.map((c, i) => [c.ruta, i]));
  const dato = (nombre) => todos(paquete, nombre)[0]?.textContent.trim() || '';
  const fijo = todos(paquete, 'meta').some((m) => (m.getAttribute('property') === 'rendition:layout' && m.textContent.trim() === 'pre-paginated') || (m.getAttribute('name') === 'fixed-layout' && m.getAttribute('content') === 'true'));

  // --- El índice: el de EPUB 3 (nav) o el de EPUB 2 (ncx) ---
  function destino(desde, u) {
    const [camino, ancla = ''] = u.split('#'), donde = camino ? ruta(desde, camino) : desde;
    return numero.has(donde) ? { c: numero.get(donde), ancla: sinCodigo(ancla) } : null;
  }
  const limpio = (s) => s.replace(/\s+/g, ' ').trim();
  async function leerIndice() {
    const r = [], anota = (t, u, desde, n) => { const d = u && destino(desde, u); if (d && t) r.push({ t, n: Math.min(n, 3), ...d }); };
    const nav = [...piezas.values()].find((x) => x.es.includes('nav')), ncx = piezas.get(lomo?.getAttribute('toc')) || [...piezas.values()].find((x) => x.tipo === 'application/x-dtbncx+xml');
    if (nav && zip.hay(nav.ruta)) {
      const doc = interpretar(await zip.texto(nav.ruta));
      const toc = [...doc.querySelectorAll('nav')].find((x) => /\btoc\b/.test(x.getAttribute('epub:type') || x.getAttributeNS('http://www.idpf.org/2007/ops', 'type') || '')) || doc.querySelector('nav');
      const baja = (ol, n) => { for (const li of ol?.children || []) { const a = [...li.children].find((x) => x.localName === 'a'); if (a) anota(limpio(a.textContent), a.getAttribute('href'), nav.ruta, n); baja([...li.children].find((x) => x.localName === 'ol'), n + 1); } };
      baja(toc?.querySelector('ol'), 1);
    }
    if (!r.length && ncx && zip.hay(ncx.ruta)) {
      const hijos = (x, nombre) => [...x.children].filter((y) => y.localName === nombre);
      const baja = (x, n) => { for (const y of hijos(x, 'navPoint')) { anota(limpio(hijos(y, 'navLabel')[0]?.textContent || ''), hijos(y, 'content')[0]?.getAttribute('src'), ncx.ruta, n); baja(y, n + 1); } };
      const mapa = todos(xml(await zip.texto(ncx.ruta)), 'navMap')[0];
      if (mapa) baja(mapa, 1);
    }
    return r;
  }

  // --- Los recursos: cada imagen o letra pasa a una dirección que solo existe en esta página ---
  async function url(camino) {
    if (!urls.has(camino)) urls.set(camino, (async () => {
      if (!zip.hay(camino) || cifrado.has(camino)) return '';
      const tipo = porRuta.get(camino)?.tipo || TIPOS[camino.split('.').pop().toLowerCase()] || 'application/octet-stream';
      return URL.createObjectURL(new Blob([await zip.leer(camino)], { type: tipo }));
    })().catch(() => ''));
    return urls.get(camino);
  }
  const recurso = async (desde, u) => (/^data:(image|font|audio|video)\//i.test(u) ? u : !u || deFuera(u) ? '' : url(ruta(desde, u.split('#')[0])));
  async function cambiar(texto, patron, por) {
    const veces = [...texto.matchAll(patron)], nuevos = await Promise.all(veces.map((m) => por(...m)));
    let r = '', i = 0;
    veces.forEach((m, k) => { r += texto.slice(i, m.index) + nuevos[k]; i = m.index + m[0].length; });
    return r + texto.slice(i);
  }
  // Los tamaños de letra fijos (px, pt) pasan a relativos: si no, el tamaño que elige quien lee no les afectaría
  const relativos = (s) => s.replace(/(font-size|line-height)(\s*:\s*)([\d.]+)(px|pt)/gi, (_, que, dos, n, u) => `${que}${dos}${+(n * (u.toLowerCase() === 'pt' ? 4 / 3 : 1) / 16).toFixed(4)}rem`);
  async function estilo(css, desde, hondo = 0) {
    // Sin comentarios ni letras escritas por su código («u\72l» es «url»), que esconderían una dirección
    css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\\0{0,4}([46][1-9a-f]|[57][0-9a])\s?/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    css = await cambiar(css, /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/gi, async (_, u) => {
      const suya = deFuera(u) || hondo > 4 ? '' : ruta(desde, u);
      return suya && zip.hay(suya) ? estilo(await zip.texto(suya), suya, hondo + 1) : '';
    });
    css = await cambiar(css, /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi, async (_, a, b, c) => { const u = await recurso(desde, (a ?? b ?? c).trim()); return u ? `url("${u}")` : 'url("")'; });
    return relativos(css);
  }

  function interpretar(s, tipo) {
    if (tipo === 'text/html') return new DOMParser().parseFromString(s, 'text/html');
    const x = new DOMParser().parseFromString(s, 'application/xhtml+xml');
    return x.querySelector('parsererror') || !x.querySelector('body, svg') ? new DOMParser().parseFromString(s, 'text/html') : x;
  }

  // --- Un capítulo, listo para enseñar: { doc, vista }. «vista» es el tamaño de la página si el libro es de diseño fijo ---
  async function preparar(i) {
    const c = capitulos[i], de = interpretar(await zip.texto(c.ruta), c.tipo), doc = document.implementation.createHTMLDocument('');
    const lengua = de.documentElement.getAttribute('lang') || de.documentElement.getAttribute('xml:lang') || de.querySelector('body')?.getAttribute('xml:lang') || dato('language');
    if (lengua) doc.documentElement.lang = lengua;
    const medida = de.querySelector('meta[name=viewport]')?.getAttribute('content') || '', num = (k) => +new RegExp(k + '\\s*=\\s*([\\d.]+)').exec(medida)?.[1];
    let vista = num('width') && num('height') ? { w: num('width'), h: num('height') } : null;
    if (!vista && de.documentElement.localName === 'svg') { const v = de.documentElement.getAttribute('viewBox')?.split(/[\s,]+/).map(Number); if (v?.[2]) vista = { w: v[2], h: v[3] }; }

    // Los estilos, en su orden, dentro de la página
    let css = '';
    for (const x of de.querySelectorAll('link, style')) {
      if (x.localName === 'style') css += await estilo(x.textContent, c.ruta) + '\n';
      else if (/\bstylesheet\b/i.test(x.getAttribute('rel') || '') && !/alternate/i.test(x.getAttribute('rel')) && !deFuera(x.getAttribute('href') || '')) {
        const suya = ruta(c.ruta, x.getAttribute('href') || '');
        if (zip.hay(suya)) css += await estilo(await zip.texto(suya), suya) + '\n';
      }
      x.remove();
    }
    const cuerpo = de.querySelector('body');
    if (cuerpo) {
      for (const a of ['class', 'id', 'style', 'dir', 'lang']) if (cuerpo.hasAttribute(a)) doc.body.setAttribute(a, cuerpo.getAttribute(a));
      if (de.documentElement.className?.length) doc.documentElement.className = de.documentElement.className;
      doc.body.append(...[...cuerpo.childNodes].map((x) => doc.adoptNode(x)));
    } else doc.body.append(doc.adoptNode(de.documentElement));

    doc.body.querySelectorAll(FUERA).forEach((x) => x.remove());
    for (const e of [doc.body, ...doc.body.querySelectorAll('*')]) await limpiar(e, c.ruta);
    const politica = doc.createElement('meta');
    politica.httpEquiv = 'Content-Security-Policy'; politica.content = POLITICA;
    const suyo = doc.createElement('style');
    suyo.textContent = css.replace(/<\/style/gi, '');
    doc.head.replaceChildren(politica, suyo);
    return { doc, vista };
  }
  async function limpiar(e, desde) {
    if (/^(animate|set|animateTransform|animateMotion)$/i.test(e.localName) && /href/i.test(e.getAttribute('attributeName') || '')) { e.remove(); return; }
    for (const { name } of [...e.attributes]) if (/^on|^(srcdoc|srcset|sizes|action|formaction|ping|background|autoplay|autofocus|contenteditable|target|download|tabindex)$/i.test(name)) e.removeAttribute(name);
    // La portada de muchos libros es un SVG que estira la imagen hasta deformarla
    if (e.localName === 'svg' && e.getAttribute('preserveAspectRatio') === 'none') e.removeAttribute('preserveAspectRatio');
    if (e.hasAttribute('style')) e.setAttribute('style', await estilo(e.getAttribute('style'), desde));
    for (const a of ['src', 'poster', 'data']) if (e.hasAttribute(a)) { const u = await recurso(desde, e.getAttribute(a).trim()); if (u) e.setAttribute(a, u); else e.removeAttribute(a); }
    const u = (e.getAttribute('href') ?? e.getAttributeNS(XLINK, 'href') ?? e.getAttribute('xlink:href'))?.trim();
    if (u == null) return;
    e.removeAttribute('href'); e.removeAttribute('xlink:href'); e.removeAttributeNS(XLINK, 'href');
    if (e.localName === 'a' || e.localName === 'area') {
      if (/^(https?|mailto):/i.test(u)) { e.setAttribute('href', u); e.setAttribute('target', '_blank'); e.setAttribute('rel', 'noopener noreferrer'); return; }
      const d = deFuera(u) ? null : destino(desde, u);
      if (d) { e.setAttribute('href', '#'); e.setAttribute('data-lec-ir', JSON.stringify(d)); }
    } else if (u.startsWith('#')) e.setAttribute('href', u); // <use> y degradados de un SVG
    else { const x = await recurso(desde, u); if (x) e.setAttribute('href', x); }
  }

  return {
    titulo: dato('title'), autor: dato('creator'), lengua: dato('language'), fijo, capitulos,
    indice: await leerIndice().catch(() => []),
    capitulo: (i) => { if (!preparados.has(i)) { const x = preparar(i); x.catch(() => preparados.delete(i)); preparados.set(i, x); } return preparados.get(i); },
    cerrar() { for (const u of urls.values()) u.then((x) => x.startsWith('blob:') && URL.revokeObjectURL(x)); urls.clear(); preparados.clear(); },
  };
}
