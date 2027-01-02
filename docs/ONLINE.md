# Putting the game online

The game runs on Cloudflare's free plan. Every room is one Durable Object, a tiny server of its own that keeps the cards.

## The address (since 1 January 2027)
**`https://multiplayer.taroker.workers.dev`**. Two Workers make it:
| Worker | File | What it does |
|---|---|---|
| `multiplayer` | `wrangler.address.jsonc`, `server/address.ts` | The address people open. Holds the app, and passes everything for rooms on to the other one |
| `taroker` | `wrangler.jsonc`, `server/index.ts` | The rooms, the list of open tables, the profiles (`server/profiles.ts`) and the reported bad moves. Its own address, `https://taroker.taroker.workers.dev`, was the address of the game before |

- The rooms stayed where they were, so nothing was lost by moving
- The old address sends everybody on, to the same table. What the browser kept there (settings, shop, saved games, seats) comes along, once for each device: `server/moved.ts` and `public/move-in.html`. Somebody who opens the new address first, without the old one, starts with an empty shop; opening the old address once after that still brings what is missing
- Do not delete the Worker `taroker`

**What can change in the address:** it is always `<Worker>.<account>.workers.dev`.
- The first word is the name of the Worker. Any word with letters, digits and dashes, and Claude Code can change it. Every change makes a new address, and the old one needs a way to send people on, like now
- The second word belongs to the whole Cloudflare account. Wyatt can change it in the dashboard, under Workers & Pages, "Your subdomain", Change. It has to be a word nobody else has. `multiplayer` is taken, `taroker` is ours. Changing it moves every Worker at once, and the old addresses stop
- `.workers.dev` stays. Without it the game needs a domain of its own, such as `taroker.com`, which costs money every year

## What Wyatt does himself
1. Go to `https://dash.cloudflare.com/sign-up`, make a free account and confirm the email. The free plan is enough. Do not add a payment card; if a page insists on one, stop and say so.
2. When Claude Code says it is ready, it runs `npx wrangler login`. A page opens in the browser. Check that it is Cloudflare, then press Allow.
3. The first time, Cloudflare asks for a name for your addresses, such as `wyatt`. It becomes part of the link: `https://taroker.wyatt.workers.dev`. (Done. It is `taroker`.)

Never paste a password, token or key into the chat or into a file.

## What Claude Code does
Cloudflare has two sets of tools at the end of 2026: Wrangler, and a newer `cf` tool with version 2 of its Vite plugin. **Use Wrangler and leave the Vite setup alone.** Both work; Wrangler changes the least here. Check the current pages before writing the configuration, because names have changed this year:
- `https://developers.cloudflare.com/durable-objects/get-started/`
- `https://developers.cloudflare.com/durable-objects/best-practices/websockets/`
- `https://developers.cloudflare.com/workers/static-assets/binding/`

As read on 29 December 2026, `wrangler.jsonc` looks like this:
```jsonc
{
  "name": "taroker",
  "main": "server/index.ts",
  "compatibility_date": "2026-12-28",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "durable_objects": { "bindings": [{ "name": "ROOM", "class_name": "Room" }, { "name": "LOBBY", "class_name": "Lobby" }] },
  "exports": {
    "Room": { "type": "durable-object", "storage": "sqlite" },
    "Lobby": { "type": "durable-object", "storage": "sqlite" }
  }
}
```
The free plan only has the SQLite kind of storage. Older guides use a `migrations` list in place of `exports`.

Scripts: `npm run online` builds and runs everything on this computer (`wrangler dev`), `npm run deploy` runs the tests, builds and puts both Workers online (`npm run release` does only the last part). The app goes first: whoever has the game open loads it again when the rooms have changed, and has to find the new one then.

## The free plan
| What | Per day |
|---|---|
| Requests | 100,000. Twenty messages from a player count as one, messages to players are free |
| Time a room is awake | 13,000 GB-seconds, about 28 hours for one room |
| Rows written | 100,000 |

A profile is a Durable Object of its own, small and asleep nearly all the time. It is written once after a game, once after a purchase, and once on the first visit of a day; a visit that changes nothing writes nothing. At a table the room writes twice more: what it still owes each profile, and that it is paid.

