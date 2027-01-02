# Your own decks

Decided with Wyatt, 1 January 2027. The editor works in `design/table-prototype.html`; code `design/feel/decks.js`, `.css`. Numbers: `src/data/deck-rules.json`. Pictures: `design/phase-9/deck-*`.

## What you have
Everybody begins with **one of every normal card:** each Tarot, Ritual, perk, spell and War item, one of each playing card, two Jokers. No Alternates. More copies come from packs. **Four of each at most.** Star levels come later (phase 6d).

## What a deck needs

| Taroker | |
|---|---|
| Tarots | 21 to 42. Alternates count, and **each one needs two regular ones** beside it |
| Rituals | at least 30 |
| Playing cards | 40 to 60 |

| Warot | |
|---|---|
| Tarots | at least 11 |
| Perks | at least 30 |
| Spells | at least 12 |
| War items | at least 12 |
| Playing cards | exactly 30, and **together a strength of 230 at most:** an Ace 8, a King 13, a Queen 12, a Jack 11, a Joker 5, numbers what they say |

Never more copies than you own, never more than four.

## The editor
Main menu, **Decks.** As many decks as you like for each game, each with a name; New, Rename, Copy, Delete (asks once more by turning into "Really?").
- **Overview** shows all parts at once, and what is missing in each
- In a part: the deck on top, in the middle the card you chose with its text and minus and plus, below everything you own. Filters, "Not in Deck", **Fill** (adds fitting cards until the part is valid) and **Empty**
- A tab is green when its part is ready, else red. A deck that is not ready has a "!"
- When something does not go, the words say why ("Every Alternate needs two regular ones.")
- **Golden Tarots are no longer switched on here,** but under You, in the new tab **Cards** (Wyatt, 1 January 2027): everything that only changes how cards look belongs there. All golden ones you have, a click puts one on or takes it off. **A red ! on each new one and on the tab, until it was chosen once.** Nothing there yet: "No Golden Tarots yet". A golden picture is still not part of a deck: once on, it is seen in every mode, also in Basic, and the others see it too. Golden means the same drawing in shades of gold: `#goldf` in `design/feel/shop.js`. Work it out once for each card and keep the picture
- **Keep room for more in that tab.** Next come fronts for any choice of cards (single ones, several, suits, ranks, all), one back for all cards, and kill effects. So save "which look does this card wear", with golden as the first of them. The prototype shows how it will be

## Modes
**Singleplayer** and **Multiplayer** lead to a choice of large cards first (`design/phase-9/modes-*`):

| | |
|---|---|
| **Basic** | Everyone has the same cards, as until now, with all settings |
| **Decks** | Everyone brings their own deck |
| **Campaign** (alone), **Ranked** (with friends) | There, but dark with a "Soon" band |

With friends the host chooses when making the table. The list of open tables shows it.

### Decks in Taroker
- Tarots, Rituals and playing cards come from your own deck. Its themes are the Burdens that are in it, so the theme screen at the start is left out
- Settings about the contents of decks are dead in this mode: Tarots, Rituals, Burdens. All others stay
- In the prototype this can be played

### Decks in Warot
**Decided with Wyatt:**
- **Playing cards:** your 30 are your draw pile, nothing else is drawn from the 52
- **The first Tarot, and every free pick,** offers Tarots and perks from your own deck. A copy you took is gone from it for this game
- **In the auction a lot only has a kind:** "a perk", "a Tarot", "a spell", "a War item", with its minimum bid. **Everybody sees a card of their own deck in it,** and the winner gets the one they saw. What the others see in it stays secret
- **Packs and playing cards in the auction are random and the same for everyone,** as in Basic
- If your deck has nothing of that kind left, a random one of that kind **[assumed]**. The minimum bid of a perk goes by the cheapest one anybody sees in it **[assumed]**
- **As built:** `src/games/warot/decks.ts`. A player has `own`, the copies that are left. A lot has `ware: { each: 'perk' }` and, in `theirs`, what everybody sees in it. A copy somebody sees in a lot is spoken for until that lot is settled, and one that ties comes back with the same cards in it. A spell still gives as many copies as it always does, and uses up one card of the deck. War items at the start come from the deck as well. The Reaper has no deck and is given anything, as in Basic

### Both
- **As built:** a deck is a list such as "tarot:sun: 2" in `src/profile/decks.ts`. The rules of Taroker get it as `OwnDeck` (`src/games/taroker/decks.ts`) and tell several copies of a card apart by a number behind its name. What somebody brings comes out of `src/profile/brings.ts`, on the device and on the server alike
- **Computer players bring decks too:** built for their archetype from everything there is, within the same rules, with up to two copies for Easy, three for Normal, four for Hard **[assumed]**. Put them together once with the trained bots and keep them in a file, rather than by chance at every game. Never a bonus beyond the rules
- At tables with friends **the server checks every deck** against the profile of its owner. Somebody whose deck is not ready sees it on the table and can open the editor or take the starting deck
- Nobody sees what is in another deck, only how many cards it has
