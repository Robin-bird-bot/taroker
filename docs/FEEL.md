# How the game feels

Wyatt wants playing a hand to feel exciting, like Vampire Survivors: quick, loud, and bigger every time you do something better. **Open `design/table-prototype.html`, press Test, and try each hand with the sound on.** Match its timing, effects and sounds. The code is in `design/feel/feel.js` and can be reused; it has no libraries and no sound files.

## Rules for all of it
- **Decoration only.** The engine finishes the move first and hands over the result with its scoring breakdown. The show plays it back and never decides anything.
- **Never show a score before the hand is played.**
- **A tap anywhere skips to the end** of your scoring show.
- **Nothing blocks the game.** Leaving, rotating the phone or starting a new game in the middle of a show stops it cleanly.
- Pixel style: square particles, stepped motion, flat colours, no blur.

## Scoring your hand
1. The other hands dim. The hand's name lands in the middle of the table, with a total of 0 below
2. The cards fly up from the fan one after another and **thud down**. As each one lands:
   - a rectangular ripple spreads out from under it, in its suit's colour
   - the table shakes a little, a bit more with each card
   - its points are added and the total grows
   - the thud has a note in it, higher for each card, and the gaps get shorter
3. Each Tarot that changes the score takes its turn, with its own sound. The cards it changes jump and show what they gained
4. The bonus slams into the total
5. The finish, which depends on the hand
6. The cards shrink into their place in your column, and your round score rolls up

| Hand | Colour | Finish | About |
|---|---|---|---|
| High Card, Pair | white | a small thud | 1.2 s |
| Two Pair, Three of a Kind, Straight | teal | a coin sound | 2 s |
| Flush, Full House | gold | slam, shake, ring, short fanfare | 3 s |
| Four of a Kind | orange | all that, plus turning rays | 3.3 s |
| Straight Flush | pink | all that, plus one flash, falling suit marks, colours cycling | 4.4 s |
| Royal Flush | pink | the biggest of everything, plus two side bursts | 5.5 s |

Small hands stay quick so turns do not drag.

## Everything else in Taroker
- **Looking through the fan** (both games): every card the pointer or finger passes makes a short, soft flick with a note, low on the left and high on the right, so running across the hand sounds like fanning a deck
- **Picking cards:** a soft note that rises with each card. When the selection becomes Two Pair or better, a short chime and a nudge of the hand's name
- **Discarding:** the cards spin over to the discard pile one after another and the pile grows as each lands. Then new ones are drawn
- **Opponents:** see "Taroker: whose turn, and what the others do". Big hands still get a slam
- **Winning a round:** the winner's portrait bursts in their colour and their round marker drops in, together with the ending below

## Taroker: whose turn, and what the others do
Code: `design/feel/turns-and-keys.js`. Pictures: `design/phase-10c/`. All times at normal speed.

**Whose turn** (`turnLook`, `whose`), from the first turn of a round until its last hand is on the table:
- Everyone else's portrait goes dark (brightness 50%, colour 80%). Names and scores stay as they are
- A light in the player's colour lies on the table's top edge under them, 1 u high, glowing down onto the table and slowly breathing
- The box above Play and Discard says "Your turn" or "Tower's turn" in that player's colour whenever no cards are picked. On your turn it has a light frame. A long name makes the letters smaller, never cut off
- Your own cards are dimmed while others play, and bright again as soon as you raise them to look

**It comes round to you** (`yourTurn`): "Your turn" lands across the middle of the table on a dark band with two lines in your colour, 1.25 seconds. Two bells, and a wave goes through your cards from left to right. **Nothing waits for it:** you can already pick cards. Not when nobody else played in between.

**What the others do.** Same for computer players and people:
1. **The hand comes up:** the backs of their cards rise from behind the table's edge in front of their portrait, a little fan in as many cards as they hold, each with an edge in their colour. Card width 27% of the portrait's width
2. **Thinking:** a computer player waits 0.33 to 0.65 seconds here, on top of the thinking time below if you have that. One time in three it raises a card and puts it back
3. **Picking:** every card they pick rises out of the fan, one after another, 95 ms apart
4. **Discarding:** the picked cards tip over and fall behind the table's edge, spinning, face down. A small sign "Discard" in their colour, 0.95 seconds. New cards come up from below. What was thrown away is never shown
5. **Playing:** the picked cards leave the fan one by one, 88 ms apart, fly to their place in 0.3 seconds, turn over on the way, grow a little in the air and land with a knock. A hand played face down does not turn over. Then the hand's name and score as before. On phones the table first scrolls to where they will land
6. **Done:** the rest of the fan sinks behind the table
- "No hand" on the same sign when they cannot play
- A computer player's turn takes about 3 seconds, a second more for each discard, and longer when they use a Tarot
- Calm: the same. Off: no fan and no sign on the table, the hand simply appears; dimming, light and the box stay

