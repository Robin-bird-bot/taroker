# The game tables

**Open `design/table-prototype.html` and use it.** It is a clickable sketch of both tables for a computer, a phone held sideways and a phone held upright. Resize the window to switch. Pictures are in `design/tables/`.

Copy its layout, sizes and behaviour. Do **not** copy its rules or bots; those are stand-ins. The real rules come from `src/games/`.

Keep each table in its own components and stylesheet. It receives ready-made data and actions, so the layout can change without touching game code.

## Shared by both games
- **The table is only for what is in play:** the hands played in Taroker, the battlefield in Warot. Your fan, buttons, active cards, piles and the players' portraits all sit off it, on the plain dark background. A raised fan may cover the table's lower edge.
- **Table edge:** plain and quiet. One line with notched corners, and a thinner line just inside it. No studs, stones or corner pieces.
- **One layout per screen shape.** Everything is sized from one unit, `u`, set for each shape:

| Shape | When | Size in `u` |
|---|---|---|
| Computer | wider than tall, 560 px or taller | 144 x 90 |
| Phone sideways | wider than tall, under 560 px | 108 x 50 |
| Phone upright | taller than wide | 52 x 86 or more |

- Changing shape in the middle of a game keeps the game and the selected cards.

### The fan
- Your hand is a curved fan at the bottom centre, overlapped so each card's corner and left side show.
- **At rest it sits low.** It rises when the mouse reaches it and drops when the mouse leaves. The card under the mouse lifts, straightens and grows.
- **Selected cards** stay raised with an outline, and stay behind the card to their right, so the next card's number is never covered.
- Work out which card is under the mouse from the cards' resting places, not from the lifted card. Otherwise cards flicker.
- **Too many cards:** they first move closer together. When the corners would no longer show, the fan shows part of the hand, with arrows at the ends that say how many more there are. The mouse wheel works too.
- **The player arranges their own hand by dragging.** There is no Sort button.
  - The card **stays where it is**, dimmed. It does not follow the cursor
  - A glowing line shows between the two cards where it would go, always at the gap nearest the cursor, and those cards part a little. There is no glow where letting go would change nothing
  - Letting go moves the card there. Letting go well above the fan leaves it where it was. In Warot, taking a playing card out over the table turns this into placing it
  - Mouse: press on a card and move. A press without moving is still a click, which picks the card
  - Touch: see "Phone controls" below
  - Holding a card at the end of a long hand scrolls the hand along
  - Dragging never picks or drops a card's selection
  - The order is kept all round. New cards join after the last playing card. It is only how the hand is shown, so it is kept on the device and is not a game action
- **Two small round buttons**, one at each end, switch parts of the hand on and off: playing cards on the left, Tarots (Taroker) or items (Warot) on the right. They are pixel circles with a small card back inside.
  - They **only show while the fan is raised**. If everything is switched off they stay visible, so there is a way back
  - Moving the mouse from the fan to a button must not drop the fan, and pressing one keeps it raised
  - They stay in the same place when part of the hand is switched off
  - Switching a part off also deselects its cards
- **Touch:** see "Phone controls" below.

### Keys
On a computer, both games:
| Key | What it does |
|---|---|
| A, left arrow | Playing cards on or off, like the left round button |
| D, right arrow | Tarots (Taroker) or items (Warot) on or off, like the right one |
| Space | Goes round: only playing cards, only Tarots or items, both. From nothing at all: both |

- They work at any time during a game, also while others play. Cards that go away are no longer selected. A soft flick, and the round buttons change with them
- They do nothing while a window, the altar, a reveal, an ending, a choice of cards, the head to head or the tournament board is open. "Click to continue" keeps Space and Enter for itself
- A text box keeps its letters. Holding a key does not repeat. Together with Ctrl, Cmd or Alt they do nothing
- A button that was clicked with the mouse gives up the keyboard, so that Space does not press it again. Someone who walks through the buttons with Tab can still press them with Space
- Nothing on screen explains the keys

### Turn, log and panels
- **Whose turn it is:** a white outline round that player's table portrait. In Taroker also a small diamond beside their name, everyone else dimmed, a light along the table's edge and the words in the box by the buttons: see "Taroker: whose turn, and what the others do" in `FEEL.md`.
- **Log button:** opens a list of what has happened, newest at the bottom, with alternating backgrounds. Warot's detailed log is described in `rules/WAROT.md` and shown in `design/warot-phase-5/`.
- **Panels** (log, hand list, discard pile and so on) open in the middle over the darkened game and close with a click outside. Nothing stays open during play.