**How far that goes** (1 January 2027, counted in whole games between imitated devices; not read from Cloudflare): a game at a table with others writes about 600 to 1,100 rows and needs about 50 requests, so the rows run out first, after roughly 90 to 160 such games in one day. A game alone only writes a row or two at its end. The real numbers are in Cloudflare's dashboard under Workers & Pages.

They start again at midnight UTC, which is 4 in the afternoon in California in winter. Over a limit, rooms stop working until then; nothing is charged. Files: at most 20,000, each up to 25 MB.

So: let a room sleep whenever nobody is acting (WebSocket hibernation), never poll, and save once per action, not once per effect.

## What was learned
- `npm run deploy` puts a new version online, whenever a step is done and everything passes (`CLAUDE.md`). It cuts connections for a moment; everybody comes back into the same game by themselves
- **Back to the last working version:** `npx wrangler deployments list --name multiplayer` shows the versions of the app, the newest last, and `--name taroker` those of the rooms. `npx wrangler rollback <version id> --name multiplayer` puts an older one back within seconds, and the same with `--name taroker`. Always put back both, or a device is told again and again that its version is not the right one. Rooms keep what they have stored, so a version that cannot read what a newer one wrote needs care
- **Not across a new kind of Durable Object.** Cloudflare refuses to go back to a version of `taroker` from before a class was added, as `Profile` and `Code` were on 1 January 2027. Then go back in git instead: take the older commit, keep `exports`, the bindings and both classes as they are now, and put that online with `npm run release`. Never delete a class to get around it: everything stored in it would be gone for good
- A game can still be stored from before. If what a room or a game writes down changes, `src/online/upToDate.ts` has to bring the old form into the new one, or those games are stuck. Try it with games made by the version that is online
- An alarm at Cloudflare can ring one or two milliseconds early, and one that is set again for that same moment never rings. On Wyatt's own computer it is always on time. `src/online/server.test.ts` imitates the real thing
- A new address opens a few minutes after it was made, once Cloudflare has a certificate for it

## Reporting a bad move of a computer player
Only for testing. Nobody else ever sees the button.
1. Open `https://multiplayer.taroker.workers.dev/?test` once on the device. From then on a small red flag is beside Log. `?test=off` takes it away again
2. Click the flag during a game, pick the move, write what was wrong with it, Send. Without a connection the report waits on the device
3. Claude Code fetches new ones with `npm run badmoves`. They land in `docs/bots/bad-moves/`, and the tests play each of these positions again

The reports are in a free key-value store at Cloudflare named `BAD_MOVES`. Wrangler made it by itself when the first version that needs it was put online. They stay for 120 days, at most 60 are taken in an hour, and nobody can read them from outside. They hold the position and the words, never a name.

## Without Cloudflare: this computer as the server
For when everyone is in the same Wi-Fi and Cloudflare cannot be used. `npm run wifi` builds the game, prints an address such as `http://192.168.1.20:8787`, and serves the app and the rooms from this computer.
- Everyone opens that address, also on this computer, so that the QR code and Copy Link lead to the right place
- If the Mac asks whether `node` may accept incoming connections: Allow
- It works for as long as the command runs and the computer is awake. Ctrl+C ends it
- Phones do not keep their screen lit here, because browsers only allow that at `https` addresses

## Profiles
What somebody owns, earned and did: `SHOP.md`, "Where things are kept". The rules are plain code in `src/profile/`, and `server/profiles.ts` only keeps them at Cloudflare.
- Who a profile belongs to is a long random number with a secret, both made by the device. Cloudflare only keeps a fingerprint of the secret. Nobody else is ever sent the number, not even at the same table
- The device numbers everything it asks for. The same number gives the same answer, so nothing is paid or bought twice, and a report that could not be sent waits on the device (`src/profile/sync.ts`)
- At a table the room counts the game and reports it. If a profile cannot be reached, the room tries again every minute, even after everybody has left
- On the page at GitHub, and while the app is being built, there is no server. There the device answers by itself

## Since A 1.0
A D1 database for usernames, device keys, friends and reports, and secrets for the server, all made by scripts: `PROFILES.md`, `REPORTS.md`. Wyatt does nothing for it except to allow Cloudflare's page if it asks again. Write D1's limits and the daily use into the table above.