## Constellations and Tarots
Open the prototype, press Test, and choose any Constellation or Tarot. The code is in `design/feel/tarots-and-constellations.js`, with its pictures in `sprites.js`. Pictures of every Tarot are in `design/tarots/`.

**The reveal**, 4 to 5 seconds, once a round, before anyone draws. A tap skips it:
1. The screen goes dark. The stars appear one at a time, each with its own note
2. Lines join them
3. The figure glows into view, then the name lands and the effect shows under it
4. It shrinks into the table and the background takes its colour

Keep it simple. This is for the Basic ones; the others are described below, under "Taroker: the rare Constellations".

**Tarots.** Each has its own short animation, 1 to 3 seconds before any choice. Do not slow them down.

| Tarot | What happens |
|---|---|
| Fool | A puff of multicoloured smoke, and a Joker stands where he was |
| Magician | Four cards circle a pink fire. One is kept, the others burn |
| High Priestess | Her crescent rises in a turning circle of blue magic. Three cards take shape out of the light |
| Empress | Flowers open on Queens. Thorned vines grow over number cards and drag them down |
| Emperor | A crown drops on each King. Number cards only show what they lose |
| Hierophant | Rays of light on the Swords |
| Lovers | Hearts drift in and burst on the Pentagrams |
| Chariot | A wheel rolls across and jolts every Cup |
| Strength | A lion's head in the middle of the hand. His eyes catch fire, he roars, and the other Tarots are blown off |
| Hermit | Everything goes dark but his lantern |
| Wheel of Fortune | A wheel spins and clicks to a stop |
| Justice | Scales tip as rivals' cards slide over |
| Hanged Man | A rival's top five cards hang upside down, then swing upright |
| Death | A scythe sweeps across and leaves one more discard turn |
| Temperance | A long wave of pink and orange water sweeps in and curls into a whirlpool. Two Tarots spin up out of it |
| Devil | The face cards are thrown on and the hand goes up in green and yellow fire |
| Tower | Lightning strikes the draw pile and throws out two cards |
| Star | Comets land on the Wands |
| Moon | A moon rises far across the table. Its light reaches over to the hand, which goes colder for each suit in it |
| Sun | A flare burns one rank out of every hand |
| Judgement | A deep, foreboding horn. The table tears open under each card, and hands reach out of the holes and pull the points out |
| World | A ring of light runs round the table, and its owner's matching cards light up |

- **Used on a hand:** an arrow from the player to the hand, the card flies over, a light tap, then its animation. A rival's arrow is red and shows for about half a second first
- The score counts to its new number while the effect happens, and always ends on the number from the rules
- With effects off, the result appears at once

## Taroker Rituals
Code: `design/feel/taroker-rituals-altar-and-entrances.js` and `taroker-rituals-effects.js`. Pictures: `design/rituals-phase-6a/`, and the newer `design/phase-6b/`, which wins where they differ.

- **The altar.** The table darkens and a stone slab rises with a rumble and lands with dust. The Rituals to choose from drop in one by one. Each is only the item, with a glow of slowly turning rays in its colour. Placing one lights the next candle. The Constellation's effect is carved into the stone's edge, and your fan stays in view.
- **Entrances,** one after another once Begin is pressed. The item then flies to its square card at the bottom left.

| Type | Entrance |
|---|---|
| Potion | The bottle lifts, tips over and is drunk in three gulps. Its colour runs down into your cards |
| Tome | The book rises and falls open, its pages turn, and the ranks it is about lift off the paper |
| Relic | Falls out of the dark, slams down and cracks the stone. The screen shakes |
| Bounty | Hot wax drips and pools, a brass stamp slams into it, and the seal is left glowing until it cools |
| Sigil | Burns itself into the stone, white hot, inside a ring of runes, then cools |
| Linen Wraps, Shovel, Map | They wrap the Relic, dig three times, or unroll to an X, before the other card's own entrance |

- **Sigils always smoke.** `smoke-<id>.png` holds 24 frames of 72 x 100 side by side, and its bottom 72 rows sit exactly over the picture. 2.6 seconds a loop, no blending between frames.
- **The glow** is `glow.png`, 12 frames of 112 x 112, white. Use it as a mask over the Ritual's colour. 1.9 seconds a loop.
- **When a Ritual does something** its square card swells and flashes with a ring in its colour. In the scoring show its name appears above the hand, and what it adds pops up like the Constellation's does.
- **A card that changes** (Scouting, Nobility, Shapeshift, Shifting, Cardsmith) arrives with its old face, then turns over with a burst in the Ritual's colour. The player always sees what it was.
- **Monsters:** the book jumps from low card to low card and bites each one. **Attraction:** a stream of sparks, the card shakes, then snaps across. **Nightmares, Antisuit, Antirank, Traitors:** the cards lift out of the hand and burn.
- **With effects off or reduced motion** the smoke and glow stand still and the entrances are skipped.

