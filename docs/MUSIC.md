# Music

Made for this game; nobody else has rights to it. Wyatt likes it and may replace pieces later, so keep every file name in one list. Working version: `design/feel/music.js`. The scores that make the files are in `design/music/` (Python; only needed to change a piece).

## The files
`public/audio/music/`. Files of one piece have **exactly the same length and run together from the same moment**, so parts can be faded in and out at any time without a break.

| Piece | Length | Files | Heard |
|---|---|---|---|
| First screen | 48 s | `first-base` | always |
| | | `first-taroker`, `first-warot` | both softly, also while the mouse is near the line; the side you point at or pick comes forward, the other nearly goes away |
| Taroker's menu | 64 s | `menu-taroker` | organ, far choir, a few bells |
| Warot's menu | 48 s | `menu-warot` | low taiko drums, chanting men |
| The shop | like the menu | `shop-taroker`, `shop-warot` | a music box and a small fairground organ over the menu's own piece, which goes on far away. Taroker a slow waltz, Warot a crooked little march |
| Taroker's table | 64 s | `table-taroker` | always, soft |
| | | `table-rising` | strings and a firmer pulse |
| | | `table-ascended` | full choir, great organ, drums |
| | | `table-cosmic` | low horns, fast strings, heavy drums |
| Warot's table | 320/7 s | `table-warot` | drums further away, a call now and then |
| | | `table-auction` | in the auction, instead of `table-warot`: the same length, tempo and beat, so one becomes the other in the middle of a bar |
| End of a tournament | once | `victory` | trumpets for the victory screen. The show follows it: `FEEL.md`, "The end of a tournament" |

**How loud each part is at Taroker's table** (Wyatt: more intense for the higher Constellations):

| Constellation | taroker | rising | ascended | cosmic |
|---|---|---|---|---|
| basic | 0.8 | | | |
| Rising | 0.7 | 0.62 | | |
| Ascended | 0.45 | 0.5 | 0.72 | |
| Planet, Anomaly | 0.3 | 0.36 | | 1.15 |

The change takes about 3 seconds and happens while the new Constellation arrives. The next round's Constellation takes it back down.

**Warot's table and the auction:** `table-auction` is loaded and runs along silently from the start of the auction day (`ready`). When the cloth rolls out it comes up in 1.5 seconds while `table-warot` goes, and back in 2 seconds at the end. Volumes 0.85 and 0.74.

**The shop** (Wyatt, 1 January 2027: a slight variation of the menu): the menu's piece and the shop's run together, same length, tempo and chords. Going in, the menu goes to 0.3 and the shop to 0.68 (Taroker) or 0.72 (Warot) in about a second, going out back to 1 and 0, without starting again (`MUSIC.shop`). The same for all four pages and while a pack is opened.

## Playing them
- **The loop:** every file has 0.25 s of its other end on each side. Loop from 0.25 to 0.25 + the length in the table. An `<audio>` element leaves a gap; use Web Audio
- Load a part when it is first needed. It then joins at the place where the others are: `(now - start) % length`. Let go of pieces that are over: decoded music takes about 25 MB of memory per part, which matters on phones. The four parts of Taroker's table are never all loaded unless they are all heard
- **Going from place to place:** the old piece fades out in a second while the new one fades in. After picking a side on the first screen its part swells for about a second before the menu's piece starts. The setup screen, gallery, tables and settings keep the menu's piece going. Warot's head to head already has the table's piece
- **Room for the big moments:** while a Constellation's own music plays (`public/audio/constellations/`) this music goes down to 14%, and during an ending to 30%. Then it comes back over two seconds
- Its volume is separate from the sounds. At 0 nothing is loaded
- It pauses when the page is hidden. Online, everyone hears their own; nothing about music is sent
- No sound before the first click or key: `MENUS.md`, "First screen"
