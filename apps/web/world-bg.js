(() => {
  const canvas = document.getElementById('kipWorldCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SAMPLES = 48;
  let width = 0;
  let height = 0;
  let dpr = 1;
  const pointer = { x: -9999, y: -9999, active: false };

  // Cached DOM landmark metrics (never read getBoundingClientRect inside rAF)
  let cachedDocHeight = 0;
  let cachedNavBottom = 96;
  let cachedSectionDocY = null;

  const navEl = document.querySelector('.nav-bar') || document.querySelector('.nav');
  const sectionTitleEl = document.querySelector('.section-title');

  function measureLandmarks() {
    const sy = window.scrollY || window.pageYOffset || 0;
    cachedDocHeight = Math.max(document.documentElement.scrollHeight || 0, height);
    if (navEl) {
      cachedNavBottom = navEl.getBoundingClientRect().bottom;
    }
    if (sectionTitleEl) {
      const secRect = sectionTitleEl.getBoundingClientRect();
      cachedSectionDocY = secRect.top + sy + secRect.height * 0.5;
    }
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1 : 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    measureLandmarks();
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('load', measureLandmarks, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(measureLandmarks).catch(() => {});
  }
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    },
    { passive: true },
  );
  window.addEventListener('pointerleave', () => {
    pointer.active = false;
  });
  resize();

  function cubicPoint(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;
    const x = uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x;
    const y = uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y;
    const dx =
      3 * uu * (p1.x - p0.x) +
      6 * u * t * (p2.x - p1.x) +
      3 * tt * (p3.x - p2.x);
    const dy =
      3 * uu * (p1.y - p0.y) +
      6 * u * t * (p2.y - p1.y) +
      3 * tt * (p3.y - p2.y);
    return { x, y, angle: Math.atan2(dy, dx) };
  }

  function easeOutCubic(x) {
    return 1 - (1 - x) ** 3;
  }

  const roadStates = [0, 1, 2].map(() => ({
    cutT: -1,
    gapRadius: 0.044, // Compact, surgical cut right under the cursor
    cutAmount: 0, // 0 = intact, 1 = fully open (smoothly eased)
    lastCutAt: 0,
    elCut: new Float32Array(SAMPLES + 1), // Smooth per-sample element break interpolation
  }));

  function getRoads(scrollY) {
    const pad = 140;
    const totalH = cachedDocHeight || height;

    // Road 0: Clean band below .nav-bar and above the hero, scrolling 1:1 with the page
    const topRoadY = cachedNavBottom + 34 - scrollY;

    // Road 1: Locked dead-center to "Built for zero signal." using cached document Y (zero reflow)
    const sectionRoadY =
      cachedSectionDocY !== null ? cachedSectionDocY - scrollY : height * 0.86 - scrollY;

    return [
      {
        kind: 'underpass',
        width: 44,
        deckDepth: 4,
        p0: { x: -pad, y: topRoadY },
        p1: { x: width * 0.34, y: topRoadY - 10 },
        p2: { x: width * 0.66, y: topRoadY + 10 },
        p3: { x: width + pad, y: topRoadY },
      },
      {
        kind: 'underpass',
        width: 44,
        deckDepth: 4,
        p0: { x: -pad, y: sectionRoadY },
        p1: { x: width * 0.34, y: sectionRoadY - 4 },
        p2: { x: width * 0.66, y: sectionRoadY + 4 },
        p3: { x: width + pad, y: sectionRoadY },
      },
      {
        kind: 'overpass',
        width: 46,
        deckDepth: 8,
        p0: { x: width * 0.84, y: -pad - scrollY },
        p1: { x: width * 0.81, y: totalH * 0.35 - scrollY },
        p2: { x: width * 0.86, y: totalH * 0.65 - scrollY },
        p3: { x: width * 0.83, y: totalH + pad - scrollY },
      },
    ];
  }

  // True RNG vehicle spawner (random type, color, speed, and lane micro-offset)
  const VEHICLE_SPECS = [
    { type: 'sedan', len: 0.032, baseSpeed: 0.00011, colors: ['#0b6e4f', '#c4581a', '#334155', '#0f6d8c', '#dc2626'] },
    { type: 'taxi', len: 0.032, baseSpeed: 0.000115, colors: ['#eab308', '#f59e0b'] },
    { type: 'suv', len: 0.036, baseSpeed: 0.0001, colors: ['#7ee2ba', '#0b6e4f', '#475569', '#1e293b'] },
    { type: 'truck', len: 0.046, baseSpeed: 0.000086, colors: ['#3b82f6', '#0b6e4f', '#c4581a'] },
    { type: 'bus', len: 0.054, baseSpeed: 0.00008, colors: ['#0f766e', '#d97706', '#2563eb'] },
    { type: 'moto', len: 0.024, baseSpeed: 0.000145, colors: ['#c4581a', '#ef4444', '#0b6e4f', '#eab308'] },
  ];

  function randomizeVehicle(v, withDelay = false) {
    const spec = VEHICLE_SPECS[Math.floor(Math.random() * VEHICLE_SPECS.length)];
    const color = spec.colors[Math.floor(Math.random() * spec.colors.length)];
    const speedJitter = 0.94 + Math.random() * 0.16;
    const baseLane = v.road === 2 ? 11 : 10.5;
    v.type = spec.type;
    v.color = color;
    v.len = spec.len;
    v.speed = spec.baseSpeed * speedJitter;
    v.curSpeed = v.speed;
    v.lane = (v.dir === 1 ? -baseLane : baseLane) + (Math.random() - 0.5) * 1.4;
    v.respawnDelay = withDelay ? 350 + Math.random() * 2600 : 0;
  }

  const vehicles = [];
  const laneCounts = [
    { road: 0, dir: 1, count: 4 },
    { road: 0, dir: -1, count: 3 },
    { road: 1, dir: 1, count: 3 },
    { road: 1, dir: -1, count: 3 },
    { road: 2, dir: 1, count: 2 },
    { road: 2, dir: -1, count: 2 },
  ];
  for (const cfg of laneCounts) {
    for (let i = 0; i < cfg.count; i++) {
      const v = {
        road: cfg.road,
        dir: cfg.dir,
        t: Math.random(),
        speed: 0.0001,
        curSpeed: 0.0001,
        lane: 0,
        type: 'sedan',
        color: '#0b6e4f',
        len: 0.032,
        respawnDelay: 0,
        falling: null,
      };
      randomizeVehicle(v, false);
      vehicles.push(v);
    }
  }

  function sampleRoad(road) {
    const pts = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES;
      pts.push({ t, ...cubicPoint(road.p0, road.p1, road.p2, road.p3, t) });
    }
    return pts;
  }

  function strokePolyline(pts, startIdx, endIdx, offsetX = 0, offsetY = 0) {
    if (endIdx <= startIdx) return;
    ctx.beginPath();
    ctx.moveTo(pts[startIdx].x + offsetX, pts[startIdx].y + offsetY);
    for (let i = startIdx + 1; i <= endIdx; i++) {
      ctx.lineTo(pts[i].x + offsetX, pts[i].y + offsetY);
    }
    ctx.stroke();
  }

  function drawRoadSegment(road, pts, startIdx, endIdx) {
    if (endIdx <= startIdx) return;
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    if (road.kind === 'overpass') {
      ctx.strokeStyle = 'rgba(19, 28, 24, 0.22)';
      ctx.lineWidth = road.width + 10;
      strokePolyline(pts, startIdx, endIdx, -6, road.deckDepth + 6);
    }

    ctx.strokeStyle = '#a5afa0';
    ctx.lineWidth = road.width + 4;
    strokePolyline(pts, startIdx, endIdx, 0, road.deckDepth);

    ctx.strokeStyle = '#4b5c54';
    ctx.lineWidth = road.width + 4;
    strokePolyline(pts, startIdx, endIdx);

    ctx.strokeStyle = '#2b3631';
    ctx.lineWidth = road.width;
    strokePolyline(pts, startIdx, endIdx);

    ctx.setLineDash([14, 14]);
    ctx.strokeStyle = '#f4f7f2';
    ctx.lineWidth = 2.2;
    strokePolyline(pts, startIdx, endIdx);

    ctx.restore();
  }

  function drawTunnelPortal(road, pt) {
    if (!pt) return;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.angle);
    // Dark recessed tunnel mouth shadow
    ctx.fillStyle = '#131c18';
    ctx.fillRect(-5, -road.width * 0.5, 5, road.width);
    // Crisp concrete/stone tunnel portal arch over the road
    ctx.fillStyle = '#8b998e';
    ctx.fillRect(-3.5, -road.width * 0.54, 7, road.width * 1.08);
    ctx.fillStyle = '#eef1ea';
    ctx.fillRect(-1.2, -road.width * 0.42, 2.4, road.width * 0.84);
    ctx.restore();
  }

  function drawBarrier(road, pt) {
    if (!pt) return;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.angle);
    ctx.fillStyle = '#c4581a';
    ctx.fillRect(-3, -road.width * 0.5, 6, road.width);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1.2, -road.width * 0.24, 2.4, road.width * 0.48);
    ctx.restore();
  }

  function getTextObstacleRects() {
    const els = document.querySelectorAll('.hero-title, .hero-lead, .section-title');
    const rects = [];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > height || r.width <= 0 || r.height <= 0) continue;
      rects.push({
        left: r.left - 14,
        right: r.right + 14,
        top: r.top - 10,
        bottom: r.bottom + 10,
      });
    }
    return rects;
  }

  function drawCutEffect(road, pts, state) {
    if (state.cutAmount <= 0.02 || state.cutT < 0) return;

    const currentRadius = state.gapRadius * easeOutCubic(state.cutAmount);
    const leftIdx = Math.max(0, Math.floor((state.cutT - currentRadius) * SAMPLES));
    const rightIdx = Math.min(SAMPLES, Math.ceil((state.cutT + currentRadius) * SAMPLES));

    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(11, 110, 79, 0.55)';
    ctx.lineWidth = 2.2;
    strokePolyline(pts, leftIdx, rightIdx);
    ctx.restore();
  }

  function drawVehicleBody(v, x, y, angle, scale, alpha, braking = false) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    if (v.type === 'sedan' || v.type === 'taxi') {
      ctx.beginPath();
      ctx.roundRect(-11, -5.5, 22, 13, 4);
      ctx.fill();
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.roundRect(-10, -6.5, 20, 13, 4);
      ctx.fill();
      // Roof & glass
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.roundRect(-4.5, -4.6, 8.5, 9.2, 2);
      ctx.fill();
      ctx.fillStyle = '#131c18';
      ctx.fillRect(3.5, -4.8, 4, 9.6);
      ctx.fillRect(-7.5, -4.4, 2.2, 8.8);
      if (v.type === 'taxi') {
        ctx.fillStyle = '#131c18';
        ctx.fillRect(-1.5, -2.6, 3, 5.2);
      }
      // Headlights & bright brake lights
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(9.2, -5, 1.4, 2.5);
      ctx.fillRect(9.2, 2.5, 1.4, 2.5);
      ctx.fillStyle = braking ? '#ff2a1f' : '#cc3b31';
      ctx.fillRect(-10.6, -5, braking ? 2.6 : 1.8, 3);
      ctx.fillRect(-10.6, 2, braking ? 2.6 : 1.8, 3);
    } else if (v.type === 'suv') {
      ctx.beginPath();
      ctx.roundRect(-13, -6, 26, 14, 3.5);
      ctx.fill();
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.roundRect(-12, -7, 24, 14, 3.5);
      ctx.fill();
      ctx.strokeStyle = '#131c18';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-8, -4.5, 11, 9);
      ctx.fillStyle = '#131c18';
      ctx.fillRect(5.5, -5.2, 4.5, 10.4);
      // Spare tire on rear
      ctx.fillStyle = '#1f2924';
      ctx.fillRect(-13.5, -3, 2, 6);
      ctx.fillStyle = braking ? '#ff2a1f' : '#cc3b31';
      ctx.fillRect(-12.2, -5.5, 2, 2.5);
      ctx.fillRect(-12.2, 3, 2, 2.5);
    } else if (v.type === 'truck') {
      // Shadow
      ctx.beginPath();
      ctx.roundRect(-16, -6.5, 32, 15, 3);
      ctx.fill();
      // White cargo trailer box
      ctx.fillStyle = '#f4f7f2';
      ctx.beginPath();
      ctx.roundRect(-15, -7.2, 21, 14.4, 2.5);
      ctx.fill();
      ctx.strokeStyle = '#c8d1c2';
      ctx.lineWidth = 1;
      ctx.strokeRect(-14, -6.2, 19, 12.4);
      // Colored cab
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.roundRect(7, -6.5, 8.5, 13, 2.5);
      ctx.fill();
      ctx.fillStyle = '#131c18';
      ctx.fillRect(11.5, -5.2, 3, 10.4);
      ctx.fillStyle = braking ? '#ff2a1f' : '#cc3b31';
      ctx.fillRect(-15.5, -6, 2, 3);
      ctx.fillRect(-15.5, 3, 2, 3);
    } else if (v.type === 'bus') {
      ctx.beginPath();
      ctx.roundRect(-19, -6.5, 38, 15, 3.5);
      ctx.fill();
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.roundRect(-18, -7.2, 36, 14.4, 3.5);
      ctx.fill();
      // Roof AC pods
      ctx.fillStyle = '#eef1ea';
      ctx.fillRect(-10, -4, 7, 8);
      ctx.fillRect(2, -4, 7, 8);
      // Front panoramic windshield
      ctx.fillStyle = '#131c18';
      ctx.fillRect(14, -5.8, 3.2, 11.6);
      ctx.fillStyle = braking ? '#ff2a1f' : '#cc3b31';
      ctx.fillRect(-18.6, -5.8, 2.2, 3);
      ctx.fillRect(-18.6, 2.8, 2.2, 3);
    } else {
      // Detailed motorcycle with handlebars & rider
      ctx.fillStyle = '#131c18';
      ctx.fillRect(3, -4.8, 2, 9.6);
      ctx.fillStyle = v.color;
      ctx.beginPath();
      ctx.roundRect(-8, -3, 16, 6, 2.6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-1, 0, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(7.8, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();
      if (braking) {
        ctx.fillStyle = '#ff2a1f';
        ctx.fillRect(-8.6, -1.6, 2, 3.2);
      }
    }

    ctx.restore();
  }

  let lastTs = performance.now();
  let lastScrollY = window.scrollY || window.pageYOffset || 0;
  function frame(ts) {
    const dt = Math.min(40, ts - lastTs);
    lastTs = ts;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const dScrollY = scrollY - lastScrollY;
    lastScrollY = scrollY;

    ctx.clearRect(0, 0, width, height);
    const roads = getRoads(scrollY);
    const sampled = roads.map(sampleRoad);
    const textRects = getTextObstacleRects();

    // Draw each road layer together with its own vehicles so underpass cars pass UNDER the overpass!
    roads.forEach((road, idx) => {
      const state = roadStates[idx];
      const pts = sampled[idx];
      let hoveringThisRoad = false;

      const allowHoverCut =
        width > 900 && !window.matchMedia('(hover: none)').matches;
      if (allowHoverCut && pointer.active && !reducedMotion) {
        let closestDist = Infinity;
        let closestT = -1;
        for (const p of pts) {
          const d = Math.hypot(p.x - pointer.x, p.y - pointer.y);
          if (d < closestDist) {
            closestDist = d;
            closestT = p.t;
          }
        }
        if (closestDist < road.width * 0.55 + 6) {
          hoveringThisRoad = true;
          state.cutT =
            state.cutT < 0 || state.cutAmount < 0.05
              ? closestT
              : state.cutT + (closestT - state.cutT) * 0.22;
          state.cutAmount = Math.min(1, state.cutAmount + dt * 0.0055);
          state.lastCutAt = ts;
        }
      }

      if (!hoveringThisRoad && state.cutAmount > 0 && ts - state.lastCutAt > 120) {
        state.cutAmount *= Math.pow(0.9, dt / 16);
        if (state.cutAmount <= 0.008) {
          state.cutAmount = 0;
          state.cutT = -1;
        }
      }

      // 1. Separate hover-cut mask (falling abyss + terracotta barriers) from element-tunnel mask
      const hoverMask = new Uint8Array(SAMPLES + 1);
      const elMask = new Uint8Array(SAMPLES + 1);
      const cutMask = new Uint8Array(SAMPLES + 1);

      if (state.cutAmount > 0.02 && state.cutT >= 0) {
        const currentRadius = state.gapRadius * easeOutCubic(state.cutAmount);
        const l = Math.max(0, Math.floor((state.cutT - currentRadius) * SAMPLES));
        const r = Math.min(SAMPLES, Math.ceil((state.cutT + currentRadius) * SAMPLES));
        for (let i = l; i <= r; i++) {
          hoverMask[i] = 1;
          cutMask[i] = 1;
        }
      }
      const easeIn = Math.min(1, dt * 0.012);
      const easeOut = Math.pow(0.86, dt / 16);
      for (let i = 0; i <= SAMPLES; i++) {
        const p = pts[i];
        let hit = false;
        for (const rect of textRects) {
          if (p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom) {
            hit = true;
            break;
          }
        }
        state.elCut[i] = hit
          ? Math.min(1, state.elCut[i] + easeIn)
          : state.elCut[i] * easeOut;
        if (state.elCut[i] > 0.35) {
          elMask[i] = 1;
          cutMask[i] = 1;
        }
      }

      // Draw contiguous unbroken road runs and collect portal/barrier edges
      const tunnelEdges = [];
      const barrierEdges = [];
      let runStart = -1;
      for (let i = 0; i <= SAMPLES; i++) {
        if (!cutMask[i] && runStart < 0) {
          runStart = i;
        } else if ((cutMask[i] || i === SAMPLES) && runStart >= 0) {
          const runEnd = cutMask[i] ? i - 1 : i;
          drawRoadSegment(road, pts, runStart, runEnd);
          if (runStart > 0 && cutMask[runStart - 1]) {
            (hoverMask[runStart - 1] ? barrierEdges : tunnelEdges).push(pts[runStart]);
          }
          if (runEnd < SAMPLES && cutMask[runEnd + 1]) {
            (hoverMask[runEnd + 1] ? barrierEdges : tunnelEdges).push(pts[runEnd]);
          }
          runStart = -1;
        }
      }
      if (state.cutAmount > 0.02 && state.cutT >= 0) {
        drawCutEffect(road, pts, state);
      }
      for (const edge of barrierEdges) drawBarrier(road, edge);

      // 2. Draw ONLY the vehicles belonging to this road layer
      for (const v of vehicles) {
        if (v.road !== idx) continue;

        if (v.respawnDelay > 0) {
          v.respawnDelay -= dt;
          continue;
        }

        if (v.falling) {
          v.falling.vy += 0.0011 * dt;
          v.falling.y += v.falling.vy * dt - dScrollY;
          v.falling.angle += v.falling.spin * dt;
          v.falling.scale = Math.max(0.12, v.falling.scale - 0.0014 * dt);
          v.falling.alpha = Math.max(0, v.falling.alpha - 0.0018 * dt);

          drawVehicleBody(
            v,
            v.falling.x,
            v.falling.y,
            v.falling.angle,
            v.falling.scale,
            v.falling.alpha,
          );

          if (v.falling.alpha <= 0.02) {
            v.falling = null;
            v.t = v.dir === 1 ? -0.04 : 1.04;
            randomizeVehicle(v, true);
          }
          continue;
        }

        const clampedT = Math.max(0, Math.min(1, v.t));
        const pt = cubicPoint(road.p0, road.p1, road.p2, road.p3, clampedT);
        const heading = v.dir === 1 ? pt.angle : pt.angle + Math.PI;
        const nx = -Math.sin(pt.angle) * v.lane;
        const ny = Math.cos(pt.angle) * v.lane;

        if (state.cutAmount > 0.35 && state.cutT >= 0) {
          const currentRadius = state.gapRadius * easeOutCubic(state.cutAmount);
          if (Math.abs(v.t - state.cutT) < currentRadius * 0.88) {
            v.falling = {
              x: pt.x + nx,
              y: pt.y + ny,
              vy: 0.05,
              angle: heading,
              spin: (v.dir === 1 ? 1 : -1) * 0.009,
              scale: 1,
              alpha: 1,
            };
            continue;
          }
        }

        let blocked = false;
        if (state.cutAmount > 0.2 && state.cutT >= 0) {
          const currentRadius = state.gapRadius * easeOutCubic(state.cutAmount) + 0.032;
          const distAhead = (state.cutT - v.t) * v.dir;
          if (distAhead > 0 && distAhead < currentRadius) {
            blocked = true;
          }
        }

        // Strict non-overlapping bumper-to-bumper traffic queueing
        let maxAllowedT = null;
        for (const other of vehicles) {
          if (other === v || other.road !== v.road || other.dir !== v.dir || other.falling) {
            continue;
          }
          const gap = (other.t - v.t) * v.dir;
          const minGap = (v.len + other.len) * 0.46 + 0.004;
          if (gap > -0.005 && gap < minGap) {
            blocked = true;
            const clampT = other.t - v.dir * minGap;
            if (maxAllowedT === null || (v.dir === 1 ? clampT < maxAllowedT : clampT > maxAllowedT)) {
              maxAllowedT = clampT;
            }
          }
        }

        const targetSpeed = blocked ? 0 : v.speed;
        v.curSpeed += (targetSpeed - v.curSpeed) * 0.18;

        if (!reducedMotion) {
          v.t += v.curSpeed * dt * v.dir;
          if (maxAllowedT !== null) {
            if (v.dir === 1 && v.t > maxAllowedT) v.t = maxAllowedT;
            if (v.dir === -1 && v.t < maxAllowedT) v.t = maxAllowedT;
          }
          if (v.t > 1.04) {
            v.t = -0.04;
            randomizeVehicle(v, true);
          }
          if (v.t < -0.04) {
            v.t = 1.04;
            randomizeVehicle(v, true);
          }
        }

        const sampleIdx = Math.min(SAMPLES, Math.max(0, Math.round(clampedT * SAMPLES)));
        const inCut =
          cutMask[sampleIdx] ||
          cutMask[Math.max(0, sampleIdx - 1)] ||
          cutMask[Math.min(SAMPLES, sampleIdx + 1)];
        if (!inCut) {
          drawVehicleBody(v, pt.x + nx, pt.y + ny, heading, 1, 1, blocked || v.curSpeed < v.speed * 0.35);
        }
      }

      // 3. Draw orange barriers OVER the vehicles at tunnel edges so cars dive cleanly underneath!
      for (const edge of tunnelEdges) drawBarrier(road, edge);
    });

    if (!document.hidden) {
      rafId = requestAnimationFrame(frame);
    } else {
      rafId = 0;
    }
  }

  let rafId = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  });
})();
