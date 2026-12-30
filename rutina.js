'use strict';
// ---------- Su rutina, a su gusto ----------
// Lo que ella cambia va en una fila del Registro por día (id «rutina-AAAA-MM-DD», ejercicio «Nota»): la última manda y las
// anteriores quedan de historial. Mientras no cambie nada, la rutina sale de la pestaña «Rutina» del Sheet.
// { v, dias: [{ d, n, e: [{ j ejercicio, m músculo, s series, r repes, k salto }] }], nombres: { viejo: nuevo }, raiz: { nuevo: de siempre }, como: { ejercicio: parecido } }
// Los nombres se cambian al leer, sin reescribir lo ya apuntado en el Sheet.
const copiaDe = (x) => JSON.parse(JSON.stringify(x));
const ES_RUTINA = (f) => /^rutina-\d{4}-\d\d-\d\d$/.test(String(f[F.ID]));
const ES_AVISO = (f) => /^aviso-/.test(String(f[F.ID]));
let PROPIA = null;       // su última versión
let VERSIONES = [];      // [{ f, p }], de la más antigua a la más nueva
let RUTINA_HOJA = [];    // la del Sheet, la que le puso Cesarlópodo

const leerVersion = (t) => { try { const p = JSON.parse(t); return p && Array.isArray(p.dias) && p.dias.length ? { nombres: {}, raiz: {}, como: {}, ...p } : null; } catch (e) { return null; } };
const nombreActual = (ej) => (PROPIA && PROPIA.nombres[ej]) || ej;
const raizDe = (ej) => (PROPIA && PROPIA.raiz[ej]) || ej;

function filasDePropia(p) {
  return p.dias.flatMap((x, pos) => (x.e.length ? x.e : [{ j: '', m: '', s: 4, r: 8, k: 2.5 }]).map((e, i) => (
    { dia: x.d, nombre: x.n, orden: i + 1, ejercicio: nombreActual(e.j), musculo: e.m, series: e.s, reps: e.r, salto: e.k, pos, ...(e.kg ? { kg: e.kg } : {}) })));
}
function propiaDeFilas(filas) {
  const dias = new Map();
  for (const r of filas.slice().sort((a, b) => a.dia - b.dia || a.orden - b.orden)) {
    if (!dias.has(r.dia)) dias.set(r.dia, { d: r.dia, n: r.nombre, e: [] });
    if (r.ejercicio) dias.get(r.dia).e.push({ j: r.ejercicio, m: r.musculo, s: r.series, r: r.reps, k: r.salto, ...(r.kg ? { kg: r.kg } : {}) });
  }
  return { v: 1, dias: [...dias.values()], nombres: {}, raiz: {}, como: {} };
}
const rutinaVigente = () => (PROPIA ? filasDePropia(PROPIA) : RUTINA_HOJA);

// Llega del Sheet (o del almacén del móvil): se queda con la última versión que se pueda leer.
function recibirVersiones(filas) {
  VERSIONES = filas.map((f) => ({ f: String(f[F.ID]).slice(7), p: leerVersion(f[F.NOTA]) })).filter((x) => x.p).sort((a, b) => (a.f < b.f ? -1 : 1));
  PROPIA = VERSIONES.length ? VERSIONES[VERSIONES.length - 1].p : null;
  guardar('versiones', VERSIONES);
}
// Cómo se llamaba un día de la rutina en una fecha: si luego lo cambia, sus entrenos de antes conservan su nombre.
function nombreDia(dia, fecha) {
  const v = VERSIONES.filter((x) => x.f <= fecha).pop() || null, en = (p) => (p.dias.find((x) => x.d === dia) || {}).n;
  return (v ? en(v.p) : (RUTINA_HOJA.find((r) => r.dia === dia) || {}).nombre) || (estado.rutina.find((r) => r.dia === dia) || {}).nombre || '';
}
// Los días se numeran por su sitio; por dentro cada uno conserva su número, para no mezclar su historial con el de otro.
const posDia = (dia) => diasRutina().findIndex((d) => d.dia === dia) + 1;

