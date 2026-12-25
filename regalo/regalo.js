(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const BASE = 'data/';
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // siempre se entra por la portada
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let key = null;
  let manifest = null;
  const fullCache = new Map(); // originales ya descifrados (para el visor y las descargas)

  const show = (state) => { document.body.dataset.state = state; };

  // ---------- Entrada ----------
  async function init() {
    if (!Gift.isOpen()) return show('wait');
    const saved = localStorage.getItem(Gift.SESSION_KEY);
    if (saved && (await open(saved))) return;
    show('gate');
    $('#pw').focus();
  }

  async function open(pw) {
    show('loading');
    let res;
    try {
      res = await Gift.unlock(pw, BASE);
    } catch {
      show('gate');
      $('#err').textContent = 'Sin conexión. Prueba otra vez.';
      return false;
    }
    if (!res) { show('gate'); return false; }
    localStorage.setItem(Gift.SESSION_KEY, pw); // no volver a pedirla en este dispositivo
    ({ key, manifest } = res);
    try {
      await build();
    } catch {
      show('gate');
      $('#err').textContent = 'No se pudieron cargar las imágenes. Revisa la conexión y prueba otra vez.';
      return false;
    }
    show('ready');
    return true;
  }

  $('#gate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#pw');
    const ok = await open(input.value);
    if (ok) return;
    const field = $('#gate-form');
    field.classList.remove('shake');
    void field.offsetWidth;
    field.classList.add('shake');
    $('#err').textContent ||= 'Esa no es. Prueba otra vez.';
    input.select();
  });
  $('#pw').addEventListener('input', () => { $('#err').textContent = ''; });

  // ---------- Construir la página ----------
  async function imageURL(item) {
    const plain = await Gift.decrypt(key, await Gift.fetchBin(BASE + item.d));
    return URL.createObjectURL(new Blob([plain], { type: 'image/jpeg' }));
  }

  const mb = (bytes) => `${(bytes / 1e6).toFixed(1).replace('.', ',')} MB`;
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const roman = (n) => ROMAN[n - 1] || String(n);
  // "Ana & Luis" → "A&L" (para el sello de lacre)
  const initials = (names) => names.split(/\s*&\s*|\s+y\s+/i).map((w) => w.trim()[0] || '').join('&');

  async function build() {
    const all = [manifest.tracklist, ...manifest.tracks];
    const urls = await Promise.all(all.map(imageURL));

    const poster = $('#poster');
    poster.src = urls[0];
    poster.alt = `Tracklist · ${manifest.names}`;
    $('#by').textContent = `de ${manifest.names}`;
    $('#hero-artist').textContent = `${manifest.names}${manifest.date ? `, ${manifest.date}` : ''}`;
    $('#seal').textContent = initials(manifest.names);
    $('#sign-date').textContent = manifest.date || '';
    poster.addEventListener('click', () => openViewer(manifest.tracklist, urls[0]));
    $('#dl-poster').addEventListener('click', (e) => downloadOne(manifest.tracklist, e.currentTarget));

    const tpl = $('#slide-tpl').content;
    const slides = $('#slides');
    const dots = $('#dots');
    manifest.tracks.forEach((t, i) => {
      const li = tpl.firstElementChild.cloneNode(true);
      li.id = `track-${i + 1}`;
      li.setAttribute('aria-label', `Obra ${i + 1} de ${manifest.tracks.length}: ${t.title}`);
      const img = li.querySelector('img');
      img.src = urls[i + 1];
      img.alt = `${t.title} · ${manifest.names}`;
      img.addEventListener('click', () => openViewer(t, urls[i + 1]));
      li.querySelector('.no').textContent = `N.º ${String(i + 1).padStart(2, '0')}`;
      li.querySelector('.placard-title').textContent = t.title;
      li.querySelector('.placard-artist').textContent = t.artist;
      li.querySelector('.album').textContent = t.year ? `${t.album} · ${t.year}` : t.album;
      li.querySelector('.duration').textContent = t.duration;
      const yt = li.querySelector('.yt');
      yt.href = t.youtube;
      yt.setAttribute('aria-label', `Escuchar ${t.title} en YouTube`);
      li.querySelector('.dl').addEventListener('click', (e) => downloadOne(t, e.currentTarget));
      slides.append(li);

      const dot = document.createElement('button');
      dot.setAttribute('aria-label', `Ir a ${t.title}`);
      dot.addEventListener('click', () => go(i));
      dots.append(dot);
    });

    const totalBytes = all.reduce((s, it) => s + it.bytes, 0);
    const how = { share: 'se guardan en tu galería', folder: 'eliges una carpeta y se guardan ahí', each: 'se descargan una por una' }[saveMode];
    $('#all-note').textContent = `${all.length} imágenes en calidad original · ${mb(totalBytes)} · ${how}`;
    $('#sign').textContent = manifest.names;
    $('#dl-all').addEventListener('click', (e) => downloadAll(e.currentTarget));
    setCurrent(0);
  }

  // ---------- Carrusel ----------
  const vp = $('#viewport');
  let current = 0;
  let raf = 0;

  function setCurrent(i) {
    current = i;
    document.querySelectorAll('.slide').forEach((s, k) => s.classList.toggle('is-current', k === i));
    document.querySelectorAll('#dots button').forEach((d, k) => d.setAttribute('aria-current', k === i));
    $('#counter').innerHTML = `Obra <b>${roman(i + 1)}</b> de ${roman(manifest.tracks.length)}`;
    schedule();
  }

  // Mientras el carrusel se desplaza solo hacia `target`, las posiciones intermedias
  // no cuentan (si no, dos clics rápidos en "siguiente" se pisan).
  let target = null;
  let targetTimer = 0;
  const releaseTarget = () => { target = null; clearTimeout(targetTimer); };

  function go(i) {
    const n = manifest.tracks.length;
    i = Math.max(0, Math.min(n - 1, i));
    target = i;
    clearTimeout(targetTimer);
    targetTimer = setTimeout(releaseTarget, 1200); // por si el navegador no avisa al terminar
    setCurrent(i);
    vp.scrollTo({ left: i * vp.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  vp.addEventListener('scroll', () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (target !== null) {
        if (Math.abs(vp.scrollLeft - target * vp.clientWidth) < 2) releaseTarget();
        return;
      }
      const i = Math.round(vp.scrollLeft / vp.clientWidth);
      if (i !== current) setCurrent(i);
    });
  }, { passive: true });
  vp.addEventListener('scrollend', () => { if (target !== null) releaseTarget(); });
  // si la persona desliza con el dedo, manda ella
  vp.addEventListener('pointerdown', releaseTarget, { passive: true });
  vp.addEventListener('wheel', releaseTarget, { passive: true });

  const step = (d) => go((current + d + manifest.tracks.length) % manifest.tracks.length);
  $('#prev').addEventListener('click', () => step(-1));
  $('#next').addEventListener('click', () => step(1));

  // ---------- Reproducción automática ----------
  // Avanza sola cada AUTO ms mientras el carrusel está a la vista. Se detiene si se pausa,
  // si se abre el visor, si la pestaña está oculta o mientras el ratón está encima.
  const AUTO = 6500;
  const playBtn = $('#play');
  let playing = !reduceMotion;
  let visible = false;
  let autoTimer = 0;
  document.querySelector('.tracks').style.setProperty('--auto', `${AUTO}ms`);

  function schedule() {
    clearTimeout(autoTimer);
    const run = playing && visible && !document.hidden && $('#lightbox').hidden;
    document.querySelectorAll('#dots button').forEach((d, k) => {
      d.classList.remove('run');
      if (run && k === current) { void d.offsetWidth; d.classList.add('run'); } // reinicia la barra
    });
    if (run) autoTimer = setTimeout(() => step(1), AUTO);
  }

  function setPlaying(on) {
    playing = on;
    playBtn.setAttribute('aria-pressed', on);
    playBtn.setAttribute('aria-label', on ? 'Pausar' : 'Reproducir');
    schedule();
  }
  playBtn.addEventListener('click', () => setPlaying(!playing));
  setPlaying(playing);

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; schedule(); }, { threshold: 0.55 }).observe(vp);
  document.addEventListener('visibilitychange', schedule);


  addEventListener('keydown', (e) => {
    if (document.body.dataset.state !== 'ready' || e.target.matches('input')) return;
    if (!$('#lightbox').hidden) {
      if (e.key === 'Escape') closeViewer();
      return;
    }
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  });

  // Al girar el móvil o cambiar el tamaño, mantener la canción actual centrada
  addEventListener('resize', () => vp.scrollTo({ left: current * vp.clientWidth }));

  // ---------- Originales: descarga + descifrado con progreso ----------
  async function getFull(item, onProgress) {
    if (fullCache.has(item.f)) { onProgress?.(1); return fullCache.get(item.f); }
    const plain = await Gift.decrypt(key, await Gift.fetchBin(BASE + item.f, onProgress));
    const blob = new Blob([plain], { type: 'image/jpeg' }); // Blob: el navegador puede pasarlo a disco y libera RAM
    fullCache.set(item.f, blob);
    return blob;
  }

  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }

  async function withProgress(btn, work) {
    if (btn.disabled) return;
    const label = btn.querySelector('.label');
    const original = label.textContent;
    btn.disabled = true;
    const set = (p) => {
      btn.style.setProperty('--p', p.toFixed(3));
      label.textContent = `Descargando… ${Math.round(p * 100)}%`;
    };
    set(0);
    try {
      await work(set);
      label.textContent = 'Listo';
    } catch {
      label.textContent = 'Error, prueba otra vez';
    }
    setTimeout(() => {
      label.textContent = original;
      btn.style.removeProperty('--p');
      btn.disabled = false;
    }, 2000);
  }

  function downloadOne(item, btn) {
    return withProgress(btn, async (set) => {
      save(await getFull(item, set), item.file);
    });
  }

  // ---------- Descargar todo, sin zip ----------
  // móvil: hoja de compartir del sistema → "Guardar imágenes" las deja en la galería
  // ordenador: se elige una carpeta y se guardan ahí, sueltas
  // si no hay ninguna de las dos: una descarga por imagen
  const testFile = new File([''], 'a.jpg', { type: 'image/jpeg' });
  const canShareFiles = !!navigator.canShare && navigator.canShare({ files: [testFile] }) && matchMedia('(pointer: coarse)').matches;
  const canPickFolder = 'showDirectoryPicker' in window;
  const saveMode = canShareFiles ? 'share' : canPickFolder ? 'folder' : 'each';
  const allItems = () => [manifest.tracklist, ...manifest.tracks];
  let shareReady = null;          // las fotos ya preparadas, a la espera del segundo toque

  async function fetchAll(set) {
    const items = allItems();
    const total = items.reduce((s, it) => s + it.bytes, 0);
    let done = 0;
    const out = [];
    for (const it of items) {
      const blob = await getFull(it, (p) => set((done + p * it.bytes) / total));
      done += it.bytes;
      out.push({ it, blob });
    }
    return out;
  }

  async function downloadAll(btn) {
    const label = btn.querySelector('.label');

    if (saveMode === 'share') {
      if (shareReady) {             // segundo toque: abrir la hoja de compartir ya mismo
        try {
          await navigator.share({ files: shareReady, title: manifest.names });
          label.textContent = 'Listo';
          shareReady = null;
          setTimeout(() => { label.textContent = 'Descargar todo'; }, 2000);
        } catch (e) {
          if (e.name !== 'AbortError') label.textContent = 'No se pudo, prueba otra vez';
        }
        return;
      }
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const list = await fetchAll((p) => {
          btn.style.setProperty('--p', p.toFixed(3));
          label.textContent = `Preparando… ${Math.round(p * 100)}%`;
        });
        shareReady = list.map(({ it, blob }) => new File([blob], it.file, { type: 'image/jpeg' }));
        label.textContent = `Guardar las ${shareReady.length} fotos`;
      } catch {
        label.textContent = 'Error, prueba otra vez';
      }
      btn.style.removeProperty('--p');
      btn.disabled = false;
      return;
    }

    if (saveMode === 'folder') {
      let dir;
      try {
        dir = await window.showDirectoryPicker({ id: 'regalo', mode: 'readwrite', startIn: 'pictures' });
      } catch (e) {
        if (e.name === 'AbortError') return;       // cerró el selector: no pasa nada
        return downloadEach(btn);
      }
      return withProgress(btn, async (set) => {
        for (const { it, blob } of await fetchAll(set)) {
          const fh = await dir.getFileHandle(it.file, { create: true });
          const w = await fh.createWritable();
          await w.write(blob);
          await w.close();
        }
      });
    }

    return downloadEach(btn);
  }

  function downloadEach(btn) {
    return withProgress(btn, async (set) => {
      for (const { it, blob } of await fetchAll(set)) {
        save(blob, it.file);
        await new Promise((r) => setTimeout(r, 400));   // los navegadores frenan descargas en ráfaga
      }
    });
  }

  // ---------- Visor: el original a pantalla completa ----------
  const lb = $('#lightbox');
  const lbImg = $('#lb-img');
  const lbStatus = $('#lb-status');
  let lbUrl = null;
  let lbToken = 0;
  let lbFull = { w: 0, h: 0 };

  async function openViewer(item, previewUrl) {
    const token = ++lbToken;
    setZoom(false);
    lbImg.src = previewUrl;              // se ve al instante…
    lbFull = { w: item.fw, h: item.fh };
    lbImg.alt = item.title || 'Tracklist';
    lb.hidden = false;
    schedule();
    document.body.style.overflow = 'hidden';
    $('#lb-close').focus();
    lbStatus.textContent = 'Cargando calidad original… 0%';
    try {
      const blob = await getFull(item, (p) => {
        if (token === lbToken) lbStatus.textContent = `Cargando calidad original… ${Math.round(p * 100)}%`;
      });
      if (token !== lbToken) return;
      if (lbUrl) URL.revokeObjectURL(lbUrl);
      lbUrl = URL.createObjectURL(blob);
      lbImg.src = lbUrl;                  // …y se sustituye por el original sin pérdida
      lbStatus.textContent = `Calidad original · ${mb(item.bytes)}`;
    } catch {
      if (token === lbToken) lbStatus.textContent = 'Vista previa (no se pudo cargar el original)';
    }
  }

  function closeViewer() {
    lbToken++;
    setZoom(false);
    lb.hidden = true;
    lbImg.removeAttribute('src');         // suelta el original descomprimido (mucha RAM en móviles)
    if (lbUrl) { URL.revokeObjectURL(lbUrl); lbUrl = null; }
    schedule();
    document.body.style.overflow = '';
  }

  // Ampliado = píxeles reales del original (1:1 con la pantalla)
  function setZoom(zoomed) {
    lb.classList.toggle('zoomed', zoomed);
    lbImg.style.width = zoomed && lbFull.w ? `${lbFull.w / (window.devicePixelRatio || 1)}px` : '';
    const z = $('#lb-zoom');
    z.setAttribute('aria-pressed', zoomed);          // cambia la lupa: + → −
    z.setAttribute('aria-label', zoomed ? 'Ajustar a la pantalla' : 'Ampliar a tamaño real');
  }
  const toggleZoom = () => setZoom(!lb.classList.contains('zoomed'));
  $('#lb-close').addEventListener('click', closeViewer);
  $('#lb-zoom').addEventListener('click', toggleZoom);
  lbImg.addEventListener('click', toggleZoom);
  $('#lb-scroll').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeViewer(); });

  // ---------- Ambiente: guirnalda de luces y nieve ----------
  function buildLights() {
    const W = innerWidth, H = innerWidth < 480 ? 60 : 90;
    const sag = H * 0.55;
    const spans = Math.max(2, Math.round(W / 420));      // tramos colgando entre clavos
    const seg = W / spans;
    let d = '', bulbs = '';
    for (let k = 0; k < spans; k++) {
      const x0 = k * seg, x1 = x0 + seg;
      d += `M${x0},2 Q${x0 + seg / 2},${2 + sag * 2} ${x1},2 `;
      const n = Math.max(5, Math.round(seg / 46));
      for (let j = 1; j < n; j++) {
        const t = j / n;                                    // punto sobre la curva cuadrática
        const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * (x0 + seg / 2) + t * t * x1;
        const y = (1 - t) ** 2 * 2 + 2 * (1 - t) * t * (2 + sag * 2) + t * t * 2;
        const at = `cx="${x.toFixed(1)}" cy="${(y + 3).toFixed(1)}"`;
        bulbs += `<circle class="halo" ${at} r="13"/><circle class="bulb" ${at} r="${innerWidth < 480 ? 2.6 : 3.2}" style="--d:${(2 + Math.random() * 2.5).toFixed(2)}s;--delay:-${(Math.random() * 3).toFixed(2)}s"/>`;
      }
    }
    $('#lights').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><radialGradient id="halo"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".7"/><stop offset=".45" stop-color="#ffbe5a" stop-opacity=".22"/><stop offset="1" stop-color="#ffbe5a" stop-opacity="0"/></radialGradient></defs><path class="wire" d="${d}"/>${bulbs}</svg>`;
  }

  function buildSnow() {
    if (reduceMotion) return;
    const n = innerWidth < 600 ? 22 : 40;
    let html = '';
    for (let i = 0; i < n; i++) {
      const s = 1.5 + Math.random() * 3;
      html += `<i style="--x:${(Math.random() * 100).toFixed(1)}%;--s:${s.toFixed(1)}px;--o:${(0.25 + Math.random() * 0.45).toFixed(2)};` +
        `--dur:${(12 + Math.random() * 14).toFixed(1)}s;--delay:-${(Math.random() * 26).toFixed(1)}s;--dx:${(Math.random() * 80 - 40).toFixed(0)}px"></i>`;
    }
    $('#snow').innerHTML = html;
  }

  buildLights();
  buildSnow();
  let lightsW = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== lightsW) { lightsW = innerWidth; buildLights(); } });

  // ---------- Invitación a bajar: se va al hacer scroll ----------
  const cue = $('#scroll-cue');
  const updateCue = () => cue.classList.toggle('gone', scrollY > 60);
  addEventListener('scroll', updateCue, { passive: true });
  updateCue();

  init();
})();
