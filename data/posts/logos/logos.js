(() => {
  function initLogos() {
  // 1. Wide & Soft trampoline animation for L U L U <-> _ . . _ . .
  // Exact lib/logo.typ proportions: dash 1.65, thick 0.40, dot 0.52, gap 0.50.
  const luluWidget = document.querySelector("[data-lulu-widget]");
  if (luluWidget) {
    const SHAPE = { dash: 1.65, thick: 0.40, dot: 0.52, gap: 0.50 };
    const FINAL_DASH_H = SHAPE.thick;
    const FINAL_DOT_R = SHAPE.dot / 2;

    const U1_1 = SHAPE.dash + SHAPE.gap + FINAL_DOT_R;
    const U1_2 = U1_1 + FINAL_DOT_R + SHAPE.gap + FINAL_DOT_R;
    const U1_C = (U1_1 + U1_2) / 2;

    const STEP = SHAPE.dash + 3 * SHAPE.gap + 2 * SHAPE.dot;
    const U2_1 = U1_1 + STEP;
    const U2_2 = U1_2 + STEP;
    const U2_C = U1_C + STEP;

    // Locked Wide & Soft proportions + tuned physics (32%, 30%, 70%, 1.4x)
    const F = { H: 1.62, w: 0.44, uExpand: 0.10 };
    const HALF_H = F.H / 2;
    const CFG = { bounce: 0.32, squash: 0.30, stagger: 0.70, speed: 1.4 };

    const q = sel => luluWidget.querySelector(sel);
    const L = [
      { g: q('[data-el="g-L1"]'), inner: q('[data-el="g-L1-inner"]'), stem: q('[data-el="L1-stem"]'), dash: q('[data-el="L1-dash"]'), x0: 0, cx: SHAPE.dash / 2 },
      { g: q('[data-el="g-L2"]'), inner: q('[data-el="g-L2-inner"]'), stem: q('[data-el="L2-stem"]'), dash: q('[data-el="L2-dash"]'), x0: STEP, cx: STEP + SHAPE.dash / 2 },
    ];
    const U = [
      { g: q('[data-el="g-U1"]'), h1: q('[data-el="g-U1-h1"]'), h2: q('[data-el="g-U1-h2"]'), left: q('[data-el="U1-left"]'), right: q('[data-el="U1-right"]'), d1: q('[data-el="U1-dot1"]'), d2: q('[data-el="U1-dot2"]'), x1Final: U1_1, x2Final: U1_2, cx: U1_C },
      { g: q('[data-el="g-U2"]'), h1: q('[data-el="g-U2-h1"]'), h2: q('[data-el="g-U2-h2"]'), left: q('[data-el="U2-left"]'), right: q('[data-el="U2-right"]'), d1: q('[data-el="U2-dot1"]'), d2: q('[data-el="U2-dot2"]'), x1Final: U2_1, x2Final: U2_2, cx: U2_C },
    ];

    L.forEach(item => {
      const sx = item.x0 + F.w / 2;
      item.stem.setAttribute("d", `M ${sx} 0 L ${sx} ${-F.H}`);
      item.stem.setAttribute("stroke-width", F.w);
      item.dash.setAttribute("x", item.x0);
      item.dash.setAttribute("width", SHAPE.dash);
    });
    U.forEach(item => {
      item.left.setAttribute("stroke-width", F.w);
      item.right.setAttribute("stroke-width", F.w);
      item.d1.setAttribute("cy", 0);
      item.d2.setAttribute("cy", 0);
    });

    const scrubber = q('[data-el="scrubber"]');
    const btnPlay = q('[data-el="btn-play"]');
    const iconPause = q('[data-el="icon-pause"]');
    const iconPlay = q('[data-el="icon-play"]');
    const playLabel = q('[data-el="play-label"]');
    const lblStart = q('[data-el="lbl-start"]');
    const lblEnd = q('[data-el="lbl-end"]');
    const stageHit = q('[data-el="stage-hit"]');

    const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
    const seg = (t, a, b) => clamp((t - a) / (b - a));
    const lerp = (a, b, t) => a + (b - a) * t;
    const easeOutCubic = x => 1 - Math.pow(1 - x, 3);
    const easeInOutCubic = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const singleBell = p => (p <= 0 || p >= 1) ? 0 : Math.sin(p * Math.PI);
    const springPulse = (p, freq = 1.8, decay = 4.2) =>
      (p <= 0 || p >= 1) ? 0 : Math.sin(p * Math.PI * 2 * freq) * Math.exp(-p * decay) * (1 - p);

    function applyDash(el, fullLen, retract) {
      const vis = Math.max(0, fullLen * (1 - retract));
      el.setAttribute("stroke-dasharray", `${vis.toFixed(4)} ${(fullLen + 2).toFixed(4)}`);
    }

    function parabolicDrop(u, bounciness) {
      if (u <= 0) return { h: 1, impact: 0 };
      if (u >= 1) return { h: 0, impact: 0 };
      const e = bounciness * 0.70;
      const durs = [1], peaks = [1];
      let total = 1;
      for (let k = 1; k <= 4; k++) {
        const ek = Math.pow(e, k);
        durs.push(2 * ek);
        peaks.push(ek * ek);
        total += 2 * ek;
      }
      const tSim = u * total;
      let acc = 0, h = 0;
      for (let k = 0; k < durs.length; k++) {
        const dk = durs[k];
        if (tSim <= acc + dk || k === durs.length - 1) {
          const local = clamp((tSim - acc) / dk);
          h = k === 0 ? 1 - local * local : peaks[k] * 4 * local * (1 - local);
          break;
        }
        acc += dk;
      }
      let impact = 0, landT = 0;
      for (let k = 0; k < 4; k++) {
        landT += durs[k];
        const strength = Math.pow(e, k);
        const win = Math.max(0.14, 0.24 * Math.pow(e, k * 0.6));
        impact += strength * singleBell(seg(tSim, landT - win * 0.25, landT + win * 0.75));
      }
      return { h, impact };
    }

    function evalLVault(p) {
      if (p <= 0) return { dy: HALF_H, sx: 1, sy: 1, rot: 0, retract: 0, morph: 0 };
      if (p >= 1) return { dy: 0, sx: 1, sy: 1, rot: 0, retract: 1, morph: 1 };
      const b = CFG.bounce, sqAmt = CFG.squash;
      const crouchEnd = lerp(0.0, 0.14, Math.min(1, b * 1.4));
      const retract = easeInOutCubic(seg(p, crouchEnd, crouchEnd + 0.42));
      const morph = easeOutCubic(seg(p, crouchEnd + 0.08, crouchEnd + 0.46));
      if (p < crouchEnd) {
        const bell = singleBell(p / crouchEnd);
        return { dy: HALF_H + 0.18 * b * bell, sx: 1 + 0.18 * sqAmt * bell, sy: 1 - 0.26 * sqAmt * bell, rot: 0, retract: 0, morph: 0 };
      }
      const v = (p - crouchEnd) / (1 - crouchEnd);
      const e = b * 0.68;
      const peak = lerp(0.05, 0.56, b);
      const tUp = Math.sqrt(HALF_H + peak);
      const tDn = Math.sqrt(peak);
      const d0 = tUp + tDn;
      const vRebound = Math.sqrt(Math.max(peak, 0.20 * b));
      const durs = [d0], peaks = [peak];
      let total = d0;
      for (let k = 1; k <= 4; k++) {
        const ek = Math.pow(e, k);
        durs.push(2 * vRebound * ek);
        peaks.push(vRebound * vRebound * ek * ek);
        total += 2 * vRebound * ek;
      }
      const tSim = v * total;
      let acc = 0, dy = 0, rot = 0, airStretch = 0;
      for (let k = 0; k < durs.length; k++) {
        const dk = durs[k];
        if (tSim <= acc + dk || k === durs.length - 1) {
          const tau = tSim - acc;
          const local = clamp(tau / dk);
          if (k === 0) {
            dy = (tau - tUp) * (tau - tUp) - peak;
            airStretch = singleBell(local);
            rot = -7.0 * b * Math.sin(local * Math.PI);
          } else {
            dy = -peaks[k] * 4 * local * (1 - local);
            if (k === 1) rot = 3.2 * b * Math.sin(local * Math.PI);
          }
          break;
        }
        acc += dk;
      }
      let impact = 0, landT = 0;
      for (let k = 0; k < 4; k++) {
        landT += durs[k];
        const strength = Math.pow(e, k);
        const win = Math.max(0.16, 0.28 * Math.pow(e, k * 0.5));
        impact += strength * singleBell(seg(tSim, landT - win * 0.25, landT + win * 0.75));
      }
      const sq = 0.24 * sqAmt * impact;
      return { dy, sx: 1 - 0.08 * sqAmt * airStretch + sq, sy: 1 + 0.12 * sqAmt * airStretch - sq * 1.4, rot, retract, morph };
    }

    function evalUMarble(p, isSecond) {
      if (p <= 0) return { dy: -HALF_H, sx: 1, sy: 1, retract: 0, morph: 0 };
      if (p >= 1) return { dy: 0, sx: 1, sy: 1, retract: 1, morph: 1 };
      const b = CFG.bounce, sqAmt = CFG.squash;
      const hopEnd = lerp(0.0, 0.12, Math.min(1, b * 1.4));
      const unzipStart = hopEnd * 0.65;
      const retract = easeInOutCubic(seg(p, unzipStart, unzipStart + 0.34));
      const morph = easeOutCubic(seg(p, unzipStart + 0.14, unzipStart + 0.44));
      if (p < hopEnd) {
        const bell = singleBell(p / hopEnd);
        return { dy: -HALF_H - 0.18 * b * bell, sx: 1 - 0.08 * sqAmt * bell, sy: 1 + 0.12 * sqAmt * bell, retract, morph };
      }
      const dotDelay = 0.045 * CFG.stagger;
      const u = isSecond ? seg(p, hopEnd + dotDelay, 1.0) : seg(p, hopEnd, 1.0 - dotDelay);
      const drop = parabolicDrop(u, b);
      const sq = 0.26 * sqAmt * drop.impact;
      return { dy: -HALF_H * drop.h, sx: 1 + sq, sy: 1 - sq * 0.85, retract, morph };
    }

    const pokes = [{ amp: 0, t: 0 }, { amp: 0, t: 0 }, { amp: 0, t: 0 }, { amp: 0, t: 0 }];
    const poke = (idx, strength = 1) => { pokes[idx].amp = strength; pokes[idx].t = 0.001; };
    [L[0].g, U[0].g, L[1].g, U[1].g].forEach((g, idx) => {
      g.style.cursor = "pointer";
      g.style.pointerEvents = "bounding-box";
      g.addEventListener("mouseenter", () => poke(idx, 0.85));
      g.addEventListener("click", e => { e.stopPropagation(); poke(idx, 1.35); });
    });

    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = 0, playing = !reducedMotion, dir = 1, holdTimer = 500, lastTs = null;
    const DURATION_MS = 2500 / CFG.speed;
    const HOLD_START_MS = 850, HOLD_END_MS = 1250;

    function setPlaying(val) {
      playing = val;
      iconPause.style.display = playing ? "" : "none";
      iconPlay.style.display = playing ? "none" : "";
      playLabel.textContent = playing ? "Pause" : "Play";
      btnPlay.setAttribute("aria-label", playing ? "Pause" : "Play");
      if (playing) lastTs = performance.now();
    }

    function renderFrame() {
      const totalStagger = 0.38 * CFG.stagger;
      const stepDelay = totalStagger / 3;
      const span = 0.92 - totalStagger;

      L.forEach((item, i) => {
        const idx = i * 2;
        const st = 0.04 + idx * stepDelay;
        const v = evalLVault(seg(t, st, st + span));
        const pk = pokes[idx];
        const pokeScale = 0.5 + 0.8 * CFG.bounce;
        const pkJump = pk.t > 0 ? -0.32 * pokeScale * springPulse(pk.t, 1.5, 4.0) * pk.amp : 0;
        const pkRot = pk.t > 0 ? -8 * pokeScale * springPulse(pk.t, 1.6, 3.8) * pk.amp : 0;
        const pkSq = pk.t > 0 ? 0.14 * CFG.squash * springPulse(pk.t, 1.8, 4.2) * pk.amp : 0;
        const dashH = lerp(F.w, FINAL_DASH_H, v.morph);

        item.g.setAttribute("transform", `translate(0, ${(v.dy + pkJump).toFixed(4)})`);
        item.inner.setAttribute(
          "transform",
          `translate(${item.cx.toFixed(4)}, 0) rotate(${(v.rot + pkRot).toFixed(3)}) scale(${(v.sx + pkSq).toFixed(4)}, ${(v.sy - pkSq).toFixed(4)}) translate(${(-item.cx).toFixed(4)}, 0)`
        );
        item.dash.setAttribute("y", (-dashH / 2).toFixed(4));
        item.dash.setAttribute("height", dashH.toFixed(4));
        item.dash.setAttribute("rx", (dashH / 2).toFixed(4));
        applyDash(item.stem, F.H, v.retract);
        item.stem.setAttribute("opacity", (1 - seg(v.retract, 0.88, 1.0)).toFixed(4));
      });

      U.forEach((item, i) => {
        const idx = i * 2 + 1;
        const st = 0.04 + idx * stepDelay;
        const p = seg(t, st, st + span);
        const m1 = evalUMarble(p, false);
        const m2 = evalUMarble(p, true);
        const pk = pokes[idx];
        const pokeScale = 0.5 + 0.8 * CFG.bounce;
        const pkJump = pk.t > 0 ? -0.32 * pokeScale * Math.abs(springPulse(pk.t, 1.5, 3.8)) * pk.amp : 0;
        const pkSq = pk.t > 0 ? 0.14 * CFG.squash * springPulse(pk.t, 1.8, 4.2) * pk.amp : 0;
        const pkY = lerp(HALF_H, 0, easeOutCubic(p));

        const x1 = lerp(item.x1Final - F.uExpand, item.x1Final, m1.morph);
        const x2 = lerp(item.x2Final + F.uExpand, item.x2Final, m2.morph);
        const R1 = item.cx - x1, R2 = x2 - item.cx;
        const straight1 = Math.max(0.05, F.H - R1);
        const straight2 = Math.max(0.05, F.H - R2);

        item.g.setAttribute(
          "transform",
          `translate(${item.cx.toFixed(4)}, ${(pkY + pkJump).toFixed(4)}) scale(${(1 + pkSq).toFixed(4)}, ${(1 - pkSq).toFixed(4)}) translate(${(-item.cx).toFixed(4)}, ${(-pkY).toFixed(4)})`
        );

        item.h1.setAttribute("transform", `translate(${x1.toFixed(4)}, ${m1.dy.toFixed(4)}) scale(${m1.sx.toFixed(4)}, ${m1.sy.toFixed(4)}) translate(${(-x1).toFixed(4)}, 0)`);
        item.left.setAttribute("d", `M ${x1.toFixed(4)} 0 L ${x1.toFixed(4)} ${straight1.toFixed(4)} A ${R1.toFixed(4)} ${R1.toFixed(4)} 0 0 0 ${item.cx.toFixed(4)} ${F.H.toFixed(4)}`);
        applyDash(item.left, straight1 + (Math.PI / 2) * R1, m1.retract);
        item.left.setAttribute("opacity", (1 - seg(m1.retract, 0.88, 1.0)).toFixed(4));
        item.d1.setAttribute("cx", x1.toFixed(4));
        item.d1.setAttribute("r", lerp(F.w / 2, FINAL_DOT_R, m1.morph).toFixed(4));

        item.h2.setAttribute("transform", `translate(${x2.toFixed(4)}, ${m2.dy.toFixed(4)}) scale(${m2.sx.toFixed(4)}, ${m2.sy.toFixed(4)}) translate(${(-x2).toFixed(4)}, 0)`);
        item.right.setAttribute("d", `M ${x2.toFixed(4)} 0 L ${x2.toFixed(4)} ${straight2.toFixed(4)} A ${R2.toFixed(4)} ${R2.toFixed(4)} 0 0 1 ${item.cx.toFixed(4)} ${F.H.toFixed(4)}`);
        applyDash(item.right, straight2 + (Math.PI / 2) * R2, m2.retract);
        item.right.setAttribute("opacity", (1 - seg(m2.retract, 0.88, 1.0)).toFixed(4));
        item.d2.setAttribute("cx", x2.toFixed(4));
        item.d2.setAttribute("r", lerp(F.w / 2, FINAL_DOT_R, m2.morph).toFixed(4));
      });

      scrubber.value = Math.round(t * 1000);
      lblStart.classList.toggle("active", t < 0.5);
      lblEnd.classList.toggle("active", t >= 0.5);
    }

    function tick(ts) {
      if (lastTs == null) lastTs = ts;
      const dt = Math.min(80, ts - lastTs);
      lastTs = ts;
      let dirty = false;
      for (let i = 0; i < pokes.length; i++) {
        if (pokes[i].t > 0) {
          pokes[i].t += dt / 680;
          if (pokes[i].t >= 1) pokes[i].t = 0;
          dirty = true;
        }
      }
      if (playing) {
        if (holdTimer > 0) holdTimer -= dt;
        else {
          t += dir * (dt / DURATION_MS);
          dirty = true;
          if (t >= 1) { t = 1; dir = -1; holdTimer = HOLD_END_MS; }
          else if (t <= 0) { t = 0; dir = 1; holdTimer = HOLD_START_MS; }
        }
      }
      if (dirty) renderFrame();
      requestAnimationFrame(tick);
    }

    stageHit.addEventListener("click", () => { dir = t < 0.5 ? 1 : -1; holdTimer = 0; setPlaying(true); });
    btnPlay.addEventListener("click", () => { if (!playing) holdTimer = 0; setPlaying(!playing); });
    scrubber.addEventListener("input", () => { setPlaying(false); t = parseInt(scrubber.value, 10) / 1000; renderFrame(); });
    lblStart.addEventListener("click", () => { setPlaying(false); t = 0; renderFrame(); });
    lblEnd.addEventListener("click", () => { setPlaying(false); t = 1; renderFrame(); });

    setPlaying(playing);
    renderFrame();
    requestAnimationFrame(tick);
  }

  // 2. Interactive toggles for tiling highlights, level-wave rotation, and construction view
  document.addEventListener("click", e => {
    const btn = e.target.closest("[data-set-hi], [data-toggle-level], [data-set-view]");
    if (!btn) return;
    const widget = btn.closest(".logo-widget");
    if (!widget) return;

    if (btn.hasAttribute("data-set-hi")) {
      const next = btn.getAttribute("data-set-hi");
      const current = widget.getAttribute("data-hi") || "none";
      const val = (current === next && next !== "none") ? "none" : next;
      widget.setAttribute("data-hi", val);
      widget.querySelectorAll("[data-set-hi]").forEach(b => {
        b.setAttribute("aria-pressed", b.getAttribute("data-set-hi") === val ? "true" : "false");
      });
    } else if (btn.hasAttribute("data-toggle-level")) {
      const next = widget.getAttribute("data-level") !== "true";
      widget.setAttribute("data-level", String(next));
      btn.setAttribute("aria-pressed", String(next));
    } else if (btn.hasAttribute("data-set-view")) {
      const val = btn.getAttribute("data-set-view");
      widget.setAttribute("data-view", val);
      widget.querySelectorAll("[data-set-view]").forEach(b => {
        b.setAttribute("aria-pressed", b.getAttribute("data-set-view") === val ? "true" : "false");
      });
    }
  });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLogos, { once: true });
  } else {
    initLogos();
  }
})();
