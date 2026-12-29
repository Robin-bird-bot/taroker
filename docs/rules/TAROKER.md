# Taroker rules

Compiled from the April 2026 rule cards, which are the newest full rules found. Numbers in **[?n]** point to an open question at the bottom.

## Goal
Be the first player to win 3 rounds. (Like most numbers in this file, that is the standard. Players can change it before a game, see `SETUP.md`.) The highest score wins the round, and the winner keeps that round's Constellation as a marker. 2 to 4 players.

**Ties:** every tied player wins the round. If that puts more than one player on 3 wins, each of them plays one more hand to decide the game. Whoever wins that keeps its Constellation too.

## Decks
- Each player: their own standard 52-card deck plus 2 Jokers.
- Tarot and Ritual decks: either **communal** (one shared deck, for beginners) or **individual** (one per player).
- One Constellation deck.

## Setup
Each player picks any number of themes, which decides the themed Tarots in their own deck (`BURDENS.md`). Then deal each player 3 Tarots and 3 Rituals. Choose a dealer. No playing cards are dealt until the round starts.

## A round
1. Everyone shuffles their playing deck.
2. The dealer reveals the top Constellation. It affects everyone this round.
3. Everyone draws 7 playing cards.
4. **Ritual phase:** everyone at the same time, without seeing each other's choice. Throw away Rituals you do not want, then play as many as are allowed: 1 in the first round of a game, 2 in the second, 3 after that. When all have chosen, the choices are shown and take effect. Rituals affect only the player who played them, unless they say otherwise.
5. **Game phase:** the dealer takes the first turn, then play passes to the left.
6. **Scoring** once every player has played 3 hands.
7. **Cleanup:** the dealer moves one to the left, draw Rituals (up to 5, or up to 3 for the winner), draw 1 Tarot, reshuffle. Every Burden loses one stack, then everyone receives the Burdens their themed Tarots gave this round.

## On your turn
Do one of these:
- **Play a hand:** one poker hand, face up. 3 per round.
- **Discard:** you get 2 discard turns per round. Each one can discard any number of cards, and uses up one turn however many that is.

Then redraw to 7.

**Playing Tarots.** Any number, on your turn, before you play a hand or discard. The card's own words decide how:
- **"Play on or with a hand":** put it on any hand already on the table, yours or a rival's, or play it as part of the hand you are playing. Empress, Emperor, Hierophant, Lovers, Chariot, Strength, Hermit, Star, World. Empress and Emperor can be attacks, because number cards lose points. Hermit and World only go on a High Card.
- **"Play on a hand":** only on a hand already on the table. Devil, Moon, Judgement, which only take points away. The Devil needs one or more face cards picked with it.
- **The Hanged Man** is aimed at a player.
- **Everything else** is played by itself and does not use your turn. Wheel of Fortune is the exception: skipping the turn is its effect. The three extra cards come at the start of your next turn.

Details:
- **High Priestess** looks at the draw pile.
- **Strength** removes every other Tarot from the hand and undoes what they did, including the Devil's burned face cards. It keeps what The World gives from another hand.
- **Hermit** doubles the card after everything else has changed it.
- **The World** gives +5 to every other card of that rank **that the owner of that hand** has played, and to ones they play later in the round. Nobody else's cards change.
- **The Empress and The Emperor:** number cards are 2 to 10. Aces, face cards and Jokers are not number cards.
- **Justice and The Sun** ask for a rank, not a single card. Jokers have none.
- One Tarot is drawn after each round, from the player's own deck of 22 less the ones they hold.

A Tarot stays with the hand it is on, and a hand can have any number of them.

You cannot skip a turn. If you have no hand to play and no discards left, you may discard, but it uses up one of your hands. After your third hand you are done for the round.

## Suits
Taroker uses tarot suits. Wyatt's older notes in `source/` use the standard names, so convert them: Hearts = Pentagrams, Clubs = Cups, Spades = Swords, Diamonds = Wands.

