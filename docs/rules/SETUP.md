# Setting up a game of Taroker

Decided with Wyatt, 29 December 2026. Working version: `design/feel/setup-screen-and-turn-timer.js` (and `design/feel/setup-constellation-odds.js` for the Constellation page). All settings count for every player at the table, not just the one who sets them. They are remembered.

## The screen
- Six wide windows over a quiet starry sky: **Players, Game Rules, Tarots, Rituals, Constellations, Ready**. Each shows only its title and some pictures. Stacked on a computer and an upright phone, two columns on a sideways phone
- A click opens that page as a plain window. **Back** in its top corner returns to the six. **Reset** puts that page back to normal
- **Ready** starts the game. The settings can be opened again later; Back then returns to the running game, Ready starts a new one
- Keep the pages plain: ordinary buttons, solid background. The six windows carry the pictures, except Ready: a plain button filled with its own bright green

## Players
- Touching a portrait opens the 22 characters and the six colours for that player, see "Portraits" in `TABLES.md`. Reset gives everyone random ones again
- **Names:** every computer player has a text box with its name, up to 12 letters. It shows the name of its Tarot until the player types something else. See "Names" in `TABLES.md`
- In a room the host opens the same windows without Players and Ready. The others can look but not change anything
- Number of players: 2 to 4. Standard 4
- **Difficulty** (Easy, Normal, Hard, Random) and **Archetype** (arrows through the list, Random at the end) for each computer player, each with a question mark. Standard: Normal and Random. What they mean: `../bots/BOTS.md`. Pictures: `design/phase-7b/players-*`

## Game Rules
| Setting | From | To | Standard |
|---|---|---|---|
| Victories to win | 1 | 9 | 3 |
| Last round | Off, then 2 | 30 | Off |
| Hands each round | 1 | 6 | 3 |
| Discards each round | 0 | 6 | 2 |
| Cards in hand | 5 | 12 | 7 |
| Turn timer | Off, then 15, 20, 30, 45, 60, 90 | 120 seconds | Off |

- **Last round:** when that round is over, whoever has the most victories wins the game. If several have the same, they share it (Wyatt: "wins or ties"). This is only for the last round. When several players reach the victories to win in the same round, the rule in `TAROKER.md` under Ties still holds: each of them plays one more hand. The prototype shares it there too; do not copy that. If nobody has any, nobody wins. Reaching the victories to win ends the game earlier, as always
- Constellations add to these numbers or replace them, as their cards say. There is always at least one hand to play. Supernova's ten cards come on the last turn if there are fewer than five turns
- **Turn timer:** counts down on your turn and while you choose Rituals, and stands still while anything is moving. Every play or discard starts it again. A thin bar above the buttons shows it, with a number for the last ten seconds, red and ticking for the last five. When it runs out on your turn, the cards you have picked are played if they make a hand, otherwise your best single card. At the altar the game goes on with what lies there. Online, the server keeps the time. Then it must also run while a player is choosing something in the middle of a turn, such as a target for a Tarot: when time is up, the first allowed answer is given. The prototype stands still there
- With 5 or more victories to win, the stars beside a player's name become one star and a number, such as 2/9

## Tarots
- All 22 basic Tarots with how many of each are in the deck, two to start with. + adds one, – takes one away
- There are **10 points** for now. Every card added or taken away costs 1, and undoing a change gives the point back. A card can go down to 0 and up to 4
- Everyone plays with the same changed deck
- **Burdens:** Off, Rare, Normal, Common. Burdens come from the themed Tarots, so this sets how many of those are in each deck: 0, 5, 10, 20
- **Off** also takes away the choice of themes, all themed Tarots, and the Rituals that only make sense with Burdens: Sigils of Burnguard, Blindguard, Corruption, Sickness, Hexlessness and Swiftmend, Bounty of Healing, Relic of Purity (`BRIT`). Confirmed by Wyatt. Items made later that deal with Burdens belong on that list

## Rituals
- Rituals as a whole: on or off. Off means no altar, no Ritual slots, no Ritual cards
- Every single Ritual can be switched off, or a whole kind at once. Touching one shows what it does
- **Rituals to pick from:** 1 to 10, standard 3. **After a lost round:** 1 to 10, standard 5 (its own setting, confirmed)
- **Altar places:** one by one (one in round 1, two in round 2, three from round 3), or all open from the start. **Places that stay locked:** none, 1 or 2
- With seven or more to pick from, the altar shows them in two rows with the words beside each; a sideways phone scrolls

## Constellations
See CONSTELLATIONS.md, "How often each kind comes".

## Warot
Its own windows in the same style, opened from the table before a game: Game Rules, Tarots, Perks, Spells, Auction, War Items. Everything counts for every player. Values, limits and what each is called: `src/data/warot-economy.json`. Code: `design/feel/warot-settings.js`. Pictures: `design/phase-7/settings-*`.
- **War Tent** is the auction's other look: a tent at night instead of the cloth on the table. Only the look
- **How often** the auction comes: "Everyone once" (every X − 1 rounds) or 1 to 7 rounds
- Tapping a perk, Tarot, spell, spoil, pack, plan, banner or Battlefield takes it out of the game or puts it back; its text is at the bottom of the window. "All on" and "All off" for each group
- With everything off, Warot is what it was before phase 7