function ponerPropia(p) {
  PROPIA = p;
  const hoy = hoyIso(), ult = VERSIONES[VERSIONES.length - 1];
  if (ult && ult.f === hoy) ult.p = p; else VERSIONES.push({ f: hoy, p });
  guardar('versiones', VERSIONES);
  estado.rutina = rutinaVigente();
  guardar('rutina', estado.rutina);
  delete planHoy().orden[estado.dia];
  guardarPlan();
  aplicarReglas();
  const id = `rutina-${hoy}`;
  estado.cola = estado.cola.filter((op) => idDe(op) !== id || estado.sincronizando);
  estado.cola.push({ tipo: 'guardar', fila: { id, fecha: hoy, dia: 0, ejercicio: NOTA_SUELTA, musculo: '', serie: '', reps: '', kg: '', nota: JSON.stringify(p) } });
  guardar('cola', estado.cola);
  // Varios toques seguidos (+ + +) viajan en un solo envío.
  clearTimeout(ponerPropia.reloj);
  ponerPropia.reloj = setTimeout(subirCola, 1500);
}
function cambiarRutina(hacer, texto) {
  const antes = copiaDe(PROPIA || propiaDeFilas(RUTINA_HOJA)), p = copiaDe(antes);
  if (hacer(p) === false) return;
  ponerPropia(p);
  pintar();
  if (texto) ofrecerDeshacer(texto, () => ponerPropia(antes));
}

let relojDeshacer = null;
function ofrecerDeshacer(texto, volver) {
  let b = $('#deshacer');
  if (!b) { b = document.createElement('div'); b.id = 'deshacer'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
  b.innerHTML = `<span>${esc(texto)}</span><button type="button" data-rut="deshacer">Deshacer</button>`;
  b.hidden = false; b.volver = volver;
  clearTimeout(relojDeshacer);
  relojDeshacer = setTimeout(() => { b.hidden = true; }, 8000);
}

// ---------- A qué ejercicio se parece ----------
// Todo lo que la app sabe de un ejercicio va por su nombre. Uno con otro nombre conserva lo suyo;
// uno nuevo se compara, siempre como estimación (≈), con el que más se le parece.
const APODOS_EJ = [[/\b(smith|guiad[ao]|rack)\b/g, 'multipower'], [/\bpantorrillas?\b/g, 'gemelos'], [/\bcuad(s|riceps)?\b/g, 'cuadriceps'], [/\b(lat )?pull ?down\b/g, 'jalon pecho'], [/\bisquios?\b|\bisquiotibial(es)?\b/g, 'femoral'], [/\bpull ?ups?\b/g, 'dominadas'], [/\bdips?\b/g, 'fondos'], [/\bsquats?\b/g, 'sentadilla'], [/\bleg press\b/g, 'prensa'], [/\bleg curl\b/g, 'curl femoral'], [/\bcurl de biceps\b/g, 'biceps'], [/\bcuerda\b/g, 'cuerda polea']];
const palabrasEj = (n) => new Set(APODOS_EJ.reduce((t, [a, b]) => t.replace(a, b), sinTildes(n)).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['con', 'del', 'los', 'las', 'para', 'una', 'uno', 'dos'].includes(w)).map((w) => w.replace(/s$/, '')));
const SIN_PISTA = new Set(['maquina', 'barra', 'polea', 'mancuerna', 'cuerda', 'disco', 'banco', 'peso', 'pie', 'sentada', 'sentado', 'tumbada', 'mano', 'brazo', 'pierna', 'alta', 'alto', 'baja', 'bajo', 'unilateral', 'multipower', 'technogym']);
const DE_MANCUERNA = new Set(['pressMancuerna', 'lateral', 'curlInclinado', 'extTriceps', 'rumanoMancuerna', 'bulgara']);
const conocidos = (grupo) => BASE.musculos.flatMap((m, i) => m.map(([n, tipo, factor = 1]) => ({ n, tipo, factor, i, g: GRUPO_POR_DEFECTO[MUSCULOS[i].id] }))).filter((x) => !grupo || x.g === grupo);
function parecidoEj(nombre, grupo) {
  const w = palabrasEj(nombre), t = sinTildes(nombre), manc = /mancuerna/.test(t);
  return conocidos(grupo).map((x) => {
    const q = palabrasEj(x.n), comunes = [...w].filter((y) => q.has(y)), pistas = comunes.filter((y) => !SIN_PISTA.has(y));
    if (!pistas.length) return null;
    // Nunca repes con kilos, ni una mancuerna con una barra.
    if (DE_REPES.has(x.tipo) && (!pistas.some((y) => /^(dominada|fondo)$/.test(y)) || /goma|asistid/.test(t))) return null;
    if (!DE_REPES.has(x.tipo) && pistas.some((y) => /^(dominada|fondo)$/.test(y))) return null;
    const suya = DE_MANCUERNA.has(x.tipo);
    if (manc !== suya && !(suya && !manc && !/mancuerna/.test(sinTildes(x.n)) && !/polea|maquina|barra|multipower/.test([...w].join(' ')))) return null;
    return { x, p: pistas.length * 3 + comunes.length - q.size * 0.1 };
  }).filter(Boolean).sort((a, b) => b.p - a.p).map((r) => r.x)[0] || null;
}
// Lo de antes de esta función se queda como estaba: solo se busca parecido a lo que estrena desde entonces.
const DESDE_PARECIDOS = '2026-12-30';
function comparadoCon(ej, grupo, desde) {
  const dicho = PROPIA && PROPIA.como[ej];
  if (dicho !== undefined && dicho !== null) return conocidos().find((x) => x.n === dicho) || null;
  if (raizDe(ej) !== ej || (desde && desde < DESDE_PARECIDOS)) return null;
  return parecidoEj(ej, grupo);
}

