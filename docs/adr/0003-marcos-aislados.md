# ADR 3. Cada capítulo, en un marco aislado

Diciembre de 2026.

**Decisión.** Los capítulos van en `iframe` con `sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"`, sin `allow-scripts`, después de limpiarlos y con una política de seguridad propia.

**Por qué.** Los estilos del libro no pueden afectar a la web ni los de la web al libro. `allow-same-origin` hace falta para medir el texto y señalar lo buscado, y no es peligroso mientras el marco no pueda ejecutar: **no se deben
juntar nunca `allow-same-origin` y `allow-scripts`**.

**Comprobado** con un libro malicioso en Chromium, Firefox y WebKit: no ejecuta nada y no sale ninguna petición. Las pruebas encontraron un hueco en la limpieza, una dirección escondida en el CSS con letras escritas por su
código (`u\72l`), que la política ya paraba; se corrigió también en la limpieza.

**Consecuencias.** En WebKit no llegan las teclas pulsadas dentro del marco: de ahí los enlaces `.lec-salto` (arquitectura). La web que lo use necesita `style-src 'unsafe-inline'` si tiene política propia.
