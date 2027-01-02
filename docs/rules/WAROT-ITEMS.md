# Warot: gems, the auction, spells, War items

Settled with Wyatt, 30 and 31 December 2026. Everything here works in `design/table-prototype.html`. **[assumed]** marks what is not his yet. Numbers live in `src/data/warot-spells.json`, `warot-war-items.json`, `warot-spoils.json`, `warot-packs.json` and `warot-economy.json`; where a text here and a number there differ, the data wins, and Wyatt should hear about it.

Words: a **lot** is something for sale. **Strength** is attack and defense together. **Rank** is what is printed on a card: 2 to 10, J, Q, K, A.

## A whole round, in order
1. Banners lose one round; those at 0 come down
2. Both draw 7 cards. The spell slots are dealt
3. **War items:** both choose at the same time, then all of them are turned over and work
4. Both place their first three cards. 30 seconds
5. Everything that happens when a card enters play
6. Who goes first: the loser of the last round picks. If both lost theirs, or neither did, a coin decides
7. Turns. At the start of each turn except the first: what the Battlefield does (Void also before the first)
8. The round ends. Changed cards become themselves again, see below. Plans, orbs and the Battlefield are gone; banners stay
9. Two players: head to head, then 10. A tournament: 10, then the board and the head to head
10. Every X − 1 rounds, with X players at the start, the **auction day**: gems for every round since the last one, the free pick, the auction, perks into slots. In all other rounds only the free pick, as before

With two players there is an auction after every round, with eight after every seventh.

## Changed cards
- **A 2 that was used** and lives through the round is that 2 again, in its own suit, when it goes back into the deck (Wyatt, 31 December; before, the change lasted for the whole game). The same for a 2 that goes under a deck during the round, by Morphing for example. **One that dies stays what it became:** it lies in the discard as that card, and comes back as that card
- What Polymorph, Chaos Bolt and Warp do lasts for the round. A 2 that was already changed becomes the 2, not what it had become

## Gems
Green 25, blue 50, purple 75, gold 100. A random gem is green in 42 of 100 cases, blue 32, purple 18, gold 8.
- Everybody starts with 3. For every round: 3 for a win, 4 for a loss, 4 if nobody won. The loser gets more on purpose
- They are paid on the auction day, all at once, out of a bag (wins) and a chest (losses). More than 8 at once: small ones are changed for bigger ones worth the same, so the show stays short
- What somebody's gems are worth is secret. How many they have is not

## The free pick
On the auction day it comes before the auction, on its own screen, and offers only Tarots and perks. Winner 1 of 3, loser 1 of 5, as before.

**The Wheel of Fortune** (Wyatt, 31 December; no longer about gold): every time the free pick comes up, also in rounds without an auction, its owner chooses from **1 more** perk or Tarot: 1 of 4 after a win, 1 of 6 after a loss. They still take one. It counts from the first pick after it was taken.

## The auction
All players at one table. **From six players on there are two auctions at the same time,** half of the players each, and who is together changes every time: those who met least often come together. Players who are tied on a lot stay together.

**Lots:** 4 with two players, one more for each further player, and one or two more when the auction comes rarely; never more than 8 at the start. Chances: pack 28, spell 27, perk 25, War item 20, Tarot 10, playing cards 8. At most one Tarot, and never one that somebody here has. Playing cards are a Joker, an Ace, a face card, or two of the same.

**Minimum bids,** printed on the lot, 0 is not shown:

| Lot | Minimum |
|---|---|
| Perk | 50; 75 for a perk on 2 ranks or on J, Q or K; 100 on 3 ranks |
| Tarot | 100 |
| Spell | 3 stars: 50. Others: 25 in two of five cases, otherwise nothing |
| War item, pack | in the data |
| Cards | 25 for each Joker or face card, 50 for each Ace |

**Before the bell:** everybody draws their spoils, may look at the lots, play spoils that belong here, and is Ready. Then the bell rings three times.

**Bidding:** in turns, whoever is ahead first (most wins, then most cards), because later is better. A turn is up to **2 gems,** on one lot or on two, one after the other. Doing nothing at the start of a turn is passing, and **whoever passes is out** of this auction. Stopping after one gem is not passing.
- A gem lies on the lot as a pouch in its owner's colour. Everybody sees who bid and how many pouches, nobody what is inside
- **False bids:** everybody has 2 in every auction. Worth 0, and a pouch like any other. They do not carry over
- **Gems that were bid are gone,** win or lose
- It ends when everybody has passed or has nothing left

