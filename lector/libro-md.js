// SPDX-License-Identifier: MIT
// De un Markdown hace un libro como los de libro-epub.js, sin escribir ningún archivo. Así comparte con ellos el índice, la búsqueda,
// las páginas y, sobre todo, la limpieza: un Markdown puede llevar HTML de cualquiera dentro.
// Las fórmulas (TeX, y \ce{} y \pu{} para la química) se dibujan con MathJax, que solo se pide si hay alguna.
import { Marked } from './marked/marked.js';
import { abrirLibro } from './libro-epub.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LARGO = 25000; // letras a partir de las que un apartado nuevo pasa a otro capítulo: un marco enorme sería lento
const ESTILO = `h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.5em 0 .5em; } h1:first-child { margin-top: 0; } h1 { font-size: 1.8em; } h2 { font-size: 1.4em; } h3 { font-size: 1.15em; } h4, h5, h6 { font-size: 1em; }
pre, code { font-family: ui-monospace, Consolas, "DejaVu Sans Mono", monospace; font-size: .88em; } code { overflow-wrap: anywhere; } pre { padding: .7em .9em; border: 1px solid #8886; border-radius: 6px; } pre code { font-size: 1em; }
blockquote { margin: 1em 0; padding: 0 0 0 1em; border-left: 3px solid #8889; } hr { border: 0; border-top: 1px solid #8889; margin: 2em 0; }
table { border-collapse: collapse; margin: 1em 0; font-size: .92em; } th, td { border: 1px solid #8889; padding: .35em .6em; overflow-wrap: anywhere; vertical-align: top; } tr { break-inside: avoid; }
li { margin: .25em 0; } li.tarea { list-style: none; margin-left: -1.3em; } img { vertical-align: middle; }
.lec-aparte svg { height: auto; } .lec-aparte { display: block; text-align: center; margin: 1em 0; break-inside: avoid; } .notas { margin-top: 2.5em; border-top: 1px solid #8889; font-size: .9em; }`;

