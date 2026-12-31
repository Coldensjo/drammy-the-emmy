# Drämmy the Emmy

You are a specialist in the back office of a store. You answer email. Colleagues keep coming with questions. You have a hammer.

**[Play it in your browser](https://coldensjo.github.io/drammy-the-emmy/)**

![A colleague in a blue piké gets the hammer in the back office](screenshots/hit.png)

## Play on Linux

```sh
./play.sh             # opens the game in its own window
./play.sh --install   # adds it to your application menu
```

The whole game is one file, `dist/drammy.html`. It needs no server and no internet, so you can also open it in a browser yourself or send it to someone.

| Key | What it does |
| --- | --- |
| Mouse | Aim. Click to swing the hammer, or to pick up another tool. Hold to spray |
| 1 2 3 | Answer the email on the screen (or click the answer) |
| Space | Coffee: slows everyone down, when the cup is full |
| P / Esc | Pause |
| M | Music on or off |
| F | Full screen |

- Faster hits give more points. Hits without a miss build a combo, up to four times the points.
- Colleagues who reach your desk eat your patience. At zero you burn out.
- Do not hit anyone carrying buns. Do not hit the bosses, Nerko and Tuka, and do not hit anyone while they are looking. Friday at 16:45 is different.
- Every day adds something, and every day gets busier as it goes on. A finished day says *Hemmy!*
- The work week runs Monday to Friday, with a grade per day. Overtime is endless, keeps getting worse and keeps high scores.
- New hammers unlock as you finish days.

## When things go wrong

![A rat on the monitor, a fire on the shelf and a loose plank](screenshots/trouble.png)

The tools are on and next to your desk. Click one to pick it up, and it swaps places with the one in your hand. An arrow points at the one you need.

| From | Trouble | Tool | If you leave it |
| --- | --- | --- | --- |
| Tuesday | Rats | Rat spray | They chew the monitor cable, drink your coffee and eat your patience |
| Wednesday | Loose planks | Hammer | They fall, and leave a hole that more rats come out of |
| Thursday | Fire | Extinguisher | It spreads. If the whole room burns, the day is over |
| Friday | All of it | All of them | |

Friday ends with a very large customer. What you need for that one is in the drawer.

![The customer loses an arm in a cloud of receipts](screenshots/customer.png)

## Staff photos

![The face editor](screenshots/staff-photos.png)

Click *My photo* or *Staff photos* in the menu to change how you and all sixteen colleagues look: hair, colour, skin, eyes, glasses, beard, make-up, face, nose, age, build, height and voice. The looks they start with are placeholders to tell them apart, not portraits.

*Copy share link* puts your photos in a link to the website. Whoever opens it plays with them, and can choose to keep them.

Photos, progress and high scores are saved in the browser you play in.

## Change it

Needs `bun`, and `npm install` once.

```sh
bun tools/build.ts        # src/ -> dist/drammy.html and docs/index.html
npx tsc --noEmit          # type check
bun tools/make-voices.ts  # only after changing spoken lines; needs espeak-ng and ffmpeg
```

| To change | Edit |
| --- | --- |
| Colleagues: names, starting looks, voices, lines, tricks | `src/people.ts` |
| Choices in the face editor (add at the end, links depend on the order) | `src/looks.ts` |
| Bodies, hair and clothes | `src/body.ts`, `src/textures.ts` |
| Emails and answers | `src/emails.ts` |
| Days, difficulty, scoring | `src/game.ts` (`DAYS`, `OVERTIME`) |
| Hammers | `src/hammer.ts` |
| The other tools | `src/tools.ts` |
| Rats, planks and fire | `src/trouble.ts` |
| The customer | `src/showdown.ts` |
| Flames, smoke, foam and receipts | `src/cloud.ts` |
| Back office, desk and doors | `src/office.ts` |
| Menus on the monitor | `src/screens.ts` |

The website is `docs/index.html` on the `main` branch, served by GitHub Pages. To update it: build, commit and push.

## Made with

[three.js](https://threejs.org) (MIT), the fonts Jersey 10 and VT323 (SIL Open Font License 1.1), and voices from [espeak-ng](https://github.com/espeak-ng/espeak-ng). The licence texts are at the end of the built HTML file.