**The result:** first, all at once, the lots that at most one player bid on. Then the others one after another, the most fought over last. For each, one player after the other opens their pouches, the smallest total first; those within 50 of the highest come in random order, so that being last gives nothing away. The highest total wins, if it is at least the minimum for that player.
- **A tie for the highest:** nobody gets it. The lot stays with all its bids, open, and comes back in the next auction where all of its bidders are
- Nobody reached the minimum: it is gone, and so are the gems

**Packs open at the very end** (Wyatt, 31 December). A pack that was won goes to its owner's seat and stays shut. When the last lot is settled, **everybody opens theirs at the same time,** so nobody waits for anybody else's. Somebody with several opens them one after another. Of the others you see small packs and card backs.

## Spoils
Cards for the auction itself. Nobody buys them: you draw them at the start of an auction, for every round you **lost** since the last one, 2 for a loss with two or three players, 1 with more. At most 5 are kept. The others see how many you have, and what you play. They cost no bid and do not use up the turn.

*Start* only before the bell, *bid* only in your own turn, the rest both.
| | When | |
|---|---|---|
| Exchange | start | Trade in any gems for new ones |
| Haggling | start | Minimum bids are 50 lower for you |
| Stinginess | start | Minimum bids are 50 higher for everyone |
| Luxury | start | Every gem is worth 100 in this auction |
| Deflation | start | Every gem is worth 25 in this auction |
| Wares, Surplus | | One random lot more; two more. Never more than 10 on the table |
| Request | | One lot more: perk, Tarot, pack, spell or War item, you say which |
| Sight | bid | See every bid on one lot |
| Sealing | | Only you can bid on one perk, spell or War item that nobody else has bid on |
| Minor, Good, Major Fortune | | Draw 2, 3 or 5 gems |

**Luxury and Deflation change only what a gem counts for** (Wyatt, 31 December). Every gem keeps its colour and its pile. The point is to spend the small ones while they are worth a lot. The later of the two wins. False bids stay 0.

## Spells
27 of them, in nine elements: basic, nature, fire, ice, electric, wind, magic, holy, chaos.
- **Getting them:** in the auction. A won spell comes as 3 copies with one star, 2 with two, 1 with three
- **Your spells have no fixed number.** Every tome brings **one empty slot** along. At the start of each round all tomes and empty slots are shuffled and **three are dealt.** With 4 tomes that is 3 out of 8. What you do not use goes back
- **Casting** takes no turn, only in your own turn, and **one spell a turn.** A used tome is gone for good, and its empty slot with it
- The others see **how many** you hold this round, never which

**The Hierophant** (Wyatt, 31 December): **one more spell slot,** so four are dealt, and **1 extra charge for every spell.**
- Every tome can be used twice. The first time it stays in its slot, with one charge spent, and can be used again in a later turn or round. The second time it is gone, with its empty slot
- Each tome has its extra charge once; it does not fill up again **[assumed]**. A spent charge stays spent when the Hierophant goes and comes back
- Without the Hierophant, or while Null is on it, a tome that is used is gone as usual, whether its extra charge was spent or not. Null also takes the fourth slot: with four tomes in it the last one goes back for the round
- Only its owner sees the charges: two small diamonds under each tome, one when it was used. The others see that a tome stays
- Not in the game when spells are off

**Mana cost:** `r` red, `b` blue: either can be paid with white. `w` only white. `a` any colour, coloured ones first. `x` as much as you like.

