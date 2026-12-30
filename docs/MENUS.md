# First screen, main menus, gallery, settings, shop

Settled with Wyatt, 29 December 2026. Everything here works in `design/table-prototype.html`; copy how it looks, moves and sounds. Code: `design/feel/main-menus.js`, `front-door-and-room.js`, `gallery-settings-shop.js` and the `.css` files beside them. Pictures: `design/phase-10/`. Rules for playing together: `rules/MULTIPLAYER.md`. Music: `MUSIC.md`.

## The painted backgrounds
`worlds` in `main-menus.js` paints both skies on small canvases that are shown enlarged, so everything stays pixel art. It redraws 16 times a second.
- **Taroker:** purple night, constellations that draw themselves star by star and fade, a falling star now and then, drifting motes that twinkle
- **Warot:** red space with embers rising from below. Every nine seconds a volley of arrows rains down **behind** the characters, far ones small and dark, near ones bigger and brighter. In between, a single arrow
- No flames and no mist: tried and dropped by Wyatt
- **Behind Warot's table** it is the same red space, darker near the bottom, with a volley every 15 seconds. The table itself did not change
- With Effects off, or when the device asks for less motion, it is a still picture

## First screen
- Split by a slanted line of starlight on one side and fire on the other. Taroker left with Moon, Magician and High Priestess; Warot right with Death, Devil and Chariot, all as table portraits. On an upright phone Taroker is above Warot
- The titles are finished pictures: `public/art/menu/title-taroker.png` and `title-warot.png` (218 x 58 and 170 x 60, enlarged so that every pixel stays a sharp square). Two flat colours inside a bright outline. Do not rebuild them with a font
- **There are no buttons.** The whole side is the button. The side under the mouse wakes up: full colours, characters come up a little (at rest they stand 1.1 u below the edge of the screen, so there is never a gap under them), title grows, the line moves away from it. The other side goes dark
- **Near the line neither side is chosen:** within a tenth of the screen's width to the left and right of it both sides look the same and the music of both games is heard (`nearLine`). A click there still opens the side it lands on
- **"Click to start"** ("Tap to start" on touch screens) covers it the first time, because a browser allows no sound before the first click. That click lights the screen, lifts the characters in and starts the music. Not shown again until the page is reloaded
- **Choosing a side** (about a second, `choose`): the line sweeps across, the characters sink away, the title flies to its new place, the ring opens, the table and your own character rise, the two cards flip in from the sides. Back plays it in the other direction, faster (`split`)

## Main menu, one for each game
- Your own character large behind a table, with a turning ring behind it: a seven-pointed star with stars on it for Taroker, a wheel of swords for Warot. Below it a plate with your name and a small pen. Both open **You**
- Two large Tarot cards: **Singleplayer** and **Multiplayer**. Moon and Sun for Taroker, Death and Chariot for Warot. Singleplayer goes to Taroker's setup screen, or to Warot's head to head (`FEEL.md`)
- Three small buttons with pixel icons: **Gallery, Shop, Settings**. Under the table on a computer, along the bottom on an upright phone, on the right on a sideways one
- Windows opened from here are tinted purple or red like the game they belong to
- A new player starts as the **Magician in red**

## Gallery
Every card of that game, under tabs. All of them show from the start; nothing is locked or hidden.
- **Taroker:** Tarots, Burdens (the themed Tarots, a group for each theme that begins with the Burden itself), Rituals (by kind), Constellations (basic, Rising, Ascended, Planets, Anomalies), Playing Cards
- **Warot:** Tarots with their slots, Perks by suit, Playing Cards with the backs in all six colours. The Wheel and the Hierophant join when they are in the game. A perk that can sit on several ranks shows one of them as an example
- Use the same card components as the game, and the texts from `src/data/`, so nothing has to be kept in two places
- A click shows a card up close over the darkened gallery; things without words on them (Rituals, Burdens) get name and text below. Arrow buttons, arrow keys and swiping go to the next card. A click anywhere else or Escape closes it. Moving art only moves under the mouse and up close
- Cards outside the window are not drawn (`content-visibility`). There are over 100 pictures on some pages

## Settings
For this player on this device only. The game's own rules are on the setup screen. The same window also opens during a game.

| Setting | Choices | Standard |
|---|---|---|
| Music | 0 to 100 | 50 |
| Sounds | 0 to 100 | 60 |
| Effects | Full, Calm, Off | Full |
| Speed | Slow, Normal, Fast (0.7, 1, 1.6) | Normal |
| Your cards | Fan, Row | Fan |
| Card size | 70% to 130% | 100% |
| Played hands (Taroker) | how solid they are | solid |
| Sky (Taroker) | Normal, Low, Lowest, None | Normal |
| Planets (Taroker) | Turning, Still | Turning |

Every change works at once. If the app already has one of these somewhere else, both places change the same value.

## Shop
A market stall that is closed: striped awning, dark shelves with shapes you can only guess at, and a "Closed" sign that swings and wobbles when touched. Pictures in `public/art/menu/`. Nothing can be bought until the shop's own phase.

## You
Name, the 22 characters in your colour, how you will sit at the table, six colours, Player Color or Card Colors.

## Open tables, and the table
- **Open Tables:** one wide row per table in the host's colour: the host's square portrait, "Sam's Table", the game in small capitals, a gold lock if there is a password, and a small square for every seat, filled or empty. New Table is at the top right. **A table that is being played** is darker, below the open ones, with a yellow eye and "Watch"; on an upright phone only the eye. Pictures: `design/phase-10e/list-*`
- **Password:** a small window with the table's name, one box with a lock, and Join. On a phone the keyboard opens at once
- **The table:** the QR code, beside it Copy Link and the host's password box: an open grey lock and "No password", or a closed gold lock and the word. The others only see the gold lock. Below it everyone sits at one long table, each piece of its edge in the player's colour, names underneath. A crown for the host, a chip for computer players, who are dark and grey. Whoever joins comes up from below the table
- **Watchers:** a row with an eye, their small portraits, and a button: "Watch" while you have a seat, "Take a Seat" while you do not. Below the players; on a sideways phone at the right edge. Pictures: `design/phase-10e/table-*`
- The host gets a green Start, the others three moving dots
- **Lost connection:** that portrait turns grey and dark, with a plug beside the name; a chip once the computer plays for them. On your own screen a small window over the dimmed table: a plug, "Reconnecting", three dots