## Taroker: the ritual circle, themes and Burdens
Code: `design/feel/taroker-ritual-circle.js`, `taroker-burdens.js`, `taroker-themed-tarots.js`.

- **New Rituals:** white icons flick past (120 ms each), slow down on the right kind, then the item bursts out in its colour and its text types itself in under a second.
- **A new place on the altar:** the lock shakes, snaps, drops and throws sparks.
- **The circle:** it opens with a rumble, the portal swells, the players step in one by one. A light runs round the runes and the star turns the other way, one loop in 4.8 seconds. The portal bobs. A Ritual comes out as a white shape, takes its colours, hangs there with its name for about 0.8 seconds (0.4 when several are waiting), then flies to its owner. When all are ready the circle flares, the portal shrinks and bursts, and the table is back.
- **A bounty entering play** takes about 2 seconds: four drops of wax, the stamp, the seal glowing and cooling.

**A themed Tarot's entrance:** the card flies to its hand, its theme breaks out over it, then it does what it does.

| Theme | Entrance |
|---|---|
| Fiery | Flames climb around the card and sparks fly up |
| Celestial | Stars light one by one and lines join them into a constellation |
| Corrupted | A vortex opens and tentacles with glowing suckers reach out of it |
| Plagued | Ooze swells around the card, drips and splashes |
| Hexed | A wheel of runes turns under the card and glyphs fly out |

**Receiving Burdens,** once after the round, everyone together: the table goes dark, the portraits come up, the banner of each new Burden rolls down above its player, the Burden crawls down out of it and closes around the portrait with a slam. "Blocked" if a Sigil stops it. Several Burdens come one after another. Before that, every Burden already there loses a stack with a small "-1" over its badge.

**When a Burden strikes,** at the start of a turn:

| Burden | What happens |
|---|---|
| Burned | Fire climbs up the card. If it is left, it flares, crumbles to ash and stays black |
| Blind | The card goes dark and an eye opens over it |
| Sanguine | A tentacle whips from each card of the suit to the cards beside it |
| Infected | A splash of ooze, and a glob that arcs over to the next card when it spreads. Three stages, worse as it loses more |
| Cursed | The card bursts into runes and a different card stands there |

**Winning:** light gathers, the new star fills and glows, and a copy flies to the stars beside the winner's name. If another player wins it says "Tower won the round" in that player's colour, with the same glare.

With effects off or reduced motion: no floating, no circle animation (players and their Rituals simply appear), and Burdens are shown but do not move.

## Taroker: the rare Constellations
Everything about looks and sound is in `rules/CONSTELLATIONS.md`, under "Look". The main points:

- **One big moment.** The sky darkens, the thing arrives, and it lands together with the biggest note. After that nothing hits again: title, name, tier and text fade in slowly without a sound
- **It grows with the tier.** Rising is gold and a light choir. Ascended is a full moon, the whole choir and an organ. Every Planet and Anomaly has a reveal and a piece of music of its own
- **Music:** `public/audio/constellations/`, one file per cue. The Planets and Anomalies all start with the darkness and land 3.0 seconds in. Load a file when its Constellation has been drawn, not all at the start. Skipping fades it out in a fifth of a second
- **Afterwards** the table keeps a calmer version of the same scene, about 12 to 20 pictures a second on a canvas a third of the screen's size, never smoothed. Draw nothing while the page is hidden
- **The border** draws itself round the table from the top middle, then light runs along it
- **Skipping:** a click or tap anywhere jumps to the end of any reveal, the simple ones too, and of the Ritual show
- **Calm effects:** no shake or flash, the scene moves slowly. **Off or reduced motion:** a still picture, and the still card

## Warot
- **Picking one of your cards in play:** it lifts off the table and floats over its shadow, tilting slowly round in one smooth, even circle of about 5 degrees
- **The arrow:** goes from your card to the card or empty lane you point at, or to the pointer while you drag. It is a line of moving dashes that arcs up off the table, thicker at the top where it is closest to you, with its shadow on the table below. When the target is straight ahead the arc bows to the side. Attacks are purple. Placing a card from your hand has a smaller teal one. The opponent's attacks show it in red for a moment first
- **Putting a card down:** it flies from the hand, lands with a knock and sends out a small ripple. The opponent's cards do the same from their hand. When both sides have placed their opening cards, all six knock on the table once, lane by lane
- **A clash:** both cards turn up. The attacker draws back, arcs over the table and lands on top of the other card, which rises to meet it. They strain against each other for a moment, and the result is named. Then the loser explodes and the winner goes home and turns back over
  - **The attacker's rank sets the weight.** A 2 hops across low and fast, in about a quarter of a second. A King draws back, hangs high and comes down hard, in under half a second
  - The hit takes both cards into account, mostly the stronger one: louder and deeper, more shake, more sparks. From about 9 up, the other cards on the table jump
  - The whole attack takes about 1.5 seconds for a 3 hitting a 2 and 2 seconds for a King hitting a Queen. Do not let it get slower