const BASE = {
  musculos: MUSCULOS.map((m) => m.ej.slice()), libres: [...LIBRES], tests: TESTS_FUERZA.map((t) => t[1]),
  catalogo: Object.fromEntries(Object.entries(CATALOGO).map(([g, l]) => [g, l.slice()])), lastre: null
};
function aplicarReglas() {
  if (!BASE.lastre) BASE.lastre = Object.keys(SIN_LASTRE);
  const nuevoDe = new Map(PROPIA ? Object.entries(PROPIA.raiz).map(([n, r]) => [r, n]) : []), n = (x) => nuevoDe.get(x) || x;
  MUSCULOS.forEach((m, i) => { m.ej = BASE.musculos[i].map(([e, ...x]) => [n(e), ...x]); });
  LIBRES.clear(); BASE.libres.forEach((e) => LIBRES.add(n(e)));
  Object.keys(SIN_LASTRE).forEach((e) => delete SIN_LASTRE[e]); BASE.lastre.forEach((e) => { SIN_LASTRE[n(e)] = true; });
  TESTS_FUERZA.forEach((t, i) => { t[1] = n(BASE.tests[i]); });
  for (const g of Object.keys(CATALOGO)) CATALOGO[g] = BASE.catalogo[g].map((e) => nombreActual(n(e)));
  const vistos = new Map();
  for (const f of estado.filas) { const e = vistos.get(f[F.EJ]); if (!e) vistos.set(f[F.EJ], { g: f[F.MUSC], desde: f[F.FECHA] }); else if (f[F.FECHA] < e.desde) e.desde = f[F.FECHA]; }
  for (const r of estado.rutina) if (r.ejercicio && !vistos.has(r.ejercicio)) vistos.set(r.ejercicio, { g: r.musculo, desde: '' });
  const ya = new Set(MUSCULOS.flatMap((m) => m.ej.map((e) => e[0])));
  for (const [ej, { g, desde }] of vistos) {
    if (ya.has(ej) || g === 'Cardio' || !g) continue;
    const c = comparadoCon(ej, g, desde);
    if (!c) continue;
    // De un lado cada vez se puede algo más de la mitad: los dos lados, ×1,8.
    const lado = /unilateral|\b(una|un|1) (pierna|mano|brazo)\b/.test(sinTildes(ej)) && !DE_MANCUERNA.has(c.tipo) && !DE_REPES.has(c.tipo) ? 1.8 : 1;
    MUSCULOS[c.i].ej.push([ej, c.tipo, c.factor * lado]);
    if (DE_REPES.has(c.tipo)) SIN_LASTRE[ej] = true;
  }
}

