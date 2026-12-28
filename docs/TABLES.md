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
  - Touch: press and hold for about a third of a second, then drag. Sliding straight away still looks through the cards
  - Holding a card at the end of a long hand scrolls the hand along
  - Dragging never picks or drops a card's selection
  - The order is kept all round. New cards join after the last playing card. It is only how the hand is shown, so it is kept on the device and is not a game action
- **Two small round buttons**, one at each end, switch parts of the hand on and off: playing cards on the left, Tarots (Taroker) or items (Warot) on the right. They are pixel circles with a small card back inside.
  - They **only show while the fan is raised**. If everything is switched off they stay visible, so there is a way back
  - Moving the mouse from the fan to a button must not drop the fan, and pressing one keeps it raised
  - They stay in the same place when part of the hand is switched off
  - Switching a part off also deselects its cards
- **Touch:** the first tap raises the fan. Sliding a finger looks through the cards. A tap picks a card. A tap elsewhere lowers it.

### Turn, log and panels
- **Whose turn it is:** that player's portrait frame turns white and thicker, with a small diamond beside their name in Taroker.
- **Log button:** opens a list of what has happened, newest at the bottom, with alternating backgrounds. Warot's detailed log is described in `rules/WAROT.md` and shown in `design/warot-phase-5/`.
- **Panels** (log, hand list, discard pile and so on) open in the middle over the darkened game and close with a click outside. Nothing stays open during play.

### Portraits
Players and opponents will later pick a tarot character as their profile, shown like the portraits in a dialogue scene. Keep the portrait frames large and square, and pass the picture in, so a character can be swapped or change expression. For now they are plain silhouettes.

| Shape | Taroker | Warot opponent |
|---|---|---|
| Computer | 14 u | 14 u |
| Phone sideways | 8.4 u | 8.4 u |
| Phone upright | 9.6 u | 11 u |

## Taroker
- **2 to 4 players:** the columns share the width of the table, so they spread out with fewer players.
- **Round and Constellation:** one small, quiet line of text set into the middle of the table's top line, such as "Round 1 · Hydrus". Clicking it opens the Constellation card and its text.
- **"?" button:** opens the list of poker hands, the cards each needs and its bonus.
- **Your piles:** how many cards are left to draw, and your discard pile with its top card showing. Clicking the discard pile shows everything in it. Never show the order or contents of the draw pile.
- **Players** are along the top, above the table: portrait, name, round score and rounds won. Each player has a colour: Ash orange, Vesper teal, Rook pink, you gold.
- **The Constellation on the table** (pictures in `design/constellations/`):
  - The table keeps its own colour. The figure lies in it as a dark shadow, with its outline in the Constellation's colour, both faint. The stars and lines are in the table's own blue
  - The figure is as large as fits, by height or width. `box` in `src/data/constellations.json` says where the figure is on its canvas
  - Only the starry background around the table glows, in the Constellation's colour: soft clouds in a few flat steps of pixels, brightest near the table, with twinkling stars
  - The winner of a round keeps the Constellation. It shows as a tiny card by their portrait in place of a plain marker
- **Cards the Constellation changes** carry a small chip in the hand, blue for a gain and red for a loss.
- **Aiming a Tarot:** picking one that can go on a hand outlines the hands it can go on and dims the others. Click the hand, or drag the card there with the same arrow as in Warot. The Hanged Man aims at a player's portrait. A Tarot that goes "on or with" can instead be picked together with cards and played as part of the hand.
- **Choosing cards** (Magician, High Priestess, Justice, Hanged Man, Sun): the cards lie in the middle over the darkened table. Click one to take it, or click any number to cross them out and press Done.
- **Hands played** sit in a column under their player, on every screen shape, with all the columns visible at once. Each hand has an outline in the player's colour that follows the edge of the cards exactly, with no space between. Its name is centred underneath with its score beside it.
- **Played hands are slightly see-through** (80%) so they do not distract. Pointing at one makes it solid.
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
- **Rituals in play:** yours go at the bottom left. Opponents' go under their names, or on the portrait's lower edge on an upright phone. Everyone's are always visible, and pointing at one or tapping it shows the full card.

## Warot
- **Three lanes** are drawn on the table as columns in slightly different shades, the middle one lightest.
- **The battlefield is the focus:** each player's three cards in a row on their own side, with a gap between. With The World a fourth lane opens on the right, and the lanes stay centred. On an upright phone they get narrower to fit.
- **The opponent's portrait** is at the top centre, with their hand face down behind it.
- **To attack:** click your card, then the card to hit, or drag from your card to it. While dragging, the card stays put and an arrow follows the pointer or finger, snapping to a card it can hit. Letting go on nothing cancels. There is no Attack button. Cards that can be hit get a dashed outline.
- **Use** appears in the middle of a selected card that has an ability.
- **Opening cards:** the table starts empty. One empty lane has a purple dashed outline: the leftmost, or another one the player clicked. Clicking a card in the fan puts it there. Dragging a card to any lane works too.
- **Double tap or double click** a card in the fan to put it in the leftmost free lane.
- **Marks on a card in play:** a shield, a lamb or a bomb in the middle. With two of these the shield goes small to the bottom right, so its number shows. In the corners an eye (the other player can see this card), a moon (Hidden), a mine or a red ! (Taunt).
- **To play a card later:** pick it in the fan, then click an empty lane, or drag it there. On touch, swipe it up out of the raised fan. **To draw:** click your deck.
- **The message in the middle** says whose turn it is, or the round while opening cards are placed. Never instructions.
- **Bottom left:** your items. **Bottom right:** your active Tarots, up to 3, with their perks underneath. The opponent's are at the top left and top right. Pointing at one opens a big window beside it with its ability and each perk. On touch, one tap opens the window and a second tap opens all of that player's Tarots.
- **Use on a Tarot:** pointing at Justice, Death or the Devil shows a red Use button on it with its mana cost as orbs, dimmed when it cannot be used. On touch the button is in the window.
- **Choices:** the perk's name and a Skip button in the middle, a dashed outline on the lanes that can be picked, and hand cards that cannot be picked go dark.
- **Perks used from the hand** (Ranged, Subterfuge, Shield Pack): select the card and the lanes it can be used on get the dashed outline. On a sideways phone the hand lowers after a card is picked.
- **Ask for draw** is a button near Log and Menu. It says "Asked for draw" while yours is on, and turns gold and says "Accept draw" when the opponent asks.
- **Mana** is a row of 4 orbs beside each player's Tarots.
- **A card changed by a perk:** its attack and defense are on small tags at its bottom corners, only when they are not simply its rank. Pointing at it opens a window with the perk and what it does. On touch, hold the card.
- **Decks and lost cards** are to the right of the table. On an upright phone yours are below it, and the opponent's counts are under their name.
- **Menu** is beside Log on a computer and under it on a sideways phone. On an upright phone it is at the bottom left, clear of the opponent's mana. Items from phase 7 go beside it.

## Later
- Phase 3: sounds and animation, described in `docs/FEEL.md`.
- Phase 6: more powerful reveals for Rising, Ascended, Planet and Anomaly Constellations.
- Profiles: tarot characters to choose as a portrait, for the player and for opponents.
