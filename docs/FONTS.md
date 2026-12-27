# Fonts

| Use | Font | How |
|---|---|---|
| Card names, game names, big headings | Most Wave | lettering images |
| Playing card ranks | Most Wave | drawn into the card images |
| Text on tarot cards, small gothic headings | Alagard | `public/fonts/Alagard.ttf` |
| Buttons, labels, scores | Edit Undo (capitals only) | `public/fonts/EditUndo.ttf` |
| Full rules, settings, anything long | DotGothic16 | `public/fonts/DotGothic16.woff2` |

- **Alagard has no true minus sign or curly apostrophe.** Swap in a plain hyphen and straight apostrophe before showing text, as `design/card-lab.html` does. List DotGothic16 as its fallback.
- Pixel fonts look sharpest at multiples of 16 px.
- DotGothic16 was cut down to Latin letters. The full font is 2 MB because it includes Japanese.

## Most Wave lettering
- `public/art/lettering/taroker/` and `/warot/`: one SVG per card id, plus `_game.svg` for each game's name. Use them as CSS masks so they can take any colour, and give each a text label for screen readers.
- `src/data/lettering.json`: each one's width in pixels. All are `_rows` pixels tall with the same baseline.
- **New headings** such as "You win": `python tools/lettering.py "You win" public/art/lettering/you-win.svg`
- **Redrawn letters:** Most Wave's D looks like a V and its L like a 2, so the tool swaps in clearer ones. The 4, 7 and K on playing cards are redrawn too. Check any new heading for letters that could be misread.
- The font file sits in `reference/fonts/`, which is not in git. Do not put it in `public/` or load it with `@font-face`.
