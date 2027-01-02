# First screen, main menus, gallery, settings, shop

Settled with Wyatt, 29 December 2026. Everything here works in `design/table-prototype.html`; copy how it looks, moves and sounds. Code: `design/feel/main-menus.js`, `front-door-and-room.js`, `gallery-settings-shop.js` and the `.css` files beside them. Pictures: `design/phase-10/`. Rules for playing together: `rules/MULTIPLAYER.md`. Music: `MUSIC.md`.

## The painted backgrounds
`worlds` in `main-menus.js` paints both skies on small canvases that are shown enlarged, so everything stays pixel art. It redraws 16 times a second.
- **Taroker:** purple night, constellations that draw themselves star by star and fade, a falling star now and then, drifting motes that twinkle
- **Warot:** red space with embers rising from below. Every nine seconds a volley of arrows rains down **behind** the characters, far ones small and dark, near ones bigger and brighter. In between, a single arrow
- No flames and no mist: tried and dropped by Wyatt
- **Behind Warot's table** it is the same red space, darker near the bottom, with a volley every 15 seconds. The table itself did not change
- With Effects off, or when the device asks for less motion, it is a still picture

## Before the first screen
"Who is playing?", up to three profiles: `PROFILES.md`.

## First screen
- Split by a slanted line of starlight on one side and fire on the other. Taroker left with Moon, Magician and High Priestess; Warot right with Death, Devil and Chariot, all as table portraits. On an upright phone Taroker is above Warot
- The titles are finished pictures: `public/art/menu/title-taroker.png` and `title-warot.png` (218 x 58 and 170 x 60, enlarged so that every pixel stays a sharp square). Two flat colours inside a bright outline. Do not rebuild them with a font
- **There are no buttons.** The whole side is the button. The side under the mouse wakes up: full colours, characters come up a little (at rest they stand 1.1 u below the edge of the screen, so there is never a gap under them), title grows, the line moves away from it. The other side goes dark
- **Near the line neither side is chosen:** within a tenth of the screen's width to the left and right of it both sides look the same and the music of both games is heard (`nearLine`). A click there still opens the side it lands on
- **"Click to start"** ("Tap to start" on touch screens) covers it the first time, because a browser allows no sound before the first click. That click lights the screen, lifts the characters in and starts the music. Not shown again until the page is reloaded
- **Choosing a side** (about a second, `choose`): the line sweeps across, the characters sink away, the title flies to its new place, the ring opens, the table and your own character rise, the two cards flip in from the sides. Back plays it in the other direction, faster (`split`)

## Main menu, one for each game
- Your own character large behind a table, with a turning ring behind it: a seven-pointed star with stars on it for Taroker, a wheel of swords for Warot. Below it a plate with your name and a small pen. Both open **You**
- Two large Tarot cards: **Singleplayer** and **Multiplayer**. Moon and Sun for Taroker, Death and Chariot for Warot. Singleplayer goes to Taroker's setup screen, or to a small table in Warot, see below
- **Singleplayer and Multiplayer lead to a choice of modes first:** Basic, Decks, and dark ones with a "Soon" band (Wyatt, 1 January 2027). `DECKS.md`, "Modes". Pictures: `design/phase-9/modes-*`
- **Your picture** hangs over the head of your character, on a sideways phone beside the name. It opens You as well
- **Five buttons** with small colored pictures, each in a color of its own: **Gallery, Decks, Stats, Shop, Settings.** In a row along the bottom, on a sideways phone as the pictures show. Pictures: `design/phase-9/menu-*`, `public/art/shop/tabs.png`
- **Top right:** Friends with the number online, Bounties, Leaderboard, and your tickets. On an upright phone in the second row, beside Back. `PROFILES.md`, `SHOP.md`, `STATS.md`
- **Top left:** the version, below it Back. See "Version and change log"
- Windows opened from here are tinted purple or red like the game they belong to
- A new player starts as the **Magician in red**