- **A red flash** on the side of the screen of the player who lost the card: the top for the opponent, the bottom for you. Both, if both die. It reaches further for higher cards
- **The explosion depends on the card destroyed:**

| Card | Explosion | Sound |
|---|---|---|
| Joker | a small puff in red and gold | a falling laugh |
| 2 to 5 | a small puff, a little bigger each rank | a soft puff |
| 6 to 10 | pieces, suit marks, a ring, a light shake | a crack, heavier each rank |
| J, Q, K | a fireball in two or three bursts, big rings, flying crowns, a hard shake | a deep cannon boom with falling debris, bigger each rank |
| Ace | two rings and pale splinters | ringing glass |

- **A destroyed card goes to its discard pile:** the explosion throws out a few bigger pieces, 7 to 16 depending on rank. They hang in the air for a moment, fly to the pile, and the card is whole again there. On an upright phone the opponent's fly to their portrait
- **Using a Joker:** it rises to the middle of the table, grows, shakes and glows, and goes off in a poof. The opponent's cards turn up as it bursts, and its pieces fly to the discard pile
- **Using a 2:** it lifts and turns over and over, a different card each time, slower and slower, until it lands on its new one with a flash. The opponent's 2 does the same with only its back showing

## Warot Tarots and perks
Many reuse the Taroker versions above. Keep them short: the player is waiting for their turn. The Tarot beside the table lights up first, then its effect happens.

- **Never give a face-down card away.** For the other player, only the Tarot lights up. An effect on one of their cards shows when that card is turned up
- **When a card enters play:** Empress flowers and vines, Emperor crowns, Lovers hearts, the Strength lion (its full roar once a round), the Hermit's lantern when a number card is alone, and a small bolt in the Tower's lane

| Tarot | What happens |
|---|---|
| Fool | Numbers spin over the attacking card in rainbow colours and stop on the result |
| Magician | Pink fire on the card at the start of the round. A red and a blue orb fly to the mana bar |
| High Priestess | Her crescent rises in a circle of light, and an orb flies to the mana bar |
| Chariot | Its wheel rolls along the row. The cards turn face down, change places five times, and turn up again if they were |
| Justice | Golden scales tip over the table |
| Hanged Man | The card swings upside down and back |
| Death | One sweep of a scythe across both cards |
| Temperance | A whirlpool of pink and orange water opens and the chosen card sinks into it |
| Devil | The card burns in green and yellow fire |
| Tower | Lightning strikes the chosen lane. The lane glows dark red all round with embers rising and lightning jumping round its edge, and a tag says +2 |
| Star | Four comets fall on the deck |
| Moon | Rises over the table and sends a beam of light onto the hidden card |
| Sun | A sun flares and drops onto the card |
| Judgement | A horn sounds. Two hands come up, grip the card and drag it down |
| World | A ring of light opens round the table and the new lane appears |

- **A Glowing card** stays yellow with light moving over it. A ragged border of fire burns round its edge, with rays that turn slowly
- **A card with a perk** has a wavy film in the suit's colour and slow, straight bands of shine. Both stay inside the card
- **Perks with two or three numbers:** the numbers turn round the centre of the circle, one turn in 8 seconds, always upright
- **Breaking a shield** cracks it first, then it bursts. A shield that holds rings and shakes
- **Arming a Mine:** a click, red sparks and a small mark on the card that only its owner sees. When it goes off, the card dies first, then a beat later the attacker is blown up with a big orange blast
- **The big perks:**

| Perk | What happens |
|---|---|
| Time Bomb | A lit bomb falls onto the card with a thud. Next turn it ticks faster and faster, a flash fills the screen, and a blast goes off on every rival lane |
| Lamb | A small pixel sheep appears in a puff of wool and breathes on the card, for its owner only. When it is sacrificed it leaps in front of the other card |
| Counter | A purple ghost of the dead card draws back and charges at its target |
| Shapeshifter | The card turns over and over, slower and slower, like a 2 |
| Organize | A horn. All your cards jump, then attack lane by lane |
| Kamikaze | A beat after the Ace dies, an orange blast takes the other card |
| Knight | The card rises from the hand into golden light and becomes a Queen |
| Taunt | The card swells and slams down, with red, gold and white rings. A red mark stays on it |
| Devouring | The card shrinks into the Jack with a growl and a crack |
| Slippery | The 3 slides aside and the attacker swings past it. "Miss" |
| Ranged | The card leaps out of the hand and returns to it |
| All others | A ring and sparks in the suit's colour, the card flashes, and its name floats up |

- **Mana** flies to the bar as small lights, and the new orb pops
- **Picking cards:** the backs fly in, turn over one by one, and the chosen one flies to your Tarots while the others burn away
- With calm effects the films stand still and the big shows are shortened. With effects off only the results show

