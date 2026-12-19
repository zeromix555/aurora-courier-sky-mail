// Aurora Courier — sky mail over the Ember Isles.
// Fly the dawn mail route: thread every glowing ring between the volcanic
// islands, then land on runway 36 before the fuel and the light run out.

import { heightAt, buildRoute, buildTown, buildTrees, buildClouds, seededRng, RUNWAY } from './world.js';
import { Renderer } from './render.js';
import { SkyAudio } from './audio.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'ember-dawn';
const shot = params.get('shot');
const rng = seededRng(seed);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = new Renderer(canvas);
const audio = new SkyAudio();

const state = {
  mode: 'title', // title | flying | landed | crashed | paused
  view: 'chase', // chase | cockpit
  t: 0, level: 1, score: 0, combo: 0, bestCombo: 0,
  fuel: 100, timeLeft: 240, ringIndex: 0, rings: [],
  houses: buildTown(rng), trees: buildTrees(rng), clouds: buildClouds(rng),
  message: '', messageUntil: 0, endLine: '', showHelp: false,
  plane: null, lastRingAt: -99, warnAt: 0,
};

function freshPlane() {
  return {
    x: -140, z: -1500, alt: 300, heading: 0.1, speed: 148,
    pitch: 0, bank: 0, throttle: 0.62, vspeed: 0, gear: 0,
  };
}

function startRoute(level, keepScore = false) {
  state.level = level;
  state.rings = buildRoute(level);
  state.ringIndex = 0;
  state.plane = freshPlane();
  state.fuel = 100;
  state.timeLeft = 250 - Math.min(60, level * 8);
  state.combo = 0; state.bestCombo = 0;
  if (!keepScore) state.score = 0;
  state.mode = 'flying';
  state.message = `Route ${level} — ring 1 ahead!`;
  state.messageUntil = state.t + 3.2;
  statusEl.textContent = `Route ${level} started. Fly through ring 1.`;
}

// ---- input: keyboard + mouse steering ------------------------------------
const keys = new Set();
const mouse = { x: 0, y: 0, active: false, down: false };

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  audio.start();
  if (k === 'enter') {
    if (state.mode === 'title') { audio.click(); startRoute(1); }
    else if (state.mode === 'landed') startRoute(state.level + 1, true);
    else if (state.mode === 'crashed') startRoute(state.level);
  }
  if (k === 'c' && (state.mode === 'flying' || state.mode === 'title')) {
    state.view = state.view === 'chase' ? 'cockpit' : 'chase';
  }
  if (k === 'h') state.showHelp = !state.showHelp;
  if (k === 'm') { audio.muted = !audio.muted; flash(audio.muted ? 'Sound off' : 'Sound on'); }
  if (k === 'p' || k === 'escape') {
    if (state.mode === 'flying') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'flying';
  }
  if (k === 'r' && state.mode !== 'title') startRoute(state.level);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('mousemove', (e) => {
  mouse.x = (e.clientX / innerWidth - 0.5) * 2;
  mouse.y = (e.clientY / innerHeight - 0.5) * 2;
  mouse.active = true;
});
addEventListener('mousedown', () => {
  mouse.down = true;
  audio.start();
  if (state.mode === 'title') { audio.click(); startRoute(1); }
  else if (state.mode === 'landed') startRoute(state.level + 1, true);
  else if (state.mode === 'crashed') startRoute(state.level);
});
addEventListener('mouseup', () => { mouse.down = false; });

function flash(text, secs = 2.4) {
  state.message = text;
  state.messageUntil = state.t + secs;
}