## Version and change log
Wyatt, 1 January 2027. On the home screen and both main menus, top left: a small framed button with the version and, below it, **the name of the update:** "A 1.0", "New Faces". A click opens **What Is New.**
- **How versions are counted:** the letter is the stage, A for Alpha; B for Beta only when Wyatt says so, once everything is ready. Then the **major** number: an overhaul, with a name of its own. Then the **minor** one: small changes, no name; the button goes on showing the name of the major one. After A 1.9 comes A 1.10
- **Every time something goes online that players can notice, the minor number goes up** and gets its lines in the log. Wyatt decides on major ones and their names
- The log: newest on top, grouped under headings (Profiles, Friends, Bots, Warot, Taroker, Balance Changes, Shop and Bounties, Fixes, Other), one short line for each change, numbers with "was". Minor ones stand under their major one. Words for players, nothing technical. `src/data/changelog.json`, the only place for the version number too
- **A yellow arrow points at the button after every update, until it was clicked.** Remembered for the profile. Somebody new does not see it
- An app that is still open from before says "New version" in the menu and loads it with a click; never in the middle of a game

## Gallery
Every card of that game, under tabs. All of them show from the start; nothing is locked or hidden.
- **Taroker:** Tarots, Alternates (the themed Tarots, a group for each theme that begins with the Burden itself), Rituals (by kind), Constellations (basic, Rising, Ascended, Planets, Anomalies), Playing Cards
- **Warot:** Tarots with their slots, Perks by suit, Playing Cards with the backs in all six colours. Since phase 7 also Spells by element, War Items (plans, orbs, Battlefields that move, banners), Spoils and Packs, with the same pictures and texts as in the game **[assumed]**. All 22 Tarots are there now. A perk that can sit on several ranks shows one of them as an example
- Use the same card components as the game, and the texts from `src/data/`, so nothing has to be kept in two places
- A click shows a card up close over the darkened gallery; things without words on them (Rituals, Burdens) get name and text below. Arrow buttons, arrow keys and swiping go to the next card. A click anywhere else or Escape closes it. Moving art only moves under the mouse and up close
- Cards outside the window are not drawn (`content-visibility`). There are over 100 pictures on some pages

## Settings
For this player on this device only. The game's own rules are on the setup screen. The same window also opens during a game.

| Setting | Choices | Standard |
|---|---|---|
| Music | 0 to 100 | 50 |
| Sounds | 0 to 100 | 60 |
| Private Sounds | Off, On | Off |
| Bot reactions | Off, Pictures, Both | Both |
| New week | Off, Notify | Off |
| Friends online | Off, In the game, Notify | In the game |
| Effects | Full, Calm, Off | Full |
| Speed | Slow, Normal, Fast (0.7, 1, 1.6) | Normal |
| Your cards | Fan, Row | Fan |
| Card size | 70% to 130% | 100% |
| Played hands (Taroker) | how solid they are | solid |
| Sky (Taroker) | Normal, Low, Lowest, None | Normal |
| Planets (Taroker) | Turning, Still | Turning |

**Private Sounds** (Wyatt, 31 December 2026) is for people who sit next to each other with the sound on. On: whatever only you should know sounds the same as everything like it, or makes no sound at all. It does not touch what the other person can see anyway or gains nothing from. Off: sounds may differ. Code: `secret(a, b)` and `inSecret(show)` in `src/ui/feel/sound.ts` (in the prototype `secret` and `hushFor(ms)` in `feel.js`); look for them to find every place.

| | Off | On |
|---|---|---|
| Your gem lands on a lot | a better gem sounds brighter. **A false gem always sounds like a green one,** never like itself | every gem like a green one |
| Gems you are paid or draw | a better gem, a higher note | one note |
| Arming a Mine, Subterfuge, a hidden perk of yours at work | its sound | silent |
| Lamb | a bleat-like pop | the same as any perk |
| Choosing War items, how many you have | rises with the number | always the same |
| Picking up a spell you cannot pay or use | duller | the same |
| Taroker: picking cards | rises with the number of cards | one note |

New sounds have to follow the rule too. Test: play both ways, write down which sounds were asked for, and compare.

Every change works at once. If the app already has one of these somewhere else, both places change the same value.

