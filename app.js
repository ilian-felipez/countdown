(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Rendimiento ----------
  // LITE: móviles y equipos modestos → menos partículas y canvas a menor resolución.
  // quality baja sola si se detecta que la animación va lenta (ver frame()).
  const LITE = innerWidth < 700
    || (navigator.hardwareConcurrency || 8) <= 4
    || (navigator.deviceMemory || 8) <= 4;
  let quality = LITE ? 0.65 : 1;
  // Tope de píxeles por canvas: en pantallas 2K/4K dibujar a resolución completa cuesta mucho y no se nota.
  const MAX_PX = LITE ? 1.5e6 : 3.7e6;
  const getDpr = () => Math.min(window.devicePixelRatio || 1, quality < 0.6 && !LITE ? 1 : LITE ? 1.5 : 2,
    Math.sqrt(MAX_PX / (innerWidth * innerHeight)));
  let dpr = getDpr(); // se actualiza en resize()
  const cnt = (n) => Math.max(1, Math.round(n * (LITE ? 0.5 : 1))); // elementos de las escenas

  // ---------- Reloj: Navidad en UTC-4 ----------
  // Todo se calcula en UTC-4, sin importar la zona horaria de quien visite la página.
  // 25 de diciembre 00:00 en UTC-4 = 25 de diciembre 04:00 UTC.
  const OFFSET_H = -4;
  const TZ = 'Etc/GMT+4'; // nombre IANA de UTC-4 sin horario de verano (el signo va invertido)
  const DAY = 86_400_000;

  const now = () => Date.now();

  const xmas = (year) => Date.UTC(year, 11, 25, -OFFSET_H);

  // La Navidad que toca: la de este año hasta que termina el 25; luego, la del siguiente.
  // Fecha fija: al terminar, la página se queda en modo "llegó" (con el regalo)
  // y ya no salta a la Navidad del año siguiente.
  const YEAR = 2026;
  function currentXmas() {
    return { year: YEAR, target: xmas(YEAR) };
  }

  // Días de calendario que faltan (el 24 a cualquier hora → 1; el 25 → 0)
  const daysLeftAt = (t, target) => (t >= target ? 0 : Math.ceil((target - t) / DAY));

  function phaseFor(dl) {
    if (dl === 0) return 'xmas';
    if (dl === 1) return 'eve';
    if (dl <= 7) return 'week';
    if (dl <= 14) return 'close';
    if (dl <= 24) return 'advent';
    return 'far';
  }

  // ---------- Mensajes: matriz [día][mensaje] ----------
  // El índice es la cantidad de días que faltan (0 = Navidad, 24 = 1 de diciembre).
  // Cada día tiene varios mensajes que van rotando en pantalla.
  const MESSAGES = [
    /* 0  · Navidad */ [
      'Feliz Navidad.',
      'Hoy no se cuenta nada: se disfruta.',
      'Abrazos largos, sobremesa larga.',
      'Que sobre comida y falten ganas de irse.',
    ],
    /* 1  · Nochebuena */ [
      'Esta noche es Nochebuena.',
      'La mesa ya debería estar puesta.',
      'Últimas horas para envolver lo que falta.',
      'Esta noche se cena con calma y sin prisa.',
    ],
    /* 2 */ [
      'Pasado mañana es Navidad.',
      'Mañana es Nochebuena: revisa la lista de la cena.',
      'Dos noches más.',
      'Si falta un regalo, hoy es el día.',
    ],
    /* 3 */ [
      'Tres noches más.',
      'Ya huele a Navidad en todas partes.',
      'Revisa que no falte papel de regalo.',
      'Buen día para hornear algo.',
    ],
    /* 4 */ [
      'Llama a quien extrañas.',
      'Cuatro días: la cuenta va en serio.',
      'Decide quién trae qué a la cena.',
      'Una película navideña esta noche no estaría mal.',
    ],
    /* 5 */ [
      'Revisa las luces del árbol.',
      'Cinco días y contando.',
      'Hoy toca envolver regalos.',
      'Pon música navideña de fondo.',
    ],
    /* 6 */ [
      'Últimas compras, sin pánico.',
      'Seis días. Respira.',
      'Haz la lista del súper para la cena.',
      'Una tarde de chocolate caliente.',
    ],
    /* 7 */ [
      'Una semana.',
      'Empieza la última semana.',
      'Siete días: ya se puede decir que falta poco.',
      'Esta semana se adornan hasta las puertas.',
    ],
    /* 8 */ [
      'Planea la cena de Nochebuena.',
      'Ocho días.',
      '¿Quién se encarga del postre?',
      'Buen día para escribir tarjetas.',
    ],
    /* 9 */ [
      'Un solo dígito. Esto va en serio.',
      'Nueve días.',
      'La cuenta entra en su recta final.',
      'Hoy se prueba alguna receta nueva.',
    ],
    /* 10 */ [
      'Mañana entramos en un solo dígito.',
      'Diez días.',
      'Revisa qué adornos faltan.',
      'Organiza la música de la cena.',
    ],
    /* 11 */ [
      'Envuelve algo hoy.',
      'Once días.',
      'Un regalo envuelto hoy es uno menos el 24.',
      'Las luces se ven mejor de noche: sal a verlas.',
    ],
    /* 12 */ [
      'Doce días, como la canción.',
      'Hoy toca película navideña.',
      '¿Ya tienes los regalos pensados?',
      'Doce días: tiempo de sobra, por ahora.',
    ],
    /* 13 */ [
      'Noche de película navideña.',
      'Trece días.',
      'Busca la receta de la abuela.',
      'Hoy se escribe la lista de invitados.',
    ],
    /* 14 */ [
      'Dos semanas.',
      'Ya se siente en el aire.',
      'Catorce días: medio diciembre.',
      'Buen momento para comprar lo que falta.',
    ],
    /* 15 */ [
      'Escribe la lista. Revísala dos veces.',
      'Quince días.',
      'Hoy toca decidir el menú.',
      'Cada día un poco más cerca.',
    ],
    /* 16 */ [
      'Galletas en el horno.',
      'Dieciséis días.',
      'Prueba a hacer galletas de jengibre.',
      'El árbol ya debería estar puesto.',
    ],
    /* 17 */ [
      'Ya casi vamos por la mitad.',
      'Diecisiete días.',
      'Buen día para adornar la ventana.',
      'Pon un villancico mientras trabajas.',
    ],
    /* 18 */ [
      'Pon villancicos. Nadie te juzga.',
      'Dieciocho días.',
      'Saca tu ropa de invierno favorita.',
      'Tarde de manualidades navideñas.',
    ],
    /* 19 */ [
      'Luces encendidas, oficialmente.',
      'Diecinueve días.',
      'Prueba las luces antes de colgarlas.',
      'Sal a caminar y mira los adornos del barrio.',
    ],
    /* 20 */ [
      'Hora de escoger el árbol.',
      'Veinte días.',
      '¿Árbol natural o el de siempre?',
      'Hoy se arma el nacimiento.',
    ],
    /* 21 */ [
      'Primer chocolate caliente de la temporada.',
      'Veintiún días.',
      'Tres semanas exactas.',
      'Mantas, chocolate y una película.',
    ],
    /* 22 */ [
      '¿Ya pensaste en los regalos?',
      'Veintidós días.',
      'Empieza la lista de regalos.',
      'Pregunta a los tuyos qué les haría ilusión.',
    ],
    /* 23 */ [
      'Buen momento para sacar la caja de adornos.',
      'Veintitrés días.',
      'Desenreda las luces con paciencia.',
      'Hoy la casa empieza a cambiar.',
    ],
    /* 24 · 1 de diciembre */ [
      'Empieza el Adviento.',
      'Veinticuatro días: que comience la cuenta.',
      'Abre la primera casilla del calendario.',
      'Diciembre ya llegó.',
    ],
  ];

  // Antes del 1 de diciembre
  const FAR_MESSAGES = [
    'Todavía no es diciembre, pero ya vamos contando.',
    'Falta, pero la espera también cuenta.',
    'Guarda esta página: aquí se vive la cuenta regresiva.',
    'Cada segundo, un poco más cerca.',
  ];

  // Velocidades del efecto máquina de escribir (ms)
  const TYPE_MS = 48;     // por letra al escribir
  const ERASE_MS = 22;    // por letra al borrar
  const HOLD_MS = 4200;   // tiempo que el mensaje queda completo
  const GAP_MS = 450;     // pausa con el cursor solo antes del siguiente

  const TAG = {
    far: 'Cuenta regresiva', advent: 'Adviento', close: 'Ya casi',
    week: 'Última semana', eve: 'Nochebuena', xmas: 'Hoy es el gran día',
  };

  // ---------- Dígitos que ruedan ----------
  const units = {};
  document.querySelectorAll('.unit').forEach((el) => {
    units[el.dataset.u] = { box: el.querySelector('.digits'), value: null };
  });

  function setDigits(u, str, instant) {
    const unit = units[u];
    if (unit.value === str) return;
    const box = unit.box;

    if (!unit.value || unit.value.length !== str.length) {
      box.innerHTML = '';
      for (const ch of str) {
        const d = document.createElement('div');
        d.className = 'digit';
        d.innerHTML = `<span>${ch}</span>`;
        box.append(d);
      }
      unit.value = str;
      return;
    }

    [...str].forEach((ch, i) => {
      if (unit.value[i] === ch) return;
      const slot = box.children[i];
      if (instant || reduceMotion) { slot.innerHTML = `<span>${ch}</span>`; return; }
      slot.querySelectorAll('.out').forEach((n) => n.remove());
      const old = slot.querySelector('span:not(.out)');
      if (old) {
        old.className = 'out';
        old.addEventListener('animationend', () => old.remove(), { once: true });
      }
      const next = document.createElement('span');
      next.className = 'in';
      next.textContent = ch;
      slot.append(next);
    });
    unit.value = str;
  }

  // ---------- Calendario de Adviento ----------
  const advent = $('#advent');
  for (let i = 1; i <= 24; i++) {
    const li = document.createElement('li');
    li.textContent = i;
    advent.append(li);
  }

  function renderAdvent(dl) {
    const today = dl >= 1 && dl <= 24 ? 25 - dl : dl === 0 ? 25 : 0;
    [...advent.children].forEach((li, idx) => {
      const day = idx + 1;
      li.className = day < today ? 'past' : day === today ? 'today' : '';
    });
  }

  // ---------- Render ----------
  const pad = (n) => String(n).padStart(2, '0');
  const fmtDay = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });
  const fmtTime = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ });
  // "viernes, 25 de diciembre de 2026" → "Viernes 25 de diciembre de 2026"
  const prettyDay = (t) => {
    const str = fmtDay.format(t).replace(',', '');
    return str.charAt(0).toUpperCase() + str.slice(1);
  };

  // ---------- Mensajes: máquina de escribir ----------
  // Escribe letra a letra, espera, borra y pasa al siguiente mensaje del día.
  // Cada llamada a setMessages() cancela el ciclo anterior (msgRun).
  const msgEl = $('#msg');
  const msgText = $('#msg-text');
  const msgSr = $('#msg-sr'); // texto completo para lectores de pantalla
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let msgRun = 0;

  async function typeText(text, id) {
    msgEl.classList.add('typing');
    for (const ch of text) {
      if (id !== msgRun) return;
      msgText.textContent += ch;
      // pequeña variación para que parezca escrito a mano; pausa en la puntuación
      await sleep(TYPE_MS + Math.random() * 40 + (/[.,:;?!]/.test(ch) ? 220 : 0));
    }
    msgEl.classList.remove('typing');
  }

  async function eraseText(id) {
    msgEl.classList.add('typing');
    while (msgText.textContent.length) {
      if (id !== msgRun) return;
      msgText.textContent = msgText.textContent.slice(0, -1);
      await sleep(ERASE_MS);
    }
    msgEl.classList.remove('typing');
  }

  async function setMessages(list, instant) {
    const id = ++msgRun;
    let i = 0;

    if (reduceMotion) { // sin animación: cambia el texto cada pocos segundos
      while (id === msgRun) {
        msgText.textContent = msgSr.textContent = list[i];
        if (list.length < 2) return;
        await sleep(HOLD_MS + 2000);
        i = (i + 1) % list.length;
      }
      return;
    }

    if (instant) msgText.textContent = '';
    else await eraseText(id); // borra el mensaje del día anterior

    while (id === msgRun) {
      msgSr.textContent = list[i];
      await sleep(GAP_MS);
      if (id !== msgRun) return;
      await typeText(list[i], id);
      if (id !== msgRun || list.length < 2) return;
      await sleep(HOLD_MS);
      if (id !== msgRun) return;
      await eraseText(id);
      i = (i + 1) % list.length;
    }
  }
  const body = document.body;
  let lastPhase = null;
  let lastDl = null;
  let lastLeft = null;

  function render(instant = false) {
    const t = now();
    const x = currentXmas(t);
    const dl = daysLeftAt(t, x.target);
    const phase = phaseFor(dl);
    const left = Math.max(0, x.target - t);

    const total = Math.floor(left / 1000);
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;

    setDigits('d', pad(d), instant);
    setDigits('h', pad(h), instant);
    setDigits('m', pad(m), instant);
    setDigits('s', pad(s), instant);

    // Notificaciones: 1 hora antes y al llegar la medianoche
    if (lastLeft !== null) {
      if (lastLeft > 3_600_000 && left <= 3_600_000 && left > 0) notify('Falta 1 hora para Navidad', 'Prepárate, ya casi.');
      if (lastPhase && lastPhase !== 'xmas' && phase === 'xmas') notify('¡Feliz Navidad!', 'Llegó el gran día.');
    }
    lastLeft = left;

    if (phase !== lastPhase) {
      body.dataset.phase = phase;
      if (phase === 'xmas') epicIntro(); // al llegar la medianoche o al entrar el día 25
      else stopShow();
    }

    if (dl !== lastDl) {
      const week = finalWeekInfo(dl, x.target);
      setScene(week, lastDl === null);
      setSnowDensity(phase);
      $('#tag').textContent = week && dl >= 2 ? `${weekdayOf(t)}, ${SCENE_NAMES[week.scene]}` : TAG[phase];
      const h1 = $('#name');
      if (phase === 'xmas') {
        // cada letra entra por separado (ver CSS: letter-in)
        h1.innerHTML = [...'¡Feliz Navidad!']
          .map((ch, k) => `<span style="--k:${k}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
        h1.setAttribute('aria-label', '¡Feliz Navidad!');
      } else {
        h1.textContent = `Navidad ${x.year}`;
        h1.removeAttribute('aria-label');
      }
      $('#date-day').textContent = prettyDay(x.target);
      $('#date-time').textContent = `${fmtTime.format(x.target)} h · UTC−4`;
      setMessages(MESSAGES[dl] ?? FAR_MESSAGES, lastDl === null);
      renderAdvent(dl);
      $('#gift').hidden = phase !== 'xmas';
    }

    document.title = phase === 'xmas'
      ? '¡Feliz Navidad!'
      : `${d ? d + 'd ' : ''}${pad(h)}:${pad(m)}:${pad(s)} · Navidad`;

    lastPhase = phase;
    lastDl = dl;
  }

  function tick() {
    render();
    setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
  }

  // ---------- Última semana: un fondo distinto cada día, cada vez más intenso ----------
  // Desde el lunes de la semana de Navidad (en 2026, el lunes 21) hasta el 25.
  // El índice es la cantidad de días que faltan. La intensidad va de ~0.2 (lunes) a 1 (Navidad)
  // y escala la cantidad de elementos, el brillo, la nieve y las luces.
  const SCENES = ['gold', 'bethlehem', 'stars', 'forest', 'candles', 'candy', 'frost'];
  // Se muestran tras el día de la semana: "Lunes, noche de velas"
  const SCENE_NAMES = {
    gold: 'Navidad', bethlehem: 'la estrella de Belén', stars: 'noche estrellada',
    forest: 'bosque nevado', candles: 'noche de velas', candy: 'bastones de caramelo', frost: 'escarcha',
  };
  const sceneEl = $('#scene');
  const fmtWeekday = new Intl.DateTimeFormat('es', { weekday: 'long', timeZone: TZ });
  const weekdayOf = (t) => { const w = fmtWeekday.format(t); return w[0].toUpperCase() + w.slice(1); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  let sceneName = null;
  let intensity = 0;

  function finalWeekInfo(dl, target) {
    const wd = new Date(target + OFFSET_H * 3_600_000).getUTCDay(); // día de la semana del 25
    const fromMonday = (wd + 6) % 7;                                  // lunes = 0
    if (dl > fromMonday) return null;
    return { scene: SCENES[dl], intensity: (fromMonday - dl + 1) / (fromMonday + 1) };
  }

  const orbs = (n, colors, cls = '') => Array.from({ length: n }, () => {
    const size = rand(14, 90);
    return `<i class="orb ${cls}" style="--x:${rand(-5, 100).toFixed(1)}%;--y:${rand(0, 95).toFixed(1)}%;` +
      `--s:${size.toFixed(0)}px;--c:${pick(colors)};--o:${rand(0.25, 0.6).toFixed(2)};--b:${(size / 30).toFixed(1)}px;` +
      `--dur:${rand(12, 26).toFixed(1)}s;--delay:-${rand(0, 26).toFixed(1)}s;--dx:${rand(-60, 60).toFixed(0)}px"></i>`;
  }).join('');

  const stars = (n) => Array.from({ length: n }, () =>
    `<i class="star" style="left:${rand(0, 100).toFixed(2)}%;top:${rand(0, 80).toFixed(2)}%;` +
    `--s:${rand(1, 2.6).toFixed(1)}px;--o:${rand(0.35, 1).toFixed(2)};--dur:${rand(1.5, 4.5).toFixed(1)}s;` +
    `--delay:-${rand(0, 4).toFixed(1)}s"></i>`).join('');

  function pine(x, base, w, h) {
    const pts = [[-1, 0], [-0.45, 0.33], [-0.8, 0.33], [-0.35, 0.62], [-0.6, 0.62], [0, 1],
                 [0.6, 0.62], [0.35, 0.62], [0.8, 0.33], [0.45, 0.33], [1, 0]];
    return 'M' + pts.map(([dx, dy]) => `${(x + (dx * w) / 2).toFixed(1)} ${(base - dy * h).toFixed(1)}`).join('L') + 'Z';
  }

  function forestSVG() {
    const W = innerWidth, H = Math.round(innerHeight * 0.55);
    const layer = (count, minH, maxH, color) => {
      let d = '';
      for (let i = 0; i < count; i++) {
        const x = ((i + Math.random() * 0.8) / count) * W * 1.1 - W * 0.05;
        const h = rand(minH, maxH) * H;
        d += pine(x, H, h * rand(0.4, 0.52), h);
      }
      return `<path d="${d}" fill="${color}"/>`;
    };
    return `<svg class="forest" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">` +
      layer(Math.max(8, Math.round(W / 70)), 0.4, 0.68, '#0d2c22') +
      layer(Math.max(10, Math.round(W / 50)), 0.22, 0.45, '#05150f') + '</svg>';
  }

  const snowflakeSVG = '<svg viewBox="-50 -50 100 100"><g>' +
    [0, 60, 120, 180, 240, 300].map((a) =>
      `<path transform="rotate(${a})" d="M0 0V-44M0-20l-9-9M0-20l9-9M0-32l-7-7M0-32l7-7"/>`).join('') +
    '</g></svg>';

  function buildScene(name, k) {
    switch (name) {
      case 'candles':
        return orbs(cnt(14 + 30 * k), ['#ffb347', '#ff8c42', '#ffd27a', '#ff6b35']);
      case 'forest':
        return `<i class="moon"></i>${stars(cnt(40 + 60 * k))}${forestSVG()}`;
      case 'stars':
        return stars(cnt(120 + 220 * k)) +
          Array.from({ length: 1 + cnt(k * 3) }, (_, i) =>
            `<i class="shoot" style="--top:${rand(5, 40).toFixed(0)}%;--left:${rand(-10, 40).toFixed(0)}%;--delay:${(i * 3.1 + rand(0, 2)).toFixed(1)}s"></i>`).join('');
      case 'bethlehem':
        return `<i class="rays"></i>${stars(cnt(80 + 120 * k))}<i class="beth-glow"></i><i class="beth"></i>`;
      case 'gold':
        return `<i class="rays"></i>${orbs(cnt(30 + 30 * k), ['#ffd700', '#ffb347', '#ff4d5e', '#4dd39a', '#fff3c4'], 'float')}`;
      case 'candy':
        return '';
      case 'frost':
        return Array.from({ length: 6 + cnt(6 * k) }, () =>
          `<i class="big-flake" style="left:${rand(-5, 95).toFixed(0)}%;top:${rand(-5, 85).toFixed(0)}%;` +
          `--s:${rand(60, 200).toFixed(0)}px;--dur:${rand(60, 140).toFixed(0)}s">${snowflakeSVG}</i>`).join('');
      default:
        return '';
    }
  }

  function setScene(info, instant) {
    const name = info?.scene ?? null;
    intensity = info?.intensity ?? 0;
    body.style.setProperty('--i', intensity.toFixed(2));
    if (name === sceneName) return;
    sceneName = name;
    const apply = () => {
      if (sceneName !== name) return; // llegó otro cambio mientras se desvanecía
      if (name) body.dataset.scene = name; else delete body.dataset.scene;
      sceneEl.innerHTML = name ? buildScene(name, intensity) : '';
      sceneEl.classList.toggle('on', !!name);
    };
    if (instant || reduceMotion) return apply();
    sceneEl.classList.remove('on');
    setTimeout(apply, 700);
  }

  // ---------- Fuegos artificiales ----------
  const FW_COLORS = ['#ffd700', '#ff4d5e', '#4dd39a', '#6fb6ff', '#ffffff', '#ffb347', '#ff7ad9'];
  let rockets = [];
  let sparks = [];
  let showTimer = 0;

  function launch() {
    if (document.hidden) return; // oculta no se dibuja: se acumularían y saldrían todos juntos al volver
    rockets.push({
      x: rand(innerWidth * 0.12, innerWidth * 0.88),
      y: innerHeight + 10,
      vx: rand(-1.2, 1.2),
      vy: -rand(10, 14) * Math.min(1.15, innerHeight / 800 + 0.35),
      c: pick(FW_COLORS),
      power: rand(0.8, 1.25) * (innerWidth < 600 ? 0.75 : 1),
    });
  }

  const maxSparks = () => Math.round((LITE ? 380 : 900) * quality);

  function explode(x, y, c, power) {
    const room = maxSparks() - sparks.length;
    if (room <= 20) return;
    const n = Math.min(room, Math.round(rand(70, 120) * power * quality));
    const ci = FW_COLORS.indexOf(c);
    const ci2 = Math.random() < 0.35 ? Math.floor(Math.random() * FW_COLORS.length) : ci; // bicolor
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.05, 0.05);
      const sp = rand(1.5, 6.5) * power;
      sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        ci: i % 2 ? ci : ci2, life: 1, decay: rand(0.009, 0.017) });
    }
  }

  // Las chispas se agrupan por color y por 3 niveles de opacidad:
  // ~21 trazos por frame en lugar de uno por chispa.
  const ALPHAS = [0.25, 0.6, 1];
  const buckets = Array.from({ length: FW_COLORS.length * 3 }, () => []);

  function drawFireworks(k) {
    if (!rockets.length && !sparks.length) return;
    ctx.globalCompositeOperation = 'lighter';

    ctx.fillStyle = '#fff6d8';
    ctx.strokeStyle = 'rgba(255, 220, 160, .45)';
    ctx.lineWidth = 1.5;
    rockets = rockets.filter((r) => {
      r.vy += 0.18 * k;
      r.x += r.vx * k;
      r.y += r.vy * k;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - r.vx * 3, r.y - r.vy * 3);
      ctx.stroke();
      if (r.vy >= -0.8) { explode(r.x, r.y, r.c, r.power); return false; }
      return true;
    });

    const drag = Math.pow(0.975, k);
    for (const b of buckets) b.length = 0;
    let alive = 0;
    for (const p of sparks) {
      p.px = p.x; p.py = p.y;
      p.vx *= drag;
      p.vy = p.vy * drag + 0.07 * k;
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.life -= p.decay * k;
      if (p.life <= 0) continue;
      sparks[alive++] = p;
      const ai = p.life > 0.66 ? 2 : p.life > 0.33 ? 1 : 0;
      buckets[p.ci * 3 + ai].push(p);
    }
    sparks.length = alive;

    ctx.lineWidth = 2;
    for (let i = 0; i < buckets.length; i++) {
      const list = buckets[i];
      if (!list.length) continue;
      ctx.globalAlpha = ALPHAS[i % 3];
      ctx.strokeStyle = FW_COLORS[(i / 3) | 0];
      ctx.beginPath();
      for (const p of list) { ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // Ráfaga intensa durante `seconds`, luego fuegos sueltos mientras sea Navidad
  function fireworksShow(seconds) {
    clearTimeout(showTimer);
    const end = Date.now() + seconds * 1000;
    const step = () => {
      if (lastPhase !== 'xmas') return;
      launch();
      if (Math.random() < 0.45) launch();
      if (Date.now() < end) showTimer = setTimeout(step, rand(220, 520));
      else showTimer = setTimeout(function ambient() {
        if (lastPhase !== 'xmas') return;
        launch();
        showTimer = setTimeout(ambient, rand(2500, 6500));
      }, 2500);
    };
    step();
  }

  function stopShow() {
    clearTimeout(showTimer);
    $('#intro').classList.remove('play');
  }

  // ---------- Intro épica del 25 de diciembre ----------
  // Negro → aparece una estrella dorada → crece y estalla en un destello →
  // fuegos artificiales + confeti → "¡Feliz Navidad!" entra letra a letra.
  function epicIntro() {
    if (reduceMotion) return;
    if (document.hidden) { // medianoche con la pestaña oculta: la intro espera a que vuelva
      document.addEventListener('visibilitychange', epicIntro, { once: true });
      return;
    }
    const intro = $('#intro');
    intro.classList.remove('play');
    void intro.offsetWidth; // reinicia las animaciones
    intro.classList.add('play');
    setTimeout(() => {
      for (let k = 0; k < 6; k++) {
        explode(innerWidth / 2 + rand(-90, 90), innerHeight / 2 + rand(-70, 70), FW_COLORS[k], 1.5);
      }
    }, 1300);
    setTimeout(celebrate, 1500);
    setTimeout(() => fireworksShow(12), 1800);
    setTimeout(() => intro.classList.remove('play'), 3400);
  }

  // ---------- Guirnalda de luces ----------
  function buildLights() {
    const el = $('#lights');
    const n = Math.max(8, Math.floor(innerWidth / 44));
    const droop = innerWidth < 720 ? 16 : 26;
    el.innerHTML = '';
    for (let i = 0; i < n; i++) {
      const b = document.createElement('i');
      const k = n > 1 ? i / (n - 1) : 0.5;
      b.style.setProperty('--y', (4 + Math.sin(Math.PI * k) * droop).toFixed(1));
      b.style.setProperty('--d', `${(Math.random() * 1.6).toFixed(2)}s`);
      el.append(b);
    }
  }

  // ---------- Nieve + confeti (un solo canvas) ----------
  const canvas = $('#fx');
  const ctx = canvas.getContext('2d');
  const SNOW = { far: 0.35, advent: 0.6, close: 0.8, week: 1, eve: 1.5, xmas: 1.2 };
  const SNOW_ALPHA = [0.3, 0.5, 0.78]; // 3 capas de profundidad → 3 trazos por frame
  let snowFactor = 0.6;
  let confetti = [];
  let snow = [];

  function flake(anywhere) {
    const z = Math.random(); // profundidad: los cercanos son más grandes y rápidos
    return {
      x: Math.random() * innerWidth,
      y: anywhere ? Math.random() * innerHeight : -10,
      r: 0.6 + z * 2.2,
      vy: 0.25 + z * 0.9,
      sway: Math.random() * Math.PI * 2,
      bin: z < 0.33 ? 0 : z < 0.66 ? 1 : 2,
    };
  }

  function fitSnow() {
    const count = Math.round(Math.min(150, innerWidth / 9) * snowFactor * quality);
    while (snow.length < count) snow.push(flake(true));
    snow.length = count;
  }

  function setSnowDensity(phase) {
    // en la última semana la nieve aumenta con la intensidad del día
    snowFactor = SNOW[phase] * (1 + intensity * 0.7);
    fitSnow();
    pileCap = innerHeight * PILE_CAP[phase] * (1 + intensity * 0.15);
    seedPile();
  }

  // ---------- Nieve acumulada abajo ----------
  // Un "mapa de alturas" en columnas de 4px. Cada copo que aterriza suma nieve
  // repartida con una campana (gaussiana), y la nieve se asienta (difusión),
  // así nunca se forman picos: solo lomas redondeadas.
  // El "viento" hace que caiga más nieve en unas zonas que en otras → montañitas.
  // Solo se recalcula y redibuja cuando algo cambió, y como mucho cada 2 frames.
  const pileCanvas = $('#pile');
  const pctx = pileCanvas.getContext('2d');
  const COL = 4;
  const PILE_VIEW = 0.22; // el montón más alto llega al 19.6% de la altura
  const PILE_CAP = { far: 0.05, advent: 0.08, close: 0.1, week: 0.12, eve: 0.15, xmas: 0.17 };
  const KERNEL = (() => {
    const sigma = 3.2, k = [];
    for (let i = -10; i <= 10; i++) k.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
    const sum = k.reduce((a, b) => a + b, 0);
    return k.map((v) => v / sum);
  })();
  const windSeed = [Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28];
  let heights = new Float32Array(0);
  let scratch = new Float32Array(0);
  let wind = new Float32Array(0);
  let pileCap = 60;
  let pileDirty = true;
  let settleLeft = 0;   // frames de asentamiento pendientes
  let pileTick = 0;

  function buildPile() {
    const n = Math.ceil(innerWidth / COL) + 2;
    const old = heights;
    heights = new Float32Array(n);
    scratch = new Float32Array(n);
    wind = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i * COL;
      const w = 0.6 * Math.sin(x * 0.0045 + windSeed[0])
              + 0.3 * Math.sin(x * 0.011 + windSeed[1])
              + 0.1 * Math.sin(x * 0.023 + windSeed[2]);
      wind[i] = 0.2 + 0.8 * (w + 1) / 2; // 0.2 … 1
      if (old.length) heights[i] = old[Math.min(old.length - 1, Math.round((i * old.length) / n))];
    }
    pileDirty = true;
  }

  function seedPile() {
    for (let i = 0; i < heights.length; i++) heights[i] = pileCap * 0.65 * wind[i];
    for (let k = 0; k < 40; k++) settle();
    drawPile();
  }

  function heightAt(x) {
    const i = Math.round(x / COL);
    return heights[i < 0 ? 0 : i >= heights.length ? heights.length - 1 : i] || 0;
  }

  function deposit(x, r) {
    const c = Math.round(x / COL);
    const area = 40 * r / quality; // con menos copos, cada uno aporta más: el ritmo se mantiene
    const half = (KERNEL.length - 1) / 2;
    for (let j = 0; j < KERNEL.length; j++) {
      const i = c + j - half;
      if (i < 0 || i >= heights.length) continue;
      const room = Math.max(0, 1 - heights[i] / pileCap); // se satura suavemente
      heights[i] += (area / COL) * KERNEL[j] * wind[i] * room;
    }
    settleLeft = 90;
    pileDirty = true;
  }

  function settle() {
    const n = heights.length;
    for (let i = 0; i < n; i++) {
      const l = heights[i > 0 ? i - 1 : i];
      const r = heights[i < n - 1 ? i + 1 : i];
      scratch[i] = heights[i] + 0.12 * (l + r - 2 * heights[i]);
    }
    [heights, scratch] = [scratch, heights];
  }

  function tracePile(H, off) {
    const n = heights.length;
    pctx.moveTo(0, H - heights[0] + off);
    for (let i = 1; i < n - 1; i++) {
      const x = i * COL;
      pctx.quadraticCurveTo(x, H - heights[i] + off, x + COL / 2, H - (heights[i] + heights[i + 1]) / 2 + off);
    }
    pctx.lineTo(innerWidth, H - heights[n - 1] + off);
  }

  function drawPile() {
    const W = innerWidth, H = innerHeight;
    pctx.clearRect(0, 0, W, H);
    pileDirty = false;
    if (!heights.length) return;

    pctx.beginPath();
    tracePile(H, 0);
    pctx.lineTo(W, H);
    pctx.lineTo(0, H);
    pctx.closePath();

    // resplandor barato (en lugar de shadowBlur, que es muy caro en móviles)
    pctx.strokeStyle = 'rgba(190, 215, 255, .14)';
    pctx.lineWidth = 14;
    pctx.stroke();
    pctx.lineWidth = 6;
    pctx.strokeStyle = 'rgba(210, 228, 255, .22)';
    pctx.stroke();

    const g = pctx.createLinearGradient(0, H - pileCap * 1.1, 0, H);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#eef3fc');
    g.addColorStop(1, '#b8c7e4');
    pctx.fillStyle = g;
    pctx.fill();

    // brillo en la cresta
    pctx.strokeStyle = 'rgba(255, 255, 255, .95)';
    pctx.lineWidth = 2;
    pctx.beginPath();
    tracePile(H, 1);
    pctx.stroke();
  }

  let lastW = 0;
  function resize() {
    dpr = getDpr();
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // El montón solo ocupa la franja de abajo (22%, ver #pile en style.css): canvas pequeño.
    const pileH = Math.ceil(innerHeight * PILE_VIEW);
    pileCanvas.style.height = `${pileH}px`;
    pileCanvas.width = Math.round(innerWidth * dpr);
    pileCanvas.height = Math.round(pileH * dpr);
    pctx.setTransform(dpr, 0, 0, dpr, 0, (pileH - innerHeight) * dpr); // mismas coordenadas que la pantalla
    // En móviles la barra de direcciones cambia solo la altura al hacer scroll:
    // entonces no se reconstruye nada, solo se ajustan los canvas.
    if (innerWidth !== lastW) {
      lastW = innerWidth;
      buildPile();
      buildLights();
      if (sceneName === 'forest') sceneEl.innerHTML = buildScene('forest', intensity);
    }
    if (lastPhase) pileCap = innerHeight * PILE_CAP[lastPhase] * (1 + intensity * 0.15);
    drawPile();
    fitSnow();
  }

  function celebrate() {
    if (reduceMotion) return;
    const colors = ['#e63946', '#f1faee', '#2a9d8f', '#ffd166', '#06d6a0', '#ef476f'];
    const n = Math.round((LITE ? 130 : 220) * quality);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      confetti.push({
        x: innerWidth / 2 + side * innerWidth * 0.35,
        y: innerHeight * 0.9,
        vx: -side * (Math.random() * 9 + 3) * Math.min(1, innerWidth / 900 + 0.3),
        vy: -(Math.random() * 16 + 10) * Math.min(1, innerHeight / 800 + 0.3),
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        w: Math.random() * 8 + 5,
        h: Math.random() * 4 + 3,
        c: colors[i % colors.length],
        life: 1,
      });
    }
  }

  // ---------- Bucle de animación ----------
  // k = tiempo del frame relativo a 60 fps → misma velocidad en pantallas de 60, 90 o 120 Hz.
  let phaseT = 0;
  let lastTs = 0;
  let frameAvg = 16.7;
  let frameCount = 0;

  function frame(ts) {
    // En pantallas de 120/144 Hz se dibuja 1 de cada 2 frames: se ve igual y gasta la mitad
    if (lastTs && ts - lastTs < 10.5) { requestAnimationFrame(frame); return; }
    const dt = lastTs ? Math.min(ts - lastTs, 50) : 16.7;
    lastTs = ts;
    const k = dt / 16.67;
    const W = innerWidth, H = innerHeight;
    phaseT += 0.01 * k;
    ctx.clearRect(0, 0, W, H);

    // Nieve que cae (3 capas, un trazo por capa)
    for (const f of snow) {
      f.y += f.vy * k;
      f.x += Math.sin(phaseT * 2 + f.sway) * 0.3 * k;
      if (f.y >= H - heightAt(f.x) + f.r) {
        deposit(f.x, f.r);
        Object.assign(f, flake(false));
      }
    }
    ctx.fillStyle = '#fff';
    for (let b = 0; b < 3; b++) {
      ctx.globalAlpha = SNOW_ALPHA[b];
      ctx.beginPath();
      for (const f of snow) {
        if (f.bin !== b) continue;
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawFireworks(k);

    // Confeti (setTransform directo: sin save/restore por pieza)
    if (confetti.length) {
      const drag = Math.pow(0.985, k);
      let alive = 0;
      for (const p of confetti) {
        p.vy = (p.vy + 0.35 * k) * drag;
        p.vx *= drag;
        p.x += p.vx * k;
        p.y += p.vy * k;
        p.r += p.vr * k;
        p.life -= 0.004 * k;
        if (p.life <= 0 || p.y > H + 40) continue;
        confetti[alive++] = p;
        const cos = Math.cos(p.r), sin = Math.sin(p.r), sy = Math.cos(p.r * 3);
        ctx.setTransform(cos * dpr, sin * dpr, -sin * sy * dpr, cos * sy * dpr, p.x * dpr, p.y * dpr);
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      confetti.length = alive;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
    }

    // Montón de nieve: solo si cambió, y como mucho cada 2 frames
    if (settleLeft > 0) { settle(); settleLeft--; pileDirty = true; }
    if (pileDirty && (++pileTick & 1)) drawPile();

    // Si el dispositivo no llega (~40 fps sostenidos), se reduce la carga sola
    frameAvg = frameAvg * 0.95 + dt * 0.05;
    if (++frameCount % 90 === 0 && frameAvg > 25 && quality > 0.35) {
      quality *= 0.75;
      frameAvg = 16.7;
      if (quality < 0.6) body.classList.add('low'); // apaga también las animaciones de fondo (style.css)
      if (dpr !== getDpr()) resize(); else fitSnow();
    }

    requestAnimationFrame(frame);
  }

  // Al volver a la pestaña, no contar el tiempo que estuvo oculta
  document.addEventListener('visibilitychange', () => { lastTs = 0; frameAvg = 16.7; });

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---------- Notificaciones ----------
  // Funcionan mientras la página esté abierta (aunque sea en otra pestaña o minimizada).
  // GitHub Pages es estático: avisar con la página cerrada requeriría un servidor push.
  const NOTIFY_KEY = 'xmas:notify';
  const btnNotify = $('#btn-notify');
  const canNotify = 'Notification' in window;
  const swReady = 'serviceWorker' in navigator
    ? navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).catch(() => null)
    : Promise.resolve(null);

  const notifyOn = () => canNotify && Notification.permission === 'granted' && localStorage.getItem(NOTIFY_KEY) === '1';

  function paintNotifyBtn() {
    if (!canNotify) { btnNotify.hidden = true; return; }
    const on = notifyOn();
    btnNotify.setAttribute('aria-pressed', on);
    btnNotify.setAttribute('aria-label', on ? 'Desactivar aviso' : 'Activar aviso');
    btnNotify.title = on ? 'Aviso activado (clic para desactivar)' : 'Avisarme 1 hora antes y a medianoche';
  }

  async function notify(title, body) {
    if (!notifyOn()) return;
    const opts = { body, icon: 'icon.svg', badge: 'icon.svg', tag: title };
    try {
      const reg = await swReady;
      if (reg) return reg.showNotification(title, opts); // necesario en Android
      new Notification(title, opts);
    } catch { /* el navegador no lo permite: no pasa nada */ }
  }

  btnNotify.addEventListener('click', async () => {
    if (notifyOn()) {
      localStorage.removeItem(NOTIFY_KEY);
      toast('Aviso desactivado');
    } else {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        localStorage.setItem(NOTIFY_KEY, '1');
        toast('Te avisaré 1 hora antes y a medianoche');
        notify('Avisos activados', 'Deja esta página abierta para recibirlos.');
      } else {
        toast('Notificaciones bloqueadas en el navegador');
      }
    }
    paintNotifyBtn();
  });
  paintNotifyBtn();

  // ---------- Acciones ----------
  async function share() {
    const url = location.href.split('?')[0];
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'Cuenta regresiva para Navidad', url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast('Enlace copiado');
    } catch (err) {
      if (err?.name !== 'AbortError') prompt('Copia este enlace:', url);
    }
  }

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }

  const btnFs = $('#btn-fs');
  if (!document.documentElement.requestFullscreen) btnFs.hidden = true; // iPhone no lo soporta
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    btnFs.setAttribute('aria-pressed', on);
    btnFs.setAttribute('aria-label', on ? 'Salir de pantalla completa' : 'Pantalla completa');
  });

  $('#btn-share').addEventListener('click', share);
  btnFs.addEventListener('click', fullscreen);

  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input')) return;
    const k = e.key.toLowerCase();
    if (k === 'f') fullscreen();
    else if (k === 'c') share();
    else if (k === ' ' && !reduceMotion && !e.target.matches?.('button')) { e.preventDefault(); celebrate(); launch(); launch(); }
  });

  let resizeTimer = 0;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 150); });

  // ---------- Regalo: contraseña → regalo/ ----------
  const giftForm = $('#gift');
  const giftPw = $('#gift-pw');
  const giftErr = $('#gift-err');
  const savedPw = localStorage.getItem(Gift.SESSION_KEY);
  if (savedPw) giftPw.value = savedPw; // ya la escribió antes en este dispositivo

  giftForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = giftForm.querySelector('button');
    btn.disabled = true;
    giftForm.classList.add('checking');
    let ok = null, offline = false;
    try { ok = await Gift.unlock(giftPw.value, 'regalo/data/'); } catch { offline = true; }
    giftForm.classList.remove('checking');
    btn.disabled = false;
    if (ok) {
      localStorage.setItem(Gift.SESSION_KEY, giftPw.value);
      giftForm.classList.add('opened');
      setTimeout(() => { location.href = 'regalo/'; }, reduceMotion ? 0 : 650);
    } else {
      giftErr.textContent = offline ? 'Sin conexión. Prueba otra vez.' : 'Esa no es. Prueba otra vez.';
      giftForm.classList.remove('shake');
      void giftForm.offsetWidth;
      giftForm.classList.add('shake');
      giftPw.select();
    }
  });
  giftPw.addEventListener('input', () => { giftErr.textContent = ''; });

  // ---------- Inicio ----------
  resize();
  render(true);
  tick();
  if (!reduceMotion) requestAnimationFrame(frame);
})();