| Spell | Element | Stars | Cost | |
|---|---|---|---|---|
| Arrow | basic | 1 | none | 1 damage to an opposing card |
| Arrows | basic | 2 | none | 1 damage to all opposing cards |
| Catapult | basic | 2 | none | 2 damage to an opposing card |
| Summon | nature | 1 | `bb` | Draw a card |
| Teleport | nature | 1 | `bb` | Swap a card in play with one in its hand |
| Ambush | nature | 1 | `bb` | Play a card from your hand |
| Firebolt | fire | 1 | `r` | 4 damage to a card |
| Enrage | fire | 1 | `r` | Force a card to attack next turn. It gains +2 attack |
| Smoke Screen | fire | 1 | `rb` | Shuffle your cards in play after your turn |
| Ice Bolt | ice | 1 | `bb` | −5 attack to a card for 2 turns |
| Ice Block | ice | 1 | `b` | Freeze a card for 2 turns. The ice takes one hit |
| Ice Trap | ice | 1 | `bb` | −5 attack to both cards in a lane this round |
| Thunderbolt | electric | 1 | `rb` | 2 damage to two opposing cards |
| Charge | electric | 1 | `rb` | +2 strength to all cards in your hand for 2 turns |
| Thunderstorm | electric | 2 | `wa` | 50% chance to hit each opposing card for 2, then repeat |
| Gale | wind | 1 | `w` | Swap a card with a random one from its hand. Winded |
| Wind Bolt | wind | 3 | `ww` | Send a card back to its hand. Winded |
| Wind Storm | wind | 2 | `www` | Swap all opposing cards with random ones. Winded |
| Polymorph | magic | 2 | `aa` | Turn a random card into a 2. Pick it if you pay 2 white |
| Manabolt | magic | 1 | `x` | 1 damage for each mana spent. White counts as 2 |
| Manaburn | magic | 1 | `aa` | 1 damage to a card for each mana your opponent has |
| Holy Light | holy | 2 | `aa` | Reset a card and turn off its perks this round |
| Holy Bolt | holy | 1 | `bb` | Reveal a card |
| Ward | holy | 1 | `bb` | Give one of your cards a 5 shield |
| Chaos Bolt | chaos | 1 | `a` | Turn an opposing card into a random rank |
| Mind Control | chaos | 3 | `wa` | An opposing card attacks another of its own side |
| Warp | chaos | 2 | `aa` | Turn any of your cards into random ranks |

**How they work**
- **Damage** is taken off a card's defense and stays for the round. At 0 it dies, a Joker from any damage. A shield loses as much as it stops
- *Opposing card* means one of theirs. Firebolt, Ice Bolt, Ice Block, Gale and the like also only aim at theirs; Enrage, Holy Light and Teleport at either side
- **Shrug Off** (perk, Wands, 4 to 10): **immune to spells, also your own** **[assumed: "also your own"]**. No spell damages, changes, freezes, moves, opens or helps the card, in play or in hand. It is not a shield: attacks, mana, perks, Battlefields, banners and orbs work on it as always
  - You cannot aim your own spells at it. Somebody else's spell **can** be aimed at it while it is face down, because nothing may give it away. Then the spell is used up, the card only shakes, and "Shrugged off" shows the perk, **never the card**. When the card is open it cannot be aimed at
  - Spells for several cards pass it by: Arrows, Thunderstorm, Ice Trap, Charge, Warp, Wind Storm. Smoke Screen mixes the cards around it. Thunderbolt still hits the other card. Mind Control cannot make it attack, but another card can be made to attack it
  - Summon and Ambush work with such a card, and it may be the one that comes out of a hand in place of another
- **Winded:** a card blown back to its hand cannot be played in its owner's next turn. Everything that was on it is gone. If Wind Bolt takes the last card in play, its owner puts down another at once; without one in hand the round is over
- **Frozen:** 2 turns, one of each player. The card cannot act, and the ice takes one whole hit from anyone, an attack or spell damage. You may break the ice around your own card with another of yours: that is an attack, takes the turn and gives 1 red mana. A Battlefield freezes the same way
- **Enrage:** in its owner's next turn that card has to attack, with +2. They choose the target
- **Thunderbolt:** 2 different cards if there are two. **Thunderstorm:** every opposing card has a 50% chance to take 2; those that did roll again, up to 12 hits in all
- **Smoke Screen** hangs until the end of your turn and then mixes your cards. What the others knew about them is worth nothing any more
- **Polymorph:** a random card for 2 mana of any kind, one of your choice for 2 white
- **Manaburn** counts their mana and takes none
- **Holy Light:** everything that was added to the card goes, good or bad, changes too, and it has no perks for the round
- **Chaos Bolt:** the new rank is never the old one, and the card stays open. **Warp:** any number of your cards, in hand and in play, only you see what they become
- **Mind Control:** two of their cards fight by the usual rules. Shields and ice count. If red meets black, red wins; the same colour kills both. Nobody gets mana

