# Warot rules

From Wyatt, 26 December 2026. Numbers in **[?n]** point to an open question at the bottom.

## Goal
Take rounds until the other player has no cards left in their deck. Two players. With three to eight it is a tournament of rounds between two, see "Tournament" below. Gems, the auction, spells, spoils, War items, Battlefields and banners: `WAROT-ITEMS.md`, which also has the order of a whole round.

## Setup
Each player has their own 52-card deck plus 2 Jokers, and draws 30 random cards from it to be their deck for the game.

## A round
1. Each player draws a hand of 7.
2. Each player puts 3 cards face down on the battlefield: one in the left lane, one in the middle, one in the right. The battlefield starts empty and players choose the cards and the lanes themselves. Turns begin once both sides have 3 cards down. They keep the other 4 and do not draw back up. There is no hand limit.
3. Players take turns until one has no cards left in play. That player loses the round.
4. The loser discards the cards left in their hand. The winner puts their cards from play and from hand on the bottom of their deck.
   If both players lose their last card at the same moment, nobody wins the round and both discard their hands. A player with no deck left then loses the game; if neither has one, the game is a draw. Otherwise a coin flip decides who goes first next.
   Both players can also agree on a draw. Then nobody wins the round, the cards in play are discarded, and both keep the cards in their hand. For the next round they draw up to 7.
5. If the loser has no cards left in their deck, they lose the game. Otherwise start the next round. The loser picks who goes first.

Rounds won are counted for the head to head screen (`../FEEL.md`), but they decide nothing. Only running out of cards does.

The first round's first turn is a coin flip. A player whose deck runs out in the middle of a round keeps playing until the round ends. A player who starts a round with fewer than 7 cards plays with what they have.

A fourth lane on the right is used only when a special card allows more than 3 cards in play.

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

**2:** it turns into a random card and stays in its lane. It can become any card from 3 to Ace, in any suit, but never a 2 or a Joker. If it lives through the round, it is a 2 again when it goes back into the deck. If it dies, it stays what it became (Wyatt, 31 December; `WAROT-ITEMS.md`, "Changed cards"). The opponent is told that a 2 was used and can see which lane, but not what it became.

**Joker:** reveal all of the opponent's cards in play, then discard the Joker. The revealed cards turn face down again after a few seconds, shown by a timer bar, or sooner if the player presses Okay. Their hand is not revealed.

Using a Joker that is your last card in play loses you the round.

A Joker is placed in a lane like any other card. In a fight it loses to every other card. Two Jokers fighting is an ordinary tie.

## Tournament
Three to eight players, alone with computer players or with friends. From Wyatt, 30 and 31 December 2026. Lines marked **[assumed]** are not his yet; see `../phases/phase-10c.md`.

- **Every round is an ordinary round between two players.** With an even number everybody plays at the same time: two rounds with four players, four with eight. With an odd number one of them is against the Reaper
- **Everybody meets everybody in turn.** Four players: 1-2 and 3-4, then 1-3 and 2-4, then 1-4 and 2-3, then again from the start
- **An odd number of players:** nobody rests. The one left over plays against the Reaper, see below, and it goes round
- **What is yours stays with you** from opponent to opponent: your deck, the cards you lost, Tarots, perks
- After a round both pick a card as always: the winner 1 of 3, the loser 1 of 5. When an auction is due (every X − 1 rounds with X players), the pick waits for it
- **Board:** before every round everyone sees all players' wins, losses, cards left, active Tarots and the perks on them (`../FEEL.md`, "Tournament board")
- **Wins and losses** are counted for everyone. A round nobody wins counts for neither. They decide the order on the board, not the tournament
- **While you wait** for another round to end you can watch it. You see only what both of its players can see (`MULTIPLAYER.md`, "Watching")
- The next round begins when all rounds of this one are over
- **Out:** whoever has no cards left at the end of a round. The others go on. The pairs are then made again: those who have met least often meet next, and with three left the one who has faced the Reaper least often faces him
- **The last player with cards wins** the tournament **[assumed]**. If the last two run out in the same round, it is a draw
- Everyone picks their first Tarot before the first board **[assumed]**
- **Who goes first:** in the first round a coin. After that the player who lost their last round picks; if both lost or neither did, a coin **[assumed]**

### The Reaper
A computer player who only shows up in a tournament with an odd number of players, to play the one who would have had nobody. Resting was unfair: whoever rested lost no cards.

