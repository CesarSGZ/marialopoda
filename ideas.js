'use strict';
// ---------- La idea de hoy ----------
// Para cada ejercicio, una sola propuesta sencilla sacada de lo último que hizo. Si le apetece, un toque la prepara; si no, otra.
// Va variando, y con el tiempo salen más las que mejor le funcionan. Nunca se le dice que una no ha salido.
const TIPOS_IDEA = ['suave', 'peso', 'repe', 'iguala', 'regalo'];
const redondearKg = (kg, salto) => { const p = salto || 2.5; return Math.round(Math.round(kg / p) * p * 100) / 100; };

function ideasPosibles(r) {
  if (r.circuito || r.medida || r.final || r.test) return [];
  const ses = sesionesPrevias(r.ejercicio, 3).map((s) => ({ fecha: s.fecha, series: s.series.filter((f) => +f[F.REPS] > 0) })).filter((s) => s.series.length);
  if (!ses.length) return [];
  const u = ses[0].series, kgs = u.map((f) => +f[F.KG]), kg = Math.max(...kgs), primera = u[0], ultima = u[u.length - 1];
  const dias = diasHasta(ses[0].fecha, hoyIso()), lastre = SIN_LASTRE[r.ejercicio], igual = kgs.every((k) => k === kg);
  const out = [];
  // Tras un parón largo en este ejercicio, lo primero es volver cómoda.
  if (dias >= 21 && kg > 0 && !lastre) {
    const menos = redondearKg(kg * (dias >= 180 ? 0.8 : 0.9), r.salto);
    if (menos > 0 && menos < kg) return [{ tipo: 'suave', kg: menos, reps: +primera[F.REPS], titulo: 'Hoy, suavecito', texto: `Empieza con ${num(menos)} kg y a disfrutar` }];
  }
  const sube = tocaSubir(r);
  if (sube) {
    // Con más peso salen menos repes: se calculan con la misma fórmula que las marcas. Si el salto es muy grande, aún no toca.
    const en = Math.min(...u.filter((f) => +f[F.KG] === kg).map((f) => +f[F.REPS]));
    const reps = Math.min(en, Math.floor(30 * (kg * (1 + en / 30) / sube - 1)));
    if (reps >= 5) out.push({ tipo: 'peso', kg: sube, reps, titulo: `¿Pruebas con ${num(sube)} kg?`, texto: `Te salió todo. Con ${reps} repes, perfecto` });
  }
  const pk = +primera[F.KG], pr = +primera[F.REPS];
  if (pr < 20) out.push({ tipo: 'repe', kg: pk, reps: pr + 1, titulo: 'Una repe más', texto: pk ? `${num(pk)} kg × ${pr + 1} en la primera` : `${pr + 1} repes en la primera` });
  if (igual && u.length >= 3 && pr - +ultima[F.REPS] >= 2 && +ultima[F.REPS] <= r.reps) out.push({ tipo: 'iguala', kg, reps: +ultima[F.REPS] + 1, pausa: 180, titulo: 'Descansa un poquito más', texto: `3 minutos entre series, y la última a ${+ultima[F.REPS] + 1} repes` });
  if (igual && kg >= 10 && !lastre && u.length >= 3) {
    const menos = redondearKg(kg * 0.75, r.salto);
    if (menos > 0 && menos < kg) out.push({ tipo: 'regalo', kg: menos, reps: +ultima[F.REPS] + 4, titulo: 'La última, de regalo', texto: `Baja a ${num(menos)} kg y haz las que te salgan` });
  }
  return out;
}