// ---- flight model ---------------------------------------------------------
function stepFlight(dt) {
  const p = state.plane;
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  const up = keys.has('arrowup');
  const down = keys.has('arrowdown');
  let bankTarget = (right ? 0.85 : 0) - (left ? 0.85 : 0);
  let pitchTarget = (up ? -0.32 : 0) + (down ? 0.34 : 0); // pitch<0 = climb
  if (mouse.active && !left && !right && !up && !down) {
    bankTarget = clamp(mouse.x * 1.15, -0.95, 0.95);
    pitchTarget = clamp(mouse.y * 0.42, -0.36, 0.4);
    if (Math.abs(mouse.x) < 0.06) bankTarget = 0;
    if (Math.abs(mouse.y) < 0.08) pitchTarget = 0;
  }
  p.bank += (bankTarget - p.bank) * Math.min(1, dt * 3.4);
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.8);
  if (keys.has('w')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.has('s')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  const boost = keys.has('shift') || mouse.down;
  const brake = keys.has(' ');
  // Airspeed: engine vs drag vs gravity along the flight path.
  const targetSpeed = 52 + p.throttle * 168 + (boost ? 46 : 0) - (brake ? 58 : 0);
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.55);
  p.speed += p.pitch * 95 * dt; // diving gains speed, climbing bleeds it
  p.speed = clamp(p.speed, 34, 295);
  const stalled = p.speed < 78;
  // Turn rate from bank; a stalled wing drops the nose and the turn.
  p.heading += Math.tan(p.bank) * (stalled ? 0.16 : 0.42) * dt * clamp(150 / p.speed, 0.55, 1.5);
  const wind = Math.sin(state.t * 0.13 + state.level) * (2 + state.level * 0.7);
  const v = p.speed / 3.6; // m/s
  p.x += (Math.sin(p.heading) * v + wind) * dt;
  p.z += Math.cos(p.heading) * v * dt;
  p.vspeed = -p.pitch * v * 0.92 - (stalled ? 13 : 0) + (p.throttle - 0.45) * 3.2;
  p.alt += p.vspeed * dt;
  p.alt = Math.min(p.alt, 980);
  p.gear += ((p.speed < 132 ? 1 : 0) - p.gear) * Math.min(1, dt * 1.6);
  // Fuel and clock.
  state.fuel = Math.max(0, state.fuel - dt * (0.2 + p.throttle * 0.52 + (boost ? 0.55 : 0)));
  if (state.fuel <= 0) p.throttle = Math.max(0, p.throttle - dt * 0.4);
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    return endFlight(false, 'The dawn window closed — the mail missed its tide.');
  }
  // Ring capture: close to the centre, at ring altitude.
  const ring = state.rings[state.ringIndex];
  if (ring) {
    const d = Math.hypot(ring.x - p.x, ring.z - p.z);
    if (d < ring.r * 0.92 && Math.abs(p.alt - ring.alt) < ring.r * 0.95) {
      ring.done = true;
      state.ringIndex++;
      const quick = state.t - state.lastRingAt < 26;
      state.combo = quick ? state.combo + 1 : 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.lastRingAt = state.t;
      const gained = 250 * state.combo;
      state.score += gained;
      state.timeLeft += 14;
      audio.ringChime(state.combo);
      flash(state.ringIndex >= state.rings.length
        ? '✉ All mail away — land on runway 36!'
        : `✉ Ring ${state.ringIndex} threaded! +${gained}`, 2.6);
      statusEl.textContent = `Ring ${state.ringIndex} of ${state.rings.length} threaded.`;
    }
  }
  // Ground contact: a landing on the strip, or a crash anywhere else.
  const ground = heightAt(p.x, p.z);
  if (p.alt <= ground + 3) {
    const onStrip = Math.abs(p.x - RUNWAY.x) < RUNWAY.width * 0.62
      && p.z > RUNWAY.z0 - 30 && p.z < RUNWAY.z1 + 60;
    const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    const linedUp = headingDeg < 32 || headingDeg > 328;
    if (onStrip && linedUp && p.speed < 168 && p.vspeed > -13) {
      const ringsDone = state.rings.filter((r) => r.done).length;
      const bonus = Math.round(state.fuel) * 6 + Math.round(state.timeLeft) * 4
        + (ringsDone === state.rings.length ? 1200 : 0)
        + Math.max(0, 500 - Math.round(Math.abs(p.vspeed) * 55));
      state.score += bonus;
      audio.thump(); audio.fanfare();
      return endFlight(true,
        ringsDone === state.rings.length
          ? `Greased it onto runway 36 with every letter aboard. Bonus +${bonus}.`
          : `Down safe on runway 36, ${state.rings.length - ringsDone} ring(s) short. Bonus +${bonus}.`);
    }
    audio.crash();
    return endFlight(false, ground < 2
      ? 'Ditched in the Ember Sea — the mail is soggy.'
      : 'Clipped the island. The isles are unforgiving at dawn.');
  }
  // Stall / terrain warning beeps.
  if ((stalled || (p.alt - ground < 42 && p.vspeed < -4)) && state.t - state.warnAt > 1.1) {
    state.warnAt = state.t;
    audio.warning();
  }
  audio.update(p.throttle, p.speed, true);
}

