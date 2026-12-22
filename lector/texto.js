// SPDX-License-Identifier: AGPL-3.0-or-later
// El texto de los documentos y cómo se busca en él. Funciona también en Node, para preparar índices.

const MINUSCULA = /\p{Ll}/u;

// Sin tildes, en minúsculas y con un solo espacio entre palabras; «de» dice de qué letra del original sale cada una.
// Une las palabras partidas con guion al final de un renglón
export function plano(s) {
  let t = ' ';
  const de = [0];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\u00ad') continue;
    if (s[i] === '-' && s[i + 1] === '\n' && MINUSCULA.test(s[i + 2] || '')) { i++; continue; }
    for (const c of s[i].normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()) {
      const x = /[\p{L}\p{N}]/u.test(c) ? c : ' ';
      if (x !== ' ' || !t.endsWith(' ')) { t += x; de.push(i); }
    }
  }
  if (!t.endsWith(' ')) { t += ' '; de.push(s.length); }
  return { t, de };
}

// El buscador de serie. Recibe lo escrito y devuelve una función que, para cada texto (una página o un capítulo), dice dónde
// está: [[desde, hasta], …]. Tienen que estar todas las palabras, al menos como principio de otra, y lo que va entre comillas,
// tal cual. Devuelve null si no hay nada que buscar. Una web puede dar el suyo con la misma forma (opción «buscador»)
export function buscadorDeSerie(consulta) {
  const frases = [];
  const resto = String(consulta).replace(/["“”«»]([^"“”«»]+)["“”«»]?/g, (_, f) => { const p = plano(f).t; if (p.trim()) frases.push(p); return ' '; });
  const palabras = [...new Set(plano(resto).t.trim().split(' ').filter(Boolean))];
  if (!frases.length && !palabras.some((p) => p.length > 1)) return null;
  return (texto) => {
    const { t, de } = plano(texto), r = [];
    const anota = (a, b) => r.push([de[a], de[b - 1] + 1]);
    for (const f of frases) {
      let n = 0;
      for (let i = t.indexOf(f); i >= 0; i = t.indexOf(f, i + 1)) { anota(i + 1, i + f.length - 1); n++; }
      if (!n) return [];
    }
    for (const p of palabras) {
      let n = 0;
      for (let i = t.indexOf(' ' + p); i >= 0; i = t.indexOf(' ' + p, i + 1)) { anota(i + 1, i + 1 + p.length); n++; }
      if (!n) return [];
    }
    return r.sort((a, b) => a[0] - b[0]);
  };
}

// PDF: los trozos de texto que da pdf.js, de corrido, y dónde empieza cada uno
export function corridoPdf(items) {
  let s = '', y = null, fin = 0;
  const trozos = [];
  for (const i of items) {
    if (i.str) {
      const suya = i.transform[5], alto = Math.hypot(i.transform[2], i.transform[3]) || 1;
      const salta = y !== null && (Math.abs(suya - y) > alto * .8 || i.transform[4] < fin - alto * 2 || i.transform[4] > fin + alto);
      if (s && !/\s$/.test(s) && salta) s += '\n';
      trozos.push({ i, desde: s.length });
      if (i.str.trim()) { y = suya; fin = i.transform[4] + i.width; }
    }
    s += (i.str || '') + (i.hasEOL ? '\n' : '');
  }
  return { s, trozos };
}

// EPUB: el texto de un capítulo de corrido, con un salto entre bloques aunque el archivo no lo lleve, y dónde empieza cada nodo
const BLOQUES = 'p,div,li,ul,ol,dl,dt,dd,h1,h2,h3,h4,h5,h6,blockquote,pre,table,tr,td,th,figure,figcaption,section,article,aside,header,footer,nav,hr,body';
export function corridoHtml(cuerpo) {
  const doc = cuerpo.ownerDocument, nodos = [];
  const paseo = doc.createTreeWalker(cuerpo, 4 /* texto */);
  let s = '', antes = null;
  for (let n = paseo.nextNode(); n; n = paseo.nextNode()) {
    const padre = n.parentElement;
    if (!n.data || padre.closest('style, script, template')) continue;
    const bloque = padre.closest(BLOQUES);
    if (antes && bloque !== antes && !/\s$/.test(s)) s += '\n';
    antes = bloque;
    nodos.push({ n, desde: s.length });
    s += n.data;
  }
  return { s, nodos };
}
