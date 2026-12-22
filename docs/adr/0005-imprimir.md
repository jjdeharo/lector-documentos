# ADR 5. Imprimir: cada motor prepara su página de papel

Diciembre de 2026.

**Contexto.** Juan José de Haro pidió que desde el lector se pudiera imprimir, para quitar de la ficha de la Escuela Bilateria los enlaces al PDF y al EPUB: el documento se comparte, se descarga y se imprime desde el lector.

**Decisión.** Un botón «Imprimir» junto a «Descargar», que se quita como los demás (`botones: { imprimir: false }`). Cada motor prepara una página para el papel (`paraImprimir`) e `imprimir.js` la manda al cuadro de impresión del navegador:

- **PDF**: cada página, dibujada con PDF.js a 150 puntos por pulgada y del tamaño que tiene en el papel. Es lo que hace el visor de PDF de Firefox al imprimir.
- **EPUB y Markdown**: todos los capítulos seguidos, ya limpios, cada uno en su página, con los estilos del libro detrás de unos de papel (blanco, márgenes, letra de libro).
- En un ordenador se imprime desde un marco escondido, sin programas, igual que los capítulos (ADR 3), con `allow-modals`, que es lo que deja abrir el cuadro. En un móvil o una tableta (`pointer: coarse`), desde una pestaña nueva.

**Por qué.**

- Imprimir el PDF original dentro de un marco solo funciona en Chrome de ordenador: Firefox no deja llamar al visor desde fuera, y los móviles descargan el PDF en vez de enseñarlo. Dibujado por PDF.js sale igual en todos.
- En los móviles, imprimir un marco imprime la página entera que lo contiene. La pestaña se abre al pulsar, antes de esperar nada, porque si no el navegador la bloquea; si aun así la bloquea, se usa el marco.
- La página de papel lleva su propia política de seguridad: solo imágenes, letras y estilos que trae dentro.

**Cómo se comprobó.** `npm run comprobar` imprime un PDF, un EPUB y un Markdown en Chromium, Firefox y WebKit, en ordenador y en móvil, y mira que lleguen todas las páginas o capítulos, las imágenes y las fórmulas, sin programas. En Firefox con pantalla, el cuadro de impresión sale con las 37 páginas de un PDF y con un EPUB entero, portada incluida. Lo que sale en papel se miró en un PDF hecho con Chromium.

**Consecuencias.** Un PDF largo tarda en prepararse (unas décimas por página) y ocupa memoria mientras dura: el aviso dice cuánto falta, y cerrar el lector lo para. El texto de un PDF impreso es una imagen de 150 puntos por pulgada, como en Firefox. Un EPUB sale con la letra y los márgenes del papel, no con los de la pantalla. Lo preparado se suelta un minuto después de imprimir, o al cerrar la pestaña en el móvil.
