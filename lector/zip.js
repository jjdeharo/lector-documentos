// SPDX-License-Identifier: AGPL-3.0-or-later
// Lee un archivo ZIP (un EPUB lo es) con lo que ya trae el navegador, sin bibliotecas.
// No admite ZIP64 (más de 4 GB) ni archivos ZIP con contraseña, que un EPUB no usa.

const FIN = 0x06054b50, FICHA = 0x02014b50;
const TOPE = 300e6; // lo que puede ocupar un archivo descomprimido: frena un ZIP hecho para agotar la memoria

export function abrirZip(datos) {
  const bytes = new Uint8Array(datos), v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fin = bytes.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== FIN) fin--;
  if (fin < 0) throw new Error('No es un archivo ZIP');
  const archivos = new Map(), letras = new TextDecoder();
  let p = v.getUint32(fin + 16, true);
  for (let n = v.getUint16(fin + 10, true); n > 0 && v.getUint32(p, true) === FICHA; n--) {
    const largo = v.getUint16(p + 28, true), nombre = letras.decode(bytes.subarray(p + 46, p + 46 + largo));
    archivos.set(nombre, { metodo: v.getUint16(p + 10, true), ocupa: v.getUint32(p + 20, true), tamano: v.getUint32(p + 24, true), sitio: v.getUint32(p + 42, true) });
    p += 46 + largo + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }

  async function leer(nombre) {
    const a = archivos.get(nombre);
    if (!a) return null;
    const desde = a.sitio + 30 + v.getUint16(a.sitio + 26, true) + v.getUint16(a.sitio + 28, true);
    const trozo = bytes.subarray(desde, desde + a.ocupa);
    if (a.metodo === 0) return trozo;
    if (a.metodo !== 8) throw new Error('Compresión no admitida: ' + nombre);
    const lector = new Blob([trozo]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const partes = [];
    let total = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.length;
      if (total > TOPE) { lector.cancel(); throw new Error('Archivo demasiado grande: ' + nombre); }
      partes.push(value);
    }
    const todo = new Uint8Array(total);
    let i = 0;
    for (const x of partes) { todo.set(x, i); i += x.length; }
    return todo;
  }

  async function texto(nombre) {
    const b = await leer(nombre);
    if (!b) return null;
    const codigo = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be'
      : /encoding=["']([\w-]+)["']/.exec(letras.decode(b.subarray(0, 120)))?.[1] || 'utf-8';
    try { return new TextDecoder(codigo).decode(b); } catch { return letras.decode(b); }
  }

  return { hay: (n) => archivos.has(n), tamano: (n) => archivos.get(n)?.tamano || 0, leer, texto };
}