## Picking a card and placing perks (Warot)
One screen between rounds, `kit` in `design/feel/warot-tarots-perks-and-log.js`, sizes in `sizes`. Pictures: `design/phase-10d/`.

- **"Choose one":** the three or five cards on top, below them your Tarots with their slots, and your loose perks beside or under them. On a sideways phone the choices are on the left. Cards come up face down and turn over one after another, as before
- **Slots are large and stand under their Tarot,** no longer on its edge. An empty one shows its suit's sign, a full one the perk's number; on a computer also the suit's or the perk's name below. On a computer 9.4 u while choosing and 12.4 u afterwards, sideways 6.2 and 8.4, upright 7.4 and 9.6, smaller where a Tarot has three
- **Exclamation mark:** a yellow square on the corner of every perk, among the choices and among the loose ones, that fits a slot that is **empty right now**. It hops a little every second. It goes away as soon as no such slot is left. Not on Tarots, not on perks that could only replace another
- **Picking a perk** lights every slot it can go into with a yellow frame, full ones too. A click there puts it in: ring, sparks, a small clash
- **Take:** the other cards burn away, yours flies down to the rest, and your Tarots and slots grow into the free room. A perk that fits an empty slot is picked already, so the next click places it
- Name and full text of whatever is picked or pointed at stand above the buttons. That space is always there, so nothing moves
- **Four Tarots** stand two by two on an upright phone, in one row elsewhere
- Delete, the question about two perks on one number, and "Delete a Tarot" with four of them stay as they were
- Off: no movement, marks and frames stay

### Your deck by rank
How many cards of each rank are left in your deck, so that you see which perks will do nothing and which will do the most. Never in which order. Only your own, and only on this screen. Pictures: `design/phase-10f/deck-by-rank-*`.

- **Computer and sideways phone:** a list at the left edge, Ace to King from top to bottom: the rank, a little bone-coloured card for each one you have, the number. On a computer with "Your deck" above it
- **Upright phone:** thirteen small columns above the text, cards stacked upwards, the number on top and the rank below
- **Pointing at a perk or picking it** lights its ranks in gold and dims the rest. A rank you have none of lights up **red** with its 0. "Which perk keeps the 7s?" lights the 7s
- A rank with no cards is dim. More than four of a rank, from 2s that changed, make all the little cards narrower
- Jokers are left out, because no perk works on them
- The little cards pop in one rank after another when the screen opens. Off: there at once

## Piles, both games
- Each pile is a stack seen straight on and tilted back, with the card edges showing along the bottom. It gets shorter and taller with the number of cards in it
- The top card lifts and hovers when the pointer is over the pile
- **Drawing:** cards leave the pile one at a time, turn over in the air and come down into their place in the fan, each with a sliding sound. Dealing a round works the same way

## Head to head (Warot)
Between pressing Start and the first Tarot choice, and again after every round before the next choice of cards. Code: `design/feel/warot-head-to-head.js` (`duel`). Pictures: `design/phase-10/head-to-head-*`.

**What it shows:** the screen split by the slanted line of the first screen, each half a dark sky in that player's colour. You on the left, the other player on the right, on an upright phone you below and they above. Large table portraits behind a table edge, the name, the pile of cards in the player's colour with **the number of cards they have left**, and between them the rounds each has won. The cards decide the game; the score is only for show.
- **The right half is the left one in a mirror:** pile outside, number inside. On an upright phone the upper table hangs from the top of the screen, with its edge downwards
- Fool, Chariot and Temperance on the left, Star and World on the right are turned round so that they look at the other player. Nobody else, and nobody on an upright phone

**Before a game** (about 2.7 seconds): both halves slam together with sparks along the line; the characters run at each other, bump and settle; name and pile come up; the score 0 – 0 drops in; both numbers tick up from 0 to 30 in 1.2 seconds while cards fly onto the piles.

**Between rounds,** after the click on "Round won" or "Round lost" (about 3 seconds): the halves slam together with the old numbers. The winner lunges and knocks the loser back, and their score goes up with a star's sound. Then both numbers tick down to what is left, and a card is thrown off the pile for each one. After a round nobody wins there is no lunge. Not after the last round: then the ending is enough.
- Cards left is the pile, the hand and the table together. After a round everything has gone back into the pile or is lost, so then it is the pile

**Going on:** "Click to continue" as in the endings; clicks before that do nothing. The halves slide apart and the table is behind them. In multiplayer the click means ready: a Ready sign in the player's colour stands at the table's edge, three dots until the other one is ready too (`rules/MULTIPLAYER.md`).

Off: everything at once, without movement. Turning the phone draws it again with the numbers where they are.

## Tournament board (Warot, three to eight players)
Before every head to head, also before the first. Rules: `rules/WAROT.md`, "Tournament". Code: `design/feel/warot-tournament.js` (`board`). Pictures: `design/phase-10e/board-*`.