// ---------- Nombres ----------
const PROHIBIDOS = () => new Set([...ES_MEDIDO, CAMINADORA, NOTA_SUELTA].map(sinTildes));
const todosLosNombres = () => new Set([...estado.filas.map((f) => f[F.EJ]), ...estado.rutina.map((r) => r.ejercicio), ...Object.values(CATALOGO).flat(), ...MUSCULOS.flatMap((m) => m.ej.map((e) => e[0]))].filter((n) => n && n !== NOTA_SUELTA));
// Si ya existe con otras mayúsculas o tildes, o es el nombre antiguo de otro, es ese.
function queEjercicio(texto) {
  const t = sinTildes(texto).replace(/\s+/g, ' ');
  const viejo = PROPIA && Object.keys(PROPIA.nombres).find((k) => sinTildes(k) === t);
  return [...todosLosNombres()].find((n) => sinTildes(n) === t) || (viejo ? PROPIA.nombres[viejo] : null);
}
// Cambia un nombre en cualquier cosa guardada: claves, valores y «día|ejercicio».
function conNombre(x, viejo, nuevo) {
  const t = (s) => (s === viejo ? nuevo : s.replace(/^(\d+\|)(.*)$/s, (todo, d, ej) => (ej === viejo ? d + nuevo : todo)));
  if (typeof x === 'string') return t(x);
  if (Array.isArray(x)) return x.map((y) => conNombre(y, viejo, nuevo));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [t(k), conNombre(v, viejo, nuevo)]));
  return x;
}
// Todo lo que ya hizo pasa a llamarse así. Si el nombre es de otro ejercicio que ya tiene, se juntan los dos.
function renombrarEjercicio(viejo, nuevo, como) {
  const antes = copiaDe(PROPIA || propiaDeFilas(RUTINA_HOJA)), p = copiaDe(antes), filasAntes = estado.filas, planAntes = copiaDe(planHoy());
  const existe = nuevo !== viejo && todosLosNombres().has(nuevo), raiz = p.raiz[viejo] || viejo, volvio = raiz === nuevo;
  for (const k of Object.keys(p.nombres)) if (p.nombres[k] === viejo) p.nombres[k] = nuevo;
  if (nuevo !== viejo) p.nombres[viejo] = nuevo;
  delete p.nombres[nuevo];
  const comoViejo = p.como[viejo];
  delete p.raiz[viejo]; delete p.como[viejo];
  if (!existe || volvio) {
    if (como === undefined) { // el mismo de siempre
      if (!volvio && (p.nombres[viejo] || raiz !== viejo)) p.raiz[nuevo] = raiz;
      if (comoViejo !== undefined) p.como[nuevo] = comoViejo;
    } else p.como[nuevo] = como;
  }
  for (const d of p.dias) d.e = d.e.map((e) => (e.j === viejo ? { ...e, j: nuevo } : e)).filter((e, i, l) => l.findIndex((x) => x.j === e.j) === i);
  estado.filas = estado.filas.map((f) => { if (f[F.EJ] !== viejo) return f; const c = f.slice(); c[F.EJ] = nuevo; return c; });
  const locales = (a, b) => {
    estado.plan = conNombre(estado.plan, a, b);
    estado.medidas = conNombre(estado.medidas || {}, a, b); guardar('medidas', estado.medidas);
    guardar('ideas', conNombre(leer('ideas', []), a, b));
    if (estado.ejercicio === a) estado.ejercicio = b;
    if (estado.grafica === a) estado.grafica = b;
    Object.assign(estado, { borrador: {}, serieElegida: {} });
  };
  locales(viejo, nuevo);
  ponerPropia(p); guardar('filas', estado.filas);
  return () => {
    const hechas = new Map(filasAntes.map((f) => [f[F.ID], f]));
    estado.filas = estado.filas.map((f) => { const a = hechas.get(f[F.ID]); return a && a[F.EJ] === viejo ? a : f; });
    locales(nuevo, viejo); estado.plan = { ...estado.plan, cambios: planAntes.cambios, extras: planAntes.extras };
    ponerPropia(antes); guardar('filas', estado.filas);
  };
}

