# Putting the game online

The game runs on Cloudflare's free plan: one Worker that serves the app and holds the rooms. Every room is one Durable Object, a tiny server of its own that keeps the cards.

## What Wyatt does himself
1. Go to `https://dash.cloudflare.com/sign-up`, make a free account and confirm the email. The free plan is enough. Do not add a payment card; if a page insists on one, stop and say so.
2. When Claude Code says it is ready, it runs `npx wrangler login`. A page opens in the browser. Check that it is Cloudflare, then press Allow.
3. The first time, Cloudflare asks for a name for your addresses, such as `wyatt`. It becomes part of the link: `https://taroker.wyatt.workers.dev`.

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
  "durable_objects": { "bindings": [{ "name": "ROOM", "class_name": "Room" }] },
  "exports": { "Room": { "type": "durable-object", "storage": "sqlite" } }
}
```
The free plan only has the SQLite kind of storage. Older guides use a `migrations` list in place of `exports`.

Scripts: `npm run online` builds and runs everything on this computer (`wrangler dev`), `npm run deploy` runs the tests, builds and puts it online (`wrangler deploy`).

## The free plan
| What | Per day |
|---|---|
| Requests | 100,000. Twenty messages from a player count as one, messages to players are free |
| Time a room is awake | 13,000 GB-seconds, about 28 hours for one room |
| Rows written | 100,000 |

They start again at midnight UTC, which is 4 in the afternoon in California in winter. Over a limit, rooms stop working until then; nothing is charged. Files: at most 20,000, each up to 25 MB.

So: let a room sleep whenever nobody is acting (WebSocket hibernation), never poll, and save once per action, not once per effect.

## What was learned
- The address is `https://taroker.taroker.workers.dev`. `npm run deploy` puts a new version there, whenever a step is done and everything passes (`CLAUDE.md`). It cuts connections for a moment; everybody comes back into the same game by themselves
- **Back to the last working version:** `npx wrangler deployments list` shows the versions, the newest last. `npx wrangler rollback <version id>` puts an older one back within seconds. Rooms keep what they have stored, so a version that cannot read what a newer one wrote needs care
- A game can still be stored from before. If what a room or a game writes down changes, `src/online/upToDate.ts` has to bring the old form into the new one, or those games are stuck. Try it with games made by the version that is online
- An alarm at Cloudflare can ring one or two milliseconds early, and one that is set again for that same moment never rings. On Wyatt's own computer it is always on time. `src/online/server.test.ts` imitates the real thing
- A new address opens a few minutes after it was made, once Cloudflare has a certificate for it

## Reporting a bad move of a computer player
Only for testing. Nobody else ever sees the button.
1. Open `https://taroker.taroker.workers.dev/?test` once on the device. From then on a small red flag is beside Log. `?test=off` takes it away again
2. Click the flag during a game, pick the move, write what was wrong with it, Send. Without a connection the report waits on the device
3. Claude Code fetches new ones with `npm run badmoves`. They land in `docs/bots/bad-moves/`, and the tests play each of these positions again

The reports are in a free key-value store at Cloudflare named `BAD_MOVES`. Wrangler made it by itself when the first version that needs it was put online. They stay for 120 days, at most 60 are taken in an hour, and nobody can read them from outside. They hold the position and the words, never a name.

## Without Cloudflare: this computer as the server
For when everyone is in the same Wi-Fi and Cloudflare cannot be used. `npm run wifi` builds the game, prints an address such as `http://192.168.1.20:8787`, and serves the app and the rooms from this computer.
- Everyone opens that address, also on this computer, so that the QR code and Copy Link lead to the right place
- If the Mac asks whether `node` may accept incoming connections: Allow
- It works for as long as the command runs and the computer is awake. Ctrl+C ends it
- Phones do not keep their screen lit here, because browsers only allow that at `https` addresses