### Portraits
Every player, person or computer, is one of the 22 Tarot characters. Wyatt settled the pictures on 29 December 2026; do not redraw them. Players can change their colours, see "Your own colours".

**Table portrait:** used in the game itself and wherever someone sits at a table. Chest and up, no border. It wears the player's colour, like the square one. In the picker each player can choose "Card Colors" instead, for themselves and for each computer player; everyone at the table sees that choice. It stands behind the top edge of the table (Taroker) or battlefield (Warot), with its lower edge exactly on the table's edge.
- `public/art/portraits/table-sheet.png`: a column per character, 0 to 21, and 28 rows of 102 x 88. Four rows for each colour, in the order of the square sheet: as on the card, blue, red, yellow, green, purple, gray. Within a colour: body, head, two rows of loose parts. Empty where a character has fewer parts. In the colours of the card also as single files: `table/NN-name.png` (whole), `-body`, `-a`, `-b`, `-c`
- **Movement:** the body stands still. The head goes up one pixel of the picture and back every 3.8 seconds. The loose parts (hands, wings, flames, staffs, scales, the Tower's crown) go up one, two, one and back, every 3.2 and 3.6 seconds. In steps, never gliding. Every player starts at a different moment. Move by whole screen pixels, otherwise thin lines show between the parts. Off when the device asks for less motion
- Sizes: height 16.76 u on a computer, 9.95 u on a sideways phone, 11.2 u on an upright one (11.9 u in Warot). Width is 102/88 of that
- **When someone plays a hand** they lean in: the whole portrait goes down behind the table's edge by 1, 3, 5, 6, 6, 5, 3, 1, 0 of its own pixels, one step every 62 ms, cut off at the edge. A little picture of their own pops up beside them, rises to the top of the portrait in about a second and a half, and fades in four steps. Seven small squares fly up with it. `emote` in `design/feel/portraits.js` has every number
  - In Taroker when a hand lands on the table, for every player. In Warot when the other player lays down a card
  - `public/art/portraits/emblem-sheet.png`: 22 columns of 21 x 21, or single files in `emblems/`. Always in the colours of the card, so they stand out from the player's colour
  - The Fool a dog, Magician infinity sign, High Priestess her moon crown, Empress pomegranate, Emperor ram, Hierophant keys, Lovers heart, Chariot ball of fire, Strength lion, Hermit lantern, Wheel wheel, Justice scales, Hanged Man upside-down smile, Death skull, Temperance drop, Devil trident, Tower lightning, Star star, Moon crescent, Sun sun, Judgement music notes, World globe
  - On an upright phone it rises on the side with more room, elsewhere on the left, because name and score are on the right. No sound of its own. None of this when the device asks for less motion
- A Burden's picture (`burdens/face-*.png`) only shows on the character's body: cut it with the shape of the portrait

**Square portrait:** 48 x 48, for menus, the ritual circle, the screen where Burdens arrive, and endings.
- `public/art/portraits/square-sheet.png`: a column per character and seven rows: as on the card, blue, red, yellow, green, purple, gray. Single files: `square/NN-name-colour.png`
- It always has the player's colour. "As on the card" is for places without a player

**Your own colours** (Wyatt, 30 December 2026). In the game: `src/ui/table/looks.ts` (which colours), `painted.ts` (painting), `src/data/skins.json` and `public/art/portraits/skins.png`. Prototype: `design/feel/portrait-colors.js`. Pictures: `design/phase-10f/colors-*`, `schemes-*`, `all-schemes.png`, `two-color-bots.png`.
- **Five slots,** the five colours of the card, the largest part of the portrait first. Shadows belong to a slot and follow it. They are used in the table portrait and in the square one, everywhere
- **Palette:** 180 colours, a rainbow from left to right with light on top and dark below, 15 hues and 5 rows of muted ones (sand, brown, sage, slate, gray), 9 shades each. 105 are colours Wyatt used on the cards, the rest fill the gaps
- **Schemes:** Royal, Midnight, Ocean, Frost, Mint, Forest, Ember, Sunset, Autumn, Gold, Rose, Candy, Galaxy, Witch, Coral, Bone, Raven, Blood. Each has a main, a second, an accent, a pale and a dark colour. `tailor` cuts it to the character: dark parts stay dark, pale parts pale, the largest part gets the main colour unless it is a dark one. Changing the character keeps the scheme
- **Computer players** mostly wear one colour, as before. Two in five have a second one on their next largest part: blue with green or gray, red with yellow or gray, and so on (`DUO`)

**Colours for names, frames and hands:** blue `#5b9bff`, red `#ff5648`, yellow `#f2b632`, green `#63c83e`, purple `#a583ff`, gray `#cfcfd8`. Nobody shares a colour. Choosing one that a computer player has swaps the two.

**The coloured edge:** every portrait has a thin edge in the player's colour. At the table it follows the shape of the character, one pixel of the picture wide, left, right and on top, not along the table. Square portraits have a frame. Whoever's turn it is has a second, light edge (`#fbf1de`) around the first; whoever a Tarot can be aimed at a violet one (`#d9a7ff`). None in the picker's 22 small squares.

### Names
- **Computer players are called after their Tarot, without "The":** Tower, World, Magician. High Priestess is Priestess and Wheel of Fortune is Wheel, so all fit in 12 letters. The old names Ash, Vesper and Rook are gone
- **Taroker:** three random characters, never the player's own and never the same twice, in yellow, green and blue. New ones every time a game is set up, except where the player chose. On the Players page the player can change the character, the colour and the name of each: the name is a text box that shows the Tarot's name until something is typed. Choices are remembered; Reset goes back to random
- **Warot:** someone new in every game: a random character other than the player's and the last one, in a random colour other than the player's. The player cannot choose
- The player starts as the Magician in red. Texts about others say "their"
- `PL`, `FOE`, `rollBots`, `newFoe` in `design/feel/portraits.js`

**Icon in the browser tab:** the Magician, without a background. `public/favicon.ico` and `icon-32.png` are see-through. `apple-touch-icon.png`, `icon-192.png` and `icon-512.png` are for the home screen of a phone and have the dark purple of the menus, `#1c0f42`. Replace whatever `index.html` points to now:
```html
<link rel="icon" href="/favicon.ico?v=2" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/icon-32.png?v=2">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2">
```

## Taroker
- **2 to 4 players:** the columns share the width of the table, so they spread out with fewer players.
- **Round and Constellation:** one small, quiet line of text set into the middle of the table's top line, such as "Round 1 · Hydrus". Clicking it opens the Constellation card and its text.
- **"?" button:** opens the hand guide, see `UI.md`.
- **Eye button:** a small window over the table, so you see what you change: how solid played hands are, how strongly the Constellation shows (Normal, Low, Super low, None), planets turning or still, and on phones the fan size. Remembered on the device.
- **Your piles:** how many cards are left to draw, and your discard pile with its top card showing. Clicking the discard pile shows everything in it. Never show the order or contents of the draw pile.
- **Players** are along the top, above the table: portrait, name, round score and rounds won. Each player has a colour, see Portraits. Beside the portrait: name and score, the stars, then the Rituals in play, one under the other. On an upright phone name, score and stars are above the portrait, with Rituals on the left and Burdens on the right of the gap between them.
- **The Constellation on the table** (pictures in `design/constellations/`):
  - The table keeps its own colour. The figure lies in it as a dark shadow, with its outline in the Constellation's colour, both faint. The stars and lines are in the table's own blue
  - The figure is as large as fits, by height or width. `box` in `src/data/constellations.json` says where the figure is on its canvas
  - Only the starry background around the table glows, in the Constellation's colour: soft clouds in a few flat steps of pixels, brightest near the table, with twinkling stars
  - Rounds won are three small stars beside the score that fill in one at a time. Pointing at them, or tapping, opens a small window with the Constellations they were won under
- **Cards the Constellation changes** carry a small chip in the hand, blue for a gain and red for a loss.
- **Aiming a Tarot:** picking one that can go on a hand outlines the hands it can go on and dims the others. Click the hand, or drag the card there with the same arrow as in Warot. The Hanged Man aims at a player's portrait. A Tarot that goes "on or with" can instead be picked together with cards and played as part of the hand.
- **Choosing cards** (Magician, High Priestess, Justice, Hanged Man, Sun): the cards lie in the middle over the darkened table. Click one to take it, or click any number to cross them out and press Done.
- **Hands played** sit in a column under their player, on every screen shape, with all the columns visible at once. Each hand has an outline in the player's colour that follows the edge of the cards exactly, with no space between. Its name is centred underneath with its score beside it.
- **Played hands are solid.** The eye button can make them see-through; pointing at one then makes it solid.
- **The Constellation picture always lies under the hands,** in a layer of its own. Hand names and points have a dark edge so they read on any picture.
- **From Rising up the table has its own border,** see "Borders" in `rules/CONSTELLATIONS.md`.
- **Tarots are part of the hand they are played with.** You select them together with the playing cards, and they show at the right end of that hand, at the same height as the other cards. They are not shown anywhere else.
- **Computer:** hands are the same size from the first one, small enough that three fit in a column. They only get smaller if a player has more than three.
- **Phones:** hands are always small, and **the score is what stands out**. All the columns scroll up and down together inside the table, and the newest hand scrolls into view. Upright, the score sits on its own line under the name.
- **Click a hand** to bring it to the middle, large, over a see-through dark background. Below it is a list: each card, anything added to it and by what (such as "9 +3 The Star"), its score, then each Tarot with its text, the bonus and the total. Clicking a card or its line turns both gold. Click outside or press Escape to close. No instructions on screen.
- **Your controls** are at the bottom right: the name of the selected hand and any Tarots going with it, then small Play and Discard buttons, with symbols for how many of each are left. Cards can change those numbers, so draw up to five symbols, and past that show one symbol and a number. **Each discard symbol is one discard turn**, however many cards are discarded in it. On an upright phone they sit between the table and the fan, where a raised fan does not cover them.
- **Never show the score before a hand is played.** Name only.
- **If the cards could be more than one hand,** show every name. The highest scoring one is highlighted and is what gets played. Clicking another chooses that one instead. Changing the cards goes back to the highest.
- **Rituals** are only played at the start of a round, so they are **never in the fan**. A "Rituals" button with a count opens the ones you are holding, to read and plan around.
- **How a Ritual is shown.** While choosing: only the item, with a glow. On the altar: only the item. In play: a plain square card, `public/art/rituals/sq-<type>.png`, with the item filling it. A rank, suit, or attached Tome or Potion sits in its corner.
- **Up to 5 to choose from,** more with Sigil of Rituals. A row on a computer, columns above a smaller altar on a sideways phone, a list on an upright phone. A small x on each throws it away, after a second click on "Throw away".
- **Points that belong to no hand** (Magic, the Phoenix, Ice, Monsters) show under your hands as the item and a number.
- **Sigil of Decksight** adds two see-through cards after your own. They cannot be picked or moved.
- **At the altar** your fan and the Constellation's effect stay visible, because both decide which Rituals are worth playing.
- **Card powers** (from Tomes, Sigils and Bounties): select a card that can do something and a small button with that Ritual's picture shows above the hand's name.
- **Rituals in play:** yours go at the bottom left. Opponents' go under their names, on an upright phone in a row below the score, never over the portrait. Everyone's are always visible, and pointing at one or tapping it shows the full card.

## Warot
- **Three lanes** are drawn on the table as columns in slightly different shades, the middle one lightest.
- **The battlefield is the focus:** each player's three cards in a row on their own side, with a gap between. With The World a fourth lane opens on the right, and the lanes stay centred. On an upright phone they get narrower to fit.
- **The opponent's portrait** is at the top centre, with their hand face down behind it.
- **To attack:** click your card, then the card to hit, or drag from your card to it. While dragging, the card stays put and an arrow follows the pointer or finger, snapping to a card it can hit. Letting go on nothing cancels. There is no Attack button. Cards that can be hit get a dashed outline.
- **Use** appears in the middle of a selected card that has an ability.
- **Opening cards:** the table starts empty. One empty lane has a purple dashed outline: the leftmost, or another one the player clicked. Clicking a card in the fan puts it there. Dragging a card to any lane works too.
- **Double tap or double click** a card in the fan to put it in the leftmost free lane.
- **To play a card later:** pick it in the fan, then click an empty lane, or drag it there. On touch, see "Phone controls". **To draw:** click your deck.
- **The message in the middle** says whose turn it is, or the round while opening cards are placed. Never instructions. Nothing at all while War items are chosen.
- **Bottom left:** your three spell slots, above the button for Taroker; theirs are at the top left, as backs. Empty slots are left out, and the tomes move up to the first place. Four with the Hierophant; on an upright phone they are then smaller, so that nothing beside them moves. Its charges are small gold diamonds at the lower edge of each tome. **The hand only holds playing cards:** no items and no empty item cards. **Bottom right:** your active Tarots, up to 3, with their perks underneath. The opponent's are at the top left and top right. Pointing at one opens a big window beside it with its ability and each perk. On touch, one tap opens the window and a second tap opens all of that player's Tarots.
- **Use on a Tarot:** pointing at Justice, Death or the Devil shows a red Use button on it with its mana cost as orbs, dimmed when it cannot be used. On touch the button is in the window.
- **Choices:** the perk's name and a Skip button in the middle, a dashed outline on the lanes that can be picked, and hand cards that cannot be picked go dark.
- **Perks used from the hand** (Ranged, Subterfuge, Shield Pack): select the card and the lanes it can be used on get the dashed outline. On a sideways phone the hand lowers after a card is picked.
- **Mana** is a row of 4 orbs beside each player's Tarots.
- **Numbers on perk cards** have no box behind them. A setting for easier reading, off by default, puts them on a dark box with a gold edge and in lighter colours (`.pbox` in the prototype).
- **A card changed by a perk:** its attack and defense are on small tags at its bottom corners, only when they are not simply its rank. Pointing at it opens a window with the perk and what it does. On touch, hold the card.
- **Decks and lost cards** are to the right of the table. On an upright phone yours are below it, and the opponent's counts are under their name.

- **Eight player colours:** teal `#2fd0bb` and pink `#ff86cf` are new. Portraits in them are painted from `skins.png` (`skins.json`, places 7 and 8 of `k`), backs are `back-teal.png` and `back-pink.png`
- **Plans and orbs at work** lie at the edge of the table on their owner's half, 72 x 72 pictures. A click says what they do; Morphing is used that way. Necrosis shows how many are left, orbs show the rank
- **A Battlefield** covers the half it was played on, or the whole table, edge to edge and moving. Cards, lanes and numbers stay readable: brightness of the ground at most half of a card's
- **Banners** stand on poles beside their owner, 72 x 116 drawn: the rival's next to their character and cards, yours next to your cards and hand, first left, second right, third behind the first. With four or five lanes they stand at the character's shoulders and at the ends of your hand, smaller. On an upright phone between the rows, at the right. Small diamonds say how many rounds are left

## Later
- Phase 3: sounds and animation, described in `docs/FEEL.md`.

## Phone controls
Wyatt's scheme, the same in both games. It applies whenever a finger is used, whatever the screen size. A mouse keeps its own controls.
- **Look through the hand:** hold a finger on the fan and slide. Letting go leaves that card in focus, large and readable, with the fan still up. A tap elsewhere lowers the fan.
- **Taroker, select:** tap the card in focus, or drag any card up out of the fan. It moves to a **row above the fan** that shows everything selected, right above the hand's name and the Play button.
- **Taroker, unselect:** tap a card in the row, or drag it back into the fan. Where it is dropped is its new place in the hand, and that is also how cards are put in order on a phone.
- **Warot:** with a card in focus, tap an open lane, or drag the card out to a lane. All open lanes light up while a card is in focus.
- **Confirm:** in Warot the card waits in its lane with a Confirm button beside it. Tapping another open lane moves it there, tapping the waiting card takes it back. Taroker's Tarots that are aimed at a hand or a player also wait for Confirm. Playing a hand needs none: Play already is one.
- **Sideways phone, Warot:** the raised fan would cover your own lanes, so when the finger lifts the fan drops back down and only the card in focus stays up.

## Rituals: places, drawing, and the window
- **Places open one at a time:** 1 Ritual may be in play in the first round of a game, 2 in the second, 3 from the third on. It holds for every player and starts again with a new game. Round 1 opens the middle place, round 2 the left and middle. A closed place has a chained lock (`rituals/lock.png`). When a new one opens, the lock shakes, snaps and bursts.
- **New Rituals are drawn face down.** Each shows its kind's icons flicking past (`rituals/kinds.png`, 6 frames of 48 x 48: tome, potion, sigil, relic, bounty, misc). A click or tap slows the icons down until they stop on the right kind, then the item bursts out in its own colour and its text is typed out in that colour, in under a second, and cools to white. Rituals the player already held are simply there from the start, open.
- Begin opens whatever is still closed. A second press starts the round. With effects off, everything is open at once.
- **The icons are Wyatt's own** (`design/source/ritual-kind-icons.png` and `-2.png`), all in white (`rituals/kinds.png`).
- **Waiting items float.** Each item in the row moves up and down by about 3% of its size and sways by up to 3 degrees, at its own pace (4.3 to 5.1 seconds). It stops under the pointer. Items already set on the altar stand still.
- **Everyone chooses at once.** Nobody sees another player's choice before their own is made. The server must not send other players' Ritual choices to a player who has not pressed Begin.
- **The ritual circle** (`rituals/circle.png`, 24 frames of 184 x 104, and `rituals/orb.png`, 24 frames of 48 x 48) always shows after Begin. While anyone is still choosing you wait there. The players sit round it, you in front. Dots blink over a player who is still choosing, and their portrait is dim. A choice rises out of the portal as a white shape, takes its colours, shows its name, and flies to its owner. When a player is ready their portrait lights and a line of light in their colour runs into the circle. Hovering or tapping an item at the circle shows its text. When all are ready the circle flares and the table returns. If nobody is still choosing, the circle is skipped.
- **Then the effects run**, player by player in turn order from the dealer. Tome of Morphing chooses its Potion here; with none to copy it returns to the hand.
- **What everyone picked:** when all have chosen, each player's new Rituals fly to the middle with the player's name, one player after another, and go back. A click skips it. So a player who was the last to choose sees it too.
- **Behind the circle** small stars twinkle, drawn by the same code as those around the table, in violet.
- The prototype (`design/feel/taroker-ritual-circle.js`) invents the other players' choices and times, and always leaves one player choosing so that the circle can be seen. The real game must use the real times.
- **The window.** Whenever a Ritual or a Tarot waits for a choice, a window shows its picture, its name and what to choose. It sits where it covers none of the things to choose from, and closes with the choice. The words are in the prototype (`using(...)`).
- **Pictures** are centred on their cards. On the altar they stand on their feet instead.

## Themes and Burdens
Pictures: `design/phase-6b/`.
- **Choosing themes:** five banners at the start of a game, any number on or off. An unlit one is grey. The last choice is remembered. Pointing at a banner, or tapping it, opens a window with what the theme is about and what its Burden does. Three and two in a row on an upright phone.
- **A themed Tarot** looks like the others, with its own moving layer, its text, and under it the Burden and its stacks, such as "Burned x2".
- **On a card in the hand or on the table:** a layer over the card (`burdens/card-*.png`, 16 frames, 1.28 seconds) and one small chip with everything Burdens add or take. A card with several shows all layers.
- **On a player:** a layer around the edge of the portrait (`burdens/face-*.png`). With several they take turns every 2.6 seconds. Under it a badge for each Burden with its stacks, and the chosen suit for Sanguine.
- **The window:** pointing at a card or a portrait says what is wrong with it, with the real odds for that player's stacks. On touch: hold a finger on it, or slide over the hand.
- **The buttons beside the raised hand** also switch between the fan and straight rows (see "Both games: hand layout" in `DECISIONS.md`).

## Setting up a game
Rules and limits: `rules/SETUP.md`. Pictures: `design/phase-6c/setup-*.jpg`.
- Six wide windows over a quiet starry sky, each with its title on the left and pictures on the right. Players shows as many portraits as there are players, Game Rules as many stars as victories (up to five)
- Each window has a dark tint of its own colour with a brighter outline. **Ready** is filled with its bright colour and has no picture
- A page opens as a solid window: Back in the top left corner, title in the middle, Reset on the right. The page scrolls inside the window; Back and the title stay
- On the Tarot and Ritual pages one line at the bottom says what the card under the pointer, or the last one touched, does
- **Seven or more Rituals at the altar:** two rows on a computer with the words beside each. Four columns that scroll on a sideways phone. The list closes up on an upright phone
- **Turn timer:** a thin bar right above the box over Play and Discard, or above Begin at the altar

## Menus and the table with friends
See `MENUS.md` and `rules/MULTIPLAYER.md`.
