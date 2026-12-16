'use strict';
// ---------- Cuánto dura cada entreno ----------
// Cada serie apuntada en la app lleva su hora dentro del ID (a + milisegundos en base 36 + 5 letras al azar),
// así que la duración de cada entreno se puede sacar siempre, también la de los antiguos: de la primera serie
// a la última, más 2 minutos por la primera serie. Si entre dos series pasa más de hora y cuarto, eran dos
// ratos distintos del mismo día (mañana y tarde): cuenta el rato con más series.
const HUECO_MAX = 75 * 6e4;
function duracionesEntrenos(filas) {
  const porFecha = new Map();
  for (const f of filas) {
    const t = horaDeId(f[F.ID]);
    if (!t || f[F.ORIGEN] !== 'app') continue;
    if (!porFecha.has(f[F.FECHA])) porFecha.set(f[F.FECHA], []);
    porFecha.get(f[F.FECHA]).push({ t, f });
  }
  const out = [];
  for (const [fecha, l] of porFecha) {
    l.sort((a, b) => a.t - b.t);
    const ratos = [[l[0]]];
    for (let i = 1; i < l.length; i++) {
      if (l[i].t - l[i - 1].t > HUECO_MAX) ratos.push([]);
      ratos[ratos.length - 1].push(l[i]);
    }
    const r = ratos.sort((a, b) => b.length - a.length)[0];
    const min = Math.round((r[r.length - 1].t - r[0].t) / 6e4) + 2;
    if (r.length < 3 || min < 8 || min > 300) continue;
    const dia = +r[0].f[F.DIA], rutina = (estado.rutina.find((x) => x.dia === dia) || {}).nombre || '';
    const tipo = rutina === 'Descanso' || !rutina ? 'Mini entreno' : rutina;
    out.push({ fecha, dia, tipo, min, series: r.length, hora: new Date(r[0].t) });
  }
  return out.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
}
const textoMin = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`);
const COLOR_TIPO = ['#FF7DB0', '#FFC531', '#7FD1FF', '#9BE38B', '#C9A3DB', '#FF9F6B'];

// En Constancia: cuánto le duran los entrenos de cada tipo, y los últimos en columnas.
function pintarDuraciones() {
  const l = duracionesEntrenos(estado.filas);
  if (l.length < 2) return '';
  const tipos = [...new Set(l.map((x) => x.tipo))];
  const color = (t) => COLOR_TIPO[tipos.indexOf(t) % COLOR_TIPO.length];
  const porTipo = tipos.map((t) => {
    const d = l.filter((x) => x.tipo === t);
    return { t, n: d.length, media: Math.round(d.reduce((s, x) => s + x.min, 0) / d.length), max: Math.max(...d.map((x) => x.min)) };
  }).sort((a, b) => b.media - a.media);
  const tope = Math.max(...porTipo.map((x) => x.max));
  const ult = l.slice(-14), alto = Math.max(...ult.map((x) => x.min));
  const mes = l.filter((x) => x.fecha >= desplazar(hoyIso(), -29)), horasMes = mes.reduce((s, x) => s + x.min, 0);
  const media = Math.round(l.reduce((s, x) => s + x.min, 0) / l.length);
  return `<h2 class="gorda seccion">Lo que duran tus entrenos</h2>
    <div class="duraciones">
      <div class="dur-cifras"><div><b>${textoMin(media)}</b><small>de media</small></div><div><b>${textoMin(horasMes)}</b><small>entrenando este mes</small></div><div><b>${l.length}</b><small>${l.length === 1 ? 'entreno medido' : 'entrenos medidos'}</small></div></div>
      <ul class="dur-tipos">${porTipo.map((x) => `<li><span>${esc(x.t)}<small>${x.n} ${x.n === 1 ? 'vez' : 'veces'}</small></span>
        <div class="dur-barra"><i style="width:${(x.media / tope * 100).toFixed(1)}%;background:${color(x.t)}"></i><em style="left:${(x.max / tope * 100).toFixed(1)}%" title="El más largo"></em></div><b>${textoMin(x.media)}</b></li>`).join('')}</ul>
      <p class="dur-leyenda">Barra: lo normal · rayita: el más largo</p>
      <div class="dur-columnas" role="img" aria-label="Duración de tus últimos entrenos">${ult.map((x) => `<div><b>${x.min}</b><i style="height:${Math.max(6, x.min / alto * 100).toFixed(0)}%;background:${color(x.tipo)}"></i><small>${+x.fecha.slice(8)}</small></div>`).join('')}</div>
      <p class="dur-leyenda">Tus últimos entrenos, en minutos (debajo, el día del mes)</p>
    </div>`;
}

// ---------- El resumen al abrir la app ----------
// Una vez al día, al abrirla, y nunca a mitad de un entreno: cómo va, en dibujos, con un guiño de Cesarlópodo.
// Las frases no se repiten hasta haber salido todas las de su grupo.
const FRASES_RESUMEN = {
  vuelve: [
    '¡Marialópoda! Cuánto tiempo sin verte por aquí. 🥹',
    '¡Has vuelto! La oruga ya estaba poniendo cara de pena.',
    'Mira quién ha vuelto… ¡la más guapa del gimnasio! 💗',
    '¡Por fin! Las pesas y yo te echábamos de menos (yo más).'
  ],
  mucho: [
    'Vaya, Marialópoda, {n} días sin entrenar. ¿Has estado de viaje con Cesarlópodo? ¿Malita? Sea lo que sea, hoy volvemos con calma. 💛',
    '{n} días sin pesas… ¿te ha secuestrado una manta? Cesarlópodo paga el rescate en abrazos. 🫂',
    '¡{n} días! ¿Vacaciones con Cesarlópodo o hibernando como los osos? 🐻 Tus músculos te esperan.',
    '{n} días sin entrenar. Si has estado malita, mimos; si de viaje, quiero fotos. Hoy, algo suave. 🌷'
  ],
  algo: [
    '{n} días sin pasar por el gimnasio. Las pesas preguntan por ti. 🏋️‍♀️',
    '¿{n} días ya? Tu hip thrust te echa de menos. Y yo a ti, más. 😘',
    '{n} días de descanso: ya estás recargada. ¡A por ello! ⚡',
    '{n} días sin entrenar. ¿Mucho lío? Con un entreno corto ya cuenta. 💪'
  ],
  poco: [
    '{n} días sin pesas: el descanso justo. Hoy toca brillar. ✨',
    'Músculos descansados y listos. ¿Vamos, Lópoda?',
    'Tus pesas te guardan sitio. 🌻'
  ],
  regreso: [
    '¡Has vuelto al gimnasio después de {n} días! ¿Estabas de viaje con Cesarlópodo, malita o secuestrada por una manta? Qué alegría verte. 💛',
    '{n} días de parón y ya estás otra vez a tope. Volver es lo más difícil, y ya lo has hecho. 🌻',
    'Tras {n} días, las pesas han llorado de emoción al verte. Yo también, un poquito. 🥹'
  ],
  completa: [
    '¡Semana completa! Eres una máquina, Lópoda. 🌻',
    'Todos los entrenos de la semana hechos. Me tienes enamorado (aún más). 💗',
    'Semana redonda. Ahora, a descansar como una reina. 👑'
  ],
  enMarcha: [
    'Así me gusta: constancia de campeona. 💪',
    'Vas sumando, Lópoda. Paso a paso se llega lejísimos.',
    'Qué bien lo estás haciendo esta semana. 🌱',
    'La oruga más constante del mundo. 🐛✨'
  ],
  empezar: [
    'Semana nueva, oruga nueva. ¿Estrenamos el árbol? 🌳',
    'Primer entreno de la semana a la vista. Tú puedes. 💛',
    'Lunes mental: hoy empieza lo bueno.'
  ],
  amor: [
    'Te quiero de aquí a Alemania. Ida y vuelta. — Cesarlópodo',
    'Pase lo que pase hoy, alguien está muy orgulloso de ti. — Cesarlópodo',
    'Eres mi persona favorita, entrenes o no. Pero entrena. 😘 — Cesarlópodo',
    'Un besito antes de empezar. Y otro al acabar. — Cesarlópodo',
    'Cada día más fuerte y más bonita. ¿Cómo lo haces? — Cesarlópodo',
    'Me haces muy feliz, Lópoda. — Cesarlópodo',
    'Cuando estemos juntos, te llevo la botella de agua al gimnasio. — Cesarlópodo'
  ]
};
function fraseSinRepetir(grupo, n) {
  const pool = FRASES_RESUMEN[grupo], usadas = leer('resumenUsadas', {});
  let libres = pool.map((_, i) => i).filter((i) => !(usadas[grupo] || []).includes(i));
  if (!libres.length) { usadas[grupo] = []; libres = pool.map((_, i) => i); }
  const i = azar(libres);
  usadas[grupo] = (usadas[grupo] || []).concat(i);
  guardar('resumenUsadas', usadas);
  return pool[i].replace('{n}', n);
}
const diasHasta = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

// Lo que hay que decirle hoy: cuántos días sin entrenar, cuántos sin abrir la app y cómo va la semana.
function datosResumen(hoy, ultimaApertura) {
  const fechas = estado.filas.filter((f) => f[F.EJ] !== CAMINADORA && f[F.FECHA] < hoy).map((f) => f[F.FECHA]);
  const ultimo = fechas.length ? fechas.reduce((m, x) => (x > m ? x : m)) : null;
  const sin = ultimo ? diasHasta(ultimo, hoy) : null;
  const sinAbrir = ultimaApertura ? diasHasta(ultimaApertura, hoy) : 0;
  const semana = entrenosDeEstaSemana(), objetivo = objetivoSemanal();
  // Si acaba de volver tras un parón largo, se celebra una vez.
  const dias = [...new Set(fechas)].sort();
  let vuelta = null, parada = 0;
  for (let i = dias.length - 1; i > 0 && diasHasta(dias[i], hoy) <= 7; i--) {
    const hueco = diasHasta(dias[i - 1], dias[i]);
    if (hueco >= 10) { vuelta = dias[i]; parada = hueco; break; }
  }
  let grupo;
  if (vuelta && sin < 4 && leer('regresoVisto', '') !== vuelta) grupo = 'regreso';
  else if (sinAbrir >= 7) grupo = 'vuelve';
  else if (sin !== null && sin >= 10) grupo = 'mucho';
  else if (sin !== null && sin >= 4) grupo = 'algo';
  else if (semana >= objetivo) grupo = 'completa';
  else if (semana > 0) grupo = 'enMarcha';
  else if (sin !== null && sin >= 2) grupo = 'poco';
  else grupo = 'empezar';
  return { ultimo, sin, sinAbrir, semana, objetivo, grupo, vuelta, parada };
}

// El reto de hoy: el día que le toca y un ejercicio con un número concreto que intentar.
function retoDeHoy(d) {
  const dia = diaSugerido(), lista = dia === null ? [] : ejerciciosDia(dia).filter((r) => !r.circuito && !r.medida && !SIN_LASTRE[r.ejercicio]);
  const nombre = (diasRutina().find((x) => x.dia === dia) || {}).nombre || '';
  const cab = dia === null ? '' : `Hoy toca día ${dia}${nombre && nombre !== 'Descanso' ? `, ${nombre.toLowerCase()}` : ', mini entreno'}`;
  if (!lista.length) return { cab, reto: '' };
  if (d.sin !== null && d.sin >= 10) {
    const r = lista[0], u = ultimaVez(r.ejercicio);
    const kg = u ? Math.max(...u.series.map((f) => +f[F.KG])) : 0;
    return { cab, reto: kg ? `Para volver: ${esc(r.ejercicio.toLowerCase())} con unos ${num(kg >= 20 ? Math.round(kg * 0.9 / 2.5) * 2.5 : Math.round(kg * 0.9 * 2) / 2)} kg (un 10 % menos). En dos entrenos estás donde lo dejaste.` : 'Para volver, pesos cómodos: en dos entrenos estás donde lo dejaste.' };
  }
  for (const r of lista) {
    const sube = tocaSubir(r);
    if (sube) return { cab, reto: `Reto: <b>${num(sube)} kg</b> en ${esc(r.ejercicio.toLowerCase())}. La última vez te salió todo: ¡toca subir! 💪` };
  }
  // Si no toca subir peso, una repe más que la última vez en el primero del día.
  const r = lista[0], u = ultimaVez(r.ejercicio);
  if (!u) return { cab, reto: '' };
  const mejor = u.series.reduce((m, f) => (+f[F.KG] > +m[F.KG] || (+f[F.KG] === +m[F.KG] && +f[F.REPS] > +m[F.REPS]) ? f : m));
  return { cab, reto: `Reto: <b>${num(+mejor[F.KG])} kg × ${+mejor[F.REPS] + 1}</b> en ${esc(r.ejercicio.toLowerCase())}, una repe más que la última vez.` };
}

// Una línea de peso del último mes, sin ejes: solo la forma, con el último punto marcado.
function lineaPesoMini(pesadas) {
  if (pesadas.length < 3) return '';
  const W = 84, H = 26, ts = pesadas.map((p) => Date.parse(p[0])), vs = pesadas.map((p) => p[1]);
  const x0 = Math.min(...ts), x1 = Math.max(...ts) || x0 + 1, y0 = Math.min(...vs) - 0.2, y1 = Math.max(...vs) + 0.2;
  const X = (t) => 2 + (t - x0) / (x1 - x0 || 1) * (W - 4), Y = (v) => H - 2 - (v - y0) / (y1 - y0) * (H - 4);
  const d = pesadas.map((p, i) => `${i ? 'L' : 'M'}${X(ts[i]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="res-linea" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(ts[ts.length - 1]).toFixed(1)}" cy="${Y(vs[vs.length - 1]).toFixed(1)}" r="3" fill="currentColor"/></svg>`;
}

