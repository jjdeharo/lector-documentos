// SPDX-License-Identifier: MIT
// Lector de documentos: abre un PDF o un EPUB encima de cualquier página web. Cómo se usa, en README.md; cómo está hecho, en
// docs/arquitectura.md.
//
//   import { crearLector } from './lector/lector.js';
//   const lector = crearLector({ idioma: 'es' });
//   lector.abrir({ archivo: 'libros/mi-libro.epub', titulo: 'Mi libro' });
//
// Este archivo es la ventana: barras, índice, búsqueda, aspecto, gestos y teclado. Lo que cambia de un formato a otro está en su
// motor (motor-pdf.js, motor-epub.js y motor-md.js), que solo se pide al abrir el primer documento de ese formato.
import { svg } from './iconos.js';
import { TEXTOS } from './textos.js';
import { buscadorDeSerie } from './texto.js';
import { imprimir } from './imprimir.js';

export const VERSION = '1.3.1';
const MOTORES = { pdf: () => import('./motor-pdf.js'), epub: () => import('./motor-epub.js'), md: () => import('./motor-md.js') };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const oscuroElSistema = matchMedia('(prefers-color-scheme: dark)');
const MESES_GUARDADO = 13;

// La hoja de estilos se pone sola, una vez, si la página no la trae ya
let estilos = null;
function ponerEstilos() {
  const url = new URL('lector.css', import.meta.url).href;
  return (estilos ??= new Promise((ya) => {
    if ([...document.styleSheets].some((x) => x.href?.split('?')[0] === url)) { ya(); return; }
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = url; l.onload = l.onerror = () => ya();
    document.head.prepend(l); // delante, para que mande lo que diga la web
  }));
}

