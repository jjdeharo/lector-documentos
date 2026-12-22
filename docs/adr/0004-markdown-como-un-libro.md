# ADR 4. El Markdown se lee como un libro, y sus fórmulas las dibuja MathJax

Diciembre de 2026.

**Contexto.** Juan José de Haro pidió que el lector abriera Markdown y que se vieran bien las fórmulas de matemáticas y de química.

**Decisión.** Marked lo pasa a HTML y con él se hace en memoria un libro como los de un EPUB, que se lee con el mismo motor. Las fórmulas se dibujan como SVG con MathJax, fuera del marco del documento, y solo se carga si hay alguna.

**Por qué.**

- Un Markdown puede llevar HTML dentro: así pasa por la misma limpieza y el mismo marco aislado que un EPUB (ADR 3), y hereda índice, búsqueda, tamaño y página oscura.
- Un intérprete propio de Markdown fallaría en los casos raros. Marked ocupa 62 kB. Es la excepción al ADR 2, que sigue valiendo para el EPUB.
- MathML ocuparía menos, pero sin una tipografía matemática instalada, como en muchos móviles, sale mal. Un SVG se ve igual en todos y no ejecuta nada dentro del marco.
- MathJax se empaqueta sin variables globales, para no chocar con el que ya use la web. Las letras que no trae (á, ñ, ç) se miden con la tipografía del navegador.

**Consecuencias.** La carpeta pesa 1,8 MB más, que solo se descargan (unos 600 kB) con fórmulas. Lo escrito en una fórmula no se encuentra con el buscador; un lector de pantalla lee su LaTeX. Una fórmula muy larga se encoge hasta caber. Los diagramas de Mermaid salen como código.