**What it shows,** over Warot's red space: "Round 4" at the top, a row for each player, and below them who meets whom.
- **A row:** place, square portrait, name, **wins – losses** as one pair with a line between them (wins white, losses light red), cards left beside a card back in their colour, and their Tarots in three places, **each with its perks as small round signs beside it**, empty slots dark. Your own row is brighter and has a full frame. On an upright phone the Tarots are on a second line. Touching somebody's Tarots opens them large with their texts
- **Order:** players who are out come last; then most wins; then fewest losses; then most cards left
- **Out:** grey, with "Out" where the Tarots were
- **Below:** each pair as two portraits with "vs" between them, yours first and in a light frame. The Reaper stands there like anyone else
- **What someone is doing** is a small sign on their portrait, see "Who is doing what"

- **Five players** (singleplayer): the rows are lower and everything in them is a little smaller; on a sideways phone the small words under the numbers go. The three pairs stand in one line, on phones as portraits without names, and Watch is only the yellow eye. Pictures: `design/phase-10f/five-players-*`

**What happens:** the rows fly in from both sides. The numbers run from what the board showed last time to what they are now: cards tick down one by one with a puff, wins and losses jump up with a coin. Then the rows change places. Somebody who is now out flashes and turns grey. Then the pairs land, and "Click to continue".

**While others are still playing** (you finished early, or you are out): the same board, with their cards left going down live. Below, every round that is still going on is a button with a yellow **Watch**. When the last one has finished and everyone has picked, it goes on by itself, also out of a round you are watching.

**After the click** the head to head comes in over it. It shows both players' rounds won in the whole tournament, and the cards tick up from 0 because it is a new opponent.

**At the end:** "Sam won" or "You won", a gold frame and a crown for the winner, and the winner's bang. The click leads back to the table.

Calm: the same. Off: the finished board at once.

## The end of a tournament (Warot)
Wyatt, 31 December 2026. Instead of the crown on the board. Code: `warot-victory.js`. Pictures: `design/phase-7/victory-*`.
- A dark hall in the winner's colour with steps in stone. Trumpets come in from both sides, and **with their notes** the banners roll down (0.45, 1.35 and 2.7 seconds), each with the sword from the winner's own card back
- On the last chord (3.6 seconds) the winner leaps onto the steps and gets a crown. The swords of everybody they beat drop into the stone beside them, one after another, each in its owner's colour with name and wins – losses
- **The winner's Tarots float in the air behind them,** in a fan, slowly up and down
- "Sam won" or "You won", the score, and "Click to continue". An early click jumps to the finished picture. Everybody at the table sees it. Off: the finished picture

## Who goes first (Warot)
When both lost their last round, or neither did: a coin goes up from the middle of the table. One side in your colour, the other in theirs, each with the sword from the owner's card back. It turns, slower and slower, rings out and lies on the side that won; "You go first" or "Sam goes first". A click makes it faster. The result is settled before it goes up. Code: `warot-coin.js`. Pictures: `design/phase-7/coin-*`.

## The auction day (Warot)
Rules: `rules/WAROT-ITEMS.md`. Pictures: `design/phase-7/gems-*`, `auction-*`, `pack-*`. One movement, never a cut to a new screen:
1. **The bare table.** Cards and hands are gone. A bag (for wins) and a chest (for losses) land heavily, rock twice, burst open, and the gems fly out one by one, rare ones with rings and a brighter sound, hang in a row and go into your pouch
2. **The free pick** on its own screen, as before, with your deck by rank
3. **The cloth:** it rolls over the very same table while everything around it goes dark and candles light up. The one you just fought slides from their place to the far edge, the others come up from behind it. The lots are thrown onto the table, a Tarot hardest. The music changes on the beat
4. **Before the bell:** spoils fly to everybody who lost. Your own lie as a small fan beside your gems. A click on a lot shows it large with its text, arrows go to the next. Ready
5. **The bell** swings down and rings three times
6. **Bidding:** your gems lie on the mat in front of you: green, blue, purple, gold and the false ones, each with how many there are. When it is your turn, every lot is divided into four coloured quarters and a gray strip: **a click on a quarter bids that gem.** A gem can also be dragged, or clicked first. A switch at the top right, or V: **Bid** or **View**. In View a click only makes the card bigger
   - A gem flies to the lot and lands with a knock; the card dips. Better gems of your own burst more. **To the others it is a pouch,** and yours looks and sounds the same whether it is false or not, see `MENUS.md`, "Private Sounds"
   - Two bidders on a lot: small flames at its edges, "Contested"; three: "Fought over"; more: "War". Last gem: "All in"
   - Luxury and Deflation: every gem stays where it is in its own colour. **Only the number changes,** green when it is more, red when it is less
   - Computer players bid after about half a second to a second, faster once you are out