- **As strong as you are:** at the start of the round he has exactly as many cards as you have left, as many Tarots, and as many perks attached to them. Each of his perks works for as many ranks as one of yours. Which cards, Tarots and perks they are is random **[assumed]**
- He is made new for every round. Nothing carries over from the last one
- It is an ordinary round: you lose cards to him as to anyone, it counts as a win or a loss, and you pick a card afterwards **[assumed]**
- He picks nothing afterwards, has no row on the board, and cannot win the tournament
- With two players left he does not come any more **[assumed]**
- **Who goes first** against him: as always; if you did not lose your last round, a coin

## Memory
Remembering which cards have been seen is part of the game. Nothing on screen may show or hint at what a face-down card is once it has been turned back over: no labels, and no ranks or numbers in the log.

## Suits
Swords and Pentagrams are red. Cups and Wands are black. Colour matters because red wins ties.

## Tarots and perks (phase 5)
Card lists are in `source/warot-notebook-2026-12.md`.

**Attack and defense.** A card's attack and defense both start at its rank. The attacker wins if its attack beats the other card's defense. Otherwise the attacker dies. Ties, Aces and Jokers work as before. Surviving a fight does no damage. Only a perk, Tarot or spell that says so changes a number.

**Shields** stand in front of a card and have a value.
- Attacked by less than its value: nothing happens, and no card is lost
- Attacked by its value or more: the shield is destroyed and the attack ends there. The card behind it cannot be attacked while the shield stands

**Mana.** 1 red for attacking, 1 blue for being attacked, win or lose. White counts as either colour. With full mana, gaining a red turns a blue into a white, and gaining a blue turns a red into a white. Mana is for perks, Tarots and spells. The limit gets balanced as we play.

**Perks.** Up to 3 Tarots, and each slot takes one suit of perk.
- Ace, 2, 3, Jack, Queen and King have their own perks, one in each suit
- 4 to 10 share wild perks. Each card rolls its number when it is made. Early in the game they have 1 number; 2 and 3 numbers get more common as the game goes on
- A card is only changed by one perk. If a new perk has a rank you already have a perk for, the player chooses which one keeps it. See "Two perks on one number" below
- Perks and Tarots cannot be moved or swapped, only deleted. Deleting a Tarot deletes its perks

**Getting them.** Each player picks 1 of 3 Tarots at the start. After every round the winner picks 1 of 3 cards and the loser 1 of 5: perks, or rarely a Tarot. Since phase 7 there is an auction as well: `WAROT-ITEMS.md`.

**Wheel of Fortune, Hierophant and Shrug Off** joined in phase 7, with new rules: `WAROT-ITEMS.md`. Thaw stays out (Wyatt, 31 December).

**Assumed in the prototype, waiting for Wyatt:** attacking with a shield in the way still earns mana for both sides, and the card behind is not revealed. Lash Out does not put its own card in danger. The chance of a Tarot among the picks is 8% per card, and one card always fits a free slot if there is one. More numbers on wild perks: 10% have two after round 1, rising to 42% with two and 15% with three from round 4.

**Settled 27 December:** Justice, Death, Lash Out and Necromancer take the turn, and the Devil does not. Death kills through shields. Infinite's losses reset each round. Temperance keeps its old ability (changed on 1 January 2027, see below). An attack exactly equal to a shield breaks it. Mana empties at the end of each round and the limit starts at 4. Perks can be kept unattached for as long as the player likes, and attached between rounds. The Ace of Cups perk is Cautious. Lovers, Death, Devil, Strength and High Priestess changed; Temperance stays as it was. `src/data/warot-tarots.json` has the current text. Lovers is the one exception to one perk per card: it can hold several Queen perks.

