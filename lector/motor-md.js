// SPDX-License-Identifier: MIT
// Un Markdown se lee con el mismo motor que un EPUB: libro-md.js lo convierte en un libro
import motorEpub from './motor-epub.js';
import { abrirMarkdown } from './libro-md.js';

export default (casa) => motorEpub(casa, { tipo: 'md', mime: 'text/markdown', abrir: abrirMarkdown });
