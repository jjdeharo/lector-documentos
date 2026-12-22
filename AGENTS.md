# Lector de documentos: instrucciones para agentes

`CLAUDE.md` y `GEMINI.md` son enlaces a este archivo. Antes de cambiar algo, lee [docs/arquitectura.md](docs/arquitectura.md) y los [ADR](docs/adr/).

- Es para cualquier web: en `lector/` no entra nada propio de una (ni su nombre, ni sus colores, ni su forma de guardar). Eso va en opciones o en variables `--lector-*`.
- Las variables, las opciones, lo que recibe `abrir` y el formato de `estado` son públicos: hay lecturas guardadas con él. Si cambian, se conserva lo anterior o se sube la versión mayor y se dice en el CHANGELOG.
- Los textos, en los cinco idiomas de `lector/textos.js`. Los de la página de presentación, en `demostracion.js`.
- Todo lo que venga de un EPUB o de un Markdown pasa por la limpieza de `libro-epub.js`. Nunca `allow-scripts` en el marco (ADR 3).
- Sin dependencias en lo que se publica y sin compilar. Playwright y axe son solo para las pruebas.
- Tras un cambio: `npm run comprobar` (acepta el nombre de un navegador; los tres a la vez tardan menos de un minuto). Si es algo que se ve, además se mira en móvil estrecho (317 px), en claro y en oscuro.
- Al sacar versión: `VERSION` en `lector/lector.js`, `package.json` y CHANGELOG; después, `node herramientas/actualizar.mjs`, y en cada web, sus pruebas.
- Las copias que llevan las webs no se editan allí: el cambio se hace aquí.
- El repositorio no lleva nada personal. `webs.json` no se sube.
