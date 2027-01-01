# Jackpot Slots for iDrive 7

Five slot games on the iDrive 7 screen, with free spins, respins and four growing jackpots. For the touchscreen and the
iDrive controller. **Play credits only**: nothing to buy, nothing paid out. The games run **only while the car is parked**.

| Game | Reels | What is special |
|---|---|---|
| **Hot Sevens** | 5 reels, 5 lines | Fruits and sevens. The flame is wild and spreads over its whole reel. Stars pay anywhere |
| **Autobahn Nights** | 5 reels, 20 lines | Three lights: 10 free spins, every win x3, more lights add 10 |
| **Golden Pyramid** | 5 reels, 10 lines | Three books: 10 free spins in which one symbol fills its reels and pays anywhere |
| **Diamond Rush** | 3 reels, 5 lines | Three coins lock and start respins; each new one gives 3 more; all nine: doubled |
| **Neon Idols** | 5 reels, 20 lines | An anime band on a city roof. Three tickets: an encore of 10 free spins, each win raises the multiplier, up to x10 |

- **Jackpots**: Mini, Minor, Major and Grand, the same in every game. Each bet makes them grow; any spin can win one, the
  higher the bet the likelier. Then you turn cards until three are alike.
- **Red or black** after a win: double it or lose it, up to five times (Settings can hide it).
- **Auto**: 10 to 100 spins by themselves. *Quick* reels in Settings.
- **Daily bonus**, and free credits when you run out.
- The credits, the jackpots and the best wins are kept. A spin is paid the moment it starts, so nothing is lost if the car
  switches off in the middle of a feature.

Controller: turn to a button, press it. In a game it is on **Spin** already.

It reads one signal from the car, the speed (above 3 km/h the games stop). It changes nothing in the car but which sound the
speakers play while the games are on, and sends nothing anywhere.

## Sound

Each game has its own reel tune; the reels, scatters, coins, wins, free spins and jackpots all sound. In Settings:

- **Sound**: *Over the music* (the car lowers the music as for an announcement), *Instead of the music* (it stops meanwhile),
  or *Off*. One car of another project stayed silent over playing CarPlay music: if yours does, pause it or take *Instead of
  the music*.
- **Sound level**: Quiet, Normal, Loud, on top of the car's own volume.

Apps have no sound card on iDrive 7. The app mixes what is to be heard into a WAV file in `/tmp` and has BMW's own media player
play it on its channels for apps (`OapGenericOverlay`, `OapGenericMedia`), connected to the front speakers by the AudioManager. 15 s
after the last sound (60 s for *Instead of the music*), on leaving the app or driving off, the speakers are released.
The sounds are calculated by `tools/make_sounds.js`, no recordings. How the channels behave in cars was found out by
[RideTube](https://github.com/JustAnotherPU/ridetube), [Vizualyse/idrive-apps](https://github.com/Vizualyse/idrive-apps),
[NamelsMissing/mgu-apps](https://github.com/NamelsMissing/mgu-apps) and
[idrive-enginesound](https://github.com/loenne007/idrive-enginesound); no code of theirs is in here.

## Odds

Measured over 3 million spins a game (`node tools/odds.js 3`), the games give back 87 to 91 % of the bets, and the jackpots
7 % on top: 94 to 98 % in the long run. The symbols come from the system's secure random generator.

## Not yet tried in a car

Tested on a PC: the rules, the credits and every screen (`node tools/test_slots.js`, on Node 22 and the head unit's Node 8), and
in the kit's emulator. How smooth it runs on the head unit has to be seen there, and whether the sound plays and keeps time: it was
tested against a pretend car only.

## Install

Needs a head unit with the [MGU Store](https://github.com/robertnisipeanu/mgu-store). The Store builds the app on the unit.

- **USB stick**: copy this whole folder onto a stick and plug it in. In the Store pick **All sources**, then install
  *Jackpot Slots*.
- **GitHub**, once this folder is a public repository: **Sources > Add source**, its `owner/name`, channel **Tags** (finished
  versions) or branch `main`.

Emulator on a PC, no BMW SDK needed: `node kit/tools/emu.js slots`, then open http://localhost:8077.
The browser plays the sound too, once the page was clicked.

## Disclaimer

This is an unofficial hobby project, not affiliated with or endorsed by BMW. Installing it changes the software on your head
unit and may affect your warranty. Use it at your own risk and only while parked. It is provided "as is", without warranty; to
the extent the law allows, the authors are not liable for any damage or loss arising from its use. Play credits only, no real
money. The licence is in [LICENSE](LICENSE), the parts under other licences in [NOTICE](apps/slots/NOTICE).

## In here

- `apps/slots/`: the app. `games.js` the games and what they pay, `engine.js` a spin, `round.js` what is shown when, `bank.js` the
  credits, `main.js` the screens, `score.js` which sound when, `sound.js` the way to the speakers.
- `tools/`: `test_slots.js`, `odds.js`, `make_art.js` and `art_idols.js` (draw the symbols), `make_sounds.js`, `shots.js` (pictures of the screens).
- `kit/`: the app kit of [idrive7-apps](https://github.com/cauliflowermossgrape/idrive7-apps) (MIT, `LICENSE`; parts GPL-3.0-or-later,
  see `apps/slots/NOTICE`); its emulator also starts without the BMW SDK here, its build takes `.bin` files along, and the
  emulator plays an app's sound in the browser.
- Versions: GitHub publishes one by itself when a new `version` in `apps/slots/app.json` reaches `main` and the tests pass
  (`.github/workflows/tag-version.yml` sets the tag `vX.Y.Z`), so the number is raised only when a version is finished. No GitHub
  Releases: a built package contains BMW's SDK and must not be published.
