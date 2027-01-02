# A 1.0, "New Faces"

Decided with Wyatt, 1 January 2027. **Comes after phase 9.** No plan mode. Ask Wyatt when something is unclear, but go on with the other steps meanwhile. **When a step is done and all tests pass: commit, merge, push and put it online yourself,** then open the live game and check it. Roll back at once if it is broken.

The cosmetics (card fronts, backs, suits, kill effects) are the next update. What is already in the prototype for them is not finished: **leave it out,** see "Not in this update".

| Step | Read | Code in `design/feel/` |
|---|---|---|
| 1. Small things | below | `computer-players.js`, `shop.js` |
| 2. Balance, four perks | below; `docs/rules/WAROT.md`, `WAROT-ITEMS.md`, `BURDENS.md` | `warot-battlefields.js`, `warot-banners.js`, `table-hand-and-phone-controls.js` (`intelPick`), `taroker-burdens.js` |
| 3. Version and change log | `docs/MENUS.md`, "Version and change log" | `profiles-friends-reports.js` |
| 4. Shop, name colors, bounties | `docs/SHOP.md`, `docs/NAME-COLORS.md` | `shop.js`, `.css` |
| 5. Shop music | `docs/MUSIC.md` | `music.js` |
| 6. Reports | `docs/REPORTS.md` | `profiles-friends-reports.js` |
| 7. Profiles | `docs/PROFILES.md` | the same |
| 8. Friends | `docs/PROFILES.md`, "Friends" | the same |
| 9. Notifications | `docs/PROFILES.md`, "Notifications" | none |

**Open `design/table-prototype.html`:** everything except the four perks and real notifications can be tried there. Profiles and friends are pretend in it. Buttons that begin with "Test" are only there. Pictures for computer, sideways and upright phone: `design/update-a1-0/`. Copy how it looks, moves and sounds.

Steps 1 to 6 do not need profiles and can go online first. **The number A 1.0 appears with the first step that goes online.** In the change log only list what is online; add the rest as the steps follow.

## 1. Small things
- **What bots say disappears after less than a second in the real game.** Find what cuts it short: something redraws the seat, or a later event takes the bubble away. It has to stay **2.6 seconds and 60 ms more for each letter,** whatever the speed setting. Another one may only replace it after that. Test it in a real browser with a fast game
- **Characters go with the difficulty** (Wyatt): `src/data/bot-characters.json`. The Fool is for Random. Everywhere bots are made: both games, tables with friends, tournaments, a bot that fills an empty seat. Changing the difficulty at the table changes the character too. At the end Random is revealed as before, and the bot stays the Fool. **Somebody who leaves and is replaced by a bot keeps their character**
- No character twice, as long as there are free ones for that difficulty. If there is no other way, or several are Random: **the color in front of the name,** "Red Fool", "Blue Fool", and each in that color. Without a second one, just "Fool"
- **Lefty: "Well if it isn't {player}." uses the name the player has chosen,** not the character (Wyatt). Only somebody without a name is called like their character
- **Tome of Martyrs:** new text, in `taroker-rituals.json`. A King of Pentagrams or Wands gives one more hand this round on top of the usual ones, a King of Swords or Cups one more discard. **Check that it really does:** with every number of hands in the settings, with Constellations that change it, twice in one turn, on the last hand, after the last discard, and that the count on the table goes up
- **"Burden Tarots" are now called Alternates** on every screen: gallery, decks, shop, packs, setup, stats. One of them is "Alternate Fiery Devil" only where the kind has to be named; on the card its own name stays. What they do to you is still a **Burden.** Names in code and data stay

## 2. Balance, and four perks
All approved by Wyatt. Numbers belong into the data, texts are there already.