7. **Results:** what nobody fought over flies to its new owner at once. Then lot by lot on a dark table, one player after another, each gem turned over with a rising sum; from the fourth gem on quicker and quicker. The leader is lit, the beaten one goes gray. A small shake before the last one. A click makes everything 2.6 times as fast
8. **Packs, everybody at once** (Wyatt, 31 December): yours comes to the middle and wobbles. Tear it along the top by dragging, or click. Light, then the cards come out one after another. Where you keep only some, click them and "Keep 2". The others open small ones at their seats at the same moment; only backs come out. After five seconds a pack opens by itself
9. "Click to continue", the cloth goes. In a tournament the sky closes over it and the board comes in

Lots, packs and items are pictures of 100 x 140 pixels. The name, the icon and how many cards are in it are printed on each pack.

## Casting (Warot)
Pictures: `design/phase-7/spell-*`.
- **Three tomes** at the bottom left. The ones you can pay for and use are bright, the others gray
- **Click a tome:** it comes up large beside the table with its text, and everything it can hit gets a dashed outline. Click a target. A spell without a target is cast by clicking its large picture. Manabolt asks how much mana, Warp which cards
- **Or drag it** to the target; the arrow is in the element's colour. Clicking anywhere else puts it back
- **The show:** the tome flies to the side of the table and opens. The first time in a game slowly, page by page; after that it opens at the right page at once. A circle draws itself in the element's colour, turns, and shoots. The card is hit as hard as by an attack: knocked back, the others jump, the number that was lost rises from it
- Theirs are the same from the other side, and slow enough to read which spell it was
- Keep the prototype's timing. Calm: no flash or shake. Off: only the result

## War items (Warot)
Pictures: `design/phase-7/war-items-*`, `battlefield-*`, `banner-*`.
- After the deal your items lie over the table, and your hand stays in view below. Click up to three, Play; or Save to keep them. Then, if needed, the side for a Battlefield (both halves of the table show what it would do there) and the rank or Tarot for an orb. Back leads one step back
- The other one's are held up large with their portrait until everybody can read them, about 1.3 seconds each, longer with a choice
- **No words on the screen in this step**
- **A Battlefield** opens over the table with its name and one line of text, then becomes the ground: Storm with rain and distant lightning, Magical with turning runes, Fiery with running lava, Icy with cracked ice, Grassy with blades that wave along its edge, never over a card, Holy with rays, Smoky with drifting smoke, Void with a hole that swallows light, Golden with streams of gold, Windy with gusts and leaves. Each has its own way of acting on a card; copy them
- **A banner** is planted: the cloth unrolls, the pole hits the ground. It moves in the wind all the time, flares when it does something, and falls over when its three rounds are up
- **The clock** for placing cards is a thin bar at the lower edge of the table, only for the last ten seconds, red and ticking for the last five

## Who is doing what (Warot)
Three small pixel signs: a **thought bubble** whose three dots come up one after another while someone picks a card and places perks; **crossed swords** while they fight; a green **check** when they are ready. Code: `doing`, `THINK` in `design/feel/warot-tournament.js`.

- **On the board:** at the corner of each portrait
- **While you choose yourself:** the others are at the top right as small portraits with their sign; in a game of two that is one portrait. Pictures: `design/phase-10e/thinking-while-you-choose-*`
- **When you are done before a single opponent:** the table stays, the bubble is beside their portrait, and "Sam is choosing" stands across the middle. Pictures: `design/phase-10e/thinking-you-wait-*`
- Nothing shows what they choose. Off: the dots stand still

## The Reaper (Warot tournament)
Death's portrait in black: coat and scythe nearly black with violet-gray light, a bone-white skull, a glint of red in both eyes. Name, frame and glow `#a9a2bd`. His cards have a black back with a dull sword. Pictures: `design/phase-10e/reaper-*`.

- Files: `public/art/portraits/table/22-reaper.png`, `-body`, `-a` (head), `-b` (scythe), same size and movement as Death's; `square/22-reaper.png`; `public/art/playing/pixel/warot/back-black.png`
- He is called "The Reaper", with "The". Everyone else goes without it
- On the board his portrait lands with a dark bell instead of the usual knock (`SND.toll` in `feel.js`), and the same bell rings in the head to head
- His half of the head to head is nearly black. The score there is yours against 0
- His sign, wherever a character's small sign is used, is Death's skull

## Watching a round
Opened with Watch on the board, or by watching a Warot table. Code: `design/feel/watching.js`. Pictures: `design/phase-10e/watching-*`.

- The ordinary table, seen from one side: both portraits with their hands as backs, the lanes, both players' cards left, wins and losses, and their Tarots with perks. Nobody is "You"
- Cards come down face down. In an attack both turn over, the usual clash follows, and what survives is turned back
- One button at the top left with an eye: **Back** to the board, or **Leave** for a spectator. Escape does the same
- At the end "Sam won the round" stands across the middle for a moment, then the board comes back by itself
- **Taroker:** the ordinary table with all players at the top. Hand, piles, altar and buttons are gone; in their place an eye, "Watching" and Leave. Rounds go on by themselves
- **For the players:** a small eye with a number on the table's edge says how many are watching. Not there with nobody watching

