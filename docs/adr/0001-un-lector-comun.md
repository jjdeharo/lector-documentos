# ADR 1. Un lector común, copiado en cada web

Diciembre de 2026.

**Contexto.** La Sala de lectura y la Escuela Bilateria tenían cada una su lector de PDF. Habían nacido del mismo y ya casi no compartían líneas (17 de 419), así que cada mejora había que hacerla dos veces. Al
querer que los dos leyesen también EPUB, se decidió hacer uno solo, que además pueda usar cualquier otra web.

**Decisión.** El lector es un proyecto propio. Cada web lleva su copia de `lector/`, que pone `herramientas/actualizar.mjs`, y pone lo suyo desde fuera, con variables de CSS y opciones.

**Por qué no** cargarlo de una dirección común: un fallo o un cambio romperían todas las webs a la vez, y no funcionarían sin conexión. Tampoco como paquete de npm, que obligaría a compilar.

**Consecuencias.** Hay que ejecutar la orden tras cada versión. Si alguien toca la copia de una web, la orden lo nota y no la pisa.