## War items
Bought in the auction, used once, before a round. **Everybody starts the game with one** random War item. **Up to 3 in one round,** each a different kind, at most one Battlefield. There is no limit to how many somebody keeps; computer players stop buying at 6.
- Both choose at the same time and in secret, then they are turned over one after another. Whoever has none only waits as long as the other one takes
- **Nobody is told how many somebody has left**

**Plans,** for one round:

| | |
|---|---|
| Scavenge | The winner takes the cards left in the loser's hand |
| Dimensions | If you lose, the cards left in your hand go under your deck. It comes before Scavenge |
| Morphing | Once a turn, for free, put a hand card under your deck and draw one |
| Necrosis | Your first 3 cards that die go under your deck |
| Battle | One more lane for you. With The World that makes five |
| Tactics | Start with 3 more cards in your hand |
| Aroma | At the start of each of your turns the rival card with the most defense is marked. It is not opened |

**Orbs,** for one round, with a choice when you play them:

| | |
|---|---|
| Null | Pick a rival Tarot. It and its perks do nothing. This also stops what Temperance and Judgement do after a lost round, and the extra choice of the Wheel of Fortune at the free pick after that round (Wyatt, 1 January 2027) |
| Rejuvenation | Pick a number from 2 to 10. All cards of it get +4 strength, for both |
| Corruption | Pick a rank. All cards of it have 0 strength, for both |
| Revelation | Pick a rank. All cards of it are open, for both, in the hand too |
| Chaos | Each card in your hand gets −5 to +5 strength, never 0 |

**Battlefields,** for one round. If both play one, the one of whoever lost the last round counts, otherwise a coin; the other one is kept. **Only somebody who plays one starts one.** The player picks the side it covers.

| | Side | Each turn |
|---|---|---|
| Storm | pick | One time in three, lightning strikes a card there: +2 attack, −2 defense. Not Aces and Jokers |
| Magical | pick | Always: strength is reversed. 2 is 13, K is 2. Aces stay |
| Fiery | pick | Each card there has a 15% chance to catch fire. A burning one gets +1 attack and −1 defense every turn, wherever it is, and sets fire to what it attacks. Not Aces and Jokers |
| Icy | pick | Each card there has a 20% chance to freeze for 2 turns, never all of a side |
| Grassy | pick | Always: cards there stay hidden when attacked, −2 defense |
| Smoky | pick | After every turn the cards there change places. −1 attack |
| Void | pick | Every card there gets a new bonus from −3 to +3 strength |
| Windy | pick | One time in three (35%) a card there is swapped with one from its hand |
| Holy | pick | Each card there that is not open has a 15% chance, each its own, to be **open for good,** with +2 defense |
| Golden | both | At the end of the round both get their gems twice. Not in the game without auctions |

**Holy** (Wyatt, 1 January 2027; before, it opened everything on both sides): open for good means for the rest of the round, wherever the card goes, like one revealed by Holy Bolt. The +2 stays just as long, and a card gets it only once **[assumed]**. On your own side it costs you the secret and gives you defense; on the other side you learn something and make it harder. Cards that are open already get nothing. Cards hidden by a perk or spell that says so stay hidden. Without cards to open it does nothing and the game does not wait. A ring of light, then the number.

Weather never kills the last card a side has: its defense stays at 1 or more.

**Banners** hang on the side of whoever played them, **for 3 rounds,** this one included, and help only that side. At most 3 a side; the same one again starts its three rounds anew.

| | |
|---|---|
| Swords, Cups, Wands, Pentagrams | +2 strength for that suit |
| Numbers | +1 strength for 2 to 10 |
| Middle Lane | +2 strength for your card there |
| Inspiring | Your first attack of each round has +5 |
| Avenging | Each time a card of yours dies, your others in play get +1 strength for the round. It adds up |

In a tournament your banners go with you from opponent to opponent. The Reaper has one War item if you have any.

## Placing the first three cards
30 seconds. The bar is only there for the last 10. When it runs out, random cards are placed for you. Computer players place theirs when they like and wait for nobody. The clock stands while War items are chosen.

## Settings (Warot)
Tabs like Taroker's: Game Rules, Tarots, Perks, Spells, Auction, War Items. Everything counts for every player. Standard values and limits: `src/data/warot-economy.json`. Every perk, Tarot, spell, spoil, pack, plan, banner and Battlefield can be switched off by itself.

## Decided against
The perk **Thaw** does not join (Wyatt, 31 December). With it every Tarot and perk of the notebook is settled: 22 Tarots, 63 perks.
