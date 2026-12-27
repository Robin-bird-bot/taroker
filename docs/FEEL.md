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
- **Opponents:** a quieter version of about a second, in their own column. Big hands still get a slam
- **Winning a round:** the winner's portrait bursts in their colour and their round marker drops in, together with the ending below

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

## Piles, both games
- Each pile is a stack seen straight on and tilted back, with the card edges showing along the bottom. It gets shorter and taller with the number of cards in it
- The top card lifts and hovers when the pointer is over the pile
- **Drawing:** cards leave the pile one at a time, turn over in the air and come down into their place in the fan, each with a sliding sound. Dealing a round works the same way

## Endings, both games
| | Text | With it |
|---|---|---|
| **Round won** | large, each letter in its own colour, circling and wobbling at its own speed | confetti from both sides, short fanfare |
| **Victory** | the largest, letters dropping in one at a time, wobbling gently | a plain gold crown drops onto the word, slow gold rays, more confetti, long fanfare |
| **Round lost** | red | a deep red horizontal glare behind it, a low toll |
| **Defeat** | the largest, red, slams down | the same glare, bigger, a red flash from your side, three low tolls |

- **The glare** starts as a thin line in the centre and slowly spreads to both sides, the wide dark bands following the bright middle one. About 3 seconds for a round and 4 for the game
- **Your hand is destroyed:** the cards left in it are pulled up one at a time, turn red and burst, and their pieces fly to the discard pile. In Warot this is every lost round, because the rules discard the hand then. In Taroker it is only when you lose the game, and Tarots go too
- Warot waits for its Next button, under the text. Taroker's text fades after a few seconds and Next is where Play was
- Nobody wins: plain text, no confetti and no glare

## Computer players
They should feel like people and give the player time to follow. This is not in the prototype.
- They stop to think before acting, for a slightly different time each turn: about 1 to 2.5 seconds, longer when they have more to weigh up
- Nothing they do starts until the last animation has finished
- The Speed setting shortens it, and bot-only test games skip it

## Buttons and fan size
- Buttons are plates with stepped corners, a lit top edge and a dark lower lip that disappears when pressed. The main ones use the Alagard font with a small gem at each end. The styles are at the end of the prototype's stylesheet
- **Fan size** changes only the raised fan, up to 180% on a computer and about 150% on phones. At rest it stays the same size. It may cover the table while raised. In Warot a big fan drops as soon as a card is picked, so the lanes can be reached. On an upright phone Play and Discard move up with it

## Settings
- **Sound:** off, low, normal, loud
- **Effects:** Full, Calm (fewer particles, no shake, flash or rays) and Off (results appear at once)
- **Speed:** slow, normal, fast
- **Fan size:** see above
- Remembered on the device. If the device asks for reduced motion, use Off
- Never more than one full-screen flash in a show. The red side flash is one fade, never a blink
- Browsers only allow sound after the first tap or key press, so start it there
