/* ===========================================================
   Kaçış — 3D sonsuz koşu (Subway Surfers tarzı)
   three.js CDN'den yüklenir; yüklenemezse zarifçe uyarır.
   =========================================================== */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const haptic = ms => { if (navigator.vibrate) navigator.vibrate(ms); };

  const LANES = [-2.2, 0, 2.2];
  let started = false;

  function loadThree() {
    return new Promise((resolve, reject) => {
      if (window.THREE) return resolve(window.THREE);
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
      s.onload = () => window.THREE ? resolve(window.THREE) : reject(new Error('three yok'));
      s.onerror = () => reject(new Error('cdn'));
      document.head.appendChild(s);
    });
  }

  function Run3D(root) {
    const canvas = $('canvas', root);
    const scoreEl = $('[data-score]', root);
    const bestEl = $('[data-best]', root);
    const coinEl = $('[data-coins]', root);
    const overEl = $('[data-over]', root);
    const msgEl = $('[data-msg]', root);
    let THREE, renderer, scene, camera, player, clock;
    let obstacles = [], coins = [], speed, distance, score, coinCount, lane, targetX, jumping, jumpV, dead;
    let best = +(localStorage.getItem('de_best_run') || 0);
    if (bestEl) bestEl.textContent = best;

    function init() {
      THREE = window.THREE;
      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 400;

      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.shadowMap.enabled = false;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b0b0e);
      scene.fog = new THREE.Fog(0x0b0b0e, 34, 78);

      camera = new THREE.PerspectiveCamera(62, w / h, 0.1, 120);
      camera.position.set(0, 4.2, 7.6);
      camera.lookAt(0, 1.0, -10);

      // ışıklar
      const hemi = new THREE.HemisphereLight(0xffe3ea, 0x1a1a22, 1.7);
      scene.add(hemi);
      const dir = new THREE.DirectionalLight(0xffffff, 1.5);
      dir.position.set(4, 10, 6);
      scene.add(dir);
      const pink = new THREE.PointLight(0xc0505c, 3.5, 55);
      pink.position.set(0, 7, -12);
      scene.add(pink);

      // zemin (yol)
      const roadGeo = new THREE.PlaneGeometry(7.4, 220);
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x22222c, roughness: 0.95, metalness: 0 });
      const road = new THREE.Mesh(roadGeo, roadMat);
      road.rotation.x = -Math.PI / 2;
      road.position.z = -100;
      scene.add(road);

      // şerit çizgileri
      const lineMat = new THREE.MeshBasicMaterial({ color: 0x4a4a58 });
      for (const x of [-3.7, 3.7]) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 220), lineMat);
        l.rotation.x = -Math.PI / 2;
        l.position.set(x, 0.01, -100);
        scene.add(l);
      }
      for (const x of [-1.1, 1.1]) {
        for (let i = 0; i < 26; i++) {
          const d = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 2.6), lineMat);
          d.rotation.x = -Math.PI / 2;
          d.position.set(x, 0.01, -i * 8);
          scene.add(d);
        }
      }

      // yan duvarlar
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a1a24, roughness: 1 });
      for (const x of [-5.6, 5.6]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6, 220), wallMat);
        wall.position.set(x, 3, -100);
        scene.add(wall);
      }

      // oyuncu (kalp şeklinde basit bir figür: gövde + kafa)
      player = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xc0505c, roughness: 0.45, metalness: 0.15, emissive: 0x3a0d14 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.7, 6, 12), bodyMat);
      body.position.y = 0.95;
      player.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 14), bodyMat);
      head.position.y = 1.72;
      player.add(head);
      const armMat = new THREE.MeshStandardMaterial({ color: 0xd98b93, roughness: 0.6 });
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 0.14), armMat);
      armL.position.set(-0.46, 1.05, 0);
      player.add(armL);
      const armR = armL.clone();
      armR.position.x = 0.46;
      player.add(armR);
      player.userData.arms = [armL, armR];
      player.position.set(0, 0, 2);
      scene.add(player);

      clock = new THREE.Clock();
      bindInput();
      reset();
      resize();
      // başlangıçta yol boş görünmesin
      for (let i = 0; i < 4; i++) {
        spawnT = 0;
        spawn();
        for (const o of obstacles) { o.mesh.position.z += 14 * i; o.z += 14 * i; }
        for (const c of coins) { c.mesh.position.z += 14 * i; c.z += 14 * i; }
      }
    }

    function reset() {
      for (const o of obstacles) scene.remove(o.mesh);
      for (const c of coins) scene.remove(c.mesh);
      obstacles = []; coins = [];
      speed = 11; distance = 0; score = 0; coinCount = 0;
      lane = 1; targetX = LANES[1];
      jumping = false; jumpV = 0; dead = false;
      if (player) { player.position.set(LANES[1], 0, 2); player.rotation.set(0, 0, 0); }
      if (scoreEl) scoreEl.textContent = '0';
      if (coinEl) coinEl.textContent = '0';
      if (overEl) overEl.hidden = true;
      if (msgEl) msgEl.textContent = '';
    }

    const Z_FAR = -58;
    function spawn() {
      const z = Z_FAR;
      // hangi şerit boş kalsın
      const free = Math.floor(rand(0, 3));
      for (let i = 0; i < 3; i++) {
        if (i === free) continue;
        if (Math.random() < 0.62) {
          const isTall = Math.random() < 0.5;
          const h = isTall ? 2.4 : 1.05;
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(1.35, h, 1.35),
            new THREE.MeshStandardMaterial({ color: isTall ? 0x4a4a5c : 0x8f5a66, roughness: 0.8 })
          );
          mesh.position.set(LANES[i], h / 2, z);
          scene.add(mesh);
          obstacles.push({ mesh, lane: i, z, h });
        }
      }
      // boş şeritte altın kalp paraları
      const startZ = z - 4;
      const n = Math.floor(rand(2, 5));
      for (let k = 0; k < n; k++) {
        const mesh = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.09, 8, 16),
          new THREE.MeshStandardMaterial({ color: 0xf3c98b, emissive: 0x6b4a10, roughness: 0.35, metalness: 0.5 })
        );
        mesh.position.set(LANES[free], 1.0, startZ - k * 2.4);
        scene.add(mesh);
        coins.push({ mesh, lane: free, z: startZ - k * 2.4, taken: false });
      }
    }

    let spawnT = 0;
    function animate() {
      requestAnimationFrame(animate);
      if (!renderer || !clock) return;
      const dt = Math.min(0.05, clock.getDelta());
      if (!dead) {
        speed = Math.min(26, 11 + distance * 0.012);
        distance += speed * dt;
        score = Math.floor(distance * 1.2) + coinCount * 25;
        if (scoreEl) scoreEl.textContent = score;

        // şerit geçişi (yumuşak)
        player.position.x += (targetX - player.position.x) * Math.min(1, dt * 12);

        // zıplama
        if (jumping) {
          jumpV -= 26 * dt;
          player.position.y += jumpV * dt;
          if (player.position.y <= 0) { player.position.y = 0; jumping = false; jumpV = 0; }
        }
        // koşu animasyonu (kollar)
        const t = performance.now() / 160;
        player.userData.arms.forEach((a, i) => { a.rotation.x = Math.sin(t + i * Math.PI) * 0.9; });
        player.position.y += Math.abs(Math.sin(t)) * 0.045;

        // engeller
        spawnT += dt;
        if (spawnT > Math.max(0.5, 1.1 - distance * 0.0004)) { spawnT = 0; spawn(); }
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i];
          o.mesh.position.z += speed * dt;
          o.z += speed * dt;
          if (o.z > 12) { scene.remove(o.mesh); obstacles.splice(i, 1); continue; }
          // çarpışma
          if (Math.abs(o.z - player.position.z) < 1.0 && Math.abs(o.mesh.position.x - player.position.x) < 0.95) {
            const playerTop = player.position.y + 1.75;
            const playerBottom = player.position.y;
            if (playerBottom < o.h - 0.15) { gameOver(); }
          }
        }
        // paralar
        for (let i = coins.length - 1; i >= 0; i--) {
          const c = coins[i];
          c.mesh.position.z += speed * dt;
          c.mesh.rotation.y += dt * 3.5;
          c.z += speed * dt;
          if (c.z > 12) { scene.remove(c.mesh); coins.splice(i, 1); continue; }
          if (Math.abs(c.z - player.position.z) < 0.9 && Math.abs(c.mesh.position.x - player.position.x) < 0.9) {
            const dy = Math.abs(c.mesh.position.y - (player.position.y + 1.0));
            if (dy < 1.1) {
              scene.remove(c.mesh); coins.splice(i, 1);
              coinCount++; if (coinEl) coinEl.textContent = coinCount; haptic(6);
            }
          }
        }
      }
      renderer.render(scene, camera);
    }

    function gameOver() {
      dead = true;
      haptic(45);
      if (score > best) { best = score; localStorage.setItem('de_best_run', best); if (bestEl) bestEl.textContent = best; }
      if (overEl) { overEl.hidden = false; $('[data-final]', overEl).textContent = score; }
    }

    function move(dir) {
      if (dead) { reset(); return; }
      lane = clamp(lane + dir, 0, 2);
      targetX = LANES[lane];
      haptic(5);
    }
    function jump() {
      if (dead) { reset(); return; }
      if (!jumping) { jumping = true; jumpV = 8.6; haptic(6); }
    }

    function bindInput() {
      let sx = 0, sy = 0, st = 0, moved = false;
      canvas.addEventListener('pointerdown', e => {
        sx = e.clientX; sy = e.clientY; st = performance.now(); moved = false;
      }, { passive: true });
      canvas.addEventListener('pointermove', e => {
        if (moved || !sx) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy)) {
          move(dx > 0 ? 1 : -1); moved = true;
        } else if (dy < -34 && Math.abs(dy) > Math.abs(dx)) {
          jump(); moved = true;
        }
      }, { passive: true });
      canvas.addEventListener('pointerup', e => {
        if (!moved && performance.now() - st < 320) jump();
        sx = 0;
      }, { passive: true });
      addEventListener('keydown', e => {
        if (e.key === 'ArrowLeft') move(-1);
        else if (e.key === 'ArrowRight') move(1);
        else if (e.key === 'ArrowUp' || e.key === ' ') { e.preventDefault(); jump(); }
      });
      const L = $('[data-left]', root), R = $('[data-right]', root), J = $('[data-jump]', root);
      if (L) L.addEventListener('click', () => move(-1));
      if (R) R.addEventListener('click', () => move(1));
      if (J) J.addEventListener('click', () => jump());
      $('[data-restart]', root).addEventListener('click', reset);
    }

    function resize() {
      if (!renderer) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    addEventListener('resize', resize);

    // three.js yükle
    if (msgEl) msgEl.textContent = 'yükleniyor…';
    loadThree().then(() => {
      if (msgEl) msgEl.textContent = '';
      init();
      const ro = new ResizeObserver(resize);
      ro.observe(canvas);
      animate();
    }).catch(() => {
      if (msgEl) msgEl.textContent = '3B motor yüklenemedi — internet bağlantısı gerekiyor.';
    });
  }

  // modal açıldığında başlat
  document.addEventListener('DOMContentLoaded', () => {
    const tab = document.querySelector('.game-tab[data-game="run3d"]');
    if (!tab) return;
    const boot = () => {
      // modal + panel görünür olsun
      const modal = document.getElementById('gamesModal');
      if (modal) { modal.hidden = false; document.body.style.overflow = 'hidden'; }
      document.querySelectorAll('.game-panel').forEach(p => { p.hidden = p.dataset.game !== 'run3d'; });
      document.querySelectorAll('.game-tab').forEach(t => {
        const on = t.dataset.game === 'run3d';
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      if (started) return;
      started = true;
      const panel = document.querySelector('.game-panel[data-game="run3d"]');
      // görünür olduktan sonra ölç
      requestAnimationFrame(() => {
        Run3D(panel);
        setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
      });
    };
    tab.addEventListener('click', boot);
    document.querySelectorAll('[data-quick="run3d"]').forEach(b => b.addEventListener('click', boot));
    const q = new URLSearchParams(location.search).get('oyun');
    if (q === 'run3d') setTimeout(boot, 120);
  });
})();
