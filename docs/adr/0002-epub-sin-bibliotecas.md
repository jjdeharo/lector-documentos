# ADR 2. El EPUB, sin bibliotecas ajenas

Diciembre de 2026.

**Contexto.** Un EPUB es un ZIP con páginas web dentro. Lo habitual es usar epub.js y JSZip.

**Decisión.** Se lee con lo que trae el navegador: `DecompressionStream` para el ZIP, `DOMParser` para el libro y las columnas de CSS para las páginas. Son unas 650 líneas.

**Por qué.** Los dos formatos comparten barra, gestos, búsqueda y forma de recordar el sitio, y para eso el motor tenía que ser propio. Además se controla lo que un libro puede hacer.

**Consecuencias.** Quedan fuera el ZIP64, los libros con protección, la lectura de derecha a izquierda y la vertical.
