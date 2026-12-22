# Cómo está hecho

| Archivo | Qué hace |
| --- | --- |
| `lector/auto.js` | Abre los enlaces con `data-lector`. La forma corta de usarlo |
| `lector/lector.js` | La ventana: barras, índice, búsqueda, aspecto, gestos y teclado. No sabe de formatos |
| `lector/motor-pdf.js` | Dibuja un PDF con PDF.js |
| `lector/motor-epub.js` | Reparte un EPUB en páginas o en una columna |
| `lector/libro-epub.js` | Abre el EPUB, lee su índice y limpia cada capítulo |
| `lector/motor-md.js`, `libro-md.js` | Convierten un Markdown en un libro en memoria y lo leen con el motor de los EPUB |
| `lector/marked/`, `mathjax/` | El intérprete de Markdown y el que dibuja las fórmulas. MathJax se prepara con `npm run mathjax`, desde `herramientas/mathjax-entrada.js` |
| `lector/imprimir.js` | Manda a imprimir la página de papel que prepara cada motor (ADR 5) |
| `lector/zip.js` | Lee un ZIP con lo que ya trae el navegador |
| `lector/texto.js` | Busca y saca el texto corrido de una página |
| `lector/textos.js`, `iconos.js`, `lector.css` | Los textos, los iconos y el aspecto |

Un motor solo se pide al abrir el primer documento de su formato. Un formato nuevo es otro motor con las mismas funciones: abrir, ir, siguiente, anterior, buscar, tamaño, lugar, estado y paraImprimir.

## La página de un EPUB

Cada capítulo va en un `iframe` con `srcdoc` y `sandbox` sin permiso para ejecutar. El modo libro usa las columnas de CSS: el capítulo se maqueta en columnas del ancho de la página y se corre de lado. En el
continuo, los marcos van uno debajo de otro; los lejanos solo ocupan su sitio, con un alto calculado, y al cargarse se compensa el desplazamiento para que lo que se lee no se mueva.

Los marcos no reciben el ratón ni el dedo (`pointer-events: none`): los gestos los atiende la ventana, igual que en un PDF, y el enlace que hay bajo el puntero se busca por coordenadas. Para el
teclado, cada enlace lleva encima otro invisible, `.lec-salto`, porque Safari no avisa de las teclas pulsadas dentro de un marco que no puede ejecutar nada.

**La posición** es `capítulo.letra` (`12.3450`): la letra número 3450 del texto del capítulo 12. No depende del tamaño de la pantalla ni de la letra, y por eso al cambiarlos se sigue en el mismo sitio. La
búsqueda usa la misma cuenta, así que el texto en que se busca tiene que ser el mismo que se enseña; una prueba lo comprueba.

**El porcentaje** reparte el libro según lo que ocupa cada capítulo en el archivo, sin tener que maquetarlo entero. Una web que necesite páginas (para citar o para sus resultados de búsqueda) puede dar dónde empieza cada una con `paginas`, y entonces se cuenta por ellas.

## Seguridad

Un EPUB es una web de origen desconocido. Tiene cuatro barreras: se quitan programas, formularios, marcos y atributos peligrosos; solo se cargan archivos que estén dentro del propio libro; el marco no puede ejecutar
nada, y lleva una política que solo admite `blob:` y `data:`. `pruebas/libros.mjs` hace un libro malicioso para comprobarlo.
