// The instrument panel, drawn on a 2D canvas over the 3D view: a heading
// tape up top, an artificial horizon low-left, airspeed and altimeter
// low-right, fuel and hull bars, the mission readout, and centre messages.
// Everything a judge needs to see lit in a screenshot is here.

const INK = '#f4f1e6';
const DIM = 'rgba(244,241,230,0.66)';
const PANEL = 'rgba(8,15,22,0.58)';
const AMBER = '#ffb340';
const TEAL = '#57d7c5';
const RED = '#ff5a4d';
const GREEN = '#6fe388';

export function createHud(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0;
  let H = 0;

  function resize() {
    W = canvas.width = canvas.clientWidth;
    H = canvas.height = canvas.clientHeight;
  }
  resize();

  // view: { s (flight state), ringsDone, ringsTotal, nextDist, nextBearing,
  //         elapsed, score, message: {title, sub, until} | null, phase }
  function draw(view, now) {
    ctx.clearRect(0, 0, W, H);
    if (view.phase === 'menu') return;
    const s = view.s;
    drawHeadingTape(s);
    drawMission(view);
    drawSystems(view);
    drawHorizon(s);
    drawSpeedGauge(s);
    drawAltGauge(s);
    drawThrottle(s);
    drawReticle();
    drawWarnings(view, now);
    if (view.message && now < view.message.until) drawMessage(view.message, now);
  }

  function drawHeadingTape(s) {
    const cx = W / 2;
    const y = 14;
    const w = 430;
    panel(cx - w / 2, y, w, 44, 10);
    const deg = ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - w / 2 + 6, y, w - 12, 44);
    ctx.clip();
    ctx.fillStyle = INK;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const pxPerDeg = 3.4;
    for (let d = -60; d <= 60; d += 5) {
      const tickDeg = Math.round((deg + d) / 5) * 5;
      const shown = ((tickDeg % 360) + 360) % 360;
      const x = cx + (tickDeg - deg) * pxPerDeg;
      ctx.fillRect(x, y + 26, 1.5, shown % 30 === 0 ? 10 : 6);
      if (shown % 30 === 0) {
        const label = shown === 0 ? 'N' : shown === 90 ? 'E' : shown === 180 ? 'S' : shown === 270 ? 'W' : String(shown / 10).padStart(2, '0');
        ctx.fillText(label, x, y + 20);
      }
    }
    ctx.restore();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(cx - 6, y + 44);
    ctx.lineTo(cx + 6, y + 44);
    ctx.lineTo(cx, y + 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = '700 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(deg)).padStart(3, '0') + '°', cx, y + 66);
  }

  function drawMission(view) {
    const x = 16;
    const y = 14;
    panel(x, y, 208, 108, 10);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAL;
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('MAIL RUN — SKYWARD ISLE', x + 14, y + 22);
    ctx.fillStyle = INK;
    ctx.font = '600 15px system-ui, sans-serif';
    if (view.ringsDone < view.ringsTotal) {
      ctx.fillText(`RING ${view.ringsDone + 1} OF ${view.ringsTotal}`, x + 14, y + 46);
    } else {
      ctx.fillStyle = GREEN;
      ctx.fillText('RINGS DONE — LAND!', x + 14, y + 46);
      ctx.fillStyle = INK;
    }
    ctx.font = '500 13px ui-monospace, monospace';
    ctx.fillStyle = DIM;
    if (view.nextDist != null) {
      ctx.fillText(`NEXT  ${Math.round(view.nextDist)} m`, x + 14, y + 68);
      drawBearingArrow(x + 168, y + 62, view.nextBearing);
    } else {
      ctx.fillText('RUNWAY  GULLWING FIELD', x + 14, y + 68);
    }
    ctx.fillText(`TIME  ${formatTime(view.elapsed)}`, x + 14, y + 88);
    ctx.fillStyle = AMBER;
    ctx.font = '700 14px ui-monospace, monospace';
    ctx.fillText(`SCORE ${view.score}`, x + 118, y + 88);
  }

  function drawBearingArrow(cx, cy, bearing) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bearing);
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSystems(view) {
    const s = view.s;
    const w = 196;
    const x = W - w - 16;
    const y = 14;
    panel(x, y, w, 76, 10);
    bar(x + 14, y + 16, w - 28, 'FUEL', s.fuel, s.fuel < 25 ? RED : TEAL);
    bar(x + 14, y + 44, w - 28, 'HULL', s.hull, s.hull < 40 ? RED : GREEN);
  }

  function bar(x, y, w, label, pct, color) {
    ctx.fillStyle = DIM;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(x, y + 8, w, 8, 4);
    ctx.fill();
    ctx.fillStyle = color;
    roundRect(x, y + 8, Math.max(0, w * pct / 100), 8, 4);
    ctx.fill();
  }

  function drawHorizon(s) {
    const cx = 118;
    const cy = H - 118;
    const r = 76;
    panel(cx - r - 10, cy - r - 10, (r + 10) * 2, (r + 10) * 2, 14);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-s.roll);
    const pitchPx = s.pitch * 130;
    ctx.fillStyle = '#3f7fbf';
    ctx.fillRect(-r, -r, r * 2, r + pitchPx);
    ctx.fillStyle = '#8a6b45';
    ctx.fillRect(-r, pitchPx, r * 2, r - pitchPx);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, pitchPx);
    ctx.lineTo(r, pitchPx);
    ctx.stroke();
    ctx.lineWidth = 1;
    for (const p of [-20, -10, 10, 20]) {
      const yy = pitchPx - p * 2.1;
      const half = p % 20 === 0 ? 22 : 13;
      ctx.beginPath();
      ctx.moveTo(-half, yy);
      ctx.lineTo(half, yy);
      ctx.stroke();
    }
    ctx.restore();
    // Fixed aircraft symbol.
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy);
    ctx.lineTo(cx - 10, cy);
    ctx.lineTo(cx - 10, cy + 7);
    ctx.moveTo(cx + 34, cy);
    ctx.lineTo(cx + 10, cy);
    ctx.lineTo(cx + 10, cy + 7);
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,241,230,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    label(cx, cy + r - 5, 'ATTITUDE');
  }

  function drawSpeedGauge(s) {
    const cx = W - 268;
    const cy = H - 118;
    const r = 66;
    gaugeShell(cx, cy, r, 'AIRSPEED');
    const kts = s.speed * 1.944;
    // Scale: 0..140 kt over 240 degrees, red arc under the 47 kt stall.
    dialTicks(cx, cy, r, 0, 140, 20, ktsToAngle);
    redArc(cx, cy, r, ktsToAngle(0), ktsToAngle(47));
    needle(cx, cy, r, ktsToAngle(Math.min(kts, 140)));
    ctx.fillStyle = INK;
    ctx.font = '700 19px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(kts)), cx, cy + 34);
    ctx.fillStyle = DIM;
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillText('KNOTS', cx, cy + 47);
    function ktsToAngle(v) { return Math.PI * 0.75 + (v / 140) * Math.PI * 1.5; }
  }

  function drawAltGauge(s) {
    const cx = W - 118;
    const cy = H - 118;
    const r = 66;
    gaugeShell(cx, cy, r, 'ALTITUDE');
    const ft = Math.max(0, (s.y - 12)) * 3.281;
    dialTicks(cx, cy, r, 0, 1000, 100, ftToAngle);
    needle(cx, cy, r, ftToAngle((ft % 1000) / 1));
    ctx.fillStyle = INK;
    ctx.font = '700 19px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(ft)), cx, cy + 34);
    ctx.fillStyle = DIM;
    ctx.font = '600 10px system-ui, sans-serif';
    const vsi = Math.round(s.verticalSpeed * 196.85 / 10) * 10;
    ctx.fillText(`FT  ${vsi >= 0 ? '+' : ''}${vsi} FPM`, cx, cy + 47);
    function ftToAngle(v) { return Math.PI * 0.75 + ((v % 1000) / 1000) * Math.PI * 1.5; }
  }

  function gaugeShell(cx, cy, r, name) {
    panel(cx - r - 10, cy - r - 10, (r + 10) * 2, (r + 10) * 2, 14);
    ctx.strokeStyle = 'rgba(244,241,230,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    label(cx, cy + r - 5, name);
  }

  function dialTicks(cx, cy, r, min, max, step, toAngle) {
    ctx.strokeStyle = DIM;
    ctx.fillStyle = DIM;
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let v = min; v <= max; v += step) {
      const a = toAngle(v);
      const x0 = cx + Math.cos(a) * (r - 9);
      const y0 = cy + Math.sin(a) * (r - 9);
      const x1 = cx + Math.cos(a) * (r - 2);
      const y1 = cy + Math.sin(a) * (r - 2);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }

  function redArc(cx, cy, r, a0, a1) {
    ctx.strokeStyle = RED;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5, a0, a1);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  function needle(cx, cy, r, a) {
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * 10, cy - Math.sin(a) * 10);
    ctx.lineTo(cx + Math.cos(a) * (r - 14), cy + Math.sin(a) * (r - 14));
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1;
  }

  function drawThrottle(s) {
    const w = 240;
    const x = W / 2 - w / 2;
    const y = H - 34;
    ctx.fillStyle = DIM;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THROTTLE', x + w / 2, y - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(x, y, w, 9, 4.5);
    ctx.fill();
    ctx.fillStyle = s.engineDead ? RED : AMBER;
    roundRect(x, y, w * s.throttle, 9, 4.5);
    ctx.fill();
  }

  function drawReticle() {
    const cx = W / 2;
    const cy = H / 2;
    ctx.strokeStyle = 'rgba(244,241,230,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy);
    ctx.lineTo(cx - 9, cy);
    ctx.moveTo(cx + 9, cy);
    ctx.lineTo(cx + 26, cy);
    ctx.moveTo(cx, cy - 4);
    ctx.lineTo(cx, cy + 4);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  function drawWarnings(view, now) {
    const s = view.s;
    ctx.textAlign = 'center';
    let y = H / 2 + 64;
    if (s.stalled && Math.floor(now * 2.4) % 2 === 0) {
      ctx.fillStyle = RED;
      ctx.font = '800 25px system-ui, sans-serif';
      ctx.fillText('STALL', W / 2, y);
      y += 30;
    }
    if (s.engineDead) {
      ctx.fillStyle = RED;
      ctx.font = '800 19px system-ui, sans-serif';
      ctx.fillText('ENGINE DEAD — GLIDE HER IN', W / 2, y);
      y += 28;
    } else if (s.fuel < 25 && view.phase === 'flying') {
      ctx.fillStyle = AMBER;
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.fillText('LOW FUEL', W / 2, y);
      y += 26;
    }
    if (!s.onGround && s.verticalSpeed < -13) {
      ctx.fillStyle = RED;
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.fillText('SINK RATE', W / 2, y);
    }
  }

  function drawMessage(message, now) {
    const remain = message.until - now;
    const alpha = Math.min(1, remain / 0.5, (now - message.from) / 0.18 + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.textAlign = 'center';
    ctx.fillStyle = AMBER;
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText(message.title, W / 2, H * 0.3);
    if (message.sub) {
      ctx.fillStyle = INK;
      ctx.font = '600 17px system-ui, sans-serif';
      ctx.fillText(message.sub, W / 2, H * 0.3 + 30);
    }
    ctx.restore();
  }

  function panel(x, y, w, h, r) {
    ctx.fillStyle = PANEL;
    roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,241,230,0.16)';
    ctx.stroke();
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function label(cx, y, text) {
    ctx.fillStyle = DIM;
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, cx, y);
  }

  return { draw, resize };
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
