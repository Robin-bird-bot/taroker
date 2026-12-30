# Cards and screens

## Look
**The whole game is gothic pixel art.** Tarots, playing cards, headings, buttons, and later the menus and table: blackletter, dark backgrounds, flat colours, stepped corners. The tarots are the most colourful things on screen. Playing cards stay one colour each. No smooth rounded corners, blurs, soft shadows or gradients.

## The tarot card
Match `design/card-lab.html` closely. See `design/tarot-cards.png` and `design/pixel-tarots.png`.

- The card is a grid of 100 x 165 card pixels: picture in rows 0 to 149, a line in row 150, the title strip below. Size everything in `cqw` (1cqw = one card pixel) so one `Card` component works at any size.
- **Corners are stepped pixels**, cut with the clip path in the lab. The bottom of the picture is square.
- **Always show the whole picture.** Never crop it. Only two things may sit on top: the text band, which players can turn off, and Warot's perk icons along the bottom edge. Those use the suit symbols, not the plain marks.
- **Text band:** the `short` text in Alagard, across the lower part of the picture. The "Show card text" setting turns it off on every card. On by default, remembered on the device.
- **Title:** Most Wave lettering in the strip. Long names shrink to fit.
- The preview shows the whole picture beside the `full` text, and always shows the text.
- A card's look is a **style** that can be swapped without touching rules or text. More will be sold in the shop.
- Taroker star levels are not shown yet. When they arrive, the preview always shows all three, never hidden.

### Data
- `src/data/majors.json`: name, numeral, `pixelArt` (use this), `art` (the original painting), Taroker colours. For text use `ink`, not `line`, which is unreadable on several cards.
- `src/data/taroker-tarots.json`: 1-star text
- `src/data/warot-tarots.json`: text, perk slots in order, colours. Use `panel` and `frame`; text on them is white

### Art files
- `public/art/majors-pixel/`: all 22 pictures, 800 x 1200, drawn on a 100 x 150 grid. Made by `tools/pixel_tarots.py`. The Magician and The Moon had the most hand work; Wyatt may ask for touch-ups on the other 20
- `public/art/majors/`: the original paintings. `tools/pixel_tarots.py` needs them, and they could become a second style later. Do not use them in the app for now
- `public/art/lettering/`: names, see `docs/FONTS.md`
- `reference/`: earlier cards, concepts and patterns. For looking at, not for the app

## Playing cards
See `docs/PLAYING_CARDS.md`.

## Pixel images in the browser
There are two kinds of image and they need opposite treatment. **An earlier version of this file had only the first rule, which is why the item art came out blurry.**

| Kind | Where | How to draw it |
|---|---|---|
| Saved 8 times larger than its pixel grid (hundreds of pixels wide) | `art/playing/pixel/`, `art/majors-pixel/`, `art/themed/` cards | Let the browser shrink it normally. No `image-rendering` |
| Saved at its true size, one image pixel per art pixel (24 to 190 pixels wide), and every sprite strip | `art/rituals/`, `art/burdens/`, `art/constellations/pixel/`, `art/themed/move-*`, `wheel`, `vortex`, `art/warot/` (mana, slots, shields, numbers), all canvases | **Always `image-rendering: pixelated`**, on the image, on `background-image` strips and on canvases. Otherwise the browser smooths it and it looks blurry |

For the second kind: never draw it smaller than its true size, never put it through an image optimizer that resizes or converts to JPEG or lossy WebP, and do not set `imageSmoothingEnabled` to true when drawing it on a canvas. If a filter, `transform: scale()` or `will-change` is put on a parent, check that it is still sharp: some browsers smooth a scaled layer. Test on a phone too.

## Screens
The game tables are described in `docs/TABLES.md`.

Design every screen for a computer, a phone held sideways and a phone held upright **at the same time**. Never finish the computer version first.

| Check at | Stands for |
|---|---|
| 1440 x 900 | laptop |
| 844 x 390 | recent iPhone, sideways, full screen |
| 667 x 331 | small phone, sideways, with the browser bar showing |
| 390 x 720 | recent iPhone, upright |
| 375 x 640 | small phone, upright |

- Sideways, height is what runs out. There, put opponents, piles and buttons at the sides, not in extra rows above and below.
- Keep the whole table on one screen. No page scrolling during a game.
- Touch targets at least 44 x 44 px. Nothing important under the notch or home bar (use `env(safe-area-inset-*)`).
- Every screen works held upright too. There is no "turn your phone sideways" message.

## Changing a table's layout
What the tables look like is in `docs/TABLES.md`. Pieces that both tables use are in `src/ui/table/`:
- `screen.ts`: which of the three shapes the screen is, and how big `u` is
- `TableTop.tsx`, `Portrait.tsx`: the table and its edge, and a player's picture
- `Fan.tsx`: your hand. `fanLayout.ts` holds its sizes and works out where each card goes and which one is pointed at. `rowLayout.ts` does the same for straight rows, and for the row of cards that a finger has taken out. `order.ts` keeps the player's own order as cards come and go
- `thumb.ts`: whether a finger or a mouse is in use. Whatever touched the screen last decides, not the size of the screen
- `press.ts`: which card a press was meant for. Use it for anything on the table that can be clicked while things move, never the browser's own click
- `Confirm.tsx`: the button that settles where a card goes. `Ending.tsx`: the end of a game. `Star.tsx`: a round won
- `Panel.tsx`: a box in the middle of the darkened game that scrolls when it is too long, and `LogPanel`, the log. Each game writes its own log lines. `MenuPanel.tsx` is the menu
- `useShow.ts`: keeps the table on the old picture while a move is played out, then moves on to the new one

