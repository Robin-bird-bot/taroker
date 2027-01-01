# Phase 7b: computer players that think, and Sanguine

Decided with Wyatt, 31 December 2026. **Comes after phase 7 is finished and online,** with its first balance test. No plan mode. Ask Wyatt when something is unclear, but go on with the other steps meanwhile. When a step is done and all tests pass: commit, merge, push and put it online yourself. Roll back at once if the live game is broken.

| Step | Read | Code in `design/feel/` |
|---|---|---|
| 1. Sanguine, and a clash of names | `docs/rules/BURDENS.md` | `taroker-burdens.js` (`feast`, `burdens`, `bdParts`) |
| 2. Choosing them, the reveal | `docs/bots/BOTS.md`; `docs/rules/SETUP.md`, "Players"; `docs/MENUS.md` | `computer-players.js`, `.css`; `bot` in `front-door-and-room.js` |
| 3. Bad move | `BOTS.md`, "Bad move" | `badMove`, `botMoves` |
| 4. Warot: how they think | `BOTS.md`, `docs/bots/WAROT-GUIDE.md` | |
| 5. Taroker: how they think | below | |
| 6. Training and archetypes | below | |
| 7. Reactions and thinking time | `BOTS.md` | `react`, `RXT` |
| 8. Balance again | below | |

Pictures: `design/phase-7b/`. In the prototype the Test button at Warot's table shows every reaction.

## 1. Sanguine, and a clash of names
Wyatt: too strong, especially for bots. Measured in 9,000 rounds each: with cards well arranged it used to **add** 4 to 7% to a round, now it costs 5% with one stack up to 15% with five, about like Burned.
- It only takes: no +1 for its own suit any more, neither for the card nor for its neighbours
- **It works in played hands too, once for each hand,** at the start of its player's next turn, or when the round ends before the points are counted. Then that hand is docile and its tentacles fade. So every hand is hit exactly once, the last one too
- In the hand as before, every turn
- **A clash in phase 7's styles:** `.bnl` meant both the diamonds under a banner and the name field of computer players in Taroker's setup, which moved it under the portrait. The banner's are called `.wbd` now. Check that the name fields in Players are beside the portraits

## 2. Choosing them
- **Taroker:** in Players, two rows for each computer player. **Warot, and both games with friends:** a plate under each computer player at the table with what is chosen; touching it opens a window. "Use for every bot" copies it. The host chooses, the others see it
- Archetypes with arrows, because training may find more of them. Standard: Normal and Random. Remembered for each seat
- What Random became is only on the server until the end. **It is not sent to anybody before,** and no reaction line may be sent together with its archetype's name

## 4. Warot: how they think
A way that fits these rules, where much is hidden:
1. **What could be there:** from everything seen, keep a picture of each hidden card, hand and deck. Draw some dozens of complete guesses from it
2. **Try the moves:** for each sensible move play each guess on for a while with a fast, simple player on both sides, and see how it ends. Hard looks deeper and uses more guesses
3. **Judge by the whole game,** not the round: cards both sides will have left, the chance to win the round, perks, spells and gems kept
4. **Bend by traits,** more at Easy than at Hard
- Rules are never copied into the bots: they try moves with `applyAction` itself, so that changed cards and new items work at once
- Everything in the guide gets a position to prove it. At least: stops drawing in a lost round; finishes a won one instead of adding cards; does not attack a seen card it loses to without gaining something; remembers a card through a shuffle as "one of these"; guards a revealed King against an Ace; does not always put the strong card in the same lane; does not put an Ace down right after a King was revealed, every time; waits with the King until it is safe; uses Jokers when much is unknown
- **Mana, spells, War items, Battlefields and the auction** have no guide. Here training decides; write what it finds into `docs/bots/WHAT-TRAINING-FOUND.md` in plain words, because Wyatt wants to learn from it
- In tournaments they know who leads. An auction is also about what others must not get

## 5. Taroker: how they think
Wyatt finds them already quite good. So measure first, then improve what loses points: building up to strong hands over the three hands and the discards, real odds for every discard, what still can and cannot be made, Tarots and Rituals at the best moment and on the right player, Constellations, arranging the hand against Burdens. Difficulty: Easy looks at this hand, Normal at the next, Hard plans all its hands and keeps an eye on what rivals need.

## 6. Training and archetypes
- **A league:** many sets of traits play each other, thousands of games, both seats, two to eight players. Winners are varied and play again
- **Keep them different.** Group sets that win in the same way; the best of each group is a candidate. An archetype has to be told apart by how it plays (how often it attacks, draws, bluffs, how long its rounds are), not only by its numbers. If a fourth or fifth strong one turns up, give it a name and show Wyatt
- **Strength:** Hard beats Normal, and Normal beats Easy, in 62 to 75% of games with two players **[assumed]**
- **Against learning only each other's habits:** always keep some old and some random opponents in the league, and test at the end against ones that were never used
- Numbers and names end up in `src/data/bot-archetypes.json`. Training is `npm run train`, seeded, and can be run again after every change of the rules
- **Time:** a move must be found in the time they would think anyway. On a phone alone: in a worker, so that nothing stutters. At online tables on the server: check what Cloudflare's free plan allows for computing time **first,** and keep a good margin. If Hard does not fit, look less far there and tell Wyatt, never make the room fail

## 8. Balance again
Run phase 7's balance test with the trained players: Hard, all archetypes, two, four and eight players. **Now also every Tarot and every perk, and Taroker's Tarots, Rituals, Burdens and Constellations.** In the report: what changed against the first test, and whether something is only strong in one archetype's hands. **Suggestions only.** Rules and numbers are Wyatt's decision.

## Tests
- Nothing hidden reaches a bot: change every card it cannot see, and it makes the same move with the same seed
- 1,000 games with every difficulty and every archetype, alone and mixed, all end
- No bot holds up a game: a move always comes within the limit, also when something goes wrong (then the simple player moves)
- Sanguine: one and five stacks, in the hand, in a played hand, the last hand, cured in between, Relic of Protection, Jokers beside it
- Old saves and rooms without these settings: Normal and Random
- In a real browser on all three screens: choose, play, see the reveal, send a bad move

## Assumptions, for Wyatt to change
1. Sanguine's bite in a played hand comes at the start of the next turn. A Joker beside it loses too, as before
2. Names and number of Taroker's archetypes
3. How much stronger Tactical and Hard are, see above
4. What Hard notices about you counts for this game only and is not stored
5. The Reaper plays Hard and Tactical
6. A computer player that takes over for somebody who lost the connection plays Normal and Tactical, without reactions
7. All reaction lines are first drafts

## Write into the project's own notes
- `CLAUDE.md`, "Where things are": `docs/bots/`
- `ROADMAP.md`: phase 7b after 7. Next: shop and progress
- `DECISIONS.md`: the rows of "Computer players" in the copy that comes with this update. Keep rows of your own that are not in it

## Report
What is online, how the three difficulties and the archetypes do against each other (one small table for each game), what training found in ten lines, the balance suggestions as a list to say yes or no to, a short test list for computer and phone, the assumptions, then the questions.