function tarjetasResumen(d) {
  const out = [];
  // Entrenos: puntos de la semana, o los días que lleva sin entrenar si son muchos.
  if (d.sin !== null && d.sin >= 4) out.push(`<div class="res-dato aviso"><b>${d.sin}</b><small>días sin entrenar</small><span class="res-emoji">${d.sin >= 10 ? '😴' : '🥱'}</span></div>`);
  else out.push(`<div class="res-dato"><span class="res-puntos">${Array.from({ length: d.objetivo }, (_, i) => `<i class="${i < d.semana ? 'ok' : ''}"></i>`).join('')}</span><b>${d.semana}/${d.objetivo}</b><small>entrenos esta semana</small></div>`);
  // Peso y comida, si hay datos de Salud.
  if (estado.salud && estado.salud.dias && typeof analizarSalud === 'function') {
    let a = null;
    try { a = analizarSalud(estado.salud, estado.filas, hoyIso()); } catch (e) { a = null; }
    if (a) {
      const recientes = a.pesadasTodas.filter((p) => p[0] >= desplazar(a.hoy, -30));
      const ultimaPesada = a.pesadasTodas.length ? a.pesadasTodas[a.pesadasTodas.length - 1][0] : null;
      if (a.peso && ultimaPesada && diasHasta(ultimaPesada, a.hoy) <= 10) {
        const e = a.objetivo && a.semana !== null ? estadoObjetivo(a) : null;
        out.push(`<div class="res-dato ${e === 'bien' ? 'bien' : e ? 'ojo' : ''}">${lineaPesoMini(recientes)}<b>${kgTexto(a.peso)}</b><small>${a.semana !== null ? `${kgSemana(a.semana)}${e === 'bien' ? ' · ¡justo! 🎯' : ''}` : 'tu peso'}</small></div>`);
      } else out.push('<div class="res-dato ojo"><span class="res-emoji">⚖️</span><b>¿Te pesas?</b><small>una mañana de estas, en ayunas</small></div>');
      const meta = a.objetivo && a.objetivo.kcal;
      if (a.hayComida && a.comeMedia) {
        const pct = meta ? Math.min(130, a.comeMedia / meta * 100) : null;
        out.push(`<div class="res-dato">${pct !== null ? `<span class="res-barra"><i style="width:${(pct / 1.3).toFixed(0)}%"></i><em style="left:${(100 / 1.3).toFixed(0)}%"></em></span>` : '<span class="res-emoji">🍽️</span>'}<b>${miles(a.comeMedia)}</b><small>kcal al día${meta ? ` · meta ${miles(meta)}` : ''}</small></div>`);
      }
    }
  }
  // Lo que suele durar un entreno.
  const dur = duracionesEntrenos(estado.filas).slice(-8);
  if (out.length < 3 && dur.length >= 3) out.push(`<div class="res-dato"><span class="res-emoji">⏱️</span><b>${textoMin(Math.round(dur.reduce((s, x) => s + x.min, 0) / dur.length))}</b><small>te dura un entreno</small></div>`);
  return out.slice(0, 3).join('');
}

