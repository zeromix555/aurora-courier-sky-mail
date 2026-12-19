// Rendering: dawn sky with aurora ribbons, projected island terrain, the
// harbour town, glowing mail rings, the runway, the mail plane in chase
// view, a lit instrument cockpit, and the full flight HUD.

import { heightAt, terrainColour, RUNWAY } from './world.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = innerWidth; this.H = innerHeight;
    this.cv.width = this.W * dpr; this.cv.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Project a world point into screen space for the current camera.
  project(x, y, z) {
    const dx = x - this.camX, dz = z - this.camZ;
    const f = dx * this.fx + dz * this.fz;
    const r = dx * this.rx + dz * this.rz;
    if (f < 8) return null;
    return {
      x: this.W / 2 + (r / f) * this.focal,
      y: this.horizon - ((y - this.camAlt) / f) * this.focal,
      f, scale: this.focal / f,
    };
  }

  draw(s) {
    const { ctx, W, H } = this;
    const p = s.plane;
    this.fx = Math.sin(p.heading); this.fz = Math.cos(p.heading);
    this.rx = Math.cos(p.heading); this.rz = -Math.sin(p.heading);
    const chase = s.view === 'chase';
    const back = chase ? 58 : 0;
    this.camX = p.x - this.fx * back;
    this.camZ = p.z - this.fz * back;
    this.camAlt = p.alt + (chase ? 17 : 3);
    this.focal = H * 1.12;
    this.horizon = H * (chase ? 0.46 : 0.42) - p.pitch * H * 0.55 + (chase ? p.bank * 6 : 0);

    this.drawSky(s);
    this.drawClouds(s);
    this.drawTerrain(s);
    this.drawRunway(s);
    this.drawTown(s);
    this.drawTrees(s);
    this.drawRings(s);
    this.drawBirds(s);
    if (chase) this.drawPlaneChase(s); else this.drawCockpit(s);
    this.drawHud(s);
    if (s.mode === 'title') this.drawTitle(s);
    if (s.mode === 'landed' || s.mode === 'crashed') this.drawEndScreen(s);
    if (s.mode === 'paused') this.drawPaused(s);
    if (s.showHelp && s.mode === 'flying') this.drawHelp(s);
    void ctx; void W;
  }

  drawSky(s) {
    const { ctx, W, H } = this;
    const g = ctx.createLinearGradient(0, 0, 0, this.horizon + H * 0.12);
    g.addColorStop(0, '#0b1e3f'); g.addColorStop(0.45, '#1d4e6e');
    g.addColorStop(0.78, '#e8906a'); g.addColorStop(1, '#ffd9a0');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Stars fading toward the horizon.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 90; i++) {
      const x = ((i * 173.3) % W), y = ((i * 97.7) % (H * 0.34));
      ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 16;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    // Aurora ribbons — the courier flies under them at dawn.
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = -40; x <= W + 40; x += 24) {
        const y = H * (0.05 + band * 0.045)
          + Math.sin(x * 0.004 + s.t * 0.35 + band * 1.7) * H * 0.035
          + Math.sin(x * 0.011 - s.t * 0.2) * H * 0.012;
        x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = ['rgba(64,255,190,0.30)', 'rgba(90,220,255,0.22)', 'rgba(190,120,255,0.16)'][band];
      ctx.lineWidth = H * (0.035 - band * 0.007);
      ctx.lineCap = 'round'; ctx.stroke();
    }
    // Rising sun, fixed in the east: it swings across as you turn.
    const sunBearing = Math.PI / 2; // east
    let rel = sunBearing - s.plane.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    if (Math.abs(rel) < 1.25) {
      const sx = W / 2 + Math.tan(rel) * this.focal;
      const sy = this.horizon - H * 0.055;
      const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.34);
      glow.addColorStop(0, 'rgba(255,236,190,0.95)');
      glow.addColorStop(0.18, 'rgba(255,190,110,0.55)');
      glow.addColorStop(1, 'rgba(255,160,90,0)');
      ctx.fillStyle = glow; ctx.fillRect(sx - H * 0.34, sy - H * 0.34, H * 0.68, H * 0.68);
      ctx.beginPath(); ctx.arc(sx, sy, H * 0.032, 0, TAU);
      ctx.fillStyle = '#fff3d0'; ctx.fill();
    }
  }

  drawClouds(s) {
    const { ctx } = this;
    const sorted = s.clouds
      .map((c) => ({ c, p: this.project(c.x, c.alt, c.z) }))
      .filter((o) => o.p && o.p.f < 4200)
      .sort((a, b) => b.p.f - a.p.f);
    for (const { c, p } of sorted) {
      const w = c.s * p.scale * 1.15, h = w * 0.2;
      if (w < 6) continue;
      ctx.fillStyle = 'rgba(255,214,196,0.34)';
      for (const [ox, oy, r] of [[-0.32, 0.08, 0.34], [0, -0.1, 0.46], [0.34, 0.06, 0.36], [0.1, 0.14, 0.4]]) {
        ctx.beginPath();
        ctx.ellipse(p.x + ox * w, p.y + oy * h, r * w, r * h * 1.5, 0, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,244,230,0.4)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y - h * 0.16, w * 0.4, h * 0.42, 0, 0, TAU); ctx.fill();
    }
  }

  drawTerrain(s) {
    const { ctx } = this;
    const rows = [];
    for (let f = 34; f < 3100; f *= 1.125) rows.push(f);
    const cols = 41;
    const nodes = rows.map((f) => {
      const row = [];
      for (let i = 0; i < cols; i++) {
        const r = (i / (cols - 1) - 0.5) * 3.0 * f;
        const x = this.camX + this.fx * f + this.rx * r;
        const z = this.camZ + this.fz * f + this.rz * r;
        const h = heightAt(x, z);
        row.push({ x, z, h, p: this.project(x, Math.max(h, 0), z) });
      }
      return row;
    });
    // Far to near so nearer ridges paint over farther ones.
    for (let j = rows.length - 2; j >= 0; j--) {
      for (let i = 0; i < cols - 1; i++) {
        const a = nodes[j][i], b = nodes[j][i + 1], c = nodes[j + 1][i + 1], d = nodes[j + 1][i];
        if (!a.p || !b.p || !c.p || !d.p) continue;
        const h = (a.h + b.h + c.h + d.h) / 4;
        const slope = Math.abs(c.h - a.h) / Math.max(30, rows[j + 1] - rows[j]);
        const fog = clamp((rows[j] - 900) / 2200, 0, 0.72);
        ctx.beginPath();
        ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
        ctx.lineTo(c.p.x, c.p.y); ctx.lineTo(d.p.x, d.p.y);
        ctx.closePath();
        ctx.fillStyle = terrainColour(h, slope, a.x, a.z, s.t);
        ctx.fill();
        if (fog > 0.02) {
          ctx.fillStyle = `rgba(247,196,150,${fog})`;
          ctx.fill();
        }
      }
    }
  }

  drawRunway(s) {
    const { ctx } = this;
    const hw = RUNWAY.width / 2;
    const corners = [
      [-hw, RUNWAY.z0], [hw, RUNWAY.z0], [hw, RUNWAY.z1], [-hw, RUNWAY.z1],
    ].map(([x, z]) => this.project(x, RUNWAY.alt + 0.4, z));
    if (corners.some((p) => !p)) return;
    ctx.beginPath();
    corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.fillStyle = '#33383f'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
    // Threshold piano keys + centreline dashes.
    ctx.fillStyle = '#f4f6f8';
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const a = this.project(i * 8, RUNWAY.alt + 0.6, RUNWAY.z0 + 14);
      const b = this.project(i * 8, RUNWAY.alt + 0.6, RUNWAY.z0 + 66);
      if (a && b) {
        ctx.lineWidth = Math.max(1, 3.4 * a.scale);
        ctx.strokeStyle = '#f4f6f8';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    for (let z = RUNWAY.z0 + 110; z < RUNWAY.z1 - 40; z += 90) {
      const a = this.project(0, RUNWAY.alt + 0.6, z);
      const b = this.project(0, RUNWAY.alt + 0.6, z + 44);
      if (a && b) {
        ctx.lineWidth = Math.max(1, 2.6 * a.scale);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    // Edge lights, lit amber at dawn.
    for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 80) {
      for (const x of [-hw - 5, hw + 5]) {
        const p = this.project(x, RUNWAY.alt + 1.2, z);
        if (!p) continue;
        const r = clamp(2.2 * p.scale, 1, 5);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.fillStyle = '#ffca6a'; ctx.fill();
      }
    }
    // Approach light gantry leading to the threshold.
    for (let i = 1; i <= 5; i++) {
      const p = this.project(0, RUNWAY.alt + 2, RUNWAY.z0 - i * 55);
      if (!p) continue;
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(3 * p.scale, 1, 6), 0, TAU);
      ctx.fillStyle = (Math.floor(s.t * 2) % 5 === 5 - i) ? '#ffffff' : '#ffd98a';
      ctx.fill();
    }
  }

  drawTown(s) {
    const { ctx } = this;
    const sorted = s.houses
      .map((h) => ({ h, p: this.project(h.x, heightAt(h.x, h.z), h.z) }))
      .filter((o) => o.p && o.p.f < 3000)
      .sort((a, b) => b.p.f - a.p.f);
    const walls = ['#f2e3c8', '#e8b48a', '#d98d6a', '#cfe0e8', '#f0d0d8'];
    const roofs = ['#8a3b2e', '#6e3a4a', '#44586e', '#7a4a2a'];
    for (const { h, p } of sorted) {
      const w = h.w * p.scale, ht = h.h * p.scale;
      if (w < 2) continue;
      ctx.fillStyle = walls[Math.floor(h.hue * walls.length) % walls.length];
      ctx.fillRect(p.x - w / 2, p.y - ht, w, ht);
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - ht);
      ctx.lineTo(p.x, p.y - ht - w * 0.34);
      ctx.lineTo(p.x + w * 0.62, p.y - ht);
      ctx.closePath();
      ctx.fillStyle = roofs[Math.floor(h.hue * 7) % roofs.length];
      ctx.fill();
      if (w > 9) { // lit windows
        ctx.fillStyle = 'rgba(255,214,120,0.95)';
        const cols = Math.max(1, Math.floor(w / 11)), rowsW = Math.max(1, Math.floor(ht / 13));
        for (let i = 0; i < cols; i++) for (let j = 0; j < rowsW; j++) {
          if ((i * 7 + j * 13 + Math.floor(h.hue * 40)) % 3 === 0) continue;
          ctx.fillRect(p.x - w / 2 + 3 + i * 11, p.y - ht + 4 + j * 13, 4.5, 6);
        }
      }
    }
    // Lighthouse on the point, sweeping its beam.
    const lh = this.project(505, 18, 1660);
    if (lh && lh.f < 3200) {
      const w = 17 * lh.scale, ht = 92 * lh.scale;
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#c33d2e' : '#f6f1e6';
        ctx.fillRect(lh.x - w / 2 + i * w * 0.035, lh.y - ht * (i + 1) / 5, w * (1 - i * 0.07), ht / 5);
      }
      ctx.fillStyle = '#2c3440';
      ctx.fillRect(lh.x - w * 0.42, lh.y - ht - 9 * lh.scale, w * 0.84, 10 * lh.scale);
      const lampY = lh.y - ht - 4 * lh.scale;
      const beamA = s.t * 0.7;
      const grad = ctx.createLinearGradient(lh.x, lampY, lh.x + Math.cos(beamA) * 300, lampY + Math.sin(beamA) * 60);
      grad.addColorStop(0, 'rgba(255,240,180,0.5)'); grad.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(lh.x, lampY);
      ctx.lineTo(lh.x + Math.cos(beamA) * 320, lampY + Math.sin(beamA) * 70 - 26);
      ctx.lineTo(lh.x + Math.cos(beamA) * 320, lampY + Math.sin(beamA) * 70 + 26);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(lh.x, lampY, Math.max(2, 5 * lh.scale), 0, TAU);
      ctx.fillStyle = '#fff2b8'; ctx.fill();
    }
  }

  drawTrees(s) {
    const { ctx } = this;
    for (const tr of s.trees) {
      const p = this.project(tr.x, tr.h, tr.z);
      if (!p || p.f > 1900 || p.f < 30) continue;
      const h = 26 * tr.s * p.scale, w = h * 0.42;
      if (h < 3) continue;
      ctx.fillStyle = '#1e5c34';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h); ctx.lineTo(p.x + w / 2, p.y); ctx.lineTo(p.x - w / 2, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2c7a44';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h); ctx.lineTo(p.x + w * 0.3, p.y - h * 0.35); ctx.lineTo(p.x - w * 0.05, p.y - h * 0.35);
      ctx.closePath(); ctx.fill();
    }
  }

  drawRings(s) {
    const { ctx } = this;
    const items = s.rings
      .map((ring, i) => ({ ring, i, p: (s.ringIndex < s.rings.length && i >= s.ringIndex - 1 && i <= s.ringIndex + 2) ? this.project(ring.x, ring.alt, ring.z) : null }))
      .filter((o) => o.p && o.p.f < 3600)
      .sort((a, b) => b.p.f - a.p.f);
    for (const { ring, i, p } of items) {
      const next = i === s.ringIndex;
      const r = ring.r * p.scale;
      if (r < 3) continue;
      // Light pillar so the next ring reads from far away.
      if (next) {
        const grad = ctx.createLinearGradient(0, p.y - r * 2.4, 0, p.y + r);
        grad.addColorStop(0, 'rgba(80,255,200,0)');
        grad.addColorStop(1, 'rgba(80,255,200,0.20)');
        ctx.fillStyle = grad;
        ctx.fillRect(p.x - r * 0.16, p.y - r * 2.4, r * 0.32, r * 3.4);
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, 0.94);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
      ctx.strokeStyle = ring.done ? 'rgba(120,220,160,0.35)'
        : next ? `rgba(64,255,196,${0.85 + Math.sin(s.t * 5) * 0.15})` : 'rgba(255,196,84,0.75)';
      ctx.lineWidth = clamp(r * 0.09, 2, 16);
      ctx.shadowColor = next ? '#2affc0' : '#ffb340';
      ctx.shadowBlur = next ? 26 : 10;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, TAU);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = clamp(r * 0.03, 1, 5);
      ctx.setLineDash([r * 0.16, r * 0.11]);
      ctx.lineDashOffset = -s.t * r * 0.7;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      if (r > 26) {
        ctx.font = `700 ${clamp(r * 0.34, 13, 44)}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = ring.done ? 'rgba(200,255,220,0.6)' : '#ffffff';
        ctx.shadowColor = 'rgba(0,40,30,0.8)'; ctx.shadowBlur = 6;
        ctx.fillText(ring.done ? '✓' : String(i + 1), p.x, p.y - r - clamp(r * 0.22, 10, 30));
        ctx.shadowBlur = 0;
      }
    }
  }

  drawBirds(s) {
    const { ctx } = this;
    ctx.strokeStyle = 'rgba(30,40,60,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const bx = s.plane.x + Math.sin(s.t * 0.11 + i * 1.7) * 420 + i * 36;
      const bz = s.plane.z + 520 + Math.cos(s.t * 0.09 + i) * 260;
      const p = this.project(bx, s.plane.alt + 55 + Math.sin(s.t * 2 + i) * 7, bz);
      if (!p) continue;
      const w = clamp(9 * p.scale, 3, 16);
      const flap = Math.sin(s.t * 9 + i * 2) * w * 0.45;
      ctx.beginPath();
      ctx.moveTo(p.x - w, p.y + flap);
      ctx.quadraticCurveTo(p.x - w * 0.4, p.y - w * 0.3, p.x, p.y);
      ctx.quadraticCurveTo(p.x + w * 0.4, p.y - w * 0.3, p.x + w, p.y + flap);
      ctx.stroke();
    }
  }

  // The mail plane from behind and slightly above: cream fuselage, swept
  // teal wings with amber tips, a mail satchel, blinking nav lights.
  drawPlaneChase(s) {
    const { ctx, W, H } = this;
    const p = s.plane;
    const cx = W / 2, cy = H * 0.625 + Math.sin(s.t * 2.1) * 3;
    const u = Math.min(W, H) / 1050;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.bank * 0.8);
    ctx.scale(u, u);
    if (p.speed > 150) { // wingtip contrails
      ctx.strokeStyle = 'rgba(255,255,255,0.32)';
      ctx.lineWidth = 5; ctx.lineCap = 'round';
      for (const sx of [-252, 252]) {
        ctx.beginPath(); ctx.moveTo(sx, 26);
        ctx.quadraticCurveTo(sx * 1.05, 110, sx * 0.9, 225); ctx.stroke();
      }
    }
    // Swept main wings.
    const wing = (side) => {
      ctx.beginPath();
      ctx.moveTo(side * 24, -34);
      ctx.lineTo(side * 258, 6);
      ctx.quadraticCurveTo(side * 276, 12, side * 268, 30);
      ctx.lineTo(side * 250, 46);
      ctx.lineTo(side * 28, 22);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, -36, 0, 48);
      g.addColorStop(0, '#27a8b5'); g.addColorStop(0.55, '#1b7f8c'); g.addColorStop(1, '#12525e');
      ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); // amber tip
      ctx.moveTo(side * 214, -2); ctx.lineTo(side * 258, 6);
      ctx.quadraticCurveTo(side * 276, 12, side * 268, 30);
      ctx.lineTo(side * 250, 46); ctx.lineTo(side * 212, 34);
      ctx.closePath(); ctx.fillStyle = '#ffb340'; ctx.fill();
      ctx.strokeStyle = 'rgba(10,50,60,0.3)'; ctx.lineWidth = 2;
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(side * (58 + i * 40), -26 + i * 7);
        ctx.lineTo(side * (60 + i * 40), 24 + i * 4);
        ctx.stroke();
      }
    };
    wing(-1); wing(1);
    // Tailplane.
    ctx.beginPath();
    ctx.moveTo(-92, 128); ctx.lineTo(92, 128); ctx.lineTo(76, 150); ctx.lineTo(-76, 150);
    ctx.closePath(); ctx.fillStyle = '#1b7f8c'; ctx.fill();
    ctx.fillStyle = '#ffb340';
    ctx.fillRect(-92, 128, 20, 9); ctx.fillRect(72, 128, 20, 9);
    // Fuselage, nose up-screen, tail toward the camera.
    const fus = ctx.createLinearGradient(-32, 0, 32, 0);
    fus.addColorStop(0, '#d9c9a8'); fus.addColorStop(0.38, '#fdf6e3');
    fus.addColorStop(0.62, '#f7ead0'); fus.addColorStop(1, '#c9b48c');
    ctx.beginPath();
    ctx.moveTo(0, -104);
    ctx.bezierCurveTo(27, -84, 33, -24, 28, 40);
    ctx.bezierCurveTo(24, 92, 13, 128, 0, 138);
    ctx.bezierCurveTo(-13, 128, -24, 92, -28, 40);
    ctx.bezierCurveTo(-33, -24, -27, -84, 0, -104);
    ctx.fillStyle = fus; ctx.fill();
    ctx.fillStyle = '#ffb340'; // cheatline
    ctx.beginPath(); ctx.ellipse(0, 46, 29, 8, 0, 0, TAU); ctx.fill();
    // Vertical fin rising toward the camera, with the registration.
    ctx.beginPath();
    ctx.moveTo(-6, 58);
    ctx.quadraticCurveTo(0, 96, 7, 132);
    ctx.lineTo(-13, 138);
    ctx.quadraticCurveTo(-10, 92, -6, 58);
    ctx.closePath();
    const finG = ctx.createLinearGradient(0, 55, 0, 140);
    finG.addColorStop(0, '#ffb340'); finG.addColorStop(1, '#e07b2a');
    ctx.fillStyle = finG; ctx.fill();
    ctx.save();
    ctx.translate(1, 112); ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#123a4a';
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('AC·07', 0, 5);
    ctx.restore();
    // Mail satchel on the rear fuselage.
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath(); ctx.roundRect(8, 66, 30, 26, 6); ctx.fill();
    ctx.fillStyle = '#a9713f';
    ctx.beginPath(); ctx.roundRect(8, 66, 30, 10, 5); ctx.fill();
    ctx.fillStyle = '#fdf6e3';
    ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('✉', 23, 86);
    // Canopy.
    const can = ctx.createLinearGradient(-18, -76, 18, -18);
    can.addColorStop(0, '#bfe9ff'); can.addColorStop(0.5, '#3d7ea6'); can.addColorStop(1, '#173f5c');
    ctx.beginPath(); ctx.ellipse(0, -46, 19, 32, 0, 0, TAU);
    ctx.fillStyle = can; ctx.fill();
    ctx.beginPath(); ctx.ellipse(-6, -58, 6, 15, -0.25, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fill();
    // Prop blur + spinner at the nose.
    ctx.save();
    ctx.translate(0, -102);
    ctx.beginPath(); ctx.ellipse(0, 0, 58, 11, 0, 0, TAU);
    ctx.fillStyle = 'rgba(40,44,52,0.18)'; ctx.fill();
    ctx.rotate(Math.sin(s.t * 40) * 0.1);
    ctx.fillStyle = 'rgba(40,44,52,0.45)';
    ctx.beginPath(); ctx.ellipse(-34, 0, 26, 4, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(34, 0, 26, 4, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, -102, 8, 0, TAU);
    ctx.fillStyle = '#e07b2a'; ctx.fill();
    // Landing gear.
    if (p.gear > 0.05) {
      ctx.strokeStyle = '#2c3440'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sx * 20, 30);
        ctx.lineTo(sx * 42, 30 + 42 * p.gear); ctx.stroke();
        ctx.beginPath(); ctx.arc(sx * 44, 37 + 44 * p.gear, 12, 0, TAU);
        ctx.fillStyle = '#1c2129'; ctx.fill();
        ctx.beginPath(); ctx.arc(sx * 44, 37 + 44 * p.gear, 5, 0, TAU);
        ctx.fillStyle = '#c8ccd2'; ctx.fill();
      }
    }
    const blink = Math.sin(s.t * 6) > 0.55;
    const light = (x, y, colour, rad) => {
      ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fillStyle = colour; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, rad * 2.6, 0, TAU);
      ctx.fillStyle = colour.replace('1)', '0.18)'); ctx.fill();
    };
    light(-264, 24, 'rgba(255,60,60,1)', 5);
    light(264, 24, 'rgba(60,255,130,1)', 5);
    if (blink) light(0, 140, 'rgba(255,255,255,1)', 5);
    ctx.restore();
  }

  // Cockpit: windshield frame, nose + prop, and a lit instrument panel.
  drawCockpit(s) {
    const { ctx, W, H } = this;
    const p = s.plane;
    // Nose + prop blur low centre.
    ctx.save();
    ctx.translate(W / 2, H * 0.66);
    ctx.beginPath(); ctx.ellipse(0, 30, W * 0.085, H * 0.075, 0, Math.PI, TAU);
    const nose = ctx.createLinearGradient(0, -40, 0, 60);
    nose.addColorStop(0, '#fdf6e3'); nose.addColorStop(1, '#d9c9a8');
    ctx.fillStyle = nose; ctx.fill();
    ctx.fillStyle = '#ffb340';
    ctx.fillRect(-W * 0.085, 18, W * 0.17, 7);
    ctx.beginPath(); ctx.ellipse(0, -6, W * 0.13, H * 0.016, 0, 0, TAU);
    ctx.fillStyle = 'rgba(40,44,52,0.22)'; ctx.fill();
    ctx.restore();
    // Panel.
    const panelY = H * 0.685;
    const pg = ctx.createLinearGradient(0, panelY, 0, H);
    pg.addColorStop(0, '#26313d'); pg.addColorStop(0.12, '#161e27'); pg.addColorStop(1, '#0c1219');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, panelY + H * 0.05);
    ctx.quadraticCurveTo(W / 2, panelY - H * 0.045, W, panelY + H * 0.05);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,64,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, panelY + H * 0.05);
    ctx.quadraticCurveTo(W / 2, panelY - H * 0.045, W, panelY + H * 0.05);
    ctx.stroke();
    // Windshield pillars.
    ctx.fillStyle = '#141c25';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + side * W * 0.5, H);
      ctx.lineTo(W / 2 + side * W * 0.5, 0);
      ctx.lineTo(W / 2 + side * W * 0.435, 0);
      ctx.lineTo(W / 2 + side * W * 0.30, panelY + H * 0.04);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillRect(0, 0, W, H * 0.035);
    // Gauges.
    const gy = H * 0.815, gr = Math.min(W, H) * 0.082;
    const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    this.gauge(W * 0.5 - gr * 4.6, gy, gr, 'AIRSPEED', 'km/h', p.speed, 0, 280, '#7fd8ff');
    this.gauge(W * 0.5 - gr * 2.3, gy, gr, 'ALTITUDE', 'm', Math.max(0, p.alt), 0, 1000, '#ffd98a');
    this.attitudeGauge(W * 0.5, gy, gr * 1.12, p.bank, p.pitch);
    this.gauge(W * 0.5 + gr * 2.3, gy, gr, 'HEADING', '°', headingDeg, 0, 360, '#9dffc8');
    this.gauge(W * 0.5 + gr * 4.6, gy, gr, 'VERT SPEED', 'm/s', p.vspeed, -25, 25, '#ffb3c8');
    // Fuel + throttle levers.
    this.barGauge(W * 0.5 - gr * 4.6, H * 0.955, gr * 2, 'FUEL', s.fuel / 100, '#ffb340');
    this.barGauge(W * 0.5 + gr * 2.6, H * 0.955, gr * 2, 'THROTTLE', p.throttle, '#64ffc4');
    // Yoke.
    ctx.save();
    ctx.translate(W / 2, H * 0.965);
    ctx.rotate(p.bank * 0.7);
    ctx.strokeStyle = '#0a0e13'; ctx.lineWidth = Math.min(W, H) * 0.02; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-gr * 1.25, -gr * 0.35);
    ctx.quadraticCurveTo(0, gr * 0.42, gr * 1.25, -gr * 0.35);
    ctx.stroke();
    ctx.strokeStyle = '#39434f'; ctx.lineWidth = Math.min(W, H) * 0.011;
    ctx.beginPath();
    ctx.moveTo(-gr * 1.25, -gr * 0.35);
    ctx.quadraticCurveTo(0, gr * 0.42, gr * 1.25, -gr * 0.35);
    ctx.stroke();
    ctx.restore();
    // Compass card on the glareshield.
    ctx.font = `700 ${Math.max(13, H * 0.021)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9bd';
    ctx.fillText(`HDG ${String(Math.round(headingDeg)).padStart(3, '0')}°   ALT ${Math.round(p.alt)} m   ${Math.round(p.speed)} km/h`, W / 2, panelY + H * 0.028);
  }

  gauge(x, y, r, label, unit, value, min, max, colour) {
    const { ctx } = this;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = '#0a1017'; ctx.fill();
    ctx.strokeStyle = '#46525f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.88, 0, TAU);
    ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74);
      ctx.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
      ctx.strokeStyle = '#dfe9f2'; ctx.lineWidth = i % 5 === 0 ? 3 : 1.6; ctx.stroke();
    }
    const f = clamp((value - min) / (max - min), 0, 1);
    const a = Math.PI * 0.75 + f * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
    ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.strokeStyle = colour; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.1, 0, TAU); ctx.fillStyle = '#e8eef4'; ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = `700 ${r * 0.24}px system-ui, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.round(value)}`, x, y + r * 0.52);
    ctx.font = `600 ${r * 0.17}px system-ui, sans-serif`;
    ctx.fillStyle = '#9fb4c4';
    ctx.fillText(`${label} ${unit}`, x, y + r * 0.76);
  }

  attitudeGauge(x, y, r, bank, pitch) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    ctx.translate(x, y); ctx.rotate(-bank);
    ctx.fillStyle = '#3d8fc4'; ctx.fillRect(-r, -r + pitch * r * 1.6, r * 2, r * 2);
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r, pitch * r * 1.6, r * 2, r * 2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-r, pitch * r * 1.6 - 1.5, r * 2, 3);
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = '#46525f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x, y + r * 0.14);
    ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.62, y);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `600 ${r * 0.16}px system-ui, sans-serif`;
    ctx.fillStyle = '#9fb4c4';
    ctx.fillText('ATTITUDE', x, y + r * 0.82);
  }

  barGauge(x, y, w, label, frac, colour) {
    const { ctx } = this;
    ctx.textAlign = 'left';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillStyle = '#9fb4c4';
    ctx.fillText(label, x, y - 8);
    ctx.fillStyle = '#0a1017';
    ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
    ctx.fillStyle = frac < 0.22 ? '#ff5a4e' : colour;
    ctx.beginPath(); ctx.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), 9, 4); ctx.fill();
  }

  panel(x, y, w, h, alpha = 0.62) {
    const { ctx } = this;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14);
    ctx.fillStyle = `rgba(8,20,34,${alpha})`; ctx.fill();
    ctx.strokeStyle = 'rgba(140,220,255,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  drawHud(s) {
    if (s.mode === 'title') return;
    const { ctx, W, H } = this;
    const p = s.plane;
    const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    // Compass tape across the top.
    const tapeW = Math.min(560, W * 0.52), tapeX = W / 2 - tapeW / 2;
    this.panel(tapeX, 14, tapeW, 46, 0.55);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(tapeX, 14, tapeW, 46, 14); ctx.clip();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let d = -70; d <= 70; d += 5) {
      const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
      const x = W / 2 + (d - (headingDeg - Math.round(headingDeg / 5) * 5)) * (tapeW / 130);
      const major = deg % 30 === 0;
      ctx.strokeStyle = 'rgba(220,240,255,0.8)'; ctx.lineWidth = major ? 2.4 : 1.2;
      ctx.beginPath(); ctx.moveTo(x, 48); ctx.lineTo(x, major ? 34 : 41); ctx.stroke();
      if (major) {
        const name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg] ?? String(deg / 10).padStart(2, '0');
        ctx.font = `800 ${name.length === 1 ? 19 : 14}px system-ui, sans-serif`;
        ctx.fillStyle = name === 'N' ? '#ffb340' : '#eaf6ff';
        ctx.fillText(name, x, 26);
      }
    }
    ctx.restore();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 8, 12); ctx.lineTo(W / 2 + 8, 12); ctx.lineTo(W / 2, 24);
    ctx.closePath(); ctx.fill();
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, W / 2, 76);
    // Altitude tape (left) and speed tape (right).
    this.tape(22, H * 0.3, H * 0.4, p.alt, 25, 8, 'ALT m', '#ffd98a');
    this.tape(W - 104, H * 0.3, H * 0.4, p.speed, 10, 8, 'SPD km/h', '#7fd8ff');
    // Mission card.
    this.panel(22, 14, 252, 104, 0.58);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = '#64ffc4';
    ctx.fillText(`✉ DAWN MAIL · ROUTE ${s.level}`, 38, 40);
    ctx.font = '600 14.5px system-ui, sans-serif'; ctx.fillStyle = '#eaf6ff';
    const objective = s.ringIndex < s.rings.length
      ? `Fly through ring ${s.ringIndex + 1} of ${s.rings.length}`
      : 'All mail away — land on runway 36';
    ctx.fillText(objective, 38, 64);
    // Ring pips.
    s.rings.forEach((ring, i) => {
      ctx.beginPath(); ctx.arc(46 + i * 24, 90, 8, 0, TAU);
      ctx.fillStyle = ring.done ? '#2affc0' : i === s.ringIndex ? '#ffd23e' : 'rgba(200,225,245,0.35)';
      ctx.fill();
      ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#0a1c2c';
      ctx.fillText(ring.done ? '✓' : String(i + 1), 46 + i * 24, 94);
      ctx.textAlign = 'left';
    });
    // Score / fuel / time card.
    this.panel(W - 274, 14, 252, 104, 0.58);
    ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = '#ffd98a';
    ctx.fillText(`SCORE ${s.score.toLocaleString('en-US')}`, W - 258, 40);
    ctx.font = '600 14.5px system-ui, sans-serif'; ctx.fillStyle = '#eaf6ff';
    const mm = Math.max(0, Math.floor(s.timeLeft / 60)), ss = Math.max(0, Math.floor(s.timeLeft % 60));
    ctx.fillText(`⏱ ${mm}:${String(ss).padStart(2, '0')}   combo ×${Math.max(1, s.combo)}`, W - 258, 64);
    this.barGauge(W - 258, 88, 150, '', s.fuel / 100, '#ffb340');
    ctx.font = '700 13px system-ui, sans-serif'; ctx.fillStyle = '#eaf6ff';
    ctx.fillText(`fuel ${Math.round(s.fuel)}%`, W - 100, 100);
    // Next-ring guide arrow + distance.
    const target = s.rings[s.ringIndex] ?? { x: 0, z: RUNWAY.z0 + 200, alt: RUNWAY.alt };
    const dist = Math.hypot(target.x - p.x, target.z - p.z);
    const bearing = Math.atan2(target.x - p.x, target.z - p.z);
    let rel = bearing - p.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const ax = W / 2 + clamp(Math.sin(rel), -1, 1) * W * 0.3;
    const ay = H * 0.17;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(11, 12); ctx.lineTo(0, 5); ctx.lineTo(-11, 12);
    ctx.closePath();
    ctx.fillStyle = '#2affc0'; ctx.shadowColor = '#2affc0'; ctx.shadowBlur = 12; ctx.fill();
    ctx.restore();
    ctx.font = '800 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#d8fff0';
    ctx.shadowColor = 'rgba(0,30,25,0.9)'; ctx.shadowBlur = 5;
    ctx.fillText(`${Math.round(dist)} m`, ax, ay + 34);
    ctx.shadowBlur = 0;
    // Centre reticle + flight-path marker.
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2, H * 0.44, 15, 0, TAU); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W / 2 - 30, H * 0.44); ctx.lineTo(W / 2 - 19, H * 0.44);
    ctx.moveTo(W / 2 + 19, H * 0.44); ctx.lineTo(W / 2 + 30, H * 0.44);
    ctx.stroke();
    // Warnings + transient message.
    const ground = heightAt(p.x, p.z);
    let warn = '';
    if (s.mode === 'flying' && p.speed < 78 && p.alt > ground + 25) warn = '⚠ STALL — nose down, add throttle';
    else if (s.mode === 'flying' && p.alt - ground < 42 && p.vspeed < -4) warn = '⚠ TERRAIN — pull up';
    else if (s.mode === 'flying' && s.fuel < 18) warn = '⚠ LOW FUEL — land soon';
    if (warn && Math.sin(s.t * 7) > -0.35) {
      ctx.font = '800 21px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#ff6a5e';
      ctx.shadowColor = 'rgba(60,0,0,0.9)'; ctx.shadowBlur = 8;
      ctx.fillText(warn, W / 2, H * 0.235);
      ctx.shadowBlur = 0;
    }
    if (s.message && s.t < s.messageUntil) {
      ctx.font = '800 27px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,40,35,0.95)'; ctx.shadowBlur = 10;
      ctx.fillText(s.message, W / 2, H * 0.29);
      ctx.shadowBlur = 0;
    }
    // Controls hint, bottom.
    if (s.view === 'chase' && s.mode === 'flying') {
      ctx.font = '600 13.5px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(234,246,255,0.82)';
      ctx.shadowColor = 'rgba(0,20,35,0.9)'; ctx.shadowBlur = 5;
      ctx.fillText('Mouse or ←→↑↓ steer · W/S throttle · Shift boost · C cockpit · H help · M mute', W / 2, H - 18);
      ctx.shadowBlur = 0;
    }
  }

  tape(x, y, h, value, step, count, label, colour) {
    const { ctx } = this;
    this.panel(x, y, 82, h, 0.5);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, 82, h, 14); ctx.clip();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const base = Math.round(value / step) * step;
    for (let i = -count; i <= count; i++) {
      const v = base + i * step;
      if (v < 0) continue;
      const yy = y + h / 2 - (v - value) * (h / (step * count * 1.15));
      ctx.strokeStyle = 'rgba(220,240,255,0.75)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x + 56, yy); ctx.lineTo(x + 74, yy); ctx.stroke();
      ctx.font = '600 12.5px system-ui, sans-serif'; ctx.fillStyle = '#dfeefc';
      ctx.fillText(String(v), x + 9, yy);
    }
    ctx.restore();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x + 82, y + h / 2 - 11); ctx.lineTo(x + 82, y + h / 2 + 11); ctx.lineTo(x + 68, y + h / 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(6,18,32,0.92)';
    ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 15, 56, 30, 8); ctx.fill();
    ctx.strokeStyle = colour; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(Math.round(value)), x + 34, y + h / 2 + 6);
    ctx.font = '700 11.5px system-ui, sans-serif'; ctx.fillStyle = colour;
    ctx.fillText(label, x + 41, y - 9);
    ctx.textBaseline = 'alphabetic';
  }

  drawTitle(s) {
    const { ctx, W, H } = this;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(6,18,36,0.42)');
    grad.addColorStop(0.55, 'rgba(6,18,36,0.05)');
    grad.addColorStop(1, 'rgba(6,18,36,0.45)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = `900 ${clamp(W * 0.062, 44, 86)}px Georgia, serif`;
    ctx.fillStyle = '#fff6e0';
    ctx.shadowColor = 'rgba(0,30,50,0.85)'; ctx.shadowBlur = 18;
    ctx.fillText('AURORA COURIER', W / 2, H * 0.155);
    ctx.font = `italic 600 ${clamp(W * 0.021, 17, 27)}px Georgia, serif`;
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText('Sky mail over the Ember Isles — beat the dawn, thread the rings, grease the landing', W / 2, H * 0.205);
    ctx.shadowBlur = 0;
    const pw = Math.min(660, W * 0.86), px = W / 2 - pw / 2, py = H * 0.735;
    this.panel(px, py, pw, H * 0.225, 0.72);
    ctx.font = '700 17px system-ui, sans-serif'; ctx.fillStyle = '#eaf6ff';
    ctx.fillText('✉  Fly the mail through every glowing ring, then land on runway 36.', W / 2, py + 38);
    ctx.font = '600 15.5px system-ui, sans-serif'; ctx.fillStyle = '#bcd8ea';
    ctx.fillText('Mouse or ← → ↑ ↓ steer · W/S throttle · Shift boost · C cockpit view', W / 2, py + 68);
    ctx.fillText('Watch your fuel, mind the stall, and keep the isles below you.', W / 2, py + 94);
    const pulse = 0.75 + Math.sin(s.t * 3.4) * 0.25;
    ctx.font = '900 23px system-ui, sans-serif';
    ctx.fillStyle = `rgba(64,255,196,${pulse})`;
    ctx.fillText('▶  CLICK OR PRESS ENTER TO FLY', W / 2, py + H * 0.225 - 26);
  }

  drawEndScreen(s) {
    const { ctx, W, H } = this;
    ctx.fillStyle = 'rgba(5,14,28,0.45)'; ctx.fillRect(0, 0, W, H);
    const pw = Math.min(620, W * 0.88), ph = H * 0.52;
    const px = W / 2 - pw / 2, py = H * 0.24;
    this.panel(px, py, pw, ph, 0.85);
    ctx.textAlign = 'center';
    const landed = s.mode === 'landed';
    ctx.font = `900 ${clamp(W * 0.042, 34, 56)}px Georgia, serif`;
    ctx.fillStyle = landed ? '#64ffc4' : '#ff8a7a';
    ctx.fillText(landed ? 'MAIL DELIVERED ✉' : 'DOWN IN THE EMBERS', W / 2, py + 72);
    ctx.font = '600 17px system-ui, sans-serif'; ctx.fillStyle = '#dfeefc';
    ctx.fillText(s.endLine, W / 2, py + 108);
    const rows = [
      ['Rings threaded', `${s.rings.filter((r) => r.done).length} / ${s.rings.length}`],
      ['Best combo', `×${Math.max(1, s.bestCombo)}`],
      ['Fuel remaining', `${Math.round(s.fuel)}%`],
      ['Route', String(s.level)],
      ['SCORE', s.score.toLocaleString('en-US')],
    ];
    rows.forEach(([k, v], i) => {
      const y = py + 158 + i * 42;
      ctx.font = '600 17px system-ui, sans-serif'; ctx.fillStyle = '#9fc2d8';
      ctx.textAlign = 'left'; ctx.fillText(k, px + 70, y);
      ctx.font = '800 19px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right'; ctx.fillText(v, px + pw - 70, y);
      ctx.textAlign = 'center';
    });
    ctx.font = '900 20px system-ui, sans-serif'; ctx.fillStyle = '#64ffc4';
    ctx.fillText(landed ? 'ENTER — next dawn route' : 'ENTER — fly it again', W / 2, py + ph - 34);
  }

  drawPaused(s) {
    const { ctx, W, H } = this;
    ctx.fillStyle = 'rgba(5,14,28,0.5)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = '900 52px Georgia, serif'; ctx.fillStyle = '#fff6e0';
    ctx.fillText('PAUSED', W / 2, H * 0.46);
    ctx.font = '600 17px system-ui, sans-serif'; ctx.fillStyle = '#dfeefc';
    ctx.fillText('P or Esc to resume · R restart route', W / 2, H * 0.46 + 44);
    void s;
  }

  drawHelp(s) {
    const { ctx, W, H } = this;
    const pw = Math.min(560, W * 0.88), px = W / 2 - pw / 2, py = H * 0.22;
    this.panel(px, py, pw, H * 0.56, 0.88);
    ctx.textAlign = 'center';
    ctx.font = '900 30px Georgia, serif'; ctx.fillStyle = '#fff6e0';
    ctx.fillText('HOW TO FLY THE MAIL', W / 2, py + 52);
    const lines = [
      ['Steer', 'Mouse, or ← → bank · ↑ climb · ↓ dive'],
      ['Throttle', 'W / S · Shift boost · Space air-brake'],
      ['Views', 'C chase ⇄ cockpit · H this help'],
      ['Mission', 'Thread each numbered ring in order'],
      ['Landing', 'Runway 36: slow, low, lined up north'],
      ['Beware', 'Stall under 78 km/h · terrain · empty tank'],
      ['Score', 'Rings × combo, time and fuel bonuses'],
    ];
    lines.forEach(([k, v], i) => {
      const y = py + 104 + i * 44;
      ctx.font = '800 16px system-ui, sans-serif'; ctx.fillStyle = '#64ffc4';
      ctx.textAlign = 'left'; ctx.fillText(k, px + 48, y);
      ctx.font = '600 16px system-ui, sans-serif'; ctx.fillStyle = '#eaf6ff';
      ctx.fillText(v, px + 150, y);
    });
    ctx.textAlign = 'center';
    ctx.font = '700 15px system-ui, sans-serif'; ctx.fillStyle = '#9fc2d8';
    ctx.fillText('H to close', W / 2, py + H * 0.56 - 26);
    void s;
  }
}
