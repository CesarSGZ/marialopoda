'use strict';
// ---------- Tu rewind ----------
// El vídeo del año. Es privado: no está en esta web, lo guarda el servidor de Cesarlópodo y solo lo da con la clave de su app.
// El botón se esconde solo cuando acaba la temporada. La primera vez se descarga y se queda en el móvil.
const REWIND_URL = 'https://cesar-solla.pages.dev/api/rewind', REWIND_HASTA = '2027-01-31', REWIND_ID = '2026';
let rewindVideo = null, rewindBajando = null;
const hayRewind = () => hoyIso() <= REWIND_HASTA;

const rewindCaja = (modo, fn) => new Promise((si, no) => {
  const a = indexedDB.open('marialopoda-rewind', 1);
  a.onupgradeneeded = () => a.result.createObjectStore('videos');
  a.onerror = () => no(a.error);
  a.onsuccess = () => { const t = a.result.transaction('videos', modo), r = fn(t.objectStore('videos')); t.oncomplete = () => { a.result.close(); si(r.result); }; t.onabort = t.onerror = () => { a.result.close(); no(t.error); }; };
});
const deBase64 = (t) => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

async function bajarRewind(avance) {
  const c = partesCodigo(), pide = async (q) => {
    for (let i = 0; ; i++) {
      try { const r = await fetch(REWIND_URL + q, { headers: { 'x-pique': c.k } }); if (r.ok) return r; throw new Error(r.status); } catch (e) { if (i >= 3) throw e; await new Promise((s) => setTimeout(s, 700 * (i + 1))); }
    }
  };
  const info = await (await pide('')).json(), trozos = new Array(info.partes);
  try { const g = await rewindCaja('readonly', (s) => s.get(REWIND_ID)); if (g && g.datos.byteLength === info.bytes && g.version === info.version) return new Blob([g.datos], { type: 'video/mp4' }); } catch (e) { /* sin almacén: se descarga */ }
  let sig = 0, hechos = 0;
  await Promise.all([0, 1, 2].map(async () => { while (sig < info.partes) { const n = sig++; trozos[n] = deBase64(await (await pide(`?parte=${n}`)).text()); avance(++hechos / info.partes); } }));
  const blob = new Blob(trozos, { type: 'video/mp4' });
  if (blob.size !== info.bytes) throw new Error('incompleto');
  blob.arrayBuffer().then((datos) => rewindCaja('readwrite', (s) => s.put({ datos, version: info.version }, REWIND_ID))).catch(() => {});
  return blob;
}

const pintarRewind = () => (hayRewind() ? `<button type="button" class="rewind-boton" data-rewind="abrir"><span class="rewind-play" aria-hidden="true"></span><span><b>Ver tu rewind</b><small>Tu 2026, en vídeo</small></span></button>` : '');

function cerrarRewind() {
  const c = document.getElementById('rewind'); if (!c) return;
  const v = c.querySelector('video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
  c.remove(); const b = document.querySelector('[data-rewind=abrir]'); if (b) b.focus();
}
async function abrirRewind() {
  if (document.getElementById('rewind')) return;
  const c = document.createElement('div'); c.id = 'rewind'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.setAttribute('aria-label', 'Tu rewind 2026');
  c.innerHTML = `<button type="button" class="rewind-x" data-rewind="cerrar" aria-label="Cerrar">✕</button><div class="rewind-carga"><div class="bicho">${svgBicho}</div><p class="gorda">Rebobinando…</p><div class="rewind-barra"><i></i></div></div>`;
  document.body.appendChild(c); c.querySelector('.rewind-x').focus();
  const barra = c.querySelector('.rewind-barra i');
  try {
    if (!rewindVideo) { rewindBajando = rewindBajando || bajarRewind((k) => { const i = document.querySelector('.rewind-barra i'); if (i) i.style.transform = `scaleX(${k})`; }); rewindVideo = await rewindBajando; }
  } catch (e) {
    rewindBajando = null; if (!c.isConnected) return;
    c.querySelector('.rewind-carga').innerHTML = `<div class="bicho">${svgBicho}</div><p class="gorda">No llega</p><p>Comprueba la conexión y prueba otra vez.</p><button type="button" class="rewind-si" data-rewind="otra">Probar otra vez</button>`; return;
  }
  rewindBajando = null; if (!c.isConnected) return; barra.style.transform = 'scaleX(1)';
  const url = URL.createObjectURL(rewindVideo);
  c.querySelector('.rewind-carga').remove();
  c.insertAdjacentHTML('afterbegin', `<video playsinline preload="auto" src="${url}"></video><button type="button" class="rewind-tapa" data-rewind="play" aria-label="Reproducir"><span class="rewind-play grande" aria-hidden="true"></span><small>Con sonido 🔊</small></button>`);
  const v = c.querySelector('video'), tapa = c.querySelector('.rewind-tapa');
  // El iPhone no enseña nada hasta que se le pide un fotograma.
  v.addEventListener('loadedmetadata', () => { v.currentTime = 0.6; }, { once: true });
  v.addEventListener('error', () => { if (!v.getAttribute('src')) return; tapa.hidden = true; if (!c.querySelector('.rewind-fin')) c.insertAdjacentHTML('beforeend', '<div class="rewind-fin"><p class="gorda">Aquí no se deja ver</p><button type="button" class="rewind-si" data-rewind="guardar">Guardar el vídeo</button></div>'); });
  v.addEventListener('play', () => { tapa.hidden = true; c.classList.add('viendo'); const f = c.querySelector('.rewind-fin'); if (f) f.remove(); });
  v.addEventListener('pause', () => { c.classList.remove('viendo'); if (!v.ended) tapa.hidden = false; });
  v.addEventListener('click', () => v.pause());
  v.addEventListener('ended', () => { tapa.hidden = true; c.insertAdjacentHTML('beforeend', `<div class="rewind-fin"><button type="button" class="rewind-si" data-rewind="play">Verlo otra vez</button><button type="button" class="rewind-no" data-rewind="guardar">Guardar el vídeo</button><button type="button" class="rewind-no" data-rewind="cerrar">Volver a la app</button></div>`); });
}
async function guardarRewind() {
  const f = new File([rewindVideo], 'rewind-2026.mp4', { type: 'video/mp4' });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rewind]'); if (!b) return; const q = b.dataset.rewind;
  if (q === 'abrir') abrirRewind(); else if (q === 'cerrar') cerrarRewind(); else if (q === 'otra') { cerrarRewind(); abrirRewind(); } else if (q === 'guardar') guardarRewind();
  else if (q === 'play') { const v = document.querySelector('#rewind video'); if (v.ended || v.currentTime < 1) v.currentTime = 0; v.play().catch(() => {}); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarRewind(); });