const opcionesParecido = (grupo, elegido, igual) => {
  const l = conocidos(grupo);
  return `${igual ? `<option value="=" ${elegido === '=' ? 'selected' : ''}>Es el mismo de siempre</option>` : ''}${l.map((x) => `<option value="${esc(x.n)}" ${x.n === elegido ? 'selected' : ''}>${esc(nombreActual(x.n))}</option>`).join('')}<option value="" ${elegido === '' ? 'selected' : ''}>A ninguno: solo conmigo</option>`;
};
// Ficha de un ejercicio: para crear uno (de = null) o para cambiarle el nombre.
function abrirFicha({ de = null, nombre = '', grupo, alGuardar }) {
  estado.ficha = { de, grupo, alGuardar, fijo: false };
  $('#capa').innerHTML = `<div class="tarjeta sobria ficha" role="dialog" aria-label="${de ? 'Cambiar el nombre' : 'Ejercicio nuevo'}">
    <h2 class="gorda">${de ? 'Cambiar el nombre' : 'Ejercicio nuevo'}</h2>
    ${de ? '<p>Se cambia en todo lo que ya has hecho. No se pierde nada.</p>' : ''}
    <label class="nota-label" for="fi-nombre">Nombre</label><input class="nota" id="fi-nombre" maxlength="50" autocomplete="off" value="${esc(nombre)}">
    ${de ? '' : `<label class="nota-label" for="fi-grupo">Qué trabaja</label><select class="nota" id="fi-grupo">${GRUPOS.map((g) => `<option ${g === grupo ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>`}
    <div id="fi-mas"><label class="nota-label" for="fi-como">Se parece a</label><select class="nota" id="fi-como"></select><p class="pie">Así puedo contarlo en tu fuerza.</p></div>
    <p class="fi-junta" id="fi-junta" hidden></p>
    <button type="button" class="principal" data-rut="ficha-ok">Guardar</button>
    <button type="button" class="secundario" data-accion="cerrar">Cancelar</button></div>`;
  $('#capa').hidden = false;
  ponerFicha();
}
function ponerFicha() {
  const x = estado.ficha, s = $('#fi-como');
  if (!x || !s) return;
  const n = $('#fi-nombre').value.trim(), g = $('#fi-grupo') ? $('#fi-grupo').value : x.grupo, es = n && queEjercicio(n), otro = es && es !== x.de;
  if (!x.fijo) {
    const c = n && n !== x.de ? parecidoEj(n, g) : null;
    let v = c ? c.n : '';
    // Con otro nombre sigue siendo el de siempre, salvo que el nuevo diga claramente que es otro.
    if (x.de) { const dicho = PROPIA && PROPIA.como[x.de]; v = !c || c.n === raizDe(x.de) || c.n === dicho ? '=' : palabrasEj(x.de).size && [...palabrasEj(n)].some((w) => palabrasEj(raizDe(x.de)).has(w) && !SIN_PISTA.has(w)) ? '=' : c.n; }
    s.innerHTML = opcionesParecido(g, v, !!x.de);
  } else if (x.grupoPintado !== g) s.innerHTML = opcionesParecido(g, s.value, !!x.de);
  x.grupoPintado = g;
  $('#fi-mas').hidden = !!otro; $('#fi-junta').hidden = !otro;
  if (otro) $('#fi-junta').innerHTML = x.de ? `Ya tienes <b>${esc(es)}</b>. Se juntan en uno, con todas sus series.` : `Ya tienes <b>${esc(es)}</b>: uso ese, con todo su historial.`;
}
function guardarFicha() {
  const x = estado.ficha, n = $('#fi-nombre').value.replace(/\s+/g, ' ').trim();
  if (!n) { $('#fi-nombre').focus(); return decir('Ponle un nombre'); }
  if (PROHIBIDOS().has(sinTildes(n))) return decir('Ese nombre ya es del mini entreno o de las notas. Ponle otro.');
  const es = queEjercicio(n), otro = es && es !== x.de ? es : null, como = $('#fi-como').value, grupo = $('#fi-grupo') ? $('#fi-grupo').value : x.grupo;
  estado.ficha = null;
  return x.alGuardar({ nombre: otro || n, existe: !!otro, como, fijo: x.fijo, grupo });
}
function abrirNombre(ej) {
  const r = estado.rutina.find((x) => x.ejercicio === ej), f = estado.filas.find((x) => x[F.EJ] === ej);
  abrirFicha({ de: ej, nombre: ej, grupo: (r && r.musculo) || (f && f[F.MUSC]) || GRUPOS[0], alGuardar: ({ nombre, existe, como }) => {
    cerrarCapa();
    if (nombre === ej && como === '=') return;
    const volver = renombrarEjercicio(ej, nombre, como === '=' ? undefined : como);
    pintar();
    ofrecerDeshacer(existe ? `Juntado con ${nombre}` : 'Nombre cambiado', volver);
  } });
}
function abrirCrear(nombre, grupo, alAcabar) {
  abrirFicha({ nombre, grupo, alGuardar: ({ nombre: n, existe, como, fijo, grupo: g }) => {
    // Solo se guarda lo que ella elige; si no toca nada, el parecido se busca solo.
    if (!existe && fijo) { const p = copiaDe(PROPIA || propiaDeFilas(RUTINA_HOJA)); p.como[n] = como; ponerPropia(p); }
    alAcabar(n, g);
  } });
}

// ---------- La pantalla de la rutina ----------
const diaEn = (p, d) => p.dias.find((x) => x.d === d);
const saltoDe = (ej) => { const r = estado.rutina.find((x) => x.ejercicio === ej); return r ? r.salto : SIN_LASTRE[ej] ? 2.5 : /mancuerna/i.test(ej) ? 2 : 2.5; };
const musculoDe = (ej, def) => { const f = estado.filas.find((x) => x[F.EJ] === ej); return (f && f[F.MUSC]) || musculoDeCatalogo(ej) || def; };

function pintarRutina() {
  const dias = diasRutina();
  if (!dias.some((d) => d.dia === estado.dia)) estado.dia = dias[0].dia;
  const i = dias.findIndex((d) => d.dia === estado.dia), dia = dias[i];
  const l = estado.rutina.filter((r) => r.dia === estado.dia && r.ejercicio).sort((a, b) => a.orden - b.orden);
  const paso = (r, que, txt, menos, mas) => `<div class="ru-paso"><button type="button" data-rut="${que}" data-ej-rut="${esc(r.ejercicio)}" data-n="-1" ${menos ? '' : 'disabled'} aria-label="Menos ${que}">−</button><span><b>${r[que]}</b> ${txt}</span><button type="button" data-rut="${que}" data-ej-rut="${esc(r.ejercicio)}" data-n="1" ${mas ? '' : 'disabled'} aria-label="Más ${que}">+</button></div>`;
  $('#pantalla').innerHTML = `<div class="ru-cab"><h1 class="gorda">Tu rutina</h1><button type="button" class="cambiar" data-ver="hoy">Listo</button></div>
    <p class="pie">Lo que cambies aquí se queda para siempre. Lo que ya has entrenado no se toca.</p>
    <div class="dias ru-dias" role="group" aria-label="Elegir día">${dias.map((d, n) => `<button type="button" data-dia="${d.dia}" aria-pressed="${d.dia === estado.dia}"><b>${n + 1}</b>${esc(d.nombre)}</button>`).join('')}
      ${dias.length < 7 ? '<button type="button" class="mas" data-rut="dia-mas" aria-label="Añadir un día"><b>＋</b>Día</button>' : ''}</div>
    <label class="nota-label" for="ru-nombre">Nombre del día</label><input class="nota" id="ru-nombre" maxlength="20" autocomplete="off" value="${esc(dia.nombre)}">
    ${l.length ? `<ul class="ru-lista">${l.map((r, n) => `<li>
      <div class="ru-nombre"><span>${n + 1}</span><b>${esc(r.ejercicio)}</b><button type="button" data-rut="nombre" data-ej-rut="${esc(r.ejercicio)}" aria-label="Cambiar el nombre de ${esc(r.ejercicio)}">✏️</button></div>
      <div class="ru-pasos">${paso(r, 'series', r.series === 1 ? 'serie' : 'series', r.series > 1, r.series < 8)}${paso(r, 'reps', 'repes', r.reps > 1, r.reps < 40)}</div>
      <div class="ru-botones"><button type="button" class="ru-cambiar" data-rut="cambiar" data-ej-rut="${esc(r.ejercicio)}">Cambiar por otro</button>
        <button type="button" data-rut="mover" data-ej-rut="${esc(r.ejercicio)}" data-n="-1" ${n ? '' : 'disabled'} aria-label="Subir">↑</button><button type="button" data-rut="mover" data-ej-rut="${esc(r.ejercicio)}" data-n="1" ${n < l.length - 1 ? '' : 'disabled'} aria-label="Bajar">↓</button>
        <button type="button" data-rut="quitar" data-ej-rut="${esc(r.ejercicio)}" aria-label="Quitar">✕</button></div></li>`).join('')}</ul>`
    : '<p class="ru-descanso">Sin ejercicios es día de descanso 🛋️<br>Añade uno y será día de entreno.</p>'}
    ${l.length < 14 ? '<button type="button" class="anadir" data-rut="anadir">＋ Añadir un ejercicio</button>' : ''}
    <div class="ru-dia"><button type="button" data-rut="dia-mover" data-n="-1" ${i ? '' : 'disabled'}>← Antes</button><button type="button" data-rut="dia-mover" data-n="1" ${i < dias.length - 1 ? '' : 'disabled'}>Después →</button><button type="button" data-rut="dia-quitar" ${dias.length > 1 ? '' : 'disabled'}>Quitar el día</button></div>
    ${pintarVersiones()}`;
}
// Sus rutinas de antes, por si quiere volver a una.
function pintarVersiones() {
  if (!PROPIA) return '';
  const l = VERSIONES.slice(0, -1).reverse().slice(0, 8), n = (p) => p.dias.filter((d) => d.e.length).length;
  return `<details class="ru-antes"><summary>Volver a una rutina de antes</summary>${l.map((v) => `<button type="button" data-rut="volver" data-f="${v.f}">${fechaCorta(v.f)}<small>${n(v.p)} días de entreno</small></button>`).join('')}
    <button type="button" data-rut="volver" data-f="">La que te puso Cesarlópodo<small>${n(propiaDeFilas(RUTINA_HOJA))} días de entreno</small></button></details>`;
}
function volverA(f) {
  const v = f ? (VERSIONES.find((x) => x.f === f) || {}).p : propiaDeFilas(RUTINA_HOJA);
  if (!v) return;
  // Vuelven los días y sus ejercicios; los nombres que haya puesto se quedan como están ahora.
  cambiarRutina((p) => { p.dias = copiaDe(v.dias).map((d) => ({ ...d, e: d.e.map((e) => ({ ...e, j: p.nombres[e.j] || e.j })).filter((e, i, l) => l.findIndex((x) => x.j === e.j) === i) })); }, 'Rutina recuperada');
}

function tocarRutina(t) {
  const que = t.dataset.rut, ej = t.dataset.ejRut, n = +t.dataset.n, d = estado.dia;
  const enEj = (hacer, texto) => cambiarRutina((p) => { const dia = diaEn(p, d), i = dia ? dia.e.findIndex((e) => e.j === ej) : -1; return i < 0 ? false : hacer(dia.e, i); }, texto);
  switch (que) {
    case 'series': return enEj((l, i) => { l[i].s = Math.min(8, Math.max(1, l[i].s + n)); });
    case 'reps': return enEj((l, i) => { l[i].r = Math.min(40, Math.max(1, l[i].r + n)); });
    case 'mover': return enEj((l, i) => { if (!l[i + n]) return false; [l[i], l[i + n]] = [l[i + n], l[i]]; return true; });
    case 'quitar': return enEj((l, i) => { l.splice(i, 1); }, `${ej}, fuera de este día`);
    case 'nombre': return abrirNombre(ej);
    case 'cambiar': return abrirElegir('cambiar', { ej });
    case 'anadir': return abrirElegir('anadir', { ej: null });
    case 'dia-mas': {
      const usados = [...estado.filas.map((f) => +f[F.DIA] || 0), ...RUTINA_HOJA.map((r) => r.dia), ...VERSIONES.flatMap((v) => v.p.dias.map((x) => x.d)), ...estado.rutina.map((r) => r.dia)];
      const nuevo = usados.reduce((a, b) => Math.max(a, b), 0) + 1;
      return cambiarRutina((p) => { p.dias.push({ d: nuevo, n: 'Nuevo', e: [] }); estado.dia = nuevo; }, 'Día añadido');
    }
    case 'dia-quitar': { const x = diasRutina().find((y) => y.dia === d); return cambiarRutina((p) => { p.dias = p.dias.filter((y) => y.d !== d); }, `Día de ${x.nombre.toLowerCase()} quitado`); }
    case 'dia-mover': return cambiarRutina((p) => { const i = p.dias.findIndex((x) => x.d === d); if (!p.dias[i + n]) return false; [p.dias[i], p.dias[i + n]] = [p.dias[i + n], p.dias[i]]; return true; });
    case 'volver': return volverA(t.dataset.f);
    case 'abrir': guardarBorrador(); if ($('#capa .cartel')) avisoVisto(); if (!$('#capa').hidden) cerrarCapa(); estado.vista = 'rutina'; if (estado.dia === null) estado.dia = diaSugerido(); $('#pantalla').scrollTo(0, 0); return pintar();
    case 'cuando': estado.elegir.siempre = t.dataset.v === '1'; return pintarCuando();
    case 'crear': { const e = estado.elegir; return abrirCrear(e.texto.replace(/\s+/g, ' ').trim(), e.musculo, (x, g) => { estado.elegir = e; e.musculo = g; elegido(x, g); }); }
    case 'ficha-ok': return guardarFicha();
    case 'deshacer': { const b = $('#deshacer'); b.hidden = true; if (b.volver) b.volver(); b.volver = null; return pintar(); }
    case 'aviso-ok': avisoVisto(); return cerrarCapa();
    default: return undefined;
  }
}
const pintarCuando = () => document.querySelectorAll('.cuando button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.v === '1') === !!estado.elegir.siempre)));

// Cambiar o añadir en la rutina, para siempre. «de» es el que se va, o nulo si solo se añade.
function ponerEnRutina(de, ej, grupo) {
  const d = estado.dia, texto = de ? `${ej}, en lugar de ${de.toLowerCase()}` : `${ej}, en tu rutina`;
  if (estado.rutina.some((r) => r.dia === d && r.ejercicio === ej)) { decir('Ese ya está en este día'); return false; }
  const m = musculoDe(ej, grupo), k = saltoDe(ej);
  cambiarRutina((p) => {
    const l = diaEn(p, d).e, i = de ? l.findIndex((e) => e.j === de) : -1;
    if (i >= 0) l[i] = { j: ej, m, s: l[i].s, r: l[i].r, k }; else l.push({ j: ej, m, s: 4, r: 8, k });
  }, texto);
  return true;
}

// ---------- Avisos ----------
// Un cartel suelto, escrito en su Sheet (id «aviso-…»), que sale una vez: { t, p: [párrafos], b, dia, hasta }.
// «{cuando}» se cambia por hoy, ayer o el otro día, según cuándo lo lea.
function avisoPendiente() {
  const hoy = hoyIso(), vistos = leer('avisosVistos', []);
  return leer('avisos', []).find((a) => a && !vistos.includes(a.id) && (!a.hasta || a.hasta >= hoy)) || null;
}
function recibirAvisos(filas) {
  guardar('avisos', filas.map((f) => { try { return { ...JSON.parse(f[F.NOTA]), id: f[F.ID] }; } catch (e) { return null; } }).filter((a) => a && Array.isArray(a.p)));
}
function mostrarAviso() {
  if (!estado.codigo || !$('#capa').hidden || entrenandoAhora()) return;
  const a = avisoPendiente();
  if (!a) return;
  const dias = a.dia ? diasHasta(a.dia, hoyIso()) : 0, cuando = dias <= 0 ? 'hoy' : dias === 1 ? 'ayer' : 'el otro día';
  $('#capa').innerHTML = `<div class="tarjeta cartel" data-id="${esc(a.id)}" role="dialog" aria-label="Novedades">
    <div class="bicho salta">${svgBicho}</div><h2 class="gorda">${esc(a.t || '¡Novedades!')}</h2>
    ${a.p.map((x) => `<p>${esc(String(x).replaceAll('{cuando}', cuando))}</p>`).join('')}<p class="cesar">Cesarlópodo</p>
    ${a.b ? `<button type="button" class="principal" data-rut="abrir">${esc(a.b)}</button>` : ''}<button type="button" class="${a.b ? 'secundario' : 'principal'}" data-rut="aviso-ok">${a.b ? 'Luego lo miro' : '¡Vale!'}</button></div>`;
  $('#capa').hidden = false;
  confeti();
}
function avisoVisto() { const t = $('#capa .cartel'); if (t) guardar('avisosVistos', leer('avisosVistos', []).concat(t.dataset.id)); }
