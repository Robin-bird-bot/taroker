# Phase 6a: Taroker's Rituals

80 Rituals, the altar where they are played, and longer star patterns. Start only when phase 5b is done. There is no plan to approve. Ask Wyatt questions whenever something is unclear.

Everything here works in `design/table-prototype.html`. Press Test, then "Get a Ritual", to put any of them into play, or "Open the altar". Copy how it looks, moves and sounds. Its rules code and bots are stand-ins; the rules are in `docs/rules/RITUALS.md`.

## Files
| What | Where |
|---|---|
| Every Ritual: type, name, text, colour, art, and what it asks for | `src/data/taroker-rituals.json` |
| Rules and details | `docs/rules/RITUALS.md` |
| What was decided | `docs/DECISIONS.md`, the "Taroker:" lines at the end |
| Art | `public/art/rituals/`: items `<id>.png`, `smoke-<id>.png`, `sq-<type>.png` (`sq-spec` for Specialties), `glow`, `altar`, `flame` (4 frames), `dagger`, `book` |
| Animation and sound | `docs/FEEL.md`, "Taroker Rituals", and `design/feel/taroker-rituals-*.js` |
| Where things sit | `docs/TABLES.md` |
| Pictures | `design/rituals-phase-6a/` |
| Star patterns | `src/data/constellations.json` and `public/art/constellations/pixel/*-card.png` |

Pictures 39 to 45, 74 and 102 belong to later phases.

## Build
1. **Ritual decks.** Everyone has their own shuffled 80. Deal 3 at the start of the game. At the start of each later round, draw up to 3 after a win and up to 5 otherwise. More than that is kept, not thrown away. Used ones go to a discard pile that is reshuffled when the deck runs out.
2. **The Ritual phase,** after everyone holds 7 cards. In turn from the dealer: throw away any you do not want, throw away old Sigils, place up to 3 counting Sigils in play, take any back, begin. Save it, so a reload returns to the altar.
3. **Effects by hook.** Each Ritual is one entry looked up by id that joins in at certain moments: building the deck, drawing a card, hand size, reading a hand, scoring a card, scoring a hand, start of turn, end of turn, a hand played, a Tarot played, a discard, end of round. The altar, the engine and the bots all read the same entry.
4. **Reading hands** now depends on the player: four-card and six-card straights and flushes, straights that wrap, and Jokers worth 0.
5. **Hands that change** keep their type and bonus. Only the values are counted again. A hand can end up with no cards.
6. **Scoring steps with their source,** for Potions as for Constellations: card values and Constellation, Potions on cards, Tarots, Hermit, the total, then the hand's bonus and Potions on the hand. Points for the player are kept apart.
7. **Pending choices** for everything with `asks` in the data file, and for card powers.
8. **Card powers** on your turn, which do not use it: Martyrs, Transport, Attraction, Thieves, Sacrifice and Royalty.
9. **Face-down hands** (Shadows). `viewFor` sends no cards, type or score to the others until the round ends.
10. **Altar, entrances, square cards, smoke and glow** on all three screens.
11. **Computer players** use all 80. They pick Rituals that suit the hand they hold, throw away useless ones, and aim powers at whoever is ahead. Bots should hold real Tarots, because Secrets copies one.
12. **Star patterns:** use the new coordinates and cards everywhere.
13. **Test panel:** any Ritual into play, and the altar.

## Leave out
Burdens and the themed Tarots, Tome of Treasures, changing your Ritual deck, star levels, Fools played inside hands.

## Rules that are easy to get wrong
- **Permanent and not:** Antisuit and Antirank last the whole game, even if the Sigil is thrown away. Traitors and Nightmares last the round
- **Nightmares** hits every player, the one who played it too
- **Shapeshift** works after every draw, not once. Its Jokers are worth 0, also in hands of other players' making
- **Changes on drawing** (Scouting, Nobility, Shifting) do not touch the cards already held
- **Stars** changes the Constellation for everyone, also Centaurus's extra play and Lyra's extra cards
- **Swiftness:** 3 plays become 4 plays in 2 turns, and 1 more discard
- **Monsters** repeats until no 2, 3 or 4 is left, also when the draw pile runs out
- **Dew's** last turn happens once, even if that turn is used to discard
- **Dimensions:** kept cards must not also be in the next draw pile
- **Transport and Attraction** can be used without limit. Attraction adds the card's value but never improves the hand's type
- **War** reverses only what the player's own Tarots add to other players' hands
- **Magic** counts every Tarot, played alone, with a hand or on a hand
- **Defeat** gives the lowest player three Tarots, whoever played the Bounty
- With all 22 Tarots in hand there is nothing left to draw

## Test
- Every Ritual with at least one worked example, and every pair that changes the same thing: Size with Restriction and Cycles, Monsters with Scouting, Shapeshift with Funk, Protection or Stonewall with War, Expansion with Dew and Lyra
- Eternatome and Permapotion with each Tome and Potion, over three rounds
- The steps of every hand always add up to its score
- No card is lost or doubled, except where a card moves between players, and no Ritual is in two places
- Nothing in `viewFor` or the log gives away a face-down hand, held Rituals, or draw piles
- Reloading or turning the phone at the altar and during every choice
- Hands of 0 to 8 cards on the table on all three screens
- 1,000 bot-only games all finish and use every Ritual. Report which ones win far more or less than the rest. Attraction, Monsters and Swiftness are the ones to watch

## Done when
Wyatt can play Taroker with all 80 Rituals, on his computer and on his phone.

## End report
What was built, a short test list for computer and for phone, how often each Ritual was on the winning side, assumptions made, then questions.
