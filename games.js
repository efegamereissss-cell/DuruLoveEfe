/* ===========================================================
   Duru & Efe — mini oyunlar
   Tek dosya, bağımlılık yok. Her oyun bir canvas üzerinde çalışır.
   =========================================================== */
(function () {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);

  /* ---------- ortak yardımcılar ---------- */
  function fitCanvas(cv) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const rect = cv.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    cv.width = w * dpr;
    cv.height = h * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }
  function haptic(ms) { if (navigator.vibrate) navigator.vibrate(ms); }
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* =========================================================
     1) KALP YAKALA
     ========================================================= */
  function HeartCatch(root) {
    const cv = $('canvas', root);
    const scoreEl = $('[data-score]', root);
    const timeEl = $('[data-time]', root);
    const overEl = $('[data-over]', root);
    const bestEl = $('[data-best]', root);
    let S, items = [], t = 0, left = 30, score = 0, running = false, raf = 0, last = 0;
    let best = +(localStorage.getItem('de_best_hearts') || 0);
    bestEl.textContent = best;

    function reset() {
      S = fitCanvas(cv);
      items = [];
      score = 0; left = 30; t = 0; running = true;
      scoreEl.textContent = '0';
      timeEl.textContent = '30';
      overEl.hidden = true;
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    }
    function spawn() {
      const size = rand(0.12, 0.2) * Math.min(S.w, S.h) * 0.6 + 26;
      const bad = Math.random() < 0.22;
      items.push({
        x: rand(size, S.w - size), y: -size,
        vy: rand(70, 130) + (30 - left) * 1.6,
        size, bad, rot: rand(-0.4, 0.4), dead: false, pop: 0
      });
    }
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (running) {
        t += dt; left -= dt;
        if (left <= 0) { left = 0; end(); }
        timeEl.textContent = Math.ceil(left);
        if (t > 0.62) { t = 0; spawn(); }
        for (const it of items) it.y += it.vy * dt;
        items = items.filter(it => it.y - it.size < S.h + 60 && !it.dead);
      }
      draw();
      if (running) raf = requestAnimationFrame(loop);
    }
    function draw() {
      const { ctx, w, h } = S;
      ctx.clearRect(0, 0, w, h);
      for (const it of items) {
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.rot + Math.sin(it.y / 60) * 0.06);
        const s = it.size / 100;
        ctx.scale(s, s);
        if (it.bad) {
          ctx.fillStyle = '#3a3a44';
          ctx.beginPath();
          ctx.moveTo(0, 30); ctx.bezierCurveTo(-50, -10, -40, -60, 0, -34);
          ctx.bezierCurveTo(40, -60, 50, -10, 0, 30);
          ctx.fill();
          ctx.strokeStyle = 'rgba(236,236,239,.35)'; ctx.lineWidth = 3; ctx.stroke();
          ctx.fillStyle = 'rgba(236,236,239,.5)';
          ctx.font = '30px Inter, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('×', 0, 10);
        } else {
          ctx.fillStyle = '#c0505c';
          ctx.beginPath();
          ctx.moveTo(0, 30); ctx.bezierCurveTo(-50, -10, -40, -60, 0, -34);
          ctx.bezierCurveTo(40, -60, 50, -10, 0, 30);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    function end() {
      running = false;
      cancelAnimationFrame(raf);
      if (score > best) { best = score; localStorage.setItem('de_best_hearts', best); bestEl.textContent = best; }
      overEl.hidden = false;
      $('[data-final]', overEl).textContent = score;
    }
    function hit(x, y) {
      if (!running) return;
      for (const it of items) {
        const dx = x - it.x, dy = y - it.y, r = it.size * 0.55;
        if (dx * dx + dy * dy < r * r && !it.dead) {
          it.dead = true;
          if (it.bad) { score = Math.max(0, score - 3); haptic(30); }
          else { score += 1; haptic(8); }
          scoreEl.textContent = score;
          return;
        }
      }
    }
    cv.addEventListener('pointerdown', e => {
      const r = cv.getBoundingClientRect();
      hit(e.clientX - r.left, e.clientY - r.top);
    });
    $('[data-restart]', root).addEventListener('click', reset);
    addEventListener('resize', () => { if (!running) S = fitCanvas(cv); });
    reset();
  }

  /* =========================================================
     2) KELİME (Türkçe mini wordle)
     ========================================================= */
  const WORDS = ['KALP', 'SEVGİ', 'RUYA', 'GECE', 'SESS', 'ADIM', 'MEKT', 'YILD', 'SIRA', 'DURU'];
  function Wordle(root) {
    const WORD = 'KALP'; // 4 harf
    const LEN = 4;
    const grid = $('[data-grid]', root);
    const kb = $('[data-kb]', root);
    const msg = $('[data-msg]', root);
    const overEl = $('[data-over]', root);
    let row = 0, col = 0, guess = [], done = false;
    const letters = 'ABCÇDEFGHIİJKLMNOÖPRSŞTUÜVYZ'.split('');

    function build() {
      grid.innerHTML = '';
      for (let r = 0; r < LEN + 2; r++) {
        const rEl = document.createElement('div');
        rEl.className = 'wg-row';
        for (let c = 0; c < LEN; c++) {
          const cell = document.createElement('div');
          cell.className = 'wg-cell';
          cell.dataset.r = r; cell.dataset.c = c;
          rEl.appendChild(cell);
        }
        grid.appendChild(rEl);
      }
      kb.innerHTML = '';
      letters.forEach(L => {
        const b = document.createElement('button');
        b.className = 'wg-key'; b.textContent = L; b.dataset.k = L;
        b.addEventListener('click', () => type(L));
        kb.appendChild(b);
      });
      const del = document.createElement('button');
      del.className = 'wg-key wg-wide'; del.textContent = '⌫';
      del.addEventListener('click', () => type('DEL'));
      kb.appendChild(del);
      const ent = document.createElement('button');
      ent.className = 'wg-key wg-wide wg-enter'; ent.textContent = 'GİR';
      ent.addEventListener('click', () => type('ENTER'));
      kb.appendChild(ent);
    }
    function cells(r) { return [...grid.querySelectorAll('.wg-row')][r].children; }
    function type(k) {
      if (done) return;
      if (k === 'DEL') {
        if (col > 0) { col--; guess.pop(); cells(row)[col].textContent = ''; cells(row)[col].className = 'wg-cell'; }
        return;
      }
      if (k === 'ENTER') {
        if (col < LEN) { msg.textContent = 'harfler eksik'; return; }
        submit(); return;
      }
      if (col >= LEN) return;
      guess.push(k);
      const c = cells(row)[col];
      c.textContent = k;
      c.classList.add('filled');
      col++;
      msg.textContent = '';
    }
    function submit() {
      const word = guess.join('');
      const w = cells(row);
      const pool = WORD.split('');
      const res = new Array(LEN).fill('absent');
      for (let i = 0; i < LEN; i++) {
        if (word[i] === WORD[i]) { res[i] = 'correct'; pool[i] = null; }
      }
      for (let i = 0; i < LEN; i++) {
        if (res[i] === 'correct') continue;
        const j = pool.indexOf(word[i]);
        if (j > -1) { res[i] = 'present'; pool[j] = null; }
      }
      w.forEach((c, i) => { setTimeout(() => c.classList.add(res[i], 'flip'), i * 140); });
      // klavye renkleri
      [...kb.children].forEach(b => {
        const idx = word.split('').indexOf(b.dataset.k);
        if (idx > -1) {
          const rank = res[idx];
          if (rank === 'correct') b.dataset.state = 'correct';
          else if (rank === 'present' && b.dataset.state !== 'correct') b.dataset.state = 'present';
          else if (!b.dataset.state) b.dataset.state = 'absent';
        }
      });
      haptic(12);
      if (word === WORD) {
        done = true;
        msg.textContent = 'doğru! “kalp” her zaman cevap.';
        overEl.hidden = false;
        $('[data-final]', overEl).textContent = 'doğru bildin';
        return;
      }
      row++; col = 0; guess = [];
      if (row >= LEN + 2) {
        done = true;
        msg.textContent = 'bilemedin — cevap: KALP';
        overEl.hidden = false;
        $('[data-final]', overEl).textContent = 'cevap: KALP';
      }
    }
    $('[data-restart]', root).addEventListener('click', () => {
      row = 0; col = 0; guess = []; done = false;
      overEl.hidden = true; msg.textContent = '';
      [...kb.children].forEach(b => delete b.dataset.state);
      build();
    });
    build();
  }

  /* =========================================================
     3) HAFIZA (eşleştirme)
     ========================================================= */
  function Memory(root) {
    const board = $('[data-board]', root);
    const movesEl = $('[data-moves]', root);
    const overEl = $('[data-over]', root);
    const ICONS = ['💗', '🌙', '🕯️', '✉️', '🌧️', '⏳'];
    let open = [], lock = false, matched = 0, moves = 0;

    function build() {
      board.innerHTML = '';
      const deck = [...ICONS, ...ICONS].sort(() => Math.random() - 0.5);
      deck.forEach(ic => {
        const b = document.createElement('button');
        b.className = 'mem-card';
        b.innerHTML = '<span class="front"></span><span class="back">' + ic + '</span>';
        b.dataset.icon = ic;
        b.addEventListener('click', () => flip(b));
        board.appendChild(b);
      });
      open = []; lock = false; matched = 0; moves = 0;
      movesEl.textContent = '0';
      overEl.hidden = true;
    }
    function flip(b) {
      if (lock || b.classList.contains('open') || b.classList.contains('done')) return;
      b.classList.add('open');
      open.push(b);
      haptic(6);
      if (open.length === 2) {
        moves++;
        movesEl.textContent = moves;
        lock = true;
        const [a, c] = open;
        if (a.dataset.icon === c.dataset.icon) {
          setTimeout(() => {
            a.classList.add('done'); c.classList.add('done');
            open = []; lock = false; matched++;
            if (matched === ICONS.length) {
              overEl.hidden = false;
              $('[data-final]', overEl).textContent = moves + ' hamlede';
            }
          }, 380);
        } else {
          setTimeout(() => {
            a.classList.remove('open'); c.classList.remove('open');
            open = []; lock = false;
          }, 720);
        }
      }
    }
    $('[data-restart]', root).addEventListener('click', build);
    build();
  }

  /* =========================================================
     4) UÇAN KALP (flappy)
     ========================================================= */
  function Flappy(root) {
    const cv = $('canvas', root);
    const scoreEl = $('[data-score]', root);
    const overEl = $('[data-over]', root);
    let S, raf = 0, last = 0, bird, pipes, score, state = 'ready', tPipe;

    function reset() {
      S = fitCanvas(cv);
      bird = { y: S.h * 0.45, v: 0, r: Math.min(14, S.w * 0.035) };
      pipes = []; score = 0; tPipe = 0; state = 'ready';
      scoreEl.textContent = '0';
      overEl.hidden = true;
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    }
    function jump() {
      if (state === 'dead') { reset(); return; }
      if (state === 'ready') state = 'play';
      bird.v = -Math.min(420, S.h * 0.72);
      haptic(6);
    }
    function loop(now) {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const { ctx, w, h } = S;
      ctx.clearRect(0, 0, w, h);

      if (state === 'play') {
        bird.v += 1500 * dt;
        bird.y += bird.v * dt;
        tPipe += dt;
        if (tPipe > 1.45) {
          tPipe = 0;
          const gap = Math.max(120, h * 0.30);
          const top = rand(gap * 0.6, h - gap * 0.6 - gap);
          pipes.push({ x: w + 40, top, gap, passed: false });
        }
        for (const p of pipes) p.x -= Math.max(150, w * 0.42) * dt;
        pipes = pipes.filter(p => p.x > -80);
        for (const p of pipes) {
          if (!p.passed && p.x + 44 < w * 0.28) { p.passed = true; score++; scoreEl.textContent = score; haptic(5); }
          if (p.x < w * 0.28 + bird.r && p.x + 44 > w * 0.28 - bird.r) {
            if (bird.y - bird.r < p.top || bird.y + bird.r > p.top + p.gap) state = 'dead';
          }
        }
        if (bird.y > h - bird.r || bird.y < bird.r) state = 'dead';
        if (state === 'dead') {
          overEl.hidden = false;
          $('[data-final]', overEl).textContent = score;
        }
      }

      // borular
      for (const p of pipes) {
        ctx.fillStyle = 'rgba(236,236,239,.10)';
        ctx.strokeStyle = 'rgba(236,236,239,.22)';
        ctx.lineWidth = 1;
        rr(ctx, p.x, -20, 44, p.top + 20, 10); ctx.fill(); ctx.stroke();
        rr(ctx, p.x, p.top + p.gap, 44, h - p.top - p.gap + 20, 10); ctx.fill(); ctx.stroke();
      }
      // kuş
      ctx.save();
      ctx.translate(w * 0.28, bird.y);
      ctx.rotate(clamp(bird.v / 900, -0.5, 0.9));
      const s = bird.r / 14;
      ctx.scale(s, s);
      ctx.fillStyle = state === 'dead' ? '#5a5a66' : '#c0505c';
      ctx.beginPath();
      ctx.moveTo(0, 10); ctx.bezierCurveTo(-20, -4, -16, -22, 0, -12);
      ctx.bezierCurveTo(16, -22, 20, -4, 0, 10);
      ctx.fill();
      ctx.restore();
    }
    cv.addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
    $('[data-restart]', root).addEventListener('click', reset);
    addEventListener('resize', () => { if (state !== 'play') S = fitCanvas(cv); });
    reset();
  }

  /* =========================================================
     5) BLOCK BLAST (8x8 blok yerleştirme)
     ========================================================= */
  function BlockBlast(root) {
    const cv = $('canvas', root);
    const scoreEl = $('[data-score]', root);
    const levelEl = $('[data-level]', root);
    const comboEl = $('[data-combo]', root);
    const overEl = $('[data-over]', root);
    const N = 8;
    const SHAPES = [
      [[1]], [[1, 1]], [[1], [1]], [[1, 1, 1]], [[1], [1], [1]],
      [[1, 1], [1, 1]], [[1, 1, 1], [1, 1, 1]], [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
      [[1, 0], [1, 1]], [[0, 1], [1, 1]], [[1, 1], [1, 0]], [[1, 1], [0, 1]],
      [[1, 0], [1, 0], [1, 1]], [[1, 1, 1], [0, 1, 0]]
    ];
    let grid, tray, score = 0, best = +(localStorage.getItem('de_best_block') || 0);
    let S, sel = null, hover = null, drag = null, over = false;
    let combo = 0, level = 1;
    const COLORS = ['#c0505c', '#8f6aa8', '#c9a35e', '#5f8f8a', '#a86a5f', '#7b7fa8'];

    function newShape() {
      const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)].map(r => r.slice());
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      return { shape, color, h: shape.length, w: shape[0].length, used: false };
    }
    function reset() {
      grid = Array.from({ length: N }, () => Array(N).fill(null));
      tray = [newShape(), newShape(), newShape()];
      score = 0; over = false; combo = 0; level = 1;
      scoreEl.textContent = '0';
      if (levelEl) levelEl.textContent = '1';
      if (comboEl) comboEl.classList.remove('show');
      overEl.hidden = true;
      sel = null; hover = null; drag = null;
      layout();
      draw();
    }
    function layout() {
      S = fitCanvas(cv);
      // yerleşim koordinatlarını hesapla
      const pad = 10;
      const boardSize = Math.min(S.w - pad * 2, S.h * 0.68);
      const cell = boardSize / N;
      S.board = { x: (S.w - boardSize) / 2, y: pad, size: boardSize, cell };
      const trayH = S.h - (S.board.y + S.board.size) - pad * 2;
      const trayCell = Math.min(cell * 0.6, trayH / 3.6);
      S.tray = { y: S.board.y + S.board.size + pad + trayH * 0.28, cell: trayCell };
    }
    function shapeRect(i) {
      // raftaki i. şeklin merkezi
      const gap = S.w / 3;
      return { cx: gap * i + gap / 2, cy: S.tray.y };
    }
    function canPlace(shape, gx, gy) {
      for (let y = 0; y < shape.length; y++)
        for (let x = 0; x < shape[y].length; x++) {
          if (!shape[y][x]) continue;
          const nx = gx + x, ny = gy + y;
          if (nx < 0 || ny < 0 || nx >= N || ny >= N || grid[ny][nx]) return false;
        }
      return true;
    }
    function showCombo(lines, mult) {
      if (!comboEl) return;
      comboEl.textContent = (lines > 1 ? lines + ' SATIR · ' : '') + '×' + mult;
      comboEl.classList.add('show');
      clearTimeout(showCombo._t);
      showCombo._t = setTimeout(() => comboEl.classList.remove('show'), 900);
    }
    function place(shape, color, gx, gy) {
      for (let y = 0; y < shape.length; y++)
        for (let x = 0; x < shape[y].length; x++)
          if (shape[y][x]) grid[gy + y][gx + x] = color;
      // patlatma
      let lines = 0;
      const fullRows = [], fullCols = [];
      for (let y = 0; y < N; y++) if (grid[y].every(c => c)) fullRows.push(y);
      for (let x = 0; x < N; x++) if (grid.every(r => r[x])) fullCols.push(x);
      const cells = new Set();
      fullRows.forEach(y => { for (let x = 0; x < N; x++) cells.add(y * N + x); });
      fullCols.forEach(x => { for (let y = 0; y < N; y++) cells.add(y * N + x); });
      cells.forEach(k => { grid[Math.floor(k / N)][k % N] = null; });
      lines = fullRows.length + fullCols.length;
      let gained = 0;
      for (let y = 0; y < shape.length; y++)
        for (let x = 0; x < shape[y].length; x++) if (shape[y][x]) gained += 1;
      gained *= 10;
      // kombo: arka arkaya patlatma çarpanı
      if (lines) {
        combo = Math.min(combo + 1, 6);
        const mult = combo;
        gained += (lines * 100 + (lines - 1) * 50) * mult;
        showCombo(lines, mult);
      } else {
        combo = 0;
      }
      score += gained;
      scoreEl.textContent = score;
      // seviye: her 1500 puanda bir
      const lv = 1 + Math.floor(score / 1500);
      if (lv !== level) {
        level = lv;
        if (levelEl) levelEl.textContent = level;
        if (levelEl) {
          levelEl.animate(
            [{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }],
            { duration: 450, easing: 'ease-out' }
          );
        }
      }
      if (score > best) { best = score; localStorage.setItem('de_best_block', best); }
      haptic(lines ? 30 : 8);
    }
    function draw() {
      const { ctx, w, h } = S;
      ctx.clearRect(0, 0, w, h);
      const b = S.board;
      // tahta zemini
      ctx.fillStyle = 'rgba(236,236,239,.035)';
      rr(ctx, b.x, b.y, b.size, b.size, 14); ctx.fill();
      const cs = b.cell;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const px = b.x + x * cs, py = b.y + y * cs;
          const c = grid[y][x];
          if (c) {
            ctx.fillStyle = c;
            rr(ctx, px + 2, py + 2, cs - 4, cs - 4, 6); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,.16)';
            rr(ctx, px + 2, py + 2, cs - 4, (cs - 4) * 0.35, 6); ctx.fill();
          } else {
            ctx.strokeStyle = 'rgba(236,236,239,.07)';
            ctx.lineWidth = 1;
            rr(ctx, px + 2, py + 2, cs - 4, cs - 4, 6); ctx.stroke();
          }
        }
      }
      // hayalet yerleşim
      if (hover && sel != null) {
        const s = tray[sel];
        if (s && canPlace(s.shape, hover.gx, hover.gy)) {
          for (let y = 0; y < s.h; y++)
            for (let x = 0; x < s.w; x++) {
              if (!s.shape[y][x]) continue;
              ctx.fillStyle = 'rgba(192,80,92,.35)';
              rr(ctx, b.x + (hover.gx + x) * cs + 2, b.y + (hover.gy + y) * cs + 2, cs - 4, cs - 4, 6);
              ctx.fill();
            }
        }
      }
      // tepsi
      tray.forEach((s, i) => {
        if (s.used) return;
        const { cx, cy } = shapeRect(i);
        const tc = S.tray.cell;
        const ox = cx - (s.w * tc) / 2, oy = cy - (s.h * tc) / 2;
        const lift = (sel === i && drag) ? -8 : 0;
        for (let y = 0; y < s.h; y++)
          for (let x = 0; x < s.w; x++) {
            if (!s.shape[y][x]) continue;
            ctx.fillStyle = s.color;
            rr(ctx, ox + x * tc + 1, oy + y * tc + 1 + lift, tc - 2, tc - 2, 4);
            ctx.fill();
          }
        if (sel === i) {
          ctx.strokeStyle = 'rgba(236,236,239,.28)';
          ctx.lineWidth = 1;
          rr(ctx, ox - 8, oy - 8 + lift, s.w * tc + 16, s.h * tc + 16, 12);
          ctx.stroke();
        }
      });
      if (over) {
        ctx.fillStyle = 'rgba(11,11,14,.72)';
        ctx.fillRect(0, 0, w, h);
      }
    }
    function boardCellAt(px, py) {
      const b = S.board;
      if (px < b.x || py < b.y || px > b.x + b.size || py > b.y + b.size) return null;
      const gx = Math.floor((px - b.x) / b.cell);
      const gy = Math.floor((py - b.y) / b.cell);
      return { gx: clamp(gx, 0, N - 1), gy: clamp(gy, 0, N - 1) };
    }
    function checkGameOver() {
      if (tray.every(s => s.used)) { tray = [newShape(), newShape(), newShape()]; return; }
      const alive = tray.filter(s => !s.used);
      const possible = alive.some(s => {
        for (let y = 0; y <= N - s.h; y++)
          for (let x = 0; x <= N - s.w; x++)
            if (canPlace(s.shape, x, y)) return true;
        return false;
      });
      if (!possible) {
        over = true;
        overEl.hidden = false;
        $('[data-final]', overEl).textContent = score;
      }
    }
    function pos(e) {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    cv.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (over) return;
      const p = pos(e);
      // tepside bir şekle basıldı mı?
      for (let i = 0; i < 3; i++) {
        const s = tray[i];
        if (!s || s.used) continue;
        const { cx, cy } = shapeRect(i);
        const tc = S.tray.cell;
        if (Math.abs(p.x - cx) < (s.w * tc) / 2 + 18 && Math.abs(p.y - cy) < (s.h * tc) / 2 + 18) {
          sel = i; drag = true;
          hover = null;
          cv.setPointerCapture(e.pointerId);
          draw();
          return;
        }
      }
      // tahtada seçili şekli bırak
      const cell = boardCellAt(p.x, p.y);
      if (cell && sel != null) {
        const s = tray[sel];
        const gx = clamp(cell.gx - Math.floor(s.w / 2) + (s.w % 2 ? 0 : 0), 0, N - s.w);
        const gy = clamp(cell.gy - Math.floor(s.h / 2), 0, N - s.h);
        if (canPlace(s.shape, gx, gy)) {
          place(s.shape, s.color, gx, gy);
          s.used = true; sel = null; hover = null;
          checkGameOver();
        }
      }
      draw();
    });
    cv.addEventListener('pointermove', e => {
      if (!drag || sel == null) return;
      const p = pos(e);
      const cell = boardCellAt(p.x, p.y);
      if (cell) {
        const s = tray[sel];
        hover = {
          gx: clamp(cell.gx - Math.floor(s.w / 2), 0, N - s.w),
          gy: clamp(cell.gy - Math.floor(s.h / 2), 0, N - s.h)
        };
      } else hover = null;
      draw();
    });
    cv.addEventListener('pointerup', e => {
      if (!drag || sel == null) return;
      const p = pos(e);
      const cell = boardCellAt(p.x, p.y);
      const s = tray[sel];
      if (cell) {
        const gx = clamp(cell.gx - Math.floor(s.w / 2), 0, N - s.w);
        const gy = clamp(cell.gy - Math.floor(s.h / 2), 0, N - s.h);
        if (canPlace(s.shape, gx, gy)) {
          place(s.shape, s.color, gx, gy);
          s.used = true;
          checkGameOver();
        }
      }
      drag = false; sel = null; hover = null;
      draw();
    });
    $('[data-restart]', root).addEventListener('click', reset);
    addEventListener('resize', () => { layout(); draw(); });
    reset();
  }

  /* =========================================================
     Oyun sekmeleri + başlatma
     ========================================================= */
  const registry = {
    hearts: HeartCatch,
    wordle: Wordle,
    memory: Memory,
    flappy: Flappy,
    block: BlockBlast
  };
  const started = new Set();

  function openGame(id) {
    document.querySelectorAll('.game-panel').forEach(p => {
      p.hidden = p.dataset.game !== id;
    });
    document.querySelectorAll('.game-tab').forEach(t => {
      const on = t.dataset.game === id;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const panel = document.querySelector('.game-panel[data-game="' + id + '"]');
    if (panel && !started.has(id) && registry[id]) {
      started.add(id);
      registry[id](panel);
    }
    const modal = $('#gamesModal');
    if (modal) modal.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function initGames() {
    document.querySelectorAll('.game-tab').forEach(tab => {
      tab.addEventListener('click', () => openGame(tab.dataset.game));
    });
    const modal = $('#gamesModal');
    const openBtn = $('#openGames');
    const closeBtn = $('#closeGames');
    function open(id) {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      openGame(id || document.querySelector('.game-tab.active')?.dataset.game || 'block');
    }
    if (openBtn) openBtn.addEventListener('click', () => open());
    document.querySelectorAll('[data-quick]').forEach(b => {
      b.addEventListener('click', () => open(b.dataset.quick));
    });
    if (closeBtn) closeBtn.addEventListener('click', () => {
      modal.hidden = true;
      document.body.style.overflow = '';
    });
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal && !modal.hidden) { modal.hidden = true; document.body.style.overflow = ''; }
    });
    const q = new URLSearchParams(location.search).get('oyun');
    if (q && registry[q] && modal) open(q);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initGames);
  else initGames();
})();