export function crearLector(opciones = {}) {
  const O = {
    ventana: null,            // un <dialog> de la página; si no se da, se crea
    idioma: document.documentElement.lang || 'es',
    textos: {},               // textos que cambian: { cerrar: 'Volver' } o { es: {…}, ca: {…} }
    tema: 'sistema',          // 'claro', 'oscuro', 'sistema' o una función que devuelva uno de los dos primeros
    modo: 'libro',            // 'libro' o 'seguida', la primera vez
    imagenesEnColor: true,    // en la página oscura
    rueda: 'pasa',            // en el modo libro, la rueda del ratón 'pasa' la página o 'amplia'
    botones: {},              // { indice, info, buscar, aspecto, imprimir, descargar, ampliar }: false para quitarlo
    volver: null,             // { texto, titulo, alPulsar }: un botón más, al principio de la barra
    buscador: buscadorDeSerie,
    recordar: false,          // guardar en este navegador por dónde se va (true o el nombre con que se guarda)
    completo: false,          // bajar el PDF entero y no por partes
    alCambiar: null, alAspecto: null, alAbrir: null, alCerrar: null, alFallar: null,
    ...opciones,
  };
  const ventana = O.ventana || document.body.appendChild(document.createElement('dialog'));
  ventana.classList.add('lector-documentos');
  ventana.setAttribute('aria-labelledby', 'lector-titulo');
  ponerEstilos();

  const $ = (s) => ventana.querySelector(s), $$ = (s) => [...ventana.querySelectorAll(s)];
  const lengua = () => { const l = String(O.idioma).slice(0, 2).toLowerCase(); return TEXTOS[l] ? l : 'es'; };
  // Un texto en el idioma de la página. Los que cambian con el formato llevan su nombre detrás: bajar_pdf, bajar_epub. Un Markdown toma los
  // del EPUB, que se lee igual, si no tiene uno propio
  function T(clave, ...datos) {
    const l = lengua(), tipos = motor ? [`${clave}_${motor.tipo}`, motor.tipo === 'md' && clave + '_epub'] : [], suyos = [O.textos[l], O.textos, TEXTOS[l], TEXTOS.es];
    for (const k of [...tipos, clave]) for (const t of suyos) { const v = k && t?.[k]; if (typeof v === 'string') return v; if (typeof v === 'function') return v(...datos); }
    return clave;
  }

  // --- El estado: lo que se está leyendo ---
  let motor = null, D = null, listo = false, turno = 0, modo = O.modo, papel = '', temaDePapel = '', enColor = O.imagenesEnColor;
  let foco = null;
  const mesa = () => $('.lec-mesa'), caja = () => $('.lec');
  const hay = (b) => O.botones[b] !== false;

  // --- La ventana: se monta cada vez que se abre un documento, en el idioma de la página ---
  const boton = (clase, icono, clave, texto = '', mas = '') => `<button type="button" class="lec-b ${clase}" title="${esc(T(clave))}"${texto ? '' : ` aria-label="${esc(T(clave))}"`}${mas}>${svg(icono)}${texto ? `<span>${esc(T(texto))}</span>` : ''}</button>`;
  function montar() {
    ventana.innerHTML = `<div class="lec" tabindex="-1">
  <div class="lec-barra">
    ${O.volver ? `<button type="button" class="lec-b lec-volver" title="${esc(O.volver.titulo || O.volver.texto)}">${svg('volver')}<span>${esc(O.volver.texto)}</span></button>` : ''}
    ${hay('indice') ? boton('lec-a-indice', 'indice', 'indice_t', 'indice', ' aria-expanded="false"') : ''}
    <h2 id="lector-titulo"></h2>
    ${hay('info') ? boton('lec-a-info', 'info', 'info', '', ' aria-expanded="false"') : ''}
    ${hay('buscar') ? `<div class="lec-buscar" role="search" aria-label="${esc(T('buscar'))}">${svg('buscar')}<input type="search" aria-label="${esc(T('buscar'))}" placeholder="${esc(T('buscar'))}" autocomplete="off" spellcheck="false" enterkeyhint="search"><span class="lec-cuantas" role="status"></span>
      ${boton('lec-acierto-ant', 'izq', 'acierto_ant', '', ' hidden')}${boton('lec-acierto-sig', 'der', 'acierto_sig', '', ' hidden')}</div>
    ${boton('lec-a-buscar', 'buscar', 'buscar', '', ' aria-expanded="false"')}` : ''}
    ${hay('aspecto') ? boton('lec-a-aspecto', 'aspecto', 'aspecto_t', 'aspecto', ' aria-expanded="false"') : ''}
    ${hay('imprimir') ? boton('lec-imprimir', 'imprimir', 'imprimir') : ''}
    ${hay('descargar') ? boton('lec-bajar', 'bajar', 'bajar') : ''}
    ${hay('ampliar') ? boton('lec-ampliar', 'ampliar', 'ampliar') : ''}
    ${boton('lec-cerrar', 'cerrar', 'cerrar')}
  </div>
  <div class="lec-aspecto" role="group" aria-label="${esc(T('aspecto_t'))}" hidden>
    <div class="lec-papel"><button type="button" data-papel="claro">${svg('sol')}${esc(T('clara'))}</button><button type="button" data-papel="oscuro">${svg('luna')}${esc(T('oscura'))}</button></div>
    <label class="lec-color"><input type="checkbox"${enColor ? ' checked' : ''}><span>${esc(T('imagenes'))}<small>${esc(T('imagenes_t'))}</small></span></label>
  </div>
  ${hay('info') ? `<div class="lec-info" role="group" aria-label="${esc(T('info'))}" tabindex="-1" hidden></div>` : ''}
  <aside class="lec-indice" aria-label="${esc(T('indice'))}" hidden>
    <div class="lec-pestanas"><div role="tablist"><button type="button" role="tab" id="lec-tab-indice" aria-controls="lec-entradas">${esc(T('indice'))}</button>${motor.miniaturas ? `<button type="button" role="tab" id="lec-tab-paginas" aria-controls="lec-miniaturas">${esc(T('paginas'))}</button>` : ''}</div>${boton('lec-cerrar-indice', 'cerrar', 'indice_x')}</div>
    <div id="lec-entradas" role="tabpanel" aria-labelledby="lec-tab-indice"></div>
    ${motor.miniaturas ? '<div id="lec-miniaturas" role="tabpanel" aria-labelledby="lec-tab-paginas" hidden></div>' : ''}
  </aside>
  <div class="lec-mesa" tabindex="0"><div class="lec-marco"><div class="lec-hoja"></div></div></div>
  <p class="lec-aviso" role="status"></p>
  <p class="lec-nota" role="status" hidden></p>
  ${boton('lec-pasar lec-ant', 'izq', 'ant')}${boton('lec-pasar lec-sig', 'der', 'sig')}
  ${boton('lec-reducir', 'reducir', 'reducir')}
  <div class="lec-pie">
    <input type="number" inputmode="numeric" aria-label="${esc(T('ir'))}"><span class="lec-total"></span><i></i>
    ${boton('lec-menos', 'menos', 'menos')}<button type="button" class="lec-b lec-cien" title="${esc(T('cien'))}">100 %</button>${boton('lec-mas', 'mas', 'mas')}<i></i>
    <div class="lec-modos" role="group" aria-label="${esc(T('modo'))}">${['libro', 'seguida'].map((m) => `<button type="button" data-modo="${m}" title="${esc(T(m + '_t'))}">${svg(m)}<span>${esc(T(m))}</span></button>`).join('')}</div>
  </div>
</div>`;
  }
  const avisar = (html) => { const a = $('.lec-aviso'); a.innerHTML = html; a.hidden = !html; };
  // Una nota breve, que se va sola o al tocarla
  let notaT = 0;
  function nota(texto, ms = 5000) {
    const a = $('.lec-nota');
    if (!a) return;
    a.textContent = texto; a.hidden = false; a.onclick = () => { a.hidden = true; };
    clearTimeout(notaT); notaT = setTimeout(() => { a.hidden = true; }, ms);
  }

  // --- Por dónde se va, si se pide que el lector lo recuerde (opción «recordar») ---
  const LUGAR = typeof O.recordar === 'string' ? O.recordar : 'lector-documentos';
  function guardadas() {
    let a = {};
    try { a = JSON.parse(localStorage.getItem(LUGAR)) || {}; } catch { /* sin nada guardado */ }
    const limite = Date.now() - MESES_GUARDADO * 30.4 * 864e5;
    for (const [k, v] of Object.entries(a)) if (!(v?.dia > limite)) delete a[k];
    return a;
  }
  function guardar(estado) {
    const a = guardadas();
    delete a[D.id]; a[D.id] = { ...estado, dia: Date.now() }; // la última, al final
    try { localStorage.setItem(LUGAR, JSON.stringify(a)); } catch { /* vale para esta visita */ }
  }

  // --- Abrir ---
  async function abrir(documento) {
    const suTurno = ++turno, ajeno = () => suTurno !== turno;
    soltar(); foco = ventana.open ? foco : document.activeElement;
    D = { id: '', titulo: '', lengua: '', estado: null, destino: null, buscar: '', nombre: '', ...documento };
    if (!D.id) D.id = typeof D.archivo === 'string' ? D.archivo : D.archivo?.name || D.titulo;
    let archivo = D.archivo, tipo = D.tipo || tipoPorNombre(archivo?.name || archivo);
    const texto = (html) => { ventana.innerHTML = `<div class="lec lec-suelto"><p class="lec-aviso" id="lector-titulo" role="status">${html}</p>${boton('lec-cerrar', 'cerrar', 'cerrar')}</div>`; $('.lec-cerrar').onclick = () => cerrar(true); ponerPapel(); };
    texto(esc(T('abriendo')));
    await ponerEstilos();
    if (ajeno()) return;
    if (!ventana.open) ventana.showModal();
    try {
      // Sin extensión que lo diga, se mira cómo empieza el archivo
      if (typeof archivo !== 'string' || tipo !== 'pdf') archivo = await enMemoria(archivo);
      if (ajeno()) return;
      tipo ||= tipoPorDentro(archivo);
      if (!MOTORES[tipo]) throw new Error('Formato no admitido');
      const { default: hacer } = await MOTORES[tipo]();
      if (ajeno()) return;
      motor = { tipo, miniaturas: tipo === 'pdf' }; montar();
      const suCaja = caja();
      motor = hacer({ mesa: mesa(), marco: $('.lec-marco'), hoja: $('.lec-hoja'), caja: suCaja, T, quieto, alDia, tecla });
      conectar(); ponerPapel(); colocarPie(); avisar(esc(T('abriendo')));
      $('#lector-titulo').textContent = D.titulo; $('#lector-titulo').lang = D.lengua;
      suCaja.focus({ preventScroll: true });
      const datos = await (D.datos ? Promise.resolve(typeof D.datos === 'string' ? fetch(D.datos).then((r) => (r.ok ? r.json() : null)) : D.datos).catch(() => null) : null);
      if (ajeno()) return;
      await motor.abrir({ archivo, lengua: D.lengua, direccion: typeof D.archivo === 'string' ? new URL(D.archivo, document.baseURI).href : '', completo: O.completo, indice: datos?.indice || D.indice, textos: datos?.textos || D.textos, paginas: datos?.paginas || D.paginas });
      if (ajeno()) return;
      if (!D.titulo) $('#lector-titulo').textContent = motor.titulo?.() || String(D.id).split('/').pop();
      const todas = O.recordar ? guardadas() : {}, antes = D.estado || todas[D.id] || {};
      const suModo = antes.m || Object.values(todas).at(-1)?.m || modo;
      avisar(''); suCaja.classList.add('lista'); listo = true;
      const num = $('.lec-pie input'), { total } = motor.lugar(), como = motor.porPaginas ? '_pdf' : '_epub';
      $('.lec-total').textContent = T('total' + como, total);
      num.min = motor.porPaginas ? 1 : 0; num.max = total; num.setAttribute('aria-label', T('ir' + (motor.porPaginas ? '' : '_epub')));
      marcarModo(suModo);
      if (D.buscar && $('.lec-buscar')) $('.lec-buscar input').value = D.buscar;
      await motor.empezar({ ...antes, m: suModo }, D.destino);
      if (ajeno()) return;
      alDia();
      // En un EPUB, lo buscado puede quedar más allá de lo que cabe en la pantalla: se va hasta ello
      if (D.buscar) buscar().then(() => { if (!ajeno() && D.destino != null) motor.acercar?.(); });
      O.alAbrir?.(D);
    } catch (error) {
      if (ajeno()) return;
      if (!O.alFallar) console.warn('Lector de documentos:', error);
      const baja = typeof D.archivo === 'string' ? ` <a href="${esc(D.archivo)}" target="_blank" rel="noopener">${esc(T('fuera'))}</a>` : '';
      texto(esc(T(error?.protegido ? 'protegido' : 'no_abre')) + baja);
      O.alFallar?.(error, D);
    }
  }
  const tipoPorNombre = (n) => (typeof n === 'string' ? /\.(pdf|epub|md|markdown)(?=$|[?#])/i.exec(n)?.[1].toLowerCase().replace('markdown', 'md') : '') || '';
  const tipoPorDentro = (b) => { const s = String.fromCharCode(...new Uint8Array(b, 0, Math.min(1024, b.byteLength))); return s.includes('%PDF') ? 'pdf' : s.startsWith('PK') ? 'epub' : ''; };
  async function enMemoria(a) {
    if (a instanceof ArrayBuffer) return a;
    if (ArrayBuffer.isView(a)) return a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength);
    if (a instanceof Blob) return a.arrayBuffer();
    const r = await fetch(a);
    if (!r.ok) throw new Error(`${r.status} ${a}`);
    return r.arrayBuffer();
  }
  function soltar() {
    if (listo) contar();
    listo = false; ultimo = null; clearTimeout(contarT); clearTimeout(tBusca); cancelAnimationFrame(inercia); vigiaMini?.disconnect(); vigiaMini = null;
    motor?.cerrar?.(); motor = null;
  }
  // Se recoge en el acto, sin esperar al aviso del navegador: si no, llegaría cuando ya se está abriendo otro documento
  let cerrandoYo = 0, conBoton = false;
  function cerrar(boton = false) {
    conBoton = boton === true;
    if (ventana.open) { contar(); cerrandoYo++; ventana.close(); }
    recoger();
  }
  function recoger() {
    if (!D) return;
    const era = D;
    turno++;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    soltar(); ventana.replaceChildren(); D = null;
    if (foco?.isConnected) foco.focus({ preventScroll: true });
    foco = null; O.alCerrar?.(era, conBoton); conBoton = false;
  }
  ventana.addEventListener('close', () => { if (cerrandoYo) cerrandoYo--; else recoger(); });

  // --- Al moverse: los botones, el índice y lo que se cuenta a la web ---
  let contarT = 0, ultimo = null;
  function alDia() {
    if (!listo) return;
    const v = motor.lugar(), campo = $('.lec-pie input');
    if (document.activeElement !== campo) campo.value = v.numero;
    $('.lec-ant').disabled = v.principio; $('.lec-sig').disabled = v.final;
    $('.lec-cien').textContent = v.zoom + ' %';
    $('.lec-menos').disabled = motor.zoomActual() <= motor.minimo; $('.lec-mas').disabled = motor.zoomActual() >= motor.maximo;
    marcarIndice();
    clearTimeout(contarT); contarT = setTimeout(contar, 300);
  }
  function contar() {
    clearTimeout(contarT);
    if (!listo) return;
    const estado = motor.estado();
    // Si la web ya ha cerrado la ventana, el punto exacto de la página no se puede medir: vale el último
    if (!mesa().clientWidth) Object.assign(estado, { x: ultimo?.x, y: ultimo?.y });
    ultimo = estado;
    if (O.recordar) guardar(estado);
    O.alCambiar?.({ id: D.id, estado, ...motor.lugar() }, D);
  }

  function marcarModo(m) {
    modo = m === 'seguida' ? 'seguida' : 'libro';
    caja().classList.toggle('seguida', modo === 'seguida');
    for (const b of $$('.lec-modos button')) b.setAttribute('aria-pressed', String(b.dataset.modo === modo));
  }
  function cambiarModo(m) { if (m === modo || !listo) return; marcarModo(m); motor.ponerModo(modo); }

  // --- El índice y las páginas en miniatura ---
  let vigiaMini = null;
  function verIndice(si) {
    const panel = $('.lec-indice');
    panel.style.top = $('.lec-barra').offsetHeight + 'px';
    panel.hidden = !si; $('.lec-a-indice')?.setAttribute('aria-expanded', String(si));
    if (si) pestana(motor.indice().length || !motor.miniaturas ? 'indice' : 'paginas');
    else if (panel.contains(document.activeElement)) $('.lec-a-indice')?.focus();
  }
  function pestana(cual) {
    if (!listo) return;
    for (const x of ['indice', 'paginas']) { const t = $('#lec-tab-' + x); if (!t) continue; t.setAttribute('aria-selected', String(x === cual)); t.tabIndex = x === cual ? 0 : -1; }
    const e = $('#lec-entradas'), m = $('#lec-miniaturas'), indice = motor.indice();
    e.hidden = cual !== 'indice'; if (m) m.hidden = cual !== 'paginas';
    if (cual === 'indice' && !e.childElementCount) {
      const entrada = (i, n, t, rotulo, l = '') => `<button type="button" class="n${n}" data-i="${i}"><span${l && ` lang="${esc(l)}"`}>${esc(t)}</span><small>${esc(rotulo)}</small></button>`;
      e.innerHTML = indice.length ? (motor.tipo === 'pdf' && indice[0].p > 1 ? entrada(-1, 1, T('principio'), '1') : '')
        + indice.map((x, i) => entrada(i, x.n, x.t, motor.rotuloDe(x), D.lengua || motor.lengua?.())).join('') : `<p>${esc(T('sin_indice'))}</p>`;
      const suyo = motor;
      motor.situarIndice?.().then((hay) => {
        if (hay && motor === suyo) for (const b of e.querySelectorAll('button')) if (indice[b.dataset.i]) b.querySelector('small').textContent = motor.rotuloDe(indice[b.dataset.i]);
      });
    }
    if (cual === 'paginas' && !m.childElementCount) {
      m.style.setProperty('--forma', motor.forma().toFixed(3));
      m.innerHTML = Array.from({ length: motor.lugar().total }, (_, i) => `<button type="button" data-p="${i + 1}" aria-label="${esc(T('pagina', i + 1))}"><span class="lec-mini"></span>${i + 1}</button>`).join('');
      vigiaMini = new IntersectionObserver((es) => {
        for (const { target: b, isIntersecting } of es) if (isIntersecting) { vigiaMini?.unobserve(b); motor?.miniatura(+b.dataset.p).then((c) => b.firstChild.append(c), () => {}); }
      }, { root: m, rootMargin: '300px 0px' });
      for (const b of m.children) vigiaMini.observe(b);
    }
    marcarIndice(true);
  }
  function marcarIndice(centrar) {
    if (!listo || $('.lec-indice').hidden) return;
    const aqui = motor.enIndice(), vistas = motor.lugar().vistas || [];
    for (const b of $$('#lec-entradas button')) b.toggleAttribute('aria-current', aqui >= 0 && +b.dataset.i === aqui);
    for (const b of $$('#lec-miniaturas button')) b.toggleAttribute('aria-current', vistas.includes(+b.dataset.p));
    if (centrar) $('.lec-indice [role=tabpanel]:not([hidden]) [aria-current]')?.scrollIntoView({ block: 'center' });
  }

  // --- Buscar ---
  let tBusca = 0;
  async function buscar() {
    clearTimeout(tBusca);
    if (!listo) return;
    const texto = $('.lec-buscar input')?.value.trim() || '', como = texto.length >= 2 ? O.buscador(texto) : null;
    if (como) $('.lec-cuantas').textContent = '…';
    const n = await motor.buscar(como);
    if (n === null || !listo) return;
    $('.lec-cuantas').textContent = como ? (n ? T('aciertos', n) : T('nada')) : '';
    for (const b of ['.lec-acierto-ant', '.lec-acierto-sig']) { $(b).disabled = !n; $(b).hidden = !como; }
  }
  // El buscador, en las pantallas estrechas, se despliega
  function verBuscar(si) {
    if (!$('.lec-buscar')) return;
    caja().classList.toggle('buscando', si); $('.lec-a-buscar').setAttribute('aria-expanded', String(si));
    $('.lec-indice').style.top = $('.lec-barra').offsetHeight + 'px';
    if (si) $('.lec-buscar input').focus();
  }

  // --- El aspecto: la página sigue el tema de la web hasta que se elige aquí; al cambiar el tema, vuelve a seguirlo ---
  function ponerPapel() {
    const c = caja();
    if (!c) return;
    const t = typeof O.tema === 'function' ? O.tema() : O.tema, tema = t === 'oscuro' || (t === 'sistema' && oscuroElSistema.matches) ? 'oscuro' : 'claro';
    if (temaDePapel !== tema) { if (temaDePapel) papel = ''; temaDePapel = tema; }
    const p = papel || tema, antes = c.className;
    ventana.classList.toggle('tema-oscuro', tema === 'oscuro'); ventana.classList.toggle('pagina-oscura', p === 'oscuro'); c.classList.toggle('oscura', p === 'oscuro'); c.classList.toggle('en-color', enColor);
    for (const b of $$('.lec-papel button')) b.setAttribute('aria-pressed', String(b.dataset.papel === p));
    if ($('.lec-color')) $('.lec-color').hidden = p !== 'oscuro';
    if (listo && antes !== c.className) motor.tema();
  }
  oscuroElSistema.addEventListener('change', ponerPapel);
  const contarAspecto = () => O.alAspecto?.({ papel: papel || null, tema: temaDePapel, imagenesEnColor: enColor });
  function verAspecto(si) {
    if (si) verInfo(false);
    desplegar($('.lec-aspecto'), $('.lec-a-aspecto'), si);
    if (si) $('.lec-papel [aria-pressed=true]').focus();
  }
  // Un panel, debajo de su botón y siempre dentro de la pantalla
  function desplegar(p, b, si) {
    if (!p) return;
    p.hidden = !si; b.setAttribute('aria-expanded', String(si));
    if (!si) return;
    const r = b.getBoundingClientRect(), v = caja().getBoundingClientRect();
    p.style.top = $('.lec-barra').offsetHeight + 6 + 'px';
    p.style.right = Math.max(8, Math.min(v.right - r.right, v.width - p.offsetWidth - 8)) + 'px';
  }

  // --- La información del documento: lo que ha dado la web y lo que dice el archivo. Lo que no se sabe no sale ---
  const nombreLengua = (l) => { try { const n = new Intl.DisplayNames([lengua(), 'es'], { type: 'language' }).of(l); return n[0].toUpperCase() + n.slice(1); } catch { return l; } };
  const peso = (b) => { const [n, u] = b < 1e6 ? [Math.max(1, Math.round(b / 1e3)), 'kB'] : [b / 1e6, 'MB']; return `${n.toLocaleString(lengua(), { maximumFractionDigits: 1 })} ${u}`; };
  async function verInfo(si) {
    const p = $('.lec-info'), b = $('.lec-a-info');
    if (!p || (!si && p.hidden)) return;
    if (!si) { desplegar(p, b, false); return; }
    if (!listo) return;
    verAspecto(false);
    if (!p.childElementCount) {
      const suyo = motor, d = D, x = await motor.informe(), licencia = typeof d.licencia === 'string' ? { texto: d.licencia } : d.licencia;
      if (motor !== suyo || D !== d) return;
      const bytes = d.archivo?.size || d.archivo?.byteLength || x.bytes, idioma = d.lengua || x.lengua;
      const filas = [['autoria', esc(d.autoria || x.autoria || '')], ['fecha', esc(d.fecha || '')], ['formato', motor.tipo === 'md' ? 'Markdown' : motor.tipo.toUpperCase()],
        ['paginas', x.paginas || ''], ['capitulos', x.capitulos || ''], ['tamano', bytes ? esc(peso(bytes)) : ''], ['idioma', idioma ? esc(nombreLengua(idioma)) : ''],
        ['licencia', !licencia ? '' : licencia.url ? `<a href="${esc(licencia.url)}" target="_blank" rel="noopener license">${esc(licencia.texto)}</a>` : esc(licencia.texto)]];
      p.innerHTML = `<h3${d.lengua ? ` lang="${esc(d.lengua)}"` : ''}>${esc($('#lector-titulo').textContent)}</h3><dl>${filas.filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(T(k))}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <div class="lec-info-botones">${hay('imprimir') ? `<button type="button" class="lec-imprimir-info">${svg('imprimir')}<span>${esc(T('imprimir'))}</span></button>` : ''}${hay('descargar') ? `<button type="button" class="lec-bajar-info">${svg('bajar')}<span>${esc(T('bajar'))}</span></button>` : ''}${d.enlace ? `<button type="button" class="lec-copiar">${svg('copiar')}<span role="status">${esc(T('copiar'))}</span></button>` : ''}</div>`;
      const bajar = p.querySelector('.lec-bajar-info'), copiar = p.querySelector('.lec-copiar');
      if (bajar) bajar.onclick = () => $('.lec-bajar').click();
      const papel = p.querySelector('.lec-imprimir-info');
      if (papel) papel.onclick = () => { verInfo(false); $('.lec-imprimir').click(); };
      if (copiar) copiar.onclick = async () => { const bien = await alPortapapeles(d.enlace); copiar.lastChild.textContent = bien ? T('copiado') : d.enlace; setTimeout(() => { copiar.lastChild.textContent = T('copiar'); }, bien ? 1800 : 15000); };
    }
    desplegar(p, b, true); p.focus({ preventScroll: true });
  }
  async function alPortapapeles(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch { /* sin permiso, a la antigua */ }
    const a = document.createElement('textarea'); a.value = texto; a.className = 'lec-oculto'; caja().append(a); a.select();
    const bien = document.execCommand('copy'); a.remove(); return bien;
  }

  // --- Ampliar la zona de lectura: sin barras y, donde el navegador lo deja, a pantalla completa ---
  function ampliar(si) {
    const c = caja();
    if (!c || c.classList.contains('max') === si) return;
    c.classList.toggle('max', si);
    if (si) (c.requestFullscreen || c.webkitRequestFullscreen)?.call(c)?.catch?.(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    $(si ? '.lec-reducir' : '.lec-ampliar')?.focus({ preventScroll: true });
    if (listo) motor.redimensionar();
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) ampliar(false); });
  // La barra de abajo sube a la de arriba si el título conserva sitio para leerse
  function colocarPie() {
    const pie = $('.lec-pie'), barra = $('.lec-barra');
    if (!pie) return;
    const arriba = innerWidth > 1000;
    caja().classList.toggle('pie-arriba', arriba);
    if (arriba) ($('.lec-a-info') || $('#lector-titulo')).after(pie); else caja().append(pie);
    if (arriba && $('#lector-titulo').clientWidth < 150) { caja().classList.remove('pie-arriba'); caja().append(pie); }
    $('.lec-indice').style.top = barra.offsetHeight + 'px';
  }
  let tMedida = 0, ancho = innerWidth;
  addEventListener('resize', () => {
    if (!ventana.open || !$('.lec-pie')) return;
    // El teclado del móvil, al buscar o escribir la página, no cambia el tamaño de lo que se lee
    if (innerWidth === ancho && ventana.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox])') && matchMedia('(pointer: coarse)').matches) return;
    ancho = innerWidth; colocarPie(); clearTimeout(tMedida);
    tMedida = setTimeout(() => { if (listo) motor.redimensionar(); }, 150);
  });

  // --- Los gestos, con el dedo o el ratón. Los eventos de la mesa llegan siempre aquí, también sobre un EPUB ---
  let inercia = 0;
  function gestos() {
    const M = mesa(), marco = $('.lec-marco'), dedos = new Map();
    let i = null, pinza = null, toque = 0, tToque = 0, movido = false, rueda = 0, cuadro = 0;
    const desliza = (vx, vy) => {
      const paso = () => { if (Math.abs(vx) < .02 && Math.abs(vy) < .02) return; M.scrollLeft -= vx * 16; M.scrollTop -= vy * 16; vx *= .95; vy *= .95; inercia = requestAnimationFrame(paso); };
      inercia = requestAnimationFrame(paso);
    };
    M.addEventListener('pointerdown', (e) => {
      cancelAnimationFrame(inercia);
      if (e.button > 0 || !listo) return;
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); movido = false;
      if (dedos.size === 1) i = { x: e.clientX, y: e.clientY, t: Date.now(), sl: M.scrollLeft, st: M.scrollTop, enHoja: e.target.closest('.lec-hoja'), enlace: e.target.closest('.lec-enlace'), lx: e.clientX, ly: e.clientY, lt: Date.now(), vx: 0, vy: 0 };
      if (dedos.size === 2) {
        const [a, b] = [...dedos.values()], r = marco.getBoundingClientRect(), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        pinza = { d: Math.hypot(a.x - b.x, a.y - b.y), cx, cy, f: 1 };
        marco.style.transformOrigin = `${cx - r.left}px ${cy - r.top}px`; i = null; movido = true;
      }
    });
    M.addEventListener('pointermove', (e) => {
      if (!listo) return;
      if (!dedos.has(e.pointerId)) { if (e.pointerType === 'mouse') { cancelAnimationFrame(cuadro); cuadro = requestAnimationFrame(() => M.classList.toggle('sobre-enlace', !!motor?.enlace?.(e.clientX, e.clientY))); } return; }
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinza && dedos.size === 2) {
        const [a, b] = [...dedos.values()], z = motor.zoomActual();
        pinza.f = Math.max(motor.minimo / z, Math.min(motor.maximo / z, Math.hypot(a.x - b.x, a.y - b.y) / pinza.d));
        marco.style.transform = `scale(${pinza.f})`; return;
      }
      if (!i) return;
      const dx = e.clientX - i.x, dy = e.clientY - i.y;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) movido = true;
      if (!motor.arrastra() || !movido) return;
      M.classList.add('arrastre'); M.scrollLeft = i.sl - dx; M.scrollTop = i.st - dy;
      const t = Date.now(), dt = Math.max(1, t - i.lt);
      i.vx = .7 * i.vx + .3 * (e.clientX - i.lx) / dt; i.vy = .7 * i.vy + .3 * (e.clientY - i.ly) / dt; i.lx = e.clientX; i.ly = e.clientY; i.lt = t;
    });
    const suelta = (e) => {
      if (!dedos.has(e.pointerId)) return;
      if (pinza) {
        const { f, cx, cy } = pinza;
        marco.style.transform = marco.style.transformOrigin = ''; pinza = null; dedos.clear(); i = null;
        if (listo && Math.abs(f - 1) > .03) motor.zoom(motor.zoomActual() * f, cx, cy);
        return;
      }
      dedos.delete(e.pointerId); M.classList.remove('arrastre');
      const x = i; i = null;
      if (!x || !listo || e.type === 'pointercancel') return;
      const dx = e.clientX - x.x, dy = e.clientY - x.y, ahora = Date.now(), fija = !motor.arrastra();
      if (fija && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) motor.siguiente(); else motor.anterior(); return; }
      if (movido) { if (!fija && e.pointerType !== 'mouse' && ahora - x.lt < 80 && !quieto()) desliza(x.vx, x.vy); return; }
      if (ahora - x.t > 400 || x.enlace) return;
      const salto = motor.enlace(e.clientX, e.clientY);
      if (salto) { salto(); return; }
      const pasa = () => { if (!listo || !fija || !x.enHoja) return; if (motor.ladoIzquierdo(e.clientX)) motor.anterior(); else motor.siguiente(); };
      if (!motor.dobleToque) { pasa(); return; }
      // Dos toques amplían ahí o devuelven el tamaño; uno, en una página, la pasa
      if (ahora - toque < 320) { toque = 0; clearTimeout(tToque); motor.ampliarEn(e.clientX, e.clientY); return; }
      toque = ahora; tToque = setTimeout(pasa, 330);
    };
    M.addEventListener('pointerup', suelta); M.addEventListener('pointercancel', suelta);
    M.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') suelta(e); });
    // Arrastrar desde un enlace no lo abre
    M.addEventListener('click', (e) => { if (movido && e.target.closest('.lec-enlace')) { e.preventDefault(); e.stopPropagation(); } }, true);
    M.addEventListener('wheel', (e) => {
      if (!listo) return;
      const conCtrl = e.ctrlKey || e.metaKey, seguida = modo === 'seguida';
      if (!conCtrl && (seguida || (O.rueda !== 'amplia' && motor.arrastra()))) return; // se desplaza como cualquier página
      e.preventDefault();
      if (!conCtrl && (O.rueda !== 'amplia' || !motor.dobleToque)) {
        const t = Date.now();
        if (Math.abs(e.deltaY) < 4 || t - rueda < 350) return;
        rueda = t; if (e.deltaY > 0) motor.siguiente(); else motor.anterior(); return;
      }
      motor.zoom(motor.zoomActual() * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .004), e.clientX, e.clientY);
    }, { passive: false });
    let raf = 0;
    M.addEventListener('scroll', () => { if (!listo) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!listo) return; motor.desplazado(); clearTimeout(contarT); contarT = setTimeout(contar, 300); }); }, { passive: true });
  }

  // --- Los botones ---
  function conectar() {
    const al = (s, f) => { const b = $(s); if (b) b.onclick = f; }, conMotor = (f) => () => { if (listo) f(); };
    al('.lec-cerrar', () => cerrar(true)); al('.lec-volver', () => { O.volver.alPulsar ? O.volver.alPulsar(D) : cerrar(); });
    al('.lec-a-indice', conMotor(() => verIndice($('.lec-indice').hidden))); al('.lec-cerrar-indice', () => verIndice(false));
    al('#lec-tab-indice', () => pestana('indice')); al('#lec-tab-paginas', () => pestana('paginas'));
    $('.lec-pestanas').onkeydown = (e) => {
      if (!motor.miniaturas || !e.target.matches('[role=tab]') || !/^Arrow(Left|Right)$/.test(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const x = e.target.id === 'lec-tab-indice' ? 'paginas' : 'indice'; pestana(x); $('#lec-tab-' + x).focus();
    };
    $('.lec-indice').addEventListener('click', (e) => {
      const b = e.target.closest('[data-p], [data-i]');
      if (!b) return;
      const i = +b.dataset.i;
      motor.ir(b.dataset.p ? +b.dataset.p : i < 0 ? 1 : motor.destinoDe(motor.indice()[i]));
      if (innerWidth < 1000) { verIndice(false); caja().focus({ preventScroll: true }); }
    });
    al('.lec-a-aspecto', () => verAspecto($('.lec-aspecto').hidden)); al('.lec-a-info', () => verInfo($('.lec-info').hidden));
    for (const b of $$('.lec-papel button')) b.onclick = () => { papel = b.dataset.papel === temaDePapel ? '' : b.dataset.papel; ponerPapel(); contarAspecto(); };
    $('.lec-color input').onchange = (e) => { enColor = e.target.checked; ponerPapel(); contarAspecto(); };
    caja().addEventListener('pointerdown', (e) => { if (!$('.lec-aspecto').hidden && !e.target.closest('.lec-aspecto, .lec-a-aspecto')) verAspecto(false); if (!e.target.closest('.lec-info, .lec-a-info')) verInfo(false); });
    al('.lec-a-buscar', () => verBuscar(!caja().classList.contains('buscando')));
    const campo = $('.lec-buscar input');
    if (campo) {
      campo.oninput = () => { clearTimeout(tBusca); tBusca = setTimeout(buscar, 250); };
      campo.onkeydown = async (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const d = e.shiftKey ? -1 : 1; await buscar(); if (listo) motor.acierto(d); };
      al('.lec-acierto-ant', conMotor(() => motor.acierto(-1))); al('.lec-acierto-sig', conMotor(() => motor.acierto(1)));
    }
    al('.lec-ant', conMotor(() => motor.anterior())); al('.lec-sig', conMotor(() => motor.siguiente()));
    al('.lec-ampliar', () => ampliar(true)); al('.lec-reducir', () => ampliar(false));
    al('.lec-menos', conMotor(() => motor.paso(-1))); al('.lec-mas', conMotor(() => motor.paso(1))); al('.lec-cien', conMotor(() => motor.normal()));
    for (const b of $$('.lec-modos button')) b.onclick = () => cambiarModo(b.dataset.modo);
    const num = $('.lec-pie input');
    num.onfocus = () => num.select(); num.onblur = () => { if (listo) num.value = motor.lugar().numero; };
    num.onchange = () => {
      const n = Math.round(+num.value), { total, numero } = motor.lugar();
      if (num.value !== '' && n >= +num.min && n <= total) { if (n !== numero) motor.ir(motor.porPaginas ? n : n + '%'); } else num.value = numero;
    };
    num.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); num.onchange(); caja().focus({ preventScroll: true }); } };
    // Imprimir: se prepara la página de papel (imprimir.js) y se dice cuánto falta. Cerrar el lector o abrir otro documento lo para
    al('.lec-imprimir', async () => {
      const b = $('.lec-imprimir'), suyo = motor;
      if (!listo || b.getAttribute('aria-disabled')) return;
      b.setAttribute('aria-disabled', 'true');
      const sigue = () => motor === suyo && ventana.open;
      try {
        await imprimir({ motor, titulo: $('#lector-titulo').textContent, lengua: D.lengua, sigue, avance: (x) => { if (sigue()) avisar(esc(T('preparando', x))); } });
      } catch (e) { if (sigue()) { avisar(esc(T('no_imprime'))); setTimeout(() => { if (sigue()) avisar(''); }, 4000); return; } }
      finally { b.removeAttribute('aria-disabled'); }
      if (sigue()) avisar('');
    });
    al('.lec-bajar', async () => {
      const b = $('.lec-bajar');
      if (!listo || b.getAttribute('aria-disabled')) return;
      b.setAttribute('aria-disabled', 'true');
      try {
        const a = document.createElement('a'), suyo = typeof D.archivo === 'string' ? D.archivo.split(/[?#]/)[0].split('/').pop() : D.archivo?.name;
        let nombre = D.nombre || suyo || 'documento';
        try { nombre = decodeURIComponent(nombre); } catch { /* se queda como está */ }
        if (tipoPorNombre(nombre) !== motor.tipo) nombre += '.' + motor.tipo;
        a.href = URL.createObjectURL(await motor.datos()); a.download = nombre;
        caja().append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
      } catch { if (typeof D?.archivo === 'string') open(D.archivo, '_blank', 'noopener'); }
      b.removeAttribute('aria-disabled');
    });
    gestos();
  }

  // --- El teclado. Escape cierra primero lo que esté abierto dentro ---
  function algoAbierto() {
    if (!$('.lec-aspecto')) return false;
    if (!$('.lec-aspecto').hidden) { verAspecto(false); $('.lec-a-aspecto').focus(); return true; }
    if ($('.lec-info') && !$('.lec-info').hidden) { verInfo(false); $('.lec-a-info').focus(); return true; }
    if (!$('.lec-indice').hidden) { verIndice(false); return true; }
    if ($('.lec-buscar') && document.activeElement === $('.lec-buscar input')) { verBuscar(false); mesa().focus({ preventScroll: true }); return true; }
    if (caja().classList.contains('max')) { ampliar(false); return true; }
    return false;
  }
  function tecla(e) {
    if (!caja()) return;
    const en = e.target, dentro = en.ownerDocument !== document; // desde el marco de un EPUB
    if (e.key === 'Escape') { if (algoAbierto()) { e.preventDefault(); e.stopPropagation(); } else if (dentro) cerrar(); return; }
    if (!listo) return;
    if ((e.ctrlKey || e.metaKey) && e.key === 'f' && $('.lec-buscar')) { e.preventDefault(); verBuscar(true); $('.lec-buscar input').select(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || en.matches('input') || en.closest('.lec-indice, .lec-info')) return;
    const M = mesa(), baja = { ArrowDown: 80, ArrowUp: -80 }[e.key] ?? (e.key === ' ' && !en.closest('button, a') ? M.clientHeight * .85 * (e.shiftKey ? -1 : 1) : 0);
    const hacer = { ArrowRight: motor.siguiente, PageDown: motor.siguiente, ArrowLeft: motor.anterior, PageUp: motor.anterior, Home: () => motor.ir(1), End: motor.fin, '+': () => motor.paso(1), '=': () => motor.paso(1), '-': () => motor.paso(-1), 0: motor.normal }[e.key];
    if (baja) { e.preventDefault(); if (motor.arrastra()) M.scrollBy({ top: baja }); else if (baja > 0) motor.siguiente(); else motor.anterior(); } else if (hacer) { e.preventDefault(); hacer(); }
  }
  ventana.addEventListener('cancel', (e) => { if (algoAbierto()) e.preventDefault(); });
  ventana.addEventListener('keydown', tecla);

  return {
    abrir, cerrar, nota,
    ir: (destino) => { if (listo && destino) motor.ir(destino); },
    ponerIdioma: (l) => { O.idioma = l; },            // vale desde el siguiente documento
    ponerTema: (t) => { if (t) O.tema = t; ponerPapel(); }, // sin nada, vuelve a mirar el de la web
    ponerAspecto: ({ papel: p, imagenesEnColor }) => { ponerPapel(); if (p !== undefined) papel = p || ''; if (imagenesEnColor !== undefined) enColor = imagenesEnColor; ponerPapel(); },
    get abierto() { return D; },
    get lugar() { return listo ? { ...motor.lugar(), estado: motor.estado() } : null; },
    ventana,
  };
}
export default crearLector;