| | Before | Now |
|---|---|---|
| Intel (2, Wands) | look at a rival card | **Using a 2 shows two random cards, you pick the one it becomes.** The other player only learns that a 2 was used. Both cards are drawn like the one before. A bot takes the better one for its plan |
| Holy Battlefield | every card open, both sides | **Its player picks a side.** At the start of every turn each card there that is not open yet has a 15% chance, each its own, to be open for good and to **get +2 defense.** See `WAROT-ITEMS.md` |
| Numbers Banner | +3 | +1 |
| Middle Lane Banner | +3 | +2 |
| Blind, 1 to 5 stacks | 10, 17, 24, 30, 36% | 8, 12, 16, 20, 24%, and **never more than 1 card with 1 or 2 stacks, 2 cards with more** |
| Corrupted Hanged Man | up to 3 hands | up to 2 |

**Four new perks for 4 to 10,** so every suit has 11, 67 in all. In `warot-perks.json`:
- **Hunter** (Swords): while in play, you see the rival card with the lowest defense
- **Doomsayer** (Cups): while in play, you see every rival card with 13 or more attack
- **Spellsword** (Wands): +4 attack on a turn in which a spell was used, **also a rival's**
- **Parry** (Pentagrams): +3 attack against the rival card with the highest attack

Details **[assumed]** where Wyatt did not say:
- Hunter and Doomsayer show the card **only to their owner, for as long as the perk's card lives** (Wyatt). It is turned over on the owner's screen only, with a small eye in the perk's color. The server sends it to nobody else; the other player is not told. When the perk's card leaves, those cards are closed again, unless something else keeps them open
- Hunter looks when it enters play, and again when the card it shows is gone. **It moves to a new card with lower defense as soon as that enters the field** (Wyatt, 1 January 2027, while this was built). It does not move when the defense of cards already in play changes. With equal defense: chance. Doomsayer always looks: whatever reaches 13 is shown from then on
- Cards hidden by grass or smoke are not shown, and Jokers do not count
- Spellsword: your own spell counts until the end of this turn, a rival's spell until the end of your next turn, because attack is only of use on your turn. Once, not for each spell. Sparks on the card while it works
- Parry: with equal attack all of them count. Before the attack the game must not say that a closed card is the strongest. It shows in the fight and in the log, as with Mage Hunter
- Bots use all four, and never what the other side's perks have seen. Put the new numbers through the balance tool and report; **suggestions only**

## Tests
- Every rule above with an example that fits and one that nearly fits
- **What every device is sent:** Hunter, Doomsayer, Intel and Holy are secrets or stop being some. Compare both sides' `viewFor`
- 2,000 games with bots for each game, all end. Old saves and tables that are being played go on
- Profiles, friends, reports: the lists at the end of their files
- In a real browser on all three screens, also with Effects off and with the keyboard alone

## Not in this update
In the prototype, but **leave it out** until the cosmetics update:
- Card fronts, card backs, kill effects, choosing cards in the Cards tab. In this update that tab only has the **Golden Tarots,** see `DECKS.md`
- Everything under **Cosmetics** in the shop: the tab is there, with the "Out of Stock" sign
- Art packs and the Mystery Pack: not on the shelf at all
- `design/feel/card-looks.js` is only there because other files refer to it

## Assumptions, for Wyatt to change
1. The details of the four perks above
2. Everything marked **[assumed]** in `PROFILES.md` and `REPORTS.md`
3. Name colors: whoever owns one keeps it. New tasks count from now on, old progress is not carried over, except kills with a suit
4. Weekly bounties: 400 tickets, and the six for each game in `bounties.json`

## Write into the project's own notes
- `CLAUDE.md`: `docs/PROFILES.md`, `docs/REPORTS.md`; how versions are counted; and **"read the reports" means `npm run reports`**
- `ROADMAP.md`, `DECISIONS.md`: what is in the copies that come with this update. Keep rows of your own that are not in them

## Report
What is online, what was wrong with the speech bubbles and with the Tome of Martyrs, what is used of Cloudflare's free plan, a short test list for computer and phone, the assumptions, then the questions.