// --- Lo que se añade al Markdown corriente ---
// $…$ solo es una fórmula si no hay espacios pegados por dentro ni una cifra detrás, ni código en medio: «cuesta 5 $ y 10 $» no lo es
const EN_LINEA = [/^\$\$([^$]+?)\$\$/, /^\$`([^`]+)`\$/, /^\$(?!\s)((?:\\[\s\S]|(?!\n\s*\n)[^$\\`])+?)(?<!\s)\$(?!\d)/, /^\\\(([\s\S]+?)\\\)/, /^\\\[([\s\S]+?)\\\]/];
const APARTE = [/^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n+|$)/, /^ {0,3}\\\[([\s\S]+?)\\\][ \t]*(?:\n+|$)/, /^ {0,3}(\\begin\{([a-zA-Z]+\*?)\}[\s\S]+?\\end\{\2\})[ \t]*(?:\n+|$)/];
const formula = (raw, tex, aparte) => ({ type: aparte ? 'formulaAparte' : 'formula', raw, tex: tex.trim(), aparte });
const hueco = (t) => `<span data-tex="${esc(t.tex)}"${t.aparte ? ' data-aparte=""' : ''}></span>`;
function interprete(notas) {
  const m = new Marked({ gfm: true });
  m.use({
    extensions: [
      { name: 'formulaAparte', level: 'block', start: (s) => s.match(/^ {0,3}(\$\$|\\\[|\\begin\{)/m)?.index, tokenizer(s) { for (const p of APARTE) { const x = p.exec(s); if (x) return formula(x[0], x[1], true); } }, renderer: (t) => hueco(t) + '\n' },
      { name: 'formula', level: 'inline', start: (s) => s.match(/\$|\\\(|\\\[/)?.index, tokenizer(s) { for (const [i, p] of EN_LINEA.entries()) { const x = p.exec(s); if (x) return formula(x[0], x[1], i === 0 || i === 4); } }, renderer: hueco },
      { name: 'nota', level: 'block', start: (s) => s.match(/^ {0,3}\[\^[^\]\s]+\]:/m)?.index,
        tokenizer(s) { const x = /^ {0,3}\[\^([^\]\s]+)\]:[ \t]*([^\n]*(?:\n(?!\s*\n| {0,3}\[\^)[^\n]+|\n+(?: {4}|\t)[^\n]+)*)(?:\n+|$)/.exec(s); if (x) return { type: 'nota', raw: x[0], clave: x[1], tokens: this.lexer.blockTokens(x[2].replace(/^(?: {4}|\t)/gm, ''), []) }; },
        renderer(t) { notas.textos.set(t.clave, this.parser.parse(t.tokens)); return ''; } },
      { name: 'llamada', level: 'inline', start: (s) => s.indexOf('[^'), tokenizer(s) { const x = /^\[\^([^\]\s]+)\]/.exec(s); if (x) return { type: 'llamada', raw: x[0], clave: x[1] }; },
        renderer(t) { if (!notas.orden.includes(t.clave)) notas.orden.push(t.clave); const n = notas.orden.indexOf(t.clave) + 1, veces = notas.veces.get(n) || 0; notas.veces.set(n, veces + 1); return `<sup${veces ? '' : ` id="llamada-${n}"`}><a href="#nota-${n}">${n}</a></sup>`; } },
    ],
    renderer: {
      code({ text, lang }) { return lang === 'math' ? hueco({ tex: text, aparte: true }) : false; },
      checkbox: ({ checked }) => (checked ? '☑ ' : '☐ '),
    },
  });
  return m;
}

// Los datos del principio, entre dos líneas de guiones: solo «clave: valor»
function cabecera(s) {
  const x = /^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(s), d = {};
  if (!x || !/^[\w-]+[ \t]*:/m.test(x[1])) return { d, s };
  for (const [, k, v] of x[1].matchAll(/^([\w-]+)[ \t]*:[ \t]*(.+?)[ \t]*$/gm)) d[k.toLowerCase()] = v.replace(/^(["'])(.*)\1$/, '$2');
  return { d, s: s.slice(x[0].length) };
}
function leerTexto(bytes) {
  const b = new Uint8Array(bytes), codigo = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8';
  let s;
  try { s = new TextDecoder(codigo, { fatal: true }).decode(b); } catch { s = new TextDecoder('windows-1252').decode(b); }
  return s.replace(/\r\n?/g, '\n');
}

// «direccion» es la del archivo, si la tiene: de ella salen los enlaces y las imágenes que se nombran sin decir la suya entera
export async function abrirMarkdown(bytes, { direccion = '', lengua = '' } = {}) {
  const { d, s } = cabecera(leerTexto(bytes)), notas = { textos: new Map(), orden: [], veces: new Map() };
  let html = await interprete(notas).parse(s);
  if (notas.orden.length) html += `<section class="notas"><ol>${notas.orden.map((k, i) => `<li id="nota-${i + 1}">${(notas.textos.get(k) || `<p>${esc(k)}</p>`).trim().replace(/(<\/p>)?$/, ` <a href="#llamada-${i + 1}">↩</a>$1`)}</li>`).join('')}</ol></section>`;
  const doc = new DOMParser().parseFromString(html, 'text/html'), cuerpo = doc.body;
  const entera = (u) => { try { return new URL(u, direccion || undefined).href; } catch { return ''; } };

  // Las fórmulas
  const huecos = [...cuerpo.querySelectorAll('[data-tex]')];
  if (huecos.length) {
    const dibujar = (await import('./mathjax/mathjax.js')).default();
    for (const e of huecos) {
      const { tex, aparte } = e.dataset, f = doc.createElement('span');
      f.className = aparte === undefined ? 'lec-formula' : 'lec-formula lec-aparte';
      try { f.innerHTML = dibujar(tex, aparte !== undefined); } catch { f.textContent = tex; }
      const svg = f.querySelector('svg');
      svg?.setAttribute('aria-label', tex);
      // Una ecuación numerada viene con el ancho de la página y medidas fijas: se le da el suyo, para que crezca y encoja con la letra
      const minimo = parseFloat(svg?.style.minWidth);
      if (minimo && svg.getAttribute('width') === '100%') {
        const w = Math.max(minimo, 44), h = parseFloat(svg.getAttribute('height'));
        svg.style.minWidth = ''; svg.setAttribute('width', w + 'ex'); svg.setAttribute('viewBox', `0 0 ${w * 8} ${h * 8}`);
      }
      // Una definición (\newcommand) no dibuja nada
      if (svg && !svg.querySelector('path, rect, text, line, use')) e.remove(); else e.replaceWith(f);
    }
  }
  // Las casillas de una lista de tareas ya hacen de viñeta
  for (const li of cuerpo.querySelectorAll('li')) if (/^\s*[☐☑]/.test(li.textContent)) li.className = 'tarea';

  // Las imágenes: solo las de la misma web que el documento. De las demás queda un enlace, para no pedir nada a otros sin que se sepa
  const imagenes = new Map();
  for (const e of cuerpo.querySelectorAll('img')) {
    const u = e.getAttribute('src') || '';
    if (/^data:image\//i.test(u)) continue;
    const suya = entera(u);
    if (suya && direccion && new URL(suya).origin === new URL(direccion).origin) {
      const nombre = `i${imagenes.size}.${/\.(\w{2,5})$/.exec(new URL(suya).pathname)?.[1] || 'img'}`;
      imagenes.set(nombre, suya); e.setAttribute('src', nombre);
    } else {
      const a = doc.createElement(/^https?:/i.test(suya) && !e.closest('a') ? 'a' : 'span');
      if (a.localName === 'a') a.href = suya;
      a.textContent = `🖼 ${e.alt || u.split('/').pop()}`; e.replaceWith(a);
    }
  }

  // El nombre de cada apartado, como en GitHub, para que funcionen los enlaces de dentro
  const puestos = new Set([...cuerpo.querySelectorAll('[id]')].map((e) => e.id)), titulos = [...cuerpo.querySelectorAll('h1, h2, h3, h4, h5, h6')];
  const letrero = (e) => { const c = e.cloneNode(true); for (const f of c.querySelectorAll('.lec-formula')) f.textContent = f.querySelector('svg')?.getAttribute('aria-label') || ''; c.querySelectorAll('sup').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
  for (const h of titulos) {
    if (h.id) continue;
    const base = letrero(h).toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '').replace(/\s/g, '-') || 'apartado';
    let id = base;
    for (let n = 1; puestos.has(id); n++) id = `${base}-${n}`;
    puestos.add(id); h.id = id;
  }

  // Los capítulos: uno, o varios si es muy largo, que empiezan siempre en un título
  const partes = [[]];
  let llevo = 0;
  for (const x of [...cuerpo.childNodes]) {
    if (llevo > LARGO && /^H[12]$/.test(x.nodeName)) { partes.push([]); llevo = 0; }
    partes.at(-1).push(x); llevo += x.textContent.length;
  }
  const donde = new Map();
  partes.forEach((p, i) => { for (const x of p) if (x.nodeType === 1) for (const e of [x, ...x.querySelectorAll('[id]')]) if (e.id && !donde.has(e.id)) donde.set(e.id, i); });
  for (const a of cuerpo.querySelectorAll('a[href]')) {
    const u = a.getAttribute('href');
    if (u.startsWith('#')) {
      let id = u.slice(1); try { id = decodeURIComponent(id); } catch { /* se queda como está */ }
      if (!donde.has(id)) id = id.toLowerCase();
      if (donde.has(id)) a.setAttribute('href', `c${donde.get(id) + 1}.html#${encodeURIComponent(id)}`); else a.removeAttribute('href');
    } else { const suya = entera(u); if (suya) a.setAttribute('href', suya); else a.removeAttribute('href'); }
  }

  // --- El libro: los mismos archivos que tendría un EPUB, en memoria ---
  const primero = titulos.find((h) => h.localName === 'h1'), titulo = d.title || d.titulo || (primero ? letrero(primero) : ''), idioma = lengua || d.lang || d.language || d.idioma || '';
  const archivos = new Map([
    ['META-INF/container.xml', '<container><rootfiles><rootfile full-path="libro.opf"/></rootfiles></container>'],
    ['libro.opf', `<package><metadata><title>${esc(titulo)}</title><creator>${esc(d.author || d.autor || d.autoria || '')}</creator><language>${esc(idioma)}</language></metadata><manifest>${partes.map((_, i) => `<item id="c${i + 1}" href="c${i + 1}.html" media-type="text/html"/>`).join('')}</manifest><spine>${partes.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('')}</spine></package>`],
    ...partes.map((p, i) => { const c = doc.createElement('div'); c.append(...p); return [`c${i + 1}.html`, `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${ESTILO}</style></head><body>${c.innerHTML}</body></html>`]; }),
  ]);
  const libro = await abrirLibro({
    hay: (n) => archivos.has(n) || imagenes.has(n),
    tamano: (n) => archivos.get(n)?.length || 0,
    texto: async (n) => archivos.get(n) ?? null,
    async leer(n) { const r = await fetch(imagenes.get(n)); if (!r.ok) throw new Error(`${r.status} ${n}`); return new Uint8Array(await r.arrayBuffer()); },
  });
  const nivel = (h) => +h.localName[1], alto = Math.min(...titulos.map(nivel));
  libro.indice = titulos.filter((h) => nivel(h) < alto + 3 && letrero(h)).map((h) => ({ t: letrero(h), n: nivel(h) - alto + 1, c: donde.get(h.id) ?? 0, ancla: h.id }));
  return libro;
}