## Question marks
Wyatt, 31 December 2026. **A small ? beside every setting that needs a word about it,** in both games: in this window, in Taroker's setup screen and in Warot's settings. Pointing at it, tapping it or reaching it with Tab opens a small window: one sentence about what it is, then each choice with what it does. Texts and code: `design/feel/question-marks.js` (`HELP`, by the name on the screen). Pictures: `design/phase-7/question-mark-*`.
- Settings that explain themselves, such as Music or Cards in hand, have none
- The window stays inside the screen, goes above the ? when there is no room below, and closes when the pointer leaves, on a tap elsewhere, when scrolling, and with Escape
- On touch: one tap opens, a second closes. The area to hit is larger than the ? itself. A ? inside a slider's label must not move the slider
- This is the one place for explanations. The rule against instruction text on the tables stays

## Shop
A tent with a shopkeeper and three pages. All of it in `SHOP.md`. Open since 1 January 2027; before that there was only a closed stall.

## You
Name, portrait, the six player colours and "Player Color" or "Card Colors" as before. The part beside them has four pages: **Character, Schemes, Colors, Cards.** Cards: `DECKS.md`, "Golden". "Profile" at the top right: `PROFILES.md`. The same in Taroker's Players page for computer players. Pictures: `design/phase-10f/schemes-*`, `colors-*`.
- **Schemes:** your own character in all 18, with their names. One click puts it on
- **Colors:** your five colours as swatches, below them the **Palette** or the **Color Wheel:** `NAME-COLORS.md`, "Choosing colors for the character". Click one of the five, and that part of the portrait flashes white twice. **Reset** goes back to the look of your player colour
- Under the character: the player colors, then the special name colors you own, then your picture in its frame and your victory banner
- "Player Color" and "Card Colors" also take off colours of your own. Neither is lit while you wear some
- In Character all 22 are shown in the colours you wear
- On an upright phone the portrait stays at the top while the palette scrolls. On phones the name field is only on the first page
- Off: no flashing

## Singleplayer in Warot
The table from Multiplayer without anything about friends: no QR code, link, password, crown or watchers. You on the left, then the computer players, dark with a chip. Pictures: `design/phase-10f/singleplayer-*`.
- **Plus** adds a computer player, up to seven, eight players with you (Wyatt, 31 December). **Minus** on a computer player takes them away; the last one stays. How many there are is remembered on this device, one the first time
- They are new every time: random characters and colours, never yours and never the same twice
- The title is "Warot" with one and "Warot Tournament" from two on (`rules/WAROT.md`)
- **Start** begins. The one who sits there is the one you meet. After a tournament you come back to this table with as many new ones; after a game against one, Play Again goes straight on against somebody new, as before
- Back leads to the main menu

## Computer players at the table
Under each computer player is a plate with its difficulty and its archetype. The host touches it: a window with the portrait, both choices and "Use for every bot". The others see the plates, but they do nothing. The same at Singleplayer's table in Warot. Meaning: `bots/BOTS.md`. Pictures: `design/phase-7b/table-*`, `choose-*`.

## Open tables, and the table
- **Open Tables:** one wide row per table in the host's colour: the host's square portrait, "Sam's Table", the game in small capitals, a gold lock if there is a password, and a small square for every seat, filled or empty. New Table is at the top right. **A table that is being played** is darker, below the open ones, with a yellow eye and "Watch"; on an upright phone only the eye. Pictures: `design/phase-10e/list-*`
- **Password:** a small window with the table's name, one box with a lock, and Join. On a phone the keyboard opens at once
- **The table:** the QR code, beside it Copy Link and the host's password box: an open grey lock and "No password", or a closed gold lock and the word. The others only see the gold lock. Below it everyone sits at one long table, each piece of its edge in the player's colour, names underneath. A crown for the host, a chip for computer players, who are dark and grey. Whoever joins comes up from below the table
- **Watchers:** a row with an eye, their small portraits, and a button: "Watch" while you have a seat, "Take a Seat" while you do not. Below the players; on a sideways phone at the right edge. Pictures: `design/phase-10e/table-*`
- The host gets a green Start, the others three moving dots
- **Lost connection:** that portrait turns grey and dark, with a plug beside the name; a chip once the computer plays for them. On your own screen a small window over the dimmed table: a plug, "Reconnecting", three dots
