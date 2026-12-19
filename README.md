# Aurora Courier — Sky Mail over the Ember Isles

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/zeromix555/aurora-courier-sky-mail/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/zeromix555/aurora-courier-sky-mail/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original flight game, played in a desktop browser from static files with no network requests. You fly the dawn mail run over the Ember Isles — a volcanic archipelago of pine ridges, patchwork fields, a river valley and a harbour town with a lighthouse — threading glowing mail rings between the islands under aurora ribbons, then greasing the landing on runway 36 before the fuel and the dawn window run out.

Entry for the make.fun bounty: https://make.fun/bounty/best-flight-game-20261219-1200

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Mouse steers (or arrow keys / A,D bank, ↑ climb, ↓ dive), `W`/`S` throttle, `Shift` boost, `Space` air-brake, `C` switches chase ⇄ cockpit, `H` help, `P` pause, `M` mute, `R` restart. Every run is seeded (`?seed=your-words`).

## The game

- **A complete mail route:** title screen, a numbered ring course that threads the isles, a final approach to a lit runway beside the harbour town, and delivered / down-in-the-embers end screens that recount the flight. Each delivered route opens a longer, windier dawn route.
- **Two views:** a chase view with the cream-and-teal mail plane in frame — swept wings, mail satchel, blinking nav lights, wingtip contrails — and a cockpit view with a lit instrument panel (airspeed, altimeter, attitude, heading, vertical speed, fuel and throttle) behind the nose and prop blur.
- **A real HUD:** compass tape with heading, altitude and speed tapes, mission card with ring pips, score / clock / combo / fuel, a next-ring guide arrow with distance, and stall, terrain and low-fuel warnings.
- **A flight model with teeth:** bank-to-turn, throttle against drag and gravity, stall under 78 km/h with a dropping nose, crosswind that grows per route, fuel burn, gear that drops when slow, and a landing judged on strip, alignment, speed and sink rate.
- **Painted and sounded in code:** projected island terrain from one height function, dawn sky with aurora, harbour town with lit windows and a sweeping lighthouse beam, birds, clouds — and a procedural WebAudio engine hum, wind, ring chimes and a delivery fanfare. No image or audio files at all.

## Layout

- `game/index.html` — the page shell; `game/style.css` — full-screen canvas.
- `game/src/world.js` — the Ember Isles heightfield, terrain colours, mail route, town, trees, clouds.
- `game/src/render.js` — sky, terrain projection, runway, town, rings, plane, cockpit, HUD and screens.
- `game/src/audio.js` — the procedural WebAudio engine, wind and chimes.
- `game/src/main.js` — flight model, input, mission logic and screenshot staging.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game (ring threading over the isles, cockpit final approach, title, landing).

## License

MIT — see `LICENSE`.