## Endings, both games
| | Text | With it |
|---|---|---|
| **Round won** | large, letters close together and upright, each in its own colour, riding gently up and down in one wave | small stars twinkling in and out all around the words, short fanfare. No confetti |
| **Victory** | the largest, letters close together, dropping in one at a time, wobbling gently | a plain gold crown drops onto the word, slow gold rays, confetti, long fanfare |
| **Round lost** | red | a deep red horizontal glare behind it, a low toll |
| **Defeat** | the largest, red, slams down | the same glare, bigger, a red flash from your side, three low tolls |

- **The glare** starts as a thin line in the centre and slowly spreads to both sides, the wide dark bands following the bright middle one. About 3 seconds for a round and 4 for the game
- **Your hand is destroyed:** the cards left in it are pulled up one at a time, turn red and burst, and their pieces fly to the discard pile. In Warot this is every lost round, because the rules discard the hand then. In Taroker it is only when you lose the game, and Tarots go too
- **"Click to continue"** ("Tap to continue" on touch screens) fades in under the text after one to two seconds, pulsing slowly. The text stays up until then, and a click anywhere, Enter or Space goes on. There is no Next button in either game, and Play stays Play
- Clicks before the words appear do nothing, so nobody skips it by accident. Working buttons such as Log still work, and closing a panel does not continue
- Nobody wins: plain text, no stars, confetti or glare

**In Taroker the winner comes up out of the glare,** after every round and at the end, also when it is you. Every Taroker ending with a winner has the glare in the winner's colour, your own too; "Round won" and "Victory" keep their coloured letters on it.
- The winner's table portrait jumps up from behind the glare, a little too far, and settles. Large, with slow rays of their colour behind it, sparks at its foot and a thud. Several winners stand side by side
- **At the end of a game** a gold crown drops onto their head, wherever that is: `HEADS` in `design/feel/feel.js` has the spot for all 22. It replaces the crown on the word and its rays

**At the end of a game, in both games,** only the winner keeps their colours. Everyone else at the table and all played hands turn grey and dark, and the winner has a light edge. The winner's little picture (`portraits/emblem-sheet.png`) rains down until the player clicks, swaying as it falls and mostly beside the words. In Warot this is all that is new: "Victory" and "Defeat" stay as they were.

Calm: a third of the rain, no jump. Off: the finished picture at once. Code: `endShow`, `podium`, `rise`, `hail`.

## What computer players show
Rules for it: `bots/BOTS.md`. Code: `react` in `design/feel/computer-players.js`. Pictures: `design/phase-7b/reaction-*`, `reveal-*`.
- **The bubble:** cream with a dark pixel edge, a small picture and two to five words. In Warot to the left of the face, pointing at it; in Taroker below the portrait. It pops up in five steps, stays 1.5 seconds and a little longer for more words, and shrinks away. A soft pop. It never lies over cards that can be clicked and never catches a click
- **Words:** by character, `src/data/character-lines.json`. lost: a card of theirs falls; scared: in danger; kill: they take one; win and lose: the end of a round; big: a great hand; think, shock, smug, seen
- **When:** it loses or kills a face card or an Ace, wins or loses a round, plays a big hand, thinks for long. By chance, and never two within seven seconds
- **The reveal:** at the end of a game, under the result: every computer player's name in its colour with "Hard Defensive". On the victory screen of a tournament under each sword and under the winner

## Computer players
They should feel like people and give the player time to follow. This is not in the prototype.
- They stop to think before acting, for a slightly different time each turn: about 1 to 2.5 seconds, longer when they have more to weigh up
- Nothing they do starts until the last animation has finished
- The Speed setting shortens it, and bot-only test games skip it

## Buttons and fan size
- Buttons are plates with stepped corners, a lit top edge and a dark lower lip that disappears when pressed. The main ones use the Alagard font with a small gem at each end. The styles are at the end of the prototype's stylesheet
- **Fan size** changes only the raised fan, up to 180% on a computer and about 150% on phones. At rest it stays the same size. It may cover the table while raised. In Warot a big fan drops as soon as a card is picked, so the lanes can be reached. On an upright phone Play and Discard move up with it

## Settings
- All settings and their steps: `MENUS.md`, "Settings". Music: `MUSIC.md`
- **Effects:** Full, Calm (fewer particles, no shake, flash or rays) and Off (results appear at once)
- **Speed:** slow, normal, fast
- **Fan size:** see above
- Remembered on the device. If the device asks for reduced motion, use Off
- Never more than one full-screen flash in a show. The red side flash is one fade, never a blink
- Browsers only allow sound after the first tap or key press, so start it there
