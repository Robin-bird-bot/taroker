# Phase 10b: characters, menus, Warot's head to head, new cards, endings and music

**This goes beside `phase-10.md`, it does not replace it.** You are already working on Cloudflare and playing together from the earlier update. All of that stays as it is there: `ONLINE.md`, the server, the list of open tables, how devices talk, lost connections, tests. Nothing about them is repeated here.

There is no plan to approve, so do not use plan mode. Ask Wyatt questions whenever something is unclear, also in the middle. He wants to test with friends on 30 December; Taroker online matters most.

## When
1. Finish the step of phase 10 you are on
2. Do step 1 below. It takes the place of phase 10's step 2 ("Characters and front door"). If that one is already built, change it to what the documents here say
3. Go on with phase 10 until Taroker works online
4. Then steps 2 to 6 below, one after another. Each is finished and committed before the next begins. **Do not put a new version online while Wyatt and his friends are playing**

## Files
| What | Where |
|---|---|
| First screen, main menus, gallery, settings, shop, table list | `docs/MENUS.md` |
| Music | `docs/MUSIC.md`, `public/audio/music/` |
| Portraits: sizes, movement, coloured edge, names | `docs/TABLES.md`, "Portraits" and "Names" |
| Head to head, endings | `docs/FEEL.md` |
| Jokers and card backs | `docs/PLAYING_CARDS.md`, `public/art/playing/pixel/` |
| Rules for playing together, with small changes | `docs/rules/MULTIPLAYER.md` |
| Pictures for the game | `public/art/portraits/`, `public/art/menu/` |
| Readable code from the prototype | `design/feel/`: `main-menus`, `front-door-and-room`, `gallery-settings-shop`, `warot-head-to-head`, `music`, `portraits`, `endings.css`, and `feel.js` from `endShow` on |
| Screenshots of every screen, three shapes | `design/phase-10/` |

The prototype opens on the first screen. Its friends are pretend: two of them walk in after you make a table, and the lists have a few pretend tables. The password of Noor's Table (Warot) is `tower`; after Start the pretend friend gets ready by themselves. In a game, the Test panel shows every ending.

## Build
### 1. Characters, first screen, menus
- The 22 characters and six colours, the table portraits with their movement and coloured edge, square portraits everywhere else
- What a character does when they play a hand: leaning in, and the little picture that rises. In a multiplayer game everyone sees it
- Names of the computer players, and Warot's new opponent every game (`TABLES.md`, "Names")
- The Magician as the icon in the browser tab
- First screen, both main menus, You, the list of open tables, the password, the table itself
- Gallery, Settings and Shop wait until step 6. Until then leave their buttons out

### 2. New cards
- Replace the picture files. The Joker is an eye now, in both games
- Warot's backs: `back-<colour>.png` in the owner's colour, everywhere a card is face down (`PLAYING_CARDS.md`)

### 3. Warot's head to head
- Before a game and between rounds (`FEEL.md`, "Head to head"). It only shows numbers the game already has: cards left before and after the round, and rounds won. **Add rounds won to the state if it is not there; no rule may use it**
- Online: the Ready step in `MULTIPLAYER.md`

### 4. Endings
### 5. Music
### 6. Gallery, settings, shop

## What this changes for playing together
- There is no Join a Table button on the first screen any more. Multiplayer in a game's main menu shows the open tables **of that game**
- Computer players are called after their Tarot and never have the character of somebody at the table
- Warot waits for both players to be ready: a new message `ready` with the number of the state it was made for, kept in the room so that a reload does not lose it
- In Warot the other player takes the place, name, character and colour of the computer's opponent
- Search both games for texts with Ash, Vesper, Rook, "he" or "his" and build them from the seat. Say "their". A name that is Lovers gets only an apostrophe: "Lovers' cards"

## Write into the project's own notes
`DECISIONS.md`, `ROADMAP.md` and `CLAUDE.md` are not in this package, because you have been writing in them. Please add:

**`CLAUDE.md`, "Where things are":** `docs/MENUS.md` (first screen, main menus, gallery, settings, shop) and `docs/MUSIC.md` (the music and how its parts fit together).

**`ROADMAP.md`:** this phase after phase 10, with the six steps as a list. In phase 8 tick or remove what is done here: menus, win and loss screens, music.

**`DECISIONS.md`,** all from 29 December; they win over older lines about the same thing:
| | |
|---|---|
| Names of computer players | Their Tarot without "The". Taroker: random to start, the player can change name, character and colour. Warot: a new random character and colour every game |
| First screen | Split by a slanted line, no buttons: clicking a side opens that game's main menu. "Click to start" the first time, because sound needs a click |
| Main menus | Singleplayer and Multiplayer as two Tarot cards, your own character behind a table, and Gallery, Shop, Settings. `MENUS.md` |
| Titles | Two flat colours inside a bright outline, chosen from twelve versions |
| Menu backgrounds | Taroker: stars and constellations. Warot: red space, embers and arrows raining down behind the characters. No flames, no mist |
| Warot's table background | The red space with embers. The table itself stays |
| Gallery | Every card from the start, nothing hidden |
| Shop | A closed stall until its own phase |
| Endings | The winner's portrait rises from the glare in Taroker. At the end of a game in both: winner in colour, everyone else grey, the winner's little picture rains down |
| Music | Made for the game. A piece for the first screen, each menu and each table; Taroker's grows with the Constellation. `MUSIC.md` |
| Portraits' edge | A thin edge in the colour of their name, along the shape at the table, as a frame on square ones |
| Warot: head to head | Before a game and between rounds: both characters across from each other, rounds won, cards left ticking up to 30 or down. The score is only for show. In multiplayer both must be ready to go on |
| Jokers, both games | A watching eye with a star in it instead of a skull |
| Warot: card backs | The stone back with a sword in the colour of whoever owns the card |
| Tarot backs, both games | Only the word Tarot, no sword or other picture |

## Test
- Both games still finish: 200 games each by computer players alone
- The first screen, menus, head to head and every window at 1440x900, 844x390, 390x844, 360x640, 768x1024 and 1920x1080, and after turning a phone in the middle of each
- **Head to head:** the numbers match the piles on the table before and after, also after a round nobody wins, with Temperance and with Judgement. Clicking early does nothing. Online: one ready, then the other; both at the same moment; one loses the connection before being ready
- **Card backs:** no face-down card, pile or flying card in the wrong colour, for both players' devices
- Music: every loop three times round without a click or gap; all four layers of Taroker's table stay together after ten minutes; going quickly in and out of menus never leaves two pieces playing. On a phone, watch the memory

## Leave out
Computer difficulty and behavior, anything to buy in the shop, tutorials.

## Done when
Everything above works like the prototype on all three screen shapes, alone and online.

## End report
What was built, a short test list for computer and for phone, assumptions made, then questions.
