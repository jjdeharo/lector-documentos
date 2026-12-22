// SPDX-License-Identifier: AGPL-3.0-or-later
// Libros EPUB pequeños, hechos a propósito para las pruebas
import { crc32 } from 'node:zlib';

// Un ZIP sin comprimir: basta para probar
export function zip(archivos) {
  const partes = [], fichas = [];
  let sitio = 0;
  for (const [nombre, dentro] of Object.entries(archivos)) {
    const n = Buffer.from(nombre), d = Buffer.from(dentro), c = Buffer.alloc(30), f = Buffer.alloc(46);
    c.writeUInt32LE(0x04034b50, 0); c.writeUInt32LE(crc32(d), 14); c.writeUInt32LE(d.length, 18); c.writeUInt32LE(d.length, 22); c.writeUInt16LE(n.length, 26);
    f.writeUInt32LE(0x02014b50, 0); f.writeUInt32LE(crc32(d), 16); f.writeUInt32LE(d.length, 20); f.writeUInt32LE(d.length, 24); f.writeUInt16LE(n.length, 28); f.writeUInt32LE(sitio, 42);
    partes.push(c, n, d); fichas.push(f, n); sitio += 30 + n.length + d.length;
  }
  const indice = Buffer.concat(fichas), fin = Buffer.alloc(22), k = Object.keys(archivos).length;
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(k, 8); fin.writeUInt16LE(k, 10); fin.writeUInt32LE(indice.length, 12); fin.writeUInt32LE(sitio, 16);
  return Buffer.concat([...partes, indice, fin]);
}
const xhtml = (cuerpo, cabeza = '') => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="es"><head><title>x</title>${cabeza}</head>${cuerpo}</html>`;
function epub(capitulos, { mas = {}, meta = '', items = '', nav = '' } = {}) {
  const nombres = capitulos.map((_, i) => `c${i + 1}.xhtml`);
  return zip({
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="O/libro.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'O/libro.opf': `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Libro de prueba</dc:title><dc:language>es</dc:language>${meta}</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${nombres.map((n, i) => `<item id="c${i}" href="${n}" media-type="application/xhtml+xml"/>`).join('')}${items}</manifest><spine>${nombres.map((_, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`,
    'O/nav.xhtml': xhtml(`<body><nav epub:type="toc"><ol>${nav || nombres.map((n, i) => `<li><a href="${n}">Parte ${i + 1}</a></li>`).join('')}</ol></nav></body>`),
    ...Object.fromEntries(capitulos.map((c, i) => ['O/' + nombres[i], c])), ...mas,
  });
}
const parrafos = (n, que) => Array.from({ length: n }, (_, i) => `<p id="p${i}">${que} número ${i}, con unas cuantas palabras más para que ocupe algún renglón y el capítulo se reparta en varias páginas.</p>`).join('');

export const conEnlaces = () => epub([
  xhtml(`<body><h1>Uno</h1><p><a href="c2.xhtml#nota" id="alla">Ver la nota</a></p><p><a href="https://example.org/">Fuera</a></p>${parrafos(40, 'Párrafo')}</body>`, '<link rel="stylesheet" href="e.css"/>'),
  xhtml(`<body><h1>Dos</h1>${parrafos(40, 'Renglón')}<p id="nota">La nota perdida. <a href="c1.xhtml#alla">Volver</a></p>${parrafos(30, 'Final')}</body>`),
], { mas: { 'O/e.css': 'p { font-size: 16px; }' }, items: '<item id="e" href="e.css" media-type="text/css"/>', nav: '<li><a href="c1.xhtml">Uno</a></li><li><a href="c2.xhtml">Dos</a><ol><li><a href="c2.xhtml#nota">La nota</a></li></ol></li>' });

// Todo lo que un EPUB no debería poder hacer. Si algo se ejecuta, pone window.top.MAL; si pide algo fuera, la prueba lo ve en la red
export const malicioso = () => epub([xhtml(`<body onload="window.top.MAL=1"><h1>Mal</h1>
<script>window.top.MAL=2</script><img src="nada.png" onerror="window.top.MAL=3"/><img src="http://fuera.invalid/a.png"/><img srcset="http://fuera.invalid/b.png 1x"/>
<iframe src="http://fuera.invalid/c"></iframe><object data="http://fuera.invalid/d"></object><embed src="http://fuera.invalid/e"/>
<p style="background:url(http://fuera.invalid/f.png)">Texto</p><a href="javascript:window.top.MAL=4" id="js">pulsa</a><form action="http://fuera.invalid/g"><button>enviar</button></form>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="window.top.MAL=5"><script>window.top.MAL=6</script><a xlink:href="javascript:window.top.MAL=7"><text y="20">svg</text></a><image xlink:href="http://fuera.invalid/h.png" width="9" height="9"/><foreignObject><p onclick="window.top.MAL=8">x</p></foreignObject></svg>
<video src="http://fuera.invalid/v.mp4" autoplay="autoplay"></video><math xmlns="http://www.w3.org/1998/Math/MathML"><mi href="javascript:window.top.MAL=9">x</mi></math></body>`,
  '<meta http-equiv="refresh" content="0;url=http://fuera.invalid/r"/><base href="http://fuera.invalid/"/><link rel="stylesheet" href="http://fuera.invalid/s.css"/><style>@import url(http://fuera.invalid/i.css); @font-face{font-family:q;src:url(http://fuera.invalid/q.woff)} body{font-family:q;background:u\\72l(http://fuera.invalid/z.png)} &lt;/style&gt;&lt;script&gt;window.top.MAL=10&lt;/script&gt;</style>')]);

export const fijo = () => epub([1, 2, 3].map((n) => xhtml(`<body style="margin:0"><div style="position:absolute;left:0;top:0;width:600px;height:800px;background:#def">Página fija ${n}</div></body>`, '<meta name="viewport" content="width=600, height=800"/>')), { meta: '<meta property="rendition:layout">pre-paginated</meta>' });

export const protegido = () => epub([xhtml('<body><p>cifrado</p></body>')], { mas: { 'META-INF/encryption.xml': '<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:CipherData><enc:CipherReference URI="O/c1.xhtml"/></enc:CipherData></enc:EncryptedData></encryption>' } });