// Cuándo abrió la app por última vez antes de hoy. Se guarda por día: recargar no borra la ausencia.
function aperturaAnterior(hoy) {
  const a = leer('apertura', null);
  if (a && a.dia === hoy) return a.antes;
  const antes = a ? a.dia : leer('ultimaApertura', null);
  guardar('apertura', { dia: hoy, antes: antes === hoy ? null : antes });
  return antes === hoy ? null : antes;
}
// Está entrenando si ha apuntado algo hoy o en las últimas 3 horas (por si pasa de medianoche).
const entrenandoAhora = () => {
  const hoy = hoyIso(), hace = Date.now() - 3 * 36e5;
  return estado.filas.some((f) => f[F.ORIGEN] === 'app' && (f[F.FECHA] === hoy || (f[F.FECHA] >= desplazar(hoy, -1) && horaDeId(f[F.ID]) > hace)));
};
let resumenAbierto = null; // { dia, d, titulo, amor }: lo que enseña la tarjeta ahora mismo
const resumenEnPantalla = () => !$('#capa').hidden && !!document.querySelector('#capa .resumen');

function tituloResumen(d) {
  return d.grupo === 'vuelve' && d.sin !== null && d.sin >= 10 ? `${fraseSinRepetir('vuelve')} ${fraseSinRepetir('mucho', d.sin)}`
    : fraseSinRepetir(d.grupo, d.grupo === 'regreso' ? d.parada : d.sin);
}
function htmlResumen({ d, titulo, amor }, anima) {
  const reto = retoDeHoy(d);
  return `<div class="tarjeta resumen${anima ? '' : ' quieta'}" role="dialog" aria-label="Tu resumen">
    <div class="bicho${d.sin !== null && d.sin >= 10 ? '' : ' salta'}">${svgBicho}</div>
    <p class="res-titulo">${esc(titulo)}</p>
    <div class="res-datos">${tarjetasResumen(d)}</div>
    ${reto.cab ? `<div class="res-reto"><small>${esc(reto.cab)}</small>${reto.reto ? `<p>${reto.reto}</p>` : ''}</div>` : ''}
    <p class="cesar">${esc(amor)}</p>
    <button type="button" class="principal" data-accion="cerrar-resumen">${d.sin !== null && d.sin >= 4 ? '¡Vamos a volver!' : '¡Vamos!'}</button>
  </div>`;
}
// Sale en cuanto abre la app o vuelve a ella, con lo guardado en el móvil, sin esperar a la red.
// Solo cuenta como visto cuando ella lo cierra: si la app se recarga o se duerme antes, vuelve a salir.
function mostrarResumen() {
  const hoy = hoyIso();
  if (!estado.codigo || !estado.rutina.length) return;
  const antes = aperturaAnterior(hoy);
  if (leer('resumenVisto', '') === hoy || !$('#capa').hidden || entrenandoAhora()) return;
  const d = datosResumen(hoy, antes);
  resumenAbierto = { dia: hoy, d, titulo: tituloResumen(d), amor: fraseSinRepetir('amor') };
  const c = $('#capa');
  c.innerHTML = htmlResumen(resumenAbierto, true);
  c.hidden = false;
  vibrar([15, 40, 15]);
}
// Cuando llegan datos nuevos con la tarjeta abierta, se ponen al día las cifras sin cambiarle la frase.
function refrescarResumen() {
  if (!resumenAbierto || !resumenEnPantalla()) return;
  const d = datosResumen(resumenAbierto.dia, aperturaAnterior(resumenAbierto.dia));
  if (d.grupo !== resumenAbierto.d.grupo || d.sin !== resumenAbierto.d.sin) resumenAbierto.titulo = tituloResumen(d);
  resumenAbierto.d = d;
  $('#capa').innerHTML = htmlResumen(resumenAbierto, false);
}
function resumenVisto() {
  if (!resumenAbierto) return;
  guardar('resumenVisto', resumenAbierto.dia);
  if (resumenAbierto.d.grupo === 'regreso') guardar('regresoVisto', resumenAbierto.d.vuelta);
  resumenAbierto = null;
}