## Card values
| Card | Points |
|---|---|
| 2 to 10 | face value |
| Jack, Queen, King | 11, 12, 13 |
| Ace | 11, whether used high or low in a straight |
| Joker | the card it stands for; 10 if nothing says which rank it is, as in a flush, or when Jokers pair only with each other |

## Hands
| Hand | Cards | Bonus |
|---|---|---|
| Royal flush | 5 | +25 |
| Straight flush | 5 | +15 |
| Four of a kind | 4 | +10 |
| Full house | 5 | +8 |
| Flush | 5 | +5 |
| Straight | 5 | none |
| Three of a kind | 3 | none |
| Two pair | 4 | none |
| Pair | 2 | none |
| High card | 1 | none |

- **Only these hands exist**, and each uses exactly the number of cards shown. No spare cards, and no five of a kind.
- **Straights do not wrap around.** An Ace goes before a 2 or after a King, never in the middle. An older special card allowed wrapping; it has been removed.

- **Jokers:** they become whatever scores the most. If the same cards could make different hands, the player may choose another. Example: 2 2 Joker Joker is Two Pair for 24, or Four of a Kind for 18.

A hand scores the points of its cards plus its bonus. Example: a royal flush is 11 + 13 + 12 + 11 + 10 + 25 = 82.

**Order for effects:** the card's own value, changed by the Constellation if it says a card is *worth* something; then everything that adds to or takes from single cards; then doubling a single card (Hermit); then add up the hand; then the hand's bonus and anything that changes the whole hand. A card or a hand never drops below 0 unless a card says it is worth a negative number.

Cards left in your hand score nothing.

## Special cards
- **Tarots:** played on your turn, as part of a hand. The current text is **Section I** of `source/taroker-tarot-abilities-2026.md`: each Tarot has three star levels. Ignore Section II. Players unlock stronger levels over time, but a deck can hold only a few of them. **[?4]**
- **Constellations:** Basic, Rising, Ascended, Planets, Anomalies, with several ways to set how often each appears. See `CONSTELLATIONS.md` for every rule, look and chance.
- **Rituals:** five types. **[?5]**
  - *Bounties*: new ways to draw Tarots
  - *Potions*: bonuses to certain cards, suits or values
  - *Relics*: bend the rules
  - *Tomes*: give certain ranks new effects
  - *Sigils*: stay until discarded, and count toward the 3-Ritual limit
- **Themed Tarots and Burdens:** stronger Tarots in five themes, each giving its player 1 to 4 stacks of a Burden after the round. See `BURDENS.md`.

See `RITUALS.md` for every Ritual and the details, and `src/data/taroker-themed.json` for the 40 themed Tarots.

## Mistakes the old build made
Write a test for each of these.
- An Ace could not be played low, before a 2
- Potions lasted one hand instead of the whole round
- Wheel of Fortune's "skip your turn" ended the player's round
- A bot that chose an illegal hand froze the game, seen after it played The Empress
- Relic of Foresight did not offer the free redraw of the starting 7 cards

## Open questions
1. Settled: 2 Jokers per deck.
2. Settled: a full house is +8, so A A A 5 5 scores 51. The 43 on the "How to Win" card is out of date.
3. Settled: see Order for effects above.
4. Settled for now: everyone has their own deck, two sets of the 22 and up to 10 themed Tarots. Before a game the 22 can be changed for everyone, with 10 points and up to 4 of each (`SETUP.md`). Star levels and a deck of your own come later.
5. Settled: Constellations in `source/taroker-constellation-cards-2026-12.md`, Rituals and Burdens in `source/taroker-rituals-and-burdens-2026-04.md`.
6. Settled: High Priestess looks at the draw pile.
7. Temperance I and II have the same text, and so do Judgement II and III. What should the higher levels do?
8. Settled: see Ties above.
9. Settled: 2 to 4 players, with bots filling seats.
10. Settled: see Playing Tarots above.