**The other eight Tarots, as built in the prototype (27 December):**
- Chariot: after an attack of yours that kills, you may shuffle your cards in play. Not when the round is over. The cards turn over and change places on screen, but where they really end up is decided separately, so nobody can follow them. The server must never send the other player the real order.
- Temperance: when you lose a round, 5 random cards from your discard come up and you pick one of them. It goes to the bottom of your deck. With 5 cards or fewer all of them come up. The check for the end of the game comes first. (Changed by Wyatt on 1 January 2027. Before: any card of your discard.)
- World: a fourth lane on the right. It no longer reveals your cards. The opening is still three cards.
- Tower: at the start of each round, one random lane on your side gets +2 attack for the round. It is picked before the opening cards are placed, and both players see it. With the World it can be any of the four lanes. (Trying this out, Wyatt 27 December. Before: Tower was the fourth lane, World was two lanes with your cards revealed.)
- Star: whenever you draw a card, you draw 2 instead of 1 (changed by Wyatt on 2026-12-31; before, only with one card in play).
- Moon: at the start of a round a random card in your hand is Hidden. The other side never sees it or its name, not in a fight, in the log or in the discard. Hidden beats anything that reveals cards.
- Sun: at the start of a round a random card in your hand is Glowing: +3 attack and defense, and always face up in play. The card turns yellow with moving light, and a corona of fire burns round its edge. There is no icon. If it also has a perk, the perk's colour is a thin outline and a faint film.
- Judgement: when you lose a round, look at the top three cards of the other deck. You may discard one, or skip. Never their last card.

**Two perks on one number (Wyatt, 27 December):** when a perk is attached and one of its numbers already has a perk, the player chooses which perk keeps that number, one number at a time. The other perk loses only that number. A perk with no numbers left is destroyed, the new one too. Nothing changes if the player cancels.

**Reading Tarots and perks (Wyatt, 27 December):**
- Hovering a Tarot on either side opens a big window with its ability and its perks. On touch, one tap opens it and a second tap opens all of that player's Tarots.
- Hovering a card that a perk changes opens a window naming the perk and what it does: your own cards in play and in hand, and the other side's cards only while face up. On touch, hold the card. Bolster, Curse, Rallying Cry and Guardian also show on the cards they changed.
- Never show a perk for a face-down or Hidden card of the other side, and never name a face-down neighbour.
- A Tarot with a use has a Use button with its mana cost on hover (in the window on touch). It is dimmed when it cannot be used.
- A perk with two or three numbers shows them turning slowly round the centre of the circle, always upright.
- Overlays, numbers and marks on a card stay hidden until the card has landed in the hand.
- **Between rounds (Wyatt, 30 December):** picking a card and attaching perks is **one step on one screen**. Each player takes one card, may attach, move out and delete as they like, before and after taking, and presses Ready. Both do this at the same time; the only wait is after Ready
  - A perk among the choices can be put straight into a slot that fits. That takes it. Taking is final; cancelling the question about two perks on one number takes nothing
  - Ready is possible once a card is taken and there are no more than three Tarots
  - If a Tarot was taken and there are no loose perks, the player is Ready by themselves
  - The screen shows how many cards of each rank are left in your own deck, never their order. Nobody sees another player's

**The log (Wyatt, 27 December):**
- Groups with a header: "Before the game", "Start of round 1", "Turn 1, You", "Turn 2, Hermit", "End of round 1". The background alternates from one group to the next, and a coloured edge shows whose turn it is.
- A fight is shown as one side vs the other. Each side has the card (only its number and suit, not the whole card), its attack, its defense, what it started at, and every Tarot and perk that changed it with how much. The number that counted in the fight is bigger. Under it: who won, why, and what was lost.
- The parts always add up to the numbers shown. They come from the same function as the numbers in play.
- **A card of the other side that lived is hidden again.** The log then says "Face down again", with no name, no numbers, no perks, and no reason that would give it away. Cards that died are named. So are cards everyone can still see, such as a Glowing one. The player's own cards are always named
- The same goes for a card that was never turned up, a Hidden card, cards seen with a Joker, and a card the other side brings back with Necromancer
- One button shows only the fights. Another switches to a simple view: small text only, one line for each thing that happened, such as "Your 7 of Cups (16) beat Hermit’s 8 of Cups (11)". The simple view is remembered. The log opens at the newest entry.

**Putting cards down (Wyatt, 27 December):** double tap or double click a card in the hand and it goes to the free lane farthest to the left. In the opening one tap is enough: the card goes to the lane with the purple dashed outline. That is the farthest left free lane, unless the player clicked another free lane to make it next. After each card the outline goes back to the farthest left free lane. A quick double tap in the opening only puts one card down.

**Turns:** the player's first turn of a round also counts as the start of a turn, so the High Priestess gives mana on it. Overcharge starts at +3.

**Five new perks for 4 to 10 (Wyatt, 27 December).** With these every suit has 9 of them.
- **Mine** (Swords): with the card in play, spend 2 red mana to arm it. At most once per turn, it does not take a turn, and the other player is not told, not even in the log. When an armed card is attacked and killed, it also kills the card that attacked it
- **Leech** (Pentagrams): the card to its right loses 2 defense, and the Leech gets +3 attack
- **Avenger** (Pentagrams): while in play, +1 attack each time one of your cards dies
- **Warm Up** (Pentagrams): +1 attack and -1 defense for every turn it is not in play
- **Manic** (Pentagrams): +1 attack for every white mana you have