function endFlight(landed, line) {
  state.mode = landed ? 'landed' : 'crashed';
  state.endLine = line;
  statusEl.textContent = line;
  audio.update(0, 0, false);
}

// ---- screenshot staging: real game states, posed for the camera ----------
function stageShot(name) {
  startRoute(2);
  const p = state.plane;
  state.score = 1750; state.combo = 3; state.bestCombo = 3;
  state.fuel = 74; state.timeLeft = 168;
  if (name === 'cover') {
    // Chase view threading ring 3, town and runway beyond the isles.
    state.rings.forEach((r, i) => { r.done = i < 2; });
    state.ringIndex = 2;
    const ring = state.rings[2];
    p.x = -780; p.z = 430; p.alt = 336; p.heading = 0.5; p.speed = 168;
    ring.x = p.x + Math.sin(p.heading) * 430;
    ring.z = p.z + Math.cos(p.heading) * 430;
    ring.alt = 332;
    p.bank = -0.2; p.pitch = -0.05; p.throttle = 0.78; p.vspeed = 3.4;
    flash('✉ Ring 2 threaded! +750', 99);
  } else if (name === 'cockpit') {
    state.view = 'cockpit';
    state.rings.forEach((r) => { r.done = true; });
    state.ringIndex = state.rings.length;
    p.x = 6; p.z = RUNWAY.z0 - 640; p.alt = 152; p.heading = 0.01;
    p.speed = 121; p.bank = 0.04; p.pitch = 0.13; p.throttle = 0.34;
    p.vspeed = -4.6; p.gear = 1;
    flash('Final approach — runway 36 in sight', 99);
  } else if (name === 'landing') {
    state.rings.forEach((r) => { r.done = true; });
    state.ringIndex = state.rings.length;
    p.x = -4; p.z = RUNWAY.z0 - 560; p.alt = 104; p.heading = 0.015;
    p.speed = 108; p.bank = -0.05; p.pitch = 0.1; p.throttle = 0.26;
    p.vspeed = -3.1; p.gear = 1;
    state.score = 4900; state.fuel = 61;
    flash('✉ All mail away — land on runway 36!', 99);
  } else { // title
    state.mode = 'title';
    p.x = -980; p.z = -60; p.alt = 380; p.heading = 0.58;
    p.speed = 158; p.bank = -0.34; p.pitch = -0.04; p.throttle = 0.7;
    state.rings.forEach((r, i) => { r.done = i < 1; });
    state.ringIndex = 1;
  }
  state.t = 12.4;
}

state.plane = freshPlane();
state.rings = buildRoute(1);
if (shot) stageShot(shot);

// Gentle title-screen drift so the scene lives behind the menu.
function stepTitle(dt) {
  const p = state.plane;
  p.heading += Math.sin(state.t * 0.16) * 0.02 * dt;
  p.bank = Math.sin(state.t * 0.5) * 0.16 - 0.1;
  p.alt += Math.sin(state.t * 0.7) * 2.4 * dt;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    state.t += dt;
    for (const c of state.clouds) {
      c.x += c.drift * dt;
      if (c.x > 2300) c.x = -2300;
    }
    if (state.mode === 'flying') stepFlight(dt);
    else if (state.mode === 'title') stepTitle(dt);
    else audio.update(0, 0, false);
  }
  renderer.draw(state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small hook so an automated playtest can drive and inspect the real game.
window.__aurora = { state, startRoute, stepFlight };