// Lo que ha funcionado: de las que probó, cuántas salieron. Solo sirve para ordenar; no se enseña.
function ordenarIdeas(r, posibles) {
  // Si la aceptó pero ese día no llegó a hacer el ejercicio, no cuenta.
  const hechos = new Set(estado.filas.map((f) => `${f[F.FECHA]}|${f[F.EJ]}`)), hist = leer('ideas', []).filter((h) => hechos.has(`${h.fecha}|${h.ej}`));
  const nota = (i) => {
    const suyas = hist.filter((h) => h.tipo === i.tipo && h.fecha < hoyIso());
    const ultimas = hist.filter((h) => h.ej === r.ejercicio && h.fecha < hoyIso()).slice(-2);
    const repetida = ultimas.length && ultimas[ultimas.length - 1].tipo === i.tipo ? 0.5 : ultimas.some((h) => h.tipo === i.tipo) ? 0.2 : 0;
    // Un empujoncito distinto cada día y ejercicio, siempre el mismo durante ese día.
    let azarFijo = 0;
    for (const c of `${hoyIso()}|${r.ejercicio}|${i.tipo}`) azarFijo = (azarFijo * 31 + c.charCodeAt(0)) % 997;
    return (suyas.filter((h) => h.ok).length + 1) / (suyas.length + 2) + (i.tipo === 'peso' ? 0.45 : 0) + azarFijo / 997 * 0.4 - repetida;
  };
  return posibles.map((i) => [nota(i), i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}

const ideasDeHoy = () => { const p = planHoy(); p.ideas = p.ideas || {}; return p.ideas; };
// La que ha aceptado hoy, o la que se le propone antes de empezar.
const ideaAceptada = (ej) => { const i = ideasDeHoy()[ej]; return i && i.si ? i : null; };
function ideaPropuesta(r) {
  const l = ordenarIdeas(r, ideasPosibles(r));
  return l.length ? { ...l[((ideasDeHoy()[r.ejercicio] || {}).vez || 0) % l.length], otras: l.length > 1 } : null;
}

function pintarIdea(r, hechas) {
  const si = ideaAceptada(r.ejercicio);
  if (si) return `<div class="idea va"><span class="idea-icono" aria-hidden="true">${si.ok ? '🌟' : '🌱'}</span><p><b>${si.ok ? '¡Te ha salido!' : esc(si.titulo)}</b><small>${esc(si.ok ? si.titulo.replace(/[¿?]/g, '') : si.texto)}</small></p></div>`;
  const i = hechas.length ? null : ideaPropuesta(r);
  if (!i) return '';
  return `<div class="idea"><span class="idea-icono" aria-hidden="true">💡</span><p><b>${esc(i.titulo)}</b><small>${esc(i.texto)}</small></p>
    <div class="idea-botones"><button type="button" class="idea-si" data-accion="idea-si">¡Vamos!</button>${i.otras ? '<button type="button" class="idea-otra" data-accion="idea-otra">Otra idea</button>' : ''}</div></div>`;
}

const ejercicioActual = () => ejerciciosDia(estado.dia).find((x) => x.ejercicio === estado.ejercicio);
function aceptarIdea() {
  const r = ejercicioActual(), i = r && ideaPropuesta(r);
  if (!i) return;
  const { otras, ...idea } = i;
  ideasDeHoy()[r.ejercicio] = { ...idea, si: true, ok: false };
  guardarPlan();
  guardar('ideas', leer('ideas', []).filter((h) => !(h.ej === r.ejercicio && h.fecha === hoyIso())).concat({ ej: r.ejercicio, fecha: hoyIso(), tipo: idea.tipo, ok: false }).slice(-300));
  delete estado.borrador[r.ejercicio];
  pintar();
}
function otraIdea() {
  const r = ejercicioActual(), t = ideasDeHoy(), antes = t[r.ejercicio] || {};
  t[r.ejercicio] = { vez: (antes.vez || 0) + 1 };
  guardarPlan();
  pintar();
}

// Rellena los números de la serie según la idea aceptada: en la primera serie, o en la última si es el regalo o igualar.
function numerosDeIdea(r, serie) {
  const i = ideaAceptada(r.ejercicio);
  if (!i) return null;
  if (i.tipo === 'regalo' || i.tipo === 'iguala') return serie === r.series ? { kg: i.kg, reps: i.reps } : null;
  return serie === 1 ? { kg: i.kg, reps: i.reps } : null;
}
// Tras apuntar una serie: ¿ha salido la idea? Solo avisa la primera vez.
function ideaConseguida(r, serie, kg, reps) {
  const i = ideaAceptada(r.ejercicio);
  if (!i || i.ok) return false;
  const alFinal = i.tipo === 'regalo' || i.tipo === 'iguala';
  if (alFinal && serie < r.series) return false;
  const sale = i.tipo === 'suave' ? reps > 0 : i.tipo === 'regalo' ? reps > 0 && kg <= i.kg : i.tipo === 'peso' ? kg >= i.kg && reps >= Math.min(5, i.reps) : kg >= i.kg && reps >= i.reps;
  if (!sale) return false;
  i.ok = true;
  guardarPlan();
  guardar('ideas', leer('ideas', []).map((h) => (h.ej === r.ejercicio && h.fecha === hoyIso() ? { ...h, ok: true } : h)));
  return true;
}
const pausaDe = (ej) => (ideaAceptada(ej) || {}).pausa || estado.segundos;

// ---------- Elegir ejercicio ----------
// Los suyos (con su última vez) y unos cuantos conocidos, por músculo y con buscador. Sirve para cambiar y para añadir.
const CATALOGO = {
  Glúteos: ['Puente de glúteo', 'Hip thrust a una pierna', 'Patada de glúteo en máquina'],
  Piernas: ['Sentadilla', 'Prensa', 'Zancadas', 'Sentadilla goblet', 'Sentadilla hack', 'Aductores', 'Gemelos'],
  Femoral: ['Peso muerto rumano', 'Curl femoral tumbada', 'Curl femoral sentada', 'Buenos días con barra'],
  Espalda: ['Jalón al pecho', 'Remo bajo', 'Remo con mancuerna', 'Pullover en polea'],
  Hombros: ['Press militar en máquina', 'Pájaros con mancuernas', 'Pájaros en máquina'],
  Brazos: ['Bíceps con mancuernas', 'Bíceps martillo', 'Tríceps en máquina', 'Tríceps con cuerda'],
  Pecho: ['Press de pecho en máquina', 'Press banca', 'Press inclinado con mancuernas', 'Aperturas en polea', 'Aperturas en máquina', 'Flexiones'],
  Abdomen: ['Abdominales de pie en polea con cuerda', 'Plancha', 'Elevación de piernas', 'Abdominales en máquina', 'Rueda abdominal']
};
const GRUPOS = Object.keys(CATALOGO);
const sinTildes = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const musculoDeCatalogo = (ej) => GRUPOS.find((g) => CATALOGO[g].includes(ej)) || '';

function buscarEjercicios(musculo, texto) {
  const fuera = new Set((estado.elegir && estado.elegir.enRutina ? estado.rutina.filter((x) => x.dia === estado.dia) : ejerciciosDia(estado.dia)).map((x) => x.ejercicio)), m = new Map();
  for (const f of estado.filas) {
    if (!GRUPOS.includes(f[F.MUSC]) || fuera.has(f[F.EJ])) continue;
    const e = m.get(f[F.EJ]) || { ej: f[F.EJ], musc: f[F.MUSC], n: 0, fecha: '', kg: 0 };
    e.n++;
    if (f[F.FECHA] > e.fecha) { e.fecha = f[F.FECHA]; e.kg = 0; }
    if (f[F.FECHA] === e.fecha) e.kg = Math.max(e.kg, +f[F.KG] || 0);
    m.set(f[F.EJ], e);
  }
  for (const g of GRUPOS) for (const ej of CATALOGO[g]) if (!m.has(ej) && !fuera.has(ej)) m.set(ej, { ej, musc: g, n: 0, fecha: '', kg: 0 });
  const palabras = sinTildes(texto || '').split(/\s+/).filter(Boolean);
  return [...m.values()].filter((e) => (palabras.length ? palabras.every((p) => sinTildes(`${e.ej} ${e.musc}`).includes(p)) : e.musc === musculo))
    .sort((a, b) => (b.fecha > a.fecha ? 1 : b.fecha < a.fecha ? -1 : b.n - a.n));
}

// Desde Hoy se elige si es solo para hoy o también en la rutina; desde la rutina (con «desde») es siempre para siempre.
function abrirElegir(modo, desde) {
  const r = desde ? estado.rutina.find((x) => x.dia === estado.dia && (x.ejercicio === desde.ej || !desde.ej)) : ejercicioActual();
  estado.elegir = { modo, enRutina: !!desde, siempre: !!desde, ej: desde ? desde.ej : null, musculo: r && GRUPOS.includes(r.musculo) ? r.musculo : GRUPOS[0], texto: '' };
  const cambio = modo === 'cambiar';
  $('#capa').innerHTML = `<div class="tarjeta sobria elegir" role="dialog" aria-label="${cambio ? 'Cambiar ejercicio' : 'Añadir ejercicio'}">
    <h2 class="gorda">${cambio ? 'Cambiar por' : '¿Qué añadimos?'}</h2>
    ${desde || (r && (r.circuito || r.final)) ? '' : `<div class="cuando" role="group" aria-label="Cuándo"><button type="button" data-rut="cuando" data-v="0" aria-pressed="true">Solo hoy</button><button type="button" data-rut="cuando" data-v="1" aria-pressed="false">Siempre</button></div>`}
    <input class="nota" id="otro" type="search" placeholder="Buscar" aria-label="Buscar ejercicio" autocomplete="off">
    <div class="chips" role="group" aria-label="Elegir músculo">${GRUPOS.map((g) => `<button type="button" data-elegir-musculo="${esc(g)}">${esc(g)}</button>`).join('')}</div>
    <div class="opciones" id="elegibles"></div>
    <button type="button" class="secundario" data-accion="cerrar">Cancelar</button>
  </div>`;
  $('#capa').hidden = false;
  pintarElegibles();
}
function pintarElegibles() {
  const e = estado.elegir, caja = $('#elegibles');
  if (!e || !caja) return;
  document.querySelectorAll('[data-elegir-musculo]').forEach((b) => b.setAttribute('aria-pressed', String(!e.texto.trim() && b.dataset.elegirMusculo === e.musculo)));
  const r = ejercicioActual(), lista = buscarEjercicios(e.musculo, e.texto).slice(0, 14), libre = e.texto.trim();
  const volver = e.modo === 'cambiar' && !e.enRutina && r && r.ejercicio !== r.original && !libre
    ? `<button type="button" class="volver" data-elegido="${esc(r.original)}">Volver a ${esc(r.original.toLowerCase())}</button>` : '';
  const exacto = lista.some((x) => sinTildes(x.ej) === sinTildes(libre));
  caja.innerHTML = volver + lista.map((x) => `<button type="button" data-elegido="${esc(x.ej)}">${esc(x.ej)}${x.fecha ? `<small>${x.kg ? `${num(x.kg)} kg, ` : ''}${fechaCorta(x.fecha)}</small>` : '<small>Nuevo para ti</small>'}</button>`).join('')
    + (libre && !exacto ? `<button type="button" class="libre" data-rut="crear">＋ Crear «${esc(libre)}»</button>` : libre ? '' : '<p class="pie">¿No está? Escribe su nombre arriba y lo creas.</p>');
}
function elegido(ej, grupo) {
  const e = estado.elegir;
  if (!e) return undefined;
  if (e.siempre) {
    const r = e.enRutina ? null : ejercicioActual(), de = e.modo !== 'cambiar' ? null : e.enRutina ? e.ej : r.original;
    if (ej === de) { if (r && r.ejercicio !== de) cambiarEjercicio(de); return cerrarCapa(); }
    // Lo añadido solo para hoy no está en la rutina: al ponerlo para siempre se cambia de sitio.
    if (r && r.anadido) planHoy().extras[estado.dia] = (planHoy().extras[estado.dia] || []).filter((x) => x.ejercicio !== r.original);
    if (!ponerEnRutina(de, ej, grupo || e.musculo)) return undefined;
    if (!e.enRutina) { if (de) delete planHoy().cambios[`${estado.dia}|${de}`]; guardarPlan(); estado.ejercicio = ej; $('#pantalla').scrollTo(0, 0); }
    cerrarCapa();
    return pintar();
  }
  if (e.modo === 'cambiar') return cambiarEjercicio(ej);
  anadirHoy(ej, grupo || e.musculo);
  cerrarCapa();
  $('#pantalla').scrollTo(0, 0);
  return pintar();
}

function anadirHoy(ej, musculo) {
  const plan = planHoy(), d = estado.dia;
  // Si ya está en el día (escrito a mano), solo se abre.
  const ya = ejerciciosDia(d).find((x) => sinTildes(x.ejercicio) === sinTildes(ej));
  if (!ya) {
    const f = estado.filas.find((x) => x[F.EJ] === ej), enRutina = estado.rutina.find((x) => x.ejercicio === ej);
    plan.extras[d] = (plan.extras[d] || []).concat({ ejercicio: ej, musculo: (f && f[F.MUSC]) || musculoDeCatalogo(ej) || musculo, series: 3, reps: 10,
      salto: enRutina ? enRutina.salto : /mancuerna/i.test(ej) ? 2 : 2.5, anadido: true });
    guardarPlan();
  }
  estado.ejercicio = ya ? ya.ejercicio : ej;
}
function quitarAnadido() {
  const r = ejercicioActual(), plan = planHoy();
  if (!r || !r.anadido || filasHoy(estado.dia, r.ejercicio).length) return;
  plan.extras[estado.dia] = (plan.extras[estado.dia] || []).filter((x) => x.ejercicio !== r.original);
  delete plan.cambios[`${estado.dia}|${r.original}`];
  guardarPlan();
  estado.ejercicio = null;
  pintar();
}

// ---------- Tus músculos, como un jardín ----------
// Series por semana de cada grupo, de media en los últimos 14 días. Con unas 8 o más está en flor.
const FLOR_MUSCULO = { Glúteos: '🌻', Piernas: '🌷', Femoral: '🌺', Espalda: '🌼', Hombros: '🌸', Brazos: '🪻', Pecho: '🌹', Abdomen: '💐' };
function jardinMusculos() {
  const hoy = hoyIso(), desde = desplazar(hoy, -13);
  return GRUPOS.map((g) => {
    let n = 0, ultima = '';
    for (const f of estado.filas) {
      if (f[F.MUSC] !== g || f[F.FECHA] > hoy) continue;
      if (f[F.FECHA] > ultima) ultima = f[F.FECHA];
      if (f[F.FECHA] >= desde) n++;
    }
    const dias = ultima ? diasHasta(ultima, hoy) : null, semana = n / 2;
    return { g, dias, semana, fase: semana >= 8 ? 3 : semana >= 3 ? 2 : semana > 0 ? 1 : 0 };
  });
}
const cuandoFue = (d) => (d === null ? 'por estrenar' : d === 0 ? 'hoy' : d === 1 ? 'ayer' : d < 60 ? `hace ${d} días` : d < 730 ? `hace ${Math.round(d / 30.4)} meses` : `hace ${Math.round(d / 365)} años`);

// Como mucho un consejo, y solo si entrena con normalidad: si viene de un parón, todo está dormido y no hay nada que señalar.
function mimoPendiente(jardin) {
  if (jardin.filter((x) => x.fase >= 2).length < 3) return null;
  // Ni lo que ya le ha dicho que no, ni lo que ya ha añadido hoy.
  const no = leer('mimosNo', []).concat(Object.values(planHoy().extras).flat().map((x) => x.musculo));
  return jardin.filter((x) => (x.g === 'Pecho' || x.g === 'Abdomen' ? x.fase === 0 : x.fase <= 1) && !no.includes(x.g)).sort((a, b) => a.semana - b.semana || (b.dias === null ? 1e4 : b.dias) - (a.dias === null ? 1e4 : a.dias))[0] || null;
}
function pintarMusculos(orden) {
  if (!estado.filas.length) return '';
  const j = jardinMusculos(), m = mimoPendiente(j);
  const fase = ['Dormido', 'Con sed', 'Creciendo', 'En flor'];
  const enElDia = new Set(estado.dia === null ? [] : ejerciciosDia(estado.dia).map((x) => x.ejercicio));
  const ej = m && CATALOGO[m.g].find((x) => !enElDia.has(x));
  return `<h2 class="gorda seccion">El jardín de tus músculos</h2>
    <div class="musculos">${j.map((x) => `<button type="button" class="fase${x.fase}"${orden.includes(x.g) ? ` data-musculo="${esc(x.g)}" data-ir-grafica="1"` : ' disabled'} aria-label="${esc(x.g)}: ${fase[x.fase].toLowerCase()}, ${cuandoFue(x.dias)}">
      <i aria-hidden="true">${x.fase === 3 ? FLOR_MUSCULO[x.g] : x.fase === 2 ? '🌿' : x.fase === 1 ? '🌱' : '🌰'}</i><b>${esc(x.g)}</b><small>${cuandoFue(x.dias)}</small></button>`).join('')}</div>
    <p class="pie leyenda-jardin"><span>🌰 Dormido</span><span>🌱 Con sed</span><span>🌿 Creciendo</span><span>🌻 En flor</span></p>
    ${ej ? `<div class="idea mimo"><span class="idea-icono" aria-hidden="true">💧</span><p><b>¿Regamos ${m.g === 'Piernas' ? 'las piernas' : m.g === 'Espalda' ? 'la espalda' : /s$/.test(m.g) ? `los ${m.g.toLowerCase()}` : `el ${m.g.toLowerCase()}`}?</b><small>Con 3 series de ${esc(ej.toLowerCase())} ya brota</small></p>
      <div class="idea-botones"><button type="button" class="idea-si" data-mimo="${esc(ej)}" data-grupo="${esc(m.g)}">Añadir a hoy</button><button type="button" class="idea-otra" data-mimo-no="${esc(m.g)}">No, gracias</button></div></div>` : ''}`;
}
function regarMusculo(ej, grupo) {
  if (estado.dia === null) estado.dia = diaSugerido();
  anadirHoy(ej, grupo);
  estado.vista = 'hoy';
  $('#pantalla').scrollTo(0, 0);
  pintar();
  decir('Añadido a hoy. ¡A regar!');
}
