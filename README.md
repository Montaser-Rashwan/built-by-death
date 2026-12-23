# Mummy — مومياء

**Mummy — every death builds your path.** · «مومياء — كل موتة بتبني طريقك.»

لعبة ويب بفكرة واحدة: بتجري، وبتموت، وكل موتة بتسيب بلوك ثابت في مكانها بالظبط. البلوكات دي هي اللي بتبني المستوى — الحفرة اللي بتقع فيها بتتملى بجثثك لحد ما تعديها، والجدار اللي بتخبط فيه بيتحول لدرج.

A one-mechanic browser game: you auto-run, you die a lot, and every death leaves a solid block exactly where you fell. Your failures become the path. 12 hand-built levels, no assets, no build step, no dependencies.

## Play

Open `index.html` (or the GitHub Pages URL) in any modern browser.

- **Space / tap / click**: jump. Hold for a higher jump, tap for a small hop.
- **Esc / P**: pause. From the pause menu you can clear this level's blocks (or all of them) if you trap yourself.
- **EN / ع**: switch between Arabic (full RTL) and English. The first language follows your browser.

## Run locally

```
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Files

- `index.html` — shell, styles, HUD and menus (all text is in the page and swapped by language).
- `game.js` — the whole game: physics, the 12 levels, the block system, Web Audio sounds, rendering, i18n.

Progress (blocks per level, cleared levels, deaths) is stored in `localStorage` under `bbd.v1`.
