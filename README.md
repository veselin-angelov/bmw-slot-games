# Jackpot Slots for iDrive 7

Four slot games on the iDrive 7 screen, with free spins, respins and four growing jackpots. For the touchscreen and the
iDrive controller. **Play credits only**: nothing to buy, nothing paid out. The games run **only while the car is parked**.

| Game | Reels | What is special |
|---|---|---|
| **Hot Sevens** | 5 reels, 5 lines | Fruits and sevens. The flame is wild and spreads over its whole reel. Stars pay anywhere |
| **Autobahn Nights** | 5 reels, 20 lines | Three lights: 10 free spins, every win x3, more lights add 10 |
| **Golden Pyramid** | 5 reels, 10 lines | Three books: 10 free spins in which one symbol fills its reels and pays anywhere |
| **Diamond Rush** | 3 reels, 5 lines | Three coins lock and start respins; each new one gives 3 more; all nine: doubled |

- **Jackpots**: Mini, Minor, Major and Grand, the same in every game. Each bet makes them grow; any spin can win one, the
  higher the bet the likelier. Then you turn cards until three are alike.
- **Red or black** after a win: double it or lose it, up to five times (Settings can hide it).
- **Auto**: 10 to 100 spins by themselves. *Quick* reels in Settings.
- **Daily bonus**, and free credits when you run out.
- The credits, the jackpots and the best wins are kept. A spin is paid the moment it starts, so nothing is lost if the car
  switches off in the middle of a feature.

Controller: turn to a button, press it. In a game it is on **Spin** already.

It reads one signal from the car, the speed (above 3 km/h the games stop), and writes nothing to it. It sends nothing anywhere.
There is no sound: the app kit has no way to play any.

## Odds

Measured over 3 million spins a game (`node tools/odds.js 3`), the games give back 87 to 91 % of the bets, and the jackpots
7 % on top: 94 to 98 % in the long run. The symbols come from the system's secure random generator.

## Not yet tried in a car

Tested on a PC: the rules, the credits and every screen (`node tools/test_slots.js`, on Node 22 and the head unit's Node 8), and
in the kit's emulator. How smooth it runs on the head unit has to be seen there.

## Install

Needs a head unit with the [MGU Store](https://github.com/robertnisipeanu/mgu-store). The Store builds the app on the unit.

- **USB stick**: copy this whole folder onto a stick and plug it in. In the Store pick **All sources**, then install
  *Jackpot Slots*.
- **GitHub**, once this folder is a public repository: **Sources > Add source**, its `owner/name`, channel **Tags** (finished
  versions) or branch `main`.

Emulator on a PC, no BMW SDK needed: `node kit/tools/emu.js slots`, then open http://localhost:8077.

## In here

- `apps/slots/`: the app. `games.js` the games and what they pay, `engine.js` a spin, `round.js` what is shown when, `bank.js` the
  credits, `main.js` the screens.
- `tools/`: `test_slots.js`, `odds.js`, `make_art.js` (draws the symbols), `shots.js` (pictures of the screens).
- `kit/`: the app kit of [idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps) (MIT, `LICENSE`; parts GPL-3.0-or-later,
  see `apps/slots/NOTICE`), as in bmw-average-speed-bulgaria; its emulator also starts without the BMW SDK here.
- A version is published by hand: Actions > *Publish a version*. Never publish a built package: it contains BMW's SDK.
