# Lector de documentos

Un lector de **PDF, EPUB y Markdown para poner en tu web**: quien pulsa el enlace a un documento lo lee allí mismo, sin descargarlo ni salir a otro
sitio. No necesita servidor propio, ni compilar, ni instalar nada: es una carpeta que se copia.

**[Pruébalo y mira cómo se pone](https://jjdeharo.github.io/lector-documentos/)** ·
**[Descargar el lector](https://github.com/jjdeharo/lector-documentos/releases/latest/download/lector.zip)**

Lo usan la [Escuela Bilateria](https://jjdeharo.github.io/) y la [Sala de lectura](https://chatgpt-ia-edu.github.io/biblioteca/) de ChatGPT-IA-edu.

 No pide nada a otros servidores ni recoge datos de quien lee.

- Índice, búsqueda con lo encontrado señalado, página clara u oscura, descarga y pantalla ampliada.
- Dos formas de leer: como un libro, pasando páginas, o todo seguido.
- En los PDF, miniaturas y ampliación hasta el 400 %. En los EPUB, tamaño de la letra, una o dos columnas y porcentaje leído. En los Markdown, lo mismo, más las fórmulas.
- Puede recordar por dónde iba cada persona, en su propio navegador.
- Se maneja con ratón, dedo, teclado y lector de pantalla.
- En castellano, catalán, gallego, euskera e inglés.
- Toma los colores, la letra y las formas de tu web con unas pocas variables.

La página `index.html` es la presentación: deja probarlo, explica cómo ponerlo y da el código. En tu ordenador hay que verla desde un servidor (sirve
`python3 -m http.server`), porque los navegadores no cargan módulos desde un archivo suelto.

## Ponerlo en tu web

**Con una IA:** en [la página del lector](https://jjdeharo.github.io/lector-documentos/) hay un texto para copiar y pegárselo a la IA con la que haces tu web.

**A mano:**

1. [Descarga el lector](https://github.com/jjdeharo/lector-documentos/releases/latest/download/lector.zip) y descomprímelo: sale la carpeta `lector`.
2. Copia esa carpeta en tu web, junto a la página donde están los enlaces a tus documentos.
3. Pega esto en la página, con los nombres de tus archivos:

```html
<script type="module" src="lector/auto.js"></script>

<a href="mi-libro.epub" data-lector>Leer mi libro</a>
<a href="mi-documento.pdf" data-lector>Leer mi documento</a>
```

Los enlaces con `data-lector` se abren en el lector y se recuerda por dónde se iba. Si no hay JavaScript, siguen siendo enlaces normales.

En el enlace se puede poner `data-titulo` (si no, vale su texto), `data-destino` (dónde se abre), `hreflang` (la lengua del documento) y
`data-lector="pdf"`, `"epub"` o `"md"` si la dirección no acaba en su extensión. En la etiqueta `script`, `data-idioma`, `data-tema`, `data-modo`,
`data-rueda` y `data-recordar="no"`.

## Cambiar el aspecto

Con variables, en tu hoja de estilos:

```css
.lector-documentos { --lector-barra: #7a1f3d; --lector-senal: #ffd9e4; --lector-letra: Georgia, serif; --lector-radio: 0px; }
.lector-documentos.tema-oscuro { --lector-barra: #3d0f1f; }
```

Todas, y qué pinta cada una, en [docs/aspecto.md](https://github.com/jjdeharo/lector-documentos/blob/main/docs/aspecto.md).

## Con más control

```js
import { crearLector } from './lector/lector.js';

const lector = crearLector({ idioma: 'ca', recordar: true });
lector.abrir({ archivo: 'libros/mi-libro.epub', titulo: 'Mi libro' });
```

### Opciones de `crearLector`

| Opción | De serie | Qué hace |
| --- | --- | --- |
| `idioma` | el de la página | `es`, `ca`, `gl`, `eu` o `en` |
| `textos` | `{}` | Cambia textos: `{ cerrar: 'Volver' }` o por idioma, `{ es: { cerrar: 'Volver' } }`. Los nombres, en `lector/textos.js` |
| `tema` | `'sistema'` | `'claro'`, `'oscuro'`, `'sistema'` o una función que devuelva uno de los dos primeros |
| `modo` | `'libro'` | `'libro'` o `'seguida'`, la primera vez |
| `imagenesEnColor` | `true` | En la página oscura, dejar las imágenes con su color |
| `rueda` | `'pasa'` | En el modo libro, la rueda del ratón `'pasa'` la página o la `'amplia'` |
| `botones` | todos | `{ indice, info, buscar, aspecto, imprimir, descargar, ampliar }`, con `false` en los que no se quieran |
| `volver` | ninguno | `{ texto, titulo, alPulsar }`: un botón propio al principio de la barra |
| `buscador` | palabras y frases, sin distinguir tildes | Tu forma de buscar: `(consulta) => (texto) => [[desde, hasta], …]`, o `null` si no hay nada que buscar |
| `recordar` | `false` | Guardar en el navegador por dónde se va: `true` o el nombre con que se guarda. Se borra a los 13 meses |
| `completo` | `false` | Bajar los PDF enteros y no por partes |
| `ventana` | se crea | Un `<dialog>` de tu página |
| `alAbrir(documento)` | | Ya se ve |
| `alCambiar(lugar, documento)` | | Ha cambiado el sitio, el tamaño o el modo. `lugar`: `{ id, estado, numero, total, principio, final, zoom, porcentaje }` |
| `alAspecto({ papel, tema, imagenesEnColor })` | | Se ha elegido otra página |
| `alCerrar(documento, conBoton)` | | Se ha cerrado. `conBoton`: con el botón de cerrar, y no con Escape, con `volver` o desde la web |
| `alFallar(error, documento)` | | No se ha podido abrir. Quien lee ya ve el aviso, con el enlace al archivo |

### Lo que recibe `abrir`

| Dato | Qué es |
| --- | --- |
| `archivo` | Una dirección, un `File` o `Blob`, o un `ArrayBuffer`. Lo único obligatorio |
| `tipo` | `'pdf'`, `'epub'` o `'md'`. Si falta, se mira la extensión y, si no la hay, el propio archivo |
| `titulo`, `lengua`, `nombre` | El título, la lengua del documento y el nombre con que se descarga |
| `autoria`, `fecha`, `licencia` | Para el botón de información, que además dice el formato, las páginas y el tamaño. `licencia`: un texto o `{ texto, url }`. En un EPUB, si falta la autoría, la que diga el archivo |
| `enlace` | La dirección que abre este documento en tu web: la información ofrece copiarla |
| `id` | Con qué nombre se recuerda (si falta, la dirección) |
| `estado` | Dónde se quedó: el `estado` que dio `alCambiar`, tal cual. Para quien prefiera guardarlo por su cuenta |
| `destino` | Dónde se abre, por delante de `estado`: en un PDF, el número de página; en un EPUB, `'40%'`, el número de capítulo (o de página, si se dan `paginas`), o la posición `'capítulo.letra'` |
| `buscar` | Se abre con esto ya buscado |
| `indice`, `textos` | En un PDF, si los tienes preparados: `[{ t: 'Título', p: 3, n: 1 }]` (`n`, el nivel) y el texto de cada página. Ahorran sacarlos del archivo |
| `paginas` | En un EPUB, si quieres que se cuente por páginas y no por porcentaje: dónde empieza cada una, `['1.0', '1.1800', …]` (capítulo y letra). `destino` puede ser entonces el número de página |
| `datos` | Lo mismo, en una dirección a un JSON o en una promesa: `{ indice, textos, paginas }` |

`crearLector` devuelve `abrir`, `cerrar`, `ir(destino)`, `nota(texto)`, `ponerIdioma`, `ponerTema`, `ponerAspecto({ papel, imagenesEnColor })` y,
para consultar, `abierto`, `lugar` y `ventana`.

## Teclado

Flechas izquierda y derecha, RePág y AvPág, pasan la página; Inicio y Fin; arriba, abajo y espacio, desplazan; `+`, `-` y `0`, el tamaño;
Ctrl+F, buscar; Escape, cerrar.

## Lo que tiene que cumplir tu web

- **Navegadores.** Se prueba en las versiones actuales de Chromium, Firefox y WebKit (Safari).
- **Archivos de otra web.** Esa web tiene que permitirlo (cabecera `Access-Control-Allow-Origin`). Si no, el lector lo dice y da el enlace.
- **Tipos.** El servidor debe enviar los `.mjs` como `text/javascript`.
- **Política de seguridad (CSP).** Si tu web tiene una, necesita `script-src 'self'`, `worker-src 'self' blob:`, `style-src 'self' 'unsafe-inline'`, y `blob:` y
  `data:` en `img-src`, `font-src` y `media-src`: un EPUB lleva sus estilos y sus imágenes dentro.

Un EPUB o un Markdown pueden venir de cualquiera, así que se limpian y se enseñan en un marco aislado que no ejecuta programas ni pide nada a internet.

## Markdown

Se abren los archivos `.md` y `.markdown`: títulos (de ellos sale el índice), listas, tablas, tareas, código, citas y notas al pie.

- **Fórmulas**, en LaTeX: `$…$` o `\(…\)` en el texto; `$$…$$`, `\[…\]`, `\begin{…}` o un bloque `math`, aparte. La química, con `\ce{…}`, y las unidades, con `\pu{…}`.
  Las dibuja MathJax, que solo se carga si el documento lleva alguna (unos 600 kB). Si una está mal escrita, sale su código.
- **Imágenes**: las que están en la misma web que el documento. De las de otras webs queda un enlace, para no pedir nada a terceros.
- **Título, autoría y lengua**: se toman de los datos del principio (`title`, `author`, `lang`), si los lleva.

## Lo que no hace

- Libros con protección anticopia (DRM). Lo avisa.
- Libros que se leen de derecha a izquierda o en vertical.
- Seleccionar el texto con el ratón.
- Fórmulas escritas en LaTeX dentro de un EPUB (las que van en MathML sí).

## Ponerlo al día

```bash
node herramientas/actualizar.mjs ../mi-web/lector     # copia o actualiza
node herramientas/actualizar.mjs --mirar              # qué webs van atrasadas
```

Sin decir carpeta, actualiza las que estén en `webs.json`, una lista de carpetas: `["../mi-web/lector"]`. Si en una web se ha tocado el lector, avisa
y no lo pisa. Por eso conviene que lo propio vaya en tus estilos y en las opciones, no dentro de `lector/`.

## Pruebas

`npm install`, `npx playwright install` y `npm run comprobar`. Cómo está hecho, en [docs/arquitectura.md](docs/arquitectura.md); por qué, en [docs/adr](docs/adr/).

## Licencias

- El código: © 2026 Juan José de Haro, [MIT](LICENSE). La documentación, [CC BY-SA 4.0](LICENSE-CONTENIDOS).
- [PDF.js](https://mozilla.github.io/pdf.js/), de Mozilla: Apache 2.0 (`lector/pdfjs/LICENSE`). [Marked](https://marked.js.org): MIT (`lector/marked/LICENSE`). [MathJax](https://www.mathjax.org): Apache 2.0 (`lector/mathjax/LICENSE`). Iconos de [Lucide](https://lucide.dev): ISC.
- Ejemplos: *Lazarillo de Tormes*, edición de [Project Gutenberg](https://www.gutenberg.org/ebooks/320); y *[Artificial intelligence in science
  education: global insights and future directions](https://doi.org/10.1186/s43031-026-00154-2)*, de Peng He y Joseph Krajcik,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es).

Programado con IA (Claude Opus 5.6, de Anthropic) y comprobado con pruebas automáticas en Chromium, Firefox y WebKit.