Each game's table is split in two so its layout can be swapped without touching the game. For Taroker:
- `src/ui/taroker/tableData.ts` works out everything there is to show (`TableData`) and lists what a player can do (`TableActions`). `useTable.ts` turns taps into moves
- `src/ui/taroker/layouts/` holds what is drawn: `TarokerTable.tsx`, the opened hand in `OpenHand.tsx`, column sizes in `columns.ts`, the altar in `Altar.tsx`, the ritual circle in `Circle.tsx` and the banners in `Banners.tsx`, each with its places in a file beside it, Burdens in `Burdens.tsx`, the window that opens when you point at something in `Look.tsx`, the box that says what is at work in `AtWork.tsx`, and what a card asks in `Choice.tsx`. They only draw. A test fails if a layout imports rules or makes moves itself
- `src/ui/taroker/Panels.tsx` holds what opens over the table: the menu, the hand list, the log and the piles

To swap: write a new component in `layouts/` that takes `TableProps`, then change the one import at the top of `TarokerGame.tsx`.

Warot's table is built the same way in `src/ui/warot/`. Its layout is `layouts/WarotTable.tsx`, and every position on it is in `layouts/places.ts`. The screens between rounds are in `between/`, the animations in `shows/`, and the Test panel, only on Wyatt's computer, in `dev/`.

### Sound and movement
`src/ui/feel/` holds everything that is only for show, shared by both games: `sound.ts`, `particles.ts`, `moves.ts` (cards flying, piles, shaking), `blasts.ts` and `arrow.ts`. It knows no rules.
- What a move looks like is in each game's `shows.ts`, and Taroker's scoring show is in `scoring.ts`. Each gets the table from before the move and after it. The rules have already finished
- Each Tarot's animation is in `src/ui/taroker/effects/`: `alone.ts` for those played by themselves, `onHand.ts` for those that go on a hand, and `reveal.ts` for the Constellation. `strike.ts` shows a hand's cards gaining or losing. The numbers come from the rules' own steps, never from the animation
- What Rituals do is in the same folder: `altar.ts` (rising, placing, leaving), `entrances.ts` (how each type comes into play), `powers.ts` (card powers), `rituals.ts` (when one pays or changes something) and `steps.ts` (one move shown one thing at a time)
- Themes are there too: `themed.ts` (what each of the 40 themed Tarots does), `themeShow.ts` (what breaks out around it), `strikes.ts` (what Burdens do to cards, before a turn and while drawing), `receiving.ts` (Burdens arriving, fading and being cured), `sight.ts` (cards going dark), `banners.ts` and `circle.ts`
- `src/ui/taroker/dev/` is the Test panel. It is left out of the real site: only a computer running `npm run dev` has it, in the menu during a Taroker game
- `run.ts` is the clock. `stopShows()` ends everything at once and leaves nothing behind. Turning the phone, leaving and a new game all call it
- Effects read the table by its `data-` names, such as `data-pile="draw"` and `data-hand="0-1"`. A new layout has to keep those

### Saving
`src/ui/saves.ts` keeps each game on the device after every move. **If the saved state of a game changes shape, raise `SAVE_VERSION` in its `store.ts`.** Older saves are then dropped with a message instead of being misread.

## Mouse and touch
Phones have no hover, so nothing may depend on it.

| | Mouse | Touch |
|---|---|---|
| Preview a card | hover, after a short delay | hold a finger on your hand and slide. The card you let go of stays in focus. Elsewhere, press and hold, or tap |
| Select a card, Taroker | click | tap the card in focus, or drag any card up. It goes to the row above the hand |
| Unselect | click again | tap it in the row, or drag it back into the hand |
| Play a card, Warot | click it, then a lane | with a card in focus tap a lane, or drag it there. Then Confirm |
| Play or discard | button | button. Tarots aimed at a hand or a player wait for Confirm |
| Move a card in your hand | press and drag | drag it out, and back in where you want it |

The finger's way is in `docs/TABLES.md` under "Phone controls". A round button switches the hand between a fan and straight rows. It is remembered, and holds for both games.

The keyboard also shows and hides the two parts of your hand, in both games. **A** or the left arrow: the playing cards on and off. **D** or the right arrow: the Tarots (Warot: the items) on and off. **Space**: only the playing cards, only the others, both again. Hiding a part puts its picked cards back. While something is being shown, Space skips it instead. Nothing happens at the altar, in a window or at the end of a round. Once a card has the focus (Tab), the arrow keys go from card to card as before. Code: `src/ui/table/keys.ts`.

From the keyboard, Shift and an arrow key moves a card. Dragging is never the only way to do anything in the game.

## Clear for everyone
- Suits and effects are never shown by colour alone.
- Values changed by a card effect show the new number and an up or down mark.
- Respect the system's reduced-motion setting.

## Hand guide in Taroker (29 December 2026)
The hand guide is a ladder of the ten hands, not a table. Tapping a rung deals an example with real cards and counts its points; tapping the cards deals another example. Hands you are holding right now have a star, and "Your hand" picks those cards for you. Code: `design/feel/taroker-hand-guide.js`.