**Settled 27 December for these:** an armed card stays armed until it dies or the round ends. A Mine does nothing when the card dies while attacking, or to Lash Out or Death. Scout survives a Mine, because it cannot die attacking. The other player can still see the 2 red mana go, which rewards paying attention. "Right" is right on the screen for both sides. The Leech gets nothing when there is no card to its right, or a Joker. Avenger and Warm Up last for the round. Warm Up counts turns in the hand, not in the deck.

**The other perks (27 December).** All 63 perks are built in the prototype, Shrug Off since phase 7. Thaw stays out. `src/data/warot-perks.json` has the exact text.

*Settled by Wyatt:* the player chooses the target for Counter and the card for Backup. Tank gets its full shield as attack. A Lamb only dies for its owner's cards and keeps its numbers. An Ace in hand swaps with a 2 to 6 in play. Knight's Queen lasts for the round. Tyrant's -1 is for the King's own suit on both sides. Mighty lasts for that turn. Only the big perks have their own animation, the rest flash in their suit's colour.

*Also settled:*
- A Lamb is secret, like a Mine. The other player only learns that a perk was used
- **Subterfuge is completely hidden from the other player.** No name, no log line (not even "swapped a card"), no animation, sound, flash or pause. What `viewFor` sends them is the same before and after, so nothing can be read from the network either. The owner still sees their own swap and their own log line. It also works on a card that is already face up. The Ace then stays face up too, so the other player can see it, but still nothing announces it. Bots prefer a face-down card without a shield
- Using a perk takes the turn, like any card in play that is used. The exceptions are Mine, Subterfuge, Swift Shift, Mighty and Devouring
- Linked replaces the card's defense with its neighbour's. It does not add it
- Trap and Ambush lose their bonus after the first attack, and are then revealed for the round. Trap is then 5 below its normal defense
- Trickster and Theft only change the numbers for that one fight
- Theft always uses the neighbour's attack, even when it is lower
- Commander works even if the Jack died in its attack
- Relentless can go on for as long as it keeps killing
- When an attack misses a 3, or an Ace is saved by Cautious, nobody dies and both sides still get their mana
- Time Bomb and Death do not count as the card being killed by another card, so Curse, Poisoner and Mine do nothing. Counter, Backup and Knight still work
- Taunt stops attacks and Counter. Lash Out, Time Bomb, Death and Organize ignore it

**Changes from Wyatt, 27 December, noon:**
- **Ranged** costs 1 red mana and attacks straight from the hand. The card never goes on the table and is not killed when it loses. It keeps the -2 attack and takes the turn. *Assumed:* it earns no mana, because it would pay itself back; a tie does nothing; a Mine cannot reach it
- **Devil:** a Jack, Queen or King gives 4 red mana instead of 2. Still once per turn, and it does not take the turn
- **Four new perks for 4 to 10**, so every suit has 10: Revolutionary (Swords, +6 attack against face cards), Unyielding (Cups, +6 defense against face cards), Mage Hunter (Wands, +6 attack against cards changed by a perk), Sore Loser (Pentagrams, +5 attack for the round after a lost one). *Assumed:* face cards are Jack, Queen and King, not Ace. These do nothing against a shield. A round nobody wins does not count as lost for Sore Loser
- **Devouring:** the Jack gets half the strength of the card it devours, rounded up, as attack and defense for the rest of the round. A 4 gives 2, a 10 gives 5, a King 7. A Joker gives 1. Still 1 red mana, once per turn, and it takes no turn

**Changes from Wyatt, 1 January 2027 (A 1.0):**
- **Four new perks for 4 to 10,** so every suit has 11, 67 in all: **Hunter** (Swords: you see the rival card with the lowest defense), **Doomsayer** (Cups: you see every rival card with 13 or more attack), **Spellsword** (Wands: +4 attack on a turn in which a spell was used, also a rival's), **Parry** (Pentagrams: +3 attack against the rival card with the highest attack). Hunter and Doomsayer show the card only to their owner, for as long as the perk's card lives. Details: `../phases/update-a1-0.md`
- **Intel:** using a 2 shows two random cards, and you pick the one it becomes
