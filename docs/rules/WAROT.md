# Warot rules

From Wyatt, 26 December 2026. Numbers in **[?n]** point to an open question at the bottom.

## Goal
Take rounds until the other player has no cards left in their deck. Two players.

## Setup
Each player has their own 52-card deck plus 2 Jokers, and draws 30 random cards from it to be their deck for the game.

## A round
1. Each player draws a hand of 7.
2. Each player puts 3 cards face down on the battlefield: one in the left lane, one in the middle, one in the right. The battlefield starts empty and players choose the cards and the lanes themselves. Turns begin once both sides have 3 cards down. They keep the other 4 and do not draw back up. There is no hand limit.
3. Players take turns until one has no cards left in play. That player loses the round.
4. The loser discards the cards left in their hand. The winner puts their cards from play and from hand on the bottom of their deck.
   If both players lose their last card at the same moment, nobody wins the round and both discard their hands. A player with no deck left then loses the game; if neither has one, the game is a draw. Otherwise a coin flip decides who goes first next.
5. If the loser has no cards left in their deck, they lose the game. Otherwise start the next round. The loser picks who goes first.

The first round's first turn is a coin flip. A player whose deck runs out in the middle of a round keeps playing until the round ends. A player who starts a round with fewer than 7 cards plays with what they have.

There are also far-left and far-right lanes. They are used only when a special card allows more than 3 cards in play.

## On your turn
Do exactly one of these, which ends your turn:
- **Draw** a card from your draw pile into your hand
- **Play** a card from your hand into an empty lane, if you have fewer than 3 cards in play
- **Attack** one of the opponent's cards in play with one of yours. Any lane can attack any lane
- **Use** one of your cards in play that has an ability, such as a Joker

Players may always look at their own face-down cards.

## Attacking
Both players reveal their card. The higher rank wins and the loser is discarded. A card that survives turns face down again.

Discarded cards are gone for good unless an ability brings them back.

- 2 is lowest, King is highest
- **Ace:** loses to every number card, beats every face card

**Same rank:**
- One red, one black: red wins
- Same colour: the attacker chooses whether both cards stay or both die

## Using cards in play
Some cards have an ability that works only while they are in play. Using it takes the whole turn. Jokers and 2s have one. More are coming.

**2:** it turns into a random card and stays in its lane. It can become any card from 3 to Ace, in any suit, but never a 2 or a Joker. The change lasts for the rest of the game, even after the card goes back into the deck or to the discard pile. The opponent is told that a 2 was used and can see which lane, but not what it became.

**Joker:** reveal all of the opponent's cards in play, then discard the Joker. The revealed cards turn face down again after a few seconds, shown by a timer bar, or sooner if the player presses Okay. Their hand is not revealed.

Using a Joker that is your last card in play loses you the round.

A Joker is placed in a lane like any other card. In a fight it loses to every other card. Two Jokers fighting is an ordinary tie.

## Memory
Remembering which cards have been seen is part of the game. Nothing on screen may show or hint at what a face-down card is once it has been turned back over: no labels, and no ranks in the log.

## Suits
Swords and Pentagrams are red. Cups and Wands are black. Colour matters because red wins ties.

## Tarots and perks (phase 5)
A player can have up to 3 Tarots active at once.

22 Tarots with 1 to 4 perk slots, and 56 perks: one for each rank, Ace to King plus Joker, in each of Swords, Cups, Wands and Pentagrams.

- **Tarot text and slots:** `source/warot-tarot-cards.md`, read from Wyatt's finished cards. Each slot takes one suit of perk. **[?10]**
- **Perk text:** `source/warot-planning-2025.md`. Ignore the Tarot list in that file, which is older.

## Open questions
Before phase 5:

10. The finished cards differ from the 2025 document. Confirm that the cards win. Changed abilities: Magician, High Priestess, Hierophant, Lovers, Chariot, Strength, Death, Temperance, Devil, Moon. Changed slot counts: Lovers now 3, Tower now 2.
11. The Moon and Justice use the discard pile. How does a player normally draw from it?
