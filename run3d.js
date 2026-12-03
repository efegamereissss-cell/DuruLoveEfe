/* ===========================================================
   KAÇIŞ 3B — sonsuz koşu (Subway Surfers tarzı)
   three.js CDN'den yüklenir. Bağımlılık yok başka.

   Temel kural: y eksenine YALNIZCA fizik yazar (jumpY).
   Koşu sallanması gövde grubuna uygulanır, oyuncunun köküne değil.
   =========================================================== */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const haptic = ms => { if (navigator.vibrate) navigator.vibrate(ms); };

  const LANES = [-2.2, 0, 2.2];
  const GRAVITY = 30;
  const JUMP_V = 11.5;
  const PLAYER_Z = 3.0;

  let booted = false;

  function loadThree() {
    return new Promise((resolve, reject) => {
      if (window.THREE) return resolve(window.THREE);
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
      s.onload = () => (window.THREE ? resolve(window.THREE) : reject(new Error('three yok')));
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

    let THREE, renderer, scene, camera, clock, ro;
    let player, bodyGroup, arms = [], legs = [];
    let obstacles = [], coins = [], decor = [];
    let speed = 14, distance = 0, score = 0, coinCount = 0;
    let lane = 1, targetX = LANES[1];
    let jumpY = 0, jumpV = 0, airborne = false;
    let sliding = false, slideT = 0;
    let dead = false, spawnT = 0, started = false;
    let best = +(localStorage.getItem('de_best_run') || 0);
    if (bestEl) bestEl.textContent = best;

    /* ---------------- sahne ---------------- */
    function build() {
      THREE = window.THREE;
      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 400;

      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x111119);
      scene.fog = new THREE.Fog(0x111119, 30, 92);

      camera = new THREE.PerspectiveCamera(58, w / h, 0.1, 140);
      camera.position.set(0, 5.0, 9.4);
      camera.lookAt(0, 1.1, -14);

      scene.add(new THREE.HemisphereLight(0xffe9ef, 0x1b1b26, 1.9));
      const sun = new THREE.DirectionalLight(0xfff2f6, 2.0);
      sun.position.set(6, 16, 8);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -14;
      sun.shadow.camera.right = 14;
      sun.shadow.camera.top = 20;
      sun.shadow.camera.bottom = -20;
      sun.shadow.camera.far = 60;
      scene.add(sun);
      const rim = new THREE.PointLight(0xc0505c, 3.0, 60);
      rim.position.set(0, 8, -20);
      scene.add(rim);

      /* zemin */
      const roadMat = new THREE.MeshStandardMaterial({ color: 0x26262f, roughness: 0.92, metalness: 0.05 });
      const road = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 260), roadMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(0, 0, -110);
      road.receiveShadow = true;
      scene.add(road);

      /* şerit çizgileri */
      const lineMat = new THREE.MeshBasicMaterial({ color: 0x55556a });
      for (const x of [-4.1, 4.1]) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 260), lineMat);
        l.rotation.x = -Math.PI / 2;
        l.position.set(x, 0.012, -110);
        scene.add(l);
      }
      for (const x of [-1.1, 1.1]) {
        for (let i = 0; i < 40; i++) {
          const d = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 3.0), lineMat);
          d.rotation.x = -Math.PI / 2;
          d.position.set(x, 0.012, -i * 7);
          scene.add(d);
        }
      }

      /* yan duvarlar + tekrar eden dekor (hız hissi) */
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e1e28, roughness: 1 });
      for (const x of [-6.2, 6.2]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.8, 7, 260), wallMat);
        wall.position.set(x, 3.5, -110);
        wall.receiveShadow = true;
        scene.add(wall);
      }
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x2b2b38, roughness: 0.9 });
      for (let i = 0; i < 26; i++) {
        for (const x of [-5.1, 5.1]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), pillarMat);
          p.position.set(x, 2.1, -i * 10);
          p.castShadow = true;
          scene.add(p);
          decor.push(p);
        }
      }

      /* oyuncu */
      player = new THREE.Group();
      player.position.set(LANES[1], 0, PLAYER_Z);

      bodyGroup = new THREE.Group();          // sallanma buraya
      player.add(bodyGroup);

      const skin = new THREE.MeshStandardMaterial({ color: 0xe8b9a8, roughness: 0.7 });
      const cloth = new THREE.MeshStandardMaterial({ color: 0xc0505c, roughness: 0.55, metalness: 0.1 });
      const pants = new THREE.MeshStandardMaterial({ color: 0x2b2b3c, roughness: 0.85 });

      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.62, 8, 14), cloth);
      torso.position.y = 1.18;
      torso.castShadow = true;
      bodyGroup.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.30, 20, 16), skin);
      head.position.y = 1.86;
      head.castShadow = true;
      bodyGroup.add(head);

      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.31, 20, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x241a20, roughness: 0.9 }));
      hair.position.y = 1.90;
      bodyGroup.add(hair);

      for (const sx of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.5, 6, 10), skin);
        arm.position.set(0.40 * sx, 1.22, 0);
        arm.castShadow = true;
        bodyGroup.add(arm);
        arms.push(arm);

        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.52, 6, 10), pants);
        leg.position.set(0.17 * sx, 0.52, 0);
        leg.castShadow = true;
        bodyGroup.add(leg);
        legs.push(leg);
      }

      scene.add(player);
      clock = new THREE.Clock();
      bindInput();
      reset();
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
      animate();
    }

    /* ---------------- oyun durumu ---------------- */
    function clearWorld() {
      for (const o of obstacles) scene.remove(o.mesh);
      for (const c of coins) scene.remove(c.mesh);
      obstacles = []; coins = [];
    }

    function reset() {
      clearWorld();
      speed = 14; distance = 0; score = 0; coinCount = 0;
      lane = 1; targetX = LANES[1];
      jumpY = 0; jumpV = 0; airborne = false;
      sliding = false; slideT = 0;
      dead = false; spawnT = 0; started = false;
      if (player) {
        player.position.set(LANES[1], 0, PLAYER_Z);
        player.rotation.set(0, 0, 0);
        player.scale.set(1, 1, 1);
      }
      if (bodyGroup) { bodyGroup.position.set(0, 0, 0); bodyGroup.rotation.set(0, 0, 0); }
      if (scoreEl) scoreEl.textContent = '0';
      if (coinEl) coinEl.textContent = '0';
      if (overEl) overEl.hidden = true;
      if (msgEl) msgEl.textContent = 'kaydır = şerit · yukarı = zıpla · aşağı = kay';
      // yol boş görünmesin: ilk engelleri yerleştir
      for (let i = 0; i < 5; i++) pushObstacle(-26 - i * 15);
    }

    /* ---------------- engel / halka üretimi ---------------- */
    const OB_MAT = {
      low: new THREE.MeshStandardMaterial({ color: 0x8f5a66, roughness: 0.7 }),
      tall: new THREE.MeshStandardMaterial({ color: 0x4d4d62, roughness: 0.75 }),
      bar: new THREE.MeshStandardMaterial({ color: 0xa8744f, roughness: 0.6, metalness: 0.25 })
    };
    const COIN_MAT = new THREE.MeshStandardMaterial({ color: 0xf3c98b, emissive: 0x6b4a10, roughness: 0.3, metalness: 0.6 });

    function addObstacle(type, laneIdx, z) {
      let mesh, h;
      if (type === 'bar') {
        // havada asılı bar: altından kayılır
        mesh = new THREE.Group();
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.5), OB_MAT.bar);
        bar.position.y = 1.85;
        bar.castShadow = true;
        mesh.add(bar);
        for (const sx of [-0.68, 0.68]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 0.12), OB_MAT.tall);
          post.position.set(sx, 1.0, 0);
          mesh.add(post);
        }
        h = 2.0;
      } else if (type === 'low') {
        h = 0.95;
        mesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, h, 0.9), OB_MAT.low);
        mesh.position.y = h / 2;
        mesh.castShadow = true;
      } else {
        h = 2.6;
        mesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, h, 1.2), OB_MAT.tall);
        mesh.position.y = h / 2;
        mesh.castShadow = true;
      }
      mesh.position.x = LANES[laneIdx];
      mesh.position.z = z;
      scene.add(mesh);
      obstacles.push({ mesh, lane: laneIdx, type, h, z, counted: false });
    }

    function addCoinRun(laneIdx, z, n) {
      for (let k = 0; k < n; k++) {
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.10, 8, 18), COIN_MAT);
        mesh.position.set(LANES[laneIdx], 1.05, z - k * 2.6);
        mesh.castShadow = true;
        scene.add(mesh);
        coins.push({ mesh, lane: laneIdx, z: z - k * 2.6 });
      }
    }

    function pushObstacle(z) {
      // en az bir şerit her zaman geçilebilir kalsın
      const free = Math.floor(rand(0, 3));
      const roll = Math.random();
      for (let i = 0; i < 3; i++) {
        if (i === free) continue;
        if (Math.random() < 0.55) {
          const type = roll < 0.4 ? 'low' : roll < 0.8 ? 'tall' : 'bar';
          addObstacle(type, i, z + rand(-1.5, 1.5));
        }
      }
      addCoinRun(free, z - 6, Math.floor(rand(3, 7)));
    }

    /* ---------------- ana döngü ---------------- */
    function animate() {
      requestAnimationFrame(animate);
      if (!renderer || !clock) return;
      const dt = Math.min(0.045, clock.getDelta());

      if (!dead) {
        if (!started) started = true;
        speed = Math.min(34, 14 + distance * 0.014);
        distance += speed * dt;
        score = Math.floor(distance) + coinCount * 10;
        if (scoreEl) scoreEl.textContent = score;

        /* yatay geçiş */
        const dx = targetX - player.position.x;
        player.position.x += clamp(dx, -14 * dt, 14 * dt);
        if (Math.abs(dx) < 0.01) player.position.x = targetX;
        // şerit değişiminde hafif eğilme
        player.rotation.z = clamp(-dx * 0.22, -0.35, 0.35);

        /* zıplama — y'yi SADECE burası yazar */
        if (airborne) {
          jumpV -= GRAVITY * dt;
          jumpY += jumpV * dt;
          if (jumpY <= 0) { jumpY = 0; jumpV = 0; airborne = false; }
        }
        player.position.y = jumpY;

        /* kayma */
        if (sliding) {
          slideT -= dt;
          if (slideT <= 0) sliding = false;
        }
        const slideK = sliding ? 0.45 : 1;
        player.scale.set(1, slideK, 1);

        /* koşu animasyonu — sadece bodyGroup */
        const t = performance.now() / 130;
        if (airborne) {
          arms.forEach((a, i) => { a.rotation.x = -1.5 + i * 0.25; });
          legs.forEach((l, i) => { l.rotation.x = i ? -0.6 : 0.35; });
          bodyGroup.rotation.x = -0.12;
        } else if (sliding) {
          arms.forEach(a => { a.rotation.x = 1.1; });
          legs.forEach(l => { l.rotation.x = 1.2; });
          bodyGroup.rotation.x = 0.7;
        } else {
          const s = Math.sin(t * 2);
          arms.forEach((a, i) => { a.rotation.x = s * (i ? -1 : 1); });
          legs.forEach((l, i) => { l.rotation.x = s * (i ? 1 : -1); });
          bodyGroup.rotation.x = 0;
          bodyGroup.position.y = Math.abs(s) * 0.05;
        }

        /* engel üretimi */
        spawnT += dt;
        if (spawnT > Math.max(0.85, 1.5 - distance * 0.0006)) {
          spawnT = 0;
          pushObstacle(-70);
        }

        /* engeller */
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i];
          o.mesh.position.z += speed * dt;
          o.z = o.mesh.position.z;
          if (o.z > PLAYER_Z + 12) { scene.remove(o.mesh); obstacles.splice(i, 1); continue; }

          const nearZ = Math.abs(o.z - PLAYER_Z) < 0.85;
          const sameLane = Math.abs(o.mesh.position.x - player.position.x) < 0.95;
          if (nearZ && sameLane) {
            if (o.type === 'low') {
              // alçak: zıplamak gerekir
              if (jumpY < o.h + 0.05) return gameOver(o);
            } else if (o.type === 'bar') {
              // bar: altından kayarak geçilir
              if (!sliding && jumpY < 1.2) return gameOver(o);
            } else {
              // yüksek: kaçınılmaz, şerit değiştir
              if (jumpY < o.h) return gameOver(o);
            }
          }
        }

        /* halkalar */
        for (let i = coins.length - 1; i >= 0; i--) {
          const c = coins[i];
          c.mesh.position.z += speed * dt;
          c.mesh.rotation.y += dt * 4;
          c.z = c.mesh.position.z;
          if (c.z > PLAYER_Z + 12) { scene.remove(c.mesh); coins.splice(i, 1); continue; }
          if (Math.abs(c.z - PLAYER_Z) < 0.8 && Math.abs(c.mesh.position.x - player.position.x) < 0.85) {
            const dy = Math.abs(c.mesh.position.y - (jumpY + 1.1));
            if (dy < 1.2) {
              scene.remove(c.mesh); coins.splice(i, 1);
              coinCount++; if (coinEl) coinEl.textContent = coinCount;
              haptic(6);
            }
          }
        }

        /* dekor kaydırma (hız hissi) */
        for (const d of decor) {
          d.position.z += speed * dt;
          if (d.position.z > 14) d.position.z -= 260;
        }
      }

      /* kamera hafif takip */
      camera.position.x += (player.position.x * 0.35 - camera.position.x) * Math.min(1, dt * 4);
      camera.lookAt(player.position.x * 0.25, 1.1 + jumpY * 0.25, -14);

      renderer.render(scene, camera);
    }

    function gameOver(hit) {
      if (dead) return;
      dead = true;
      airborne = false; sliding = false;
      jumpV = 0;
      haptic(60);
      if (hit) {
        player.rotation.x = -0.9;
        player.position.y = jumpY;
      }
      if (score > best) { best = score; localStorage.setItem('de_best_run', best); if (bestEl) bestEl.textContent = best; }
      if (overEl) { overEl.hidden = false; $('[data-final]', overEl).textContent = score; }
      if (msgEl) msgEl.textContent = '';
    }

    /* ---------------- girdi ---------------- */
    function move(dir) {
      if (dead) { reset(); return; }
      const next = clamp(lane + dir, 0, 2);
      if (next === lane) return;
      lane = next;
      targetX = LANES[lane];
      haptic(5);
    }
    function jump() {
      if (dead) { reset(); return; }
      if (airborne) return;          // havadayken ikinci zıplama yok
      airborne = true;
      jumpV = JUMP_V;
      sliding = false;
      haptic(6);
    }
    function slide() {
      if (dead) { reset(); return; }
      if (airborne) {                 // havadaysa hızlı in
        jumpV = -18;
        return;
      }
      sliding = true;
      slideT = 0.65;
      haptic(5);
    }

    function bindInput() {
      let sx = 0, sy = 0, st = 0, used = false, active = false;
      const TH = 26;

      canvas.addEventListener('pointerdown', e => {
        sx = e.clientX; sy = e.clientY; st = performance.now();
        used = false; active = true;
      }, { passive: true });

      canvas.addEventListener('pointermove', e => {
        if (!active || used) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > TH && Math.abs(dx) > Math.abs(dy)) {
          move(dx > 0 ? 1 : -1); used = true;
        } else if (Math.abs(dy) > TH) {
          if (dy < 0) jump(); else slide();
          used = true;
        }
      }, { passive: true });

      canvas.addEventListener('pointerup', e => {
        if (!active) return;
        active = false;
        if (!used && performance.now() - st < 300) jump();   // dokun = zıpla
      }, { passive: true });

      canvas.addEventListener('pointercancel', () => { active = false; }, { passive: true });

      addEventListener('keydown', e => {
        if (e.key === 'ArrowLeft') move(-1);
        else if (e.key === 'ArrowRight') move(1);
        else if (e.key === 'ArrowUp') { e.preventDefault(); jump(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); slide(); }
        else if (e.key === ' ') { e.preventDefault(); jump(); }
      });

      const L = $('[data-left]', root), R = $('[data-right]', root),
            J = $('[data-jump]', root), S = $('[data-slide]', root);
      if (L) L.addEventListener('click', () => move(-1));
      if (R) R.addEventListener('click', () => move(1));
      if (J) J.addEventListener('click', () => jump());
      if (S) S.addEventListener('click', () => slide());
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

    if (msgEl) msgEl.textContent = 'yükleniyor…';
    loadThree().then(() => {
      if (msgEl) msgEl.textContent = '';
      build();
      // ilk boyama
      requestAnimationFrame(resize);
    }).catch(() => {
      if (msgEl) msgEl.textContent = '3B motor yüklenemedi — internet bağlantısı gerekiyor.';
    });
  }

  /* ---------------- açılış ---------------- */
  function init() {
    const tab = document.querySelector('.game-tab[data-game="run3d"]');
    if (!tab) return;

    function showPanel() {
      const modal = document.getElementById('gamesModal');
      if (modal) { modal.hidden = false; document.body.style.overflow = 'hidden'; }
      document.querySelectorAll('.game-panel').forEach(p => { p.hidden = p.dataset.game !== 'run3d'; });
      document.querySelectorAll('.game-tab').forEach(t => {
        const on = t.dataset.game === 'run3d';
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    function boot() {
      showPanel();
      if (booted) return;
      booted = true;
      const panel = document.querySelector('.game-panel[data-game="run3d"]');
      requestAnimationFrame(() => {
        Run3D(panel);
        setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
      });
    }
    tab.addEventListener('click', boot);
    document.querySelectorAll('[data-quick="run3d"]').forEach(b => b.addEventListener('click', boot));
    const q = new URLSearchParams(location.search).get('oyun');
    if (q === 'run3d') setTimeout(boot, 100);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
