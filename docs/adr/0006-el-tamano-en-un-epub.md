# ADR 6. El tamaño, en un EPUB

Diciembre de 2026.

**Contexto.** Un EPUB no tiene páginas fijas. El botón del tamaño cambiaba solo la letra y la hoja seguía igual: en una pantalla de portátil, al 180 % quedaban dos columnas con unas 30 letras por renglón, grandes huecos entre palabras y sitio de sobra a los lados.

**Decisión.** Al subir el tamaño, la hoja se ensancha en la misma proporción hasta donde llegue la ventana. Las dos páginas se mantienen mientras en cada renglón quepan unas 40 letras; después, una sola. Por debajo del 100 % no cambia nada. Las palabras se parten con guion.

**Alternativas descartadas.** Ampliar la hoja entera, como en un PDF, obliga a desplazarse para leer cada renglón. Alinear a la izquierda al agrandar quita los huecos, pero cambia el aspecto del libro.

**Consecuencias.** Al cambiar el tamaño puede cambiar el número de páginas a la vista. La posición se guarda por letra del texto, así que el sitio no se pierde. Los guiones dependen de que el documento diga su idioma y del diccionario del navegador (la comprobación a la vista se hizo en Chromium y Firefox).
