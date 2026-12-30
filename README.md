# Drämmy the Emmy

You are a specialist. You answer email. Colleagues keep coming with questions. You have a hammer.

**[Play it in your browser](https://coldensjo.github.io/drammy-the-emmy/)**

![Hitting Gunilla from the office on the head](screenshots/gunilla.png)

## Play on Linux

```sh
./play.sh             # opens the game in its own window
./play.sh --install   # adds it to your application menu
```

The whole game is one file, `dist/drammy.html`. It needs no server and no internet, so you can also open it in a browser yourself or send it to someone.

| Key | What it does |
| --- | --- |
| Mouse | Aim, click to swing the hammer |
| 1 2 3 | Answer the email on the screen (or click the answer) |
| Space | Coffee: slows everyone down, when the cup is full |
| P / Esc | Pause |
| M | Music on or off |
| F | Full screen |

- Faster hits give more points. Hits without a miss build a combo, up to four times the points.
- Colleagues who reach your desk eat your patience. At zero you burn out.
- Do not hit Birgitta (she has buns) or Göran (he is the boss).
- The work week runs Monday to Friday, with a grade per day. Overtime is endless and keeps high scores.
- New hammers unlock as you finish days.

Progress and high scores are saved in the browser you play in.

## Change it

Needs `bun`, and `npm install` once.

```sh
bun tools/build.ts        # src/ -> dist/drammy.html and docs/index.html
npx tsc --noEmit          # type check
bun tools/make-voices.ts  # only after changing spoken lines; needs espeak-ng and ffmpeg
```

| To change | Edit |
| --- | --- |
| Colleagues: looks, voices, lines | `src/people.ts` |
| Emails and answers | `src/emails.ts` |
| Days, difficulty, scoring | `src/game.ts` (`DAYS`, `OVERTIME`) |
| Hammers | `src/hammer.ts` |
| Office and doors | `src/office.ts` |
| Menus on the monitor | `src/screens.ts` |

The website is `docs/index.html` on the `main` branch, served by GitHub Pages. To update it: build, commit and push.

## Made with

[three.js](https://threejs.org) (MIT), the fonts Jersey 10 and VT323 (SIL Open Font License 1.1), and voices from [espeak-ng](https://github.com/espeak-ng/espeak-ng). The licence texts are at the end of the built HTML file.
