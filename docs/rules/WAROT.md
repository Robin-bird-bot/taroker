# Warot rules

From Wyatt, 26 December 2026. Numbers in **[?n]** point to an open question at the bottom.

## Goal
Take rounds until the other player has no cards left in their deck. Two players.

## Setup
Each player has their own 52-card deck plus Jokers, and draws 30 random cards from it to be their deck for the game.

## A round
1. Each player draws a hand of 7.
2. Each player puts 3 cards face down on the battlefield: one in the left lane, one in the middle, one in the right. They keep the other 4 and do not draw back up. There is no hand limit.
3. Players take turns until one has no cards left in play. That player loses the round.
4. The loser discards the cards left in their hand. The winner puts their cards from play and from hand on the bottom of their deck.
5. If the loser has no cards left in their deck, they lose the game. Otherwise start the next round. The loser picks who goes first.

The first round's first turn is a coin flip. A player whose deck runs out in the middle of a round keeps playing until the round ends. A player who starts a round with fewer than 7 cards plays with what they have.

There are also far-left and far-right lanes. They are used only when a special card allows more than 3 cards in play.

## On your turn
Do exactly one of these, which ends your turn:
- **Draw** a card from your draw pile into your hand
- **Play** a card from your hand into an empty lane, if you have fewer than 3 cards in play
- **Attack** one of the opponent's cards in play with one of yours. Any lane can attack any lane

Players may always look at their own face-down cards.

## Attacking
Both players reveal their card. The higher rank wins and the loser is discarded. A card that survives turns face down again.

Discarded cards are gone for good unless an ability brings them back.

- 2 is lowest, King is highest
- **Ace:** loses to every number card, beats every face card

**Same rank:**
- One red, one black: red wins
- Same colour: the attacker chooses whether both cards stay or both die

## Jokers
A Joker can be used to reveal all of the opponent's current cards. Then the Joker is discarded. **[?1]**

## Suits
Swords and Pentagrams are red. Cups and Wands are black. Colour matters because red wins ties.

## Tarots and perks (phase 5)
22 Tarots with 1 to 4 perk slots, and 56 perks: one for each rank, Ace to King plus Joker, in each of Swords, Cups, Wands and Pentagrams.

- **Tarot text and slots:** `source/warot-tarot-cards.md`, read from Wyatt's finished cards. Each slot takes one suit of perk. **[?10]**
- **Perk text:** `source/warot-planning-2025.md`. Ignore the Tarot list in that file, which is older.

## Open questions
Before phase 2:

1. Jokers: does using one take your whole turn? Is it used from your hand? Does it reveal only the cards in play, or the opponent's hand too? Can it be placed in a lane, and if so what happens when it is attacked?
2. Should a face-down card that has already been revealed carry a small "Seen" label? The label would not say what the card is.

Before phase 5:

10. The finished cards differ from the 2025 document. Confirm that the cards win. Changed abilities: Magician, High Priestess, Hierophant, Lovers, Chariot, Strength, Death, Temperance, Devil, Moon. Changed slot counts: Lovers now 3, Tower now 2.
11. The Moon and Justice use the discard pile. How does a player normally draw from it?
