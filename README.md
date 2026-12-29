# Taroker & Warot

Two card games that share one deck of tarot art, playable on a computer or a phone, held either way.

- **Taroker** (Tarot Poker): play poker hands, bend the scoring with tarot cards, win three rounds.
- **Warot** (Tarot War): attack and defend with cards in play, upgraded by perks.

The plan is in `docs/ROADMAP.md`. Open `design/card-lab.html` to see every card.

## On the web
https://robin-bird-bot.github.io/taroker/

Every push to `main` builds the game and puts it there, after a minute or two. `.github/workflows/publish.yml` does that. On GitHub, Settings, Pages, Source has to be "GitHub Actions": with "Deploy from a branch" the page stays blank, because a browser cannot run the source files.

## Running it
Needs [Node.js](https://nodejs.org). In a terminal, inside this folder:

| Command | What it does |
|---|---|
| `npm install` | Fetches the building blocks. Once, and again whenever `package.json` changes |
| `npm run dev` | Opens the game for this computer |
| `npm run phone` | The same, but phones on the same Wi-Fi can open it too, at the "Network" address it prints |
| `npm test` | Runs the tests |
| `npm run build` | Makes the finished website in `dist/` |

Only one of `dev` and `phone` can run at a time. Press Ctrl + C to stop it.

While either is running, add `#/check` to the address to see every tarot at 60, 90, 230 and 480 px wide, or `#/check/fan/warot/8/4` to try the fan with 8 playing cards and 4 others.
