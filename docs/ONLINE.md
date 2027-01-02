# Putting the game online

The game runs on Cloudflare's free plan. Every room is one Durable Object, a tiny server of its own that keeps the cards.

## The address (since 1 January 2027)
**`https://multiplayer.taroker.workers.dev`**. Two Workers make it:
| Worker | File | What it does |
|---|---|---|
| `multiplayer` | `wrangler.address.jsonc`, `server/address.ts` | The address people open. Holds the app, and passes everything for rooms on to the other one |
| `taroker` | `wrangler.jsonc`, `server/index.ts` | The rooms, the list of open tables, the profiles (`server/profiles.ts`) and the reports (`src/online/takeReport.ts`). Its own address, `https://taroker.taroker.workers.dev`, was the address of the game before |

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

Scripts: `npm run online` and `npm run wifi` first make a secret and a database for this computer only (`npm run here`; `.dev.vars` and `.wrangler/` are not in git). `npm run online` builds and runs everything on this computer (`wrangler dev`), `npm run deploy` runs the tests, builds and puts both Workers online (`npm run release` does only the last part). Before that it brings the tables of the database up to date (`server/migrations/`); a file there that has been online is never changed, a new one is added. The app goes first: whoever has the game open loads it again when the rooms have changed, and has to find the new one then.

## The free plan
| What | Per day |
|---|---|
| Requests | 100,000. Twenty messages from a player count as one, messages to players are free |
| Time a room is awake | 13,000 GB-seconds, about 28 hours for one room |
| Rows written | 100,000 |
| D1, the database: rows read and written | 5 million and 100,000, counted apart from those of the rooms |
| D1: space | 500 MB for one database, 2 MB for one row |

A report is one row and two more for its indexes, with a picture of up to 210 KB and the game so far, mostly 30 KB. With more than 350 MB in the database, pictures and games are left out and only the words are kept.

A profile is a Durable Object of its own, small and asleep nearly all the time. It is written once after a game, once after a purchase, and once on the first visit of a day; a visit that changes nothing writes nothing. At a table the room writes twice more: what it still owes each profile, and that it is paid.

**How far that goes** (1 January 2027, counted in whole games between imitated devices; not read from Cloudflare): a game at a table with others writes about 600 to 1,100 rows and needs about 50 requests, so the rows run out first, after roughly 90 to 160 such games in one day. A game alone only writes a row or two at its end.

**Friends** (2 January 2027, counted the same way): somebody with ten friends who opens the game, looks at the list once and goes again needs about 33 requests and writes 4 rows. **Fifty people with ten friends each, three times a day: about 5,000 of the 100,000 requests and 600 of the 100,000 rows.** An open app costs nothing while nothing happens, because its line sleeps and the sign of life every 45 seconds is answered without waking it. All of this comes twice for every friend, so it grows with the number of friends: with fifty friends each it would be about a quarter of the requests.

The real numbers are in Cloudflare's dashboard under Workers & Pages.

They start again at midnight UTC, which is 4 in the afternoon in California in winter. Over a limit, rooms stop working until then; nothing is charged. Files: at most 20,000, each up to 25 MB.

So: let a room sleep whenever nobody is acting (WebSocket hibernation), never poll, and save once per action, not once per effect.

## What was learned
- `npm run deploy` puts a new version online, whenever a step is done and everything passes (`CLAUDE.md`). It cuts connections for a moment; everybody comes back into the same game by themselves
- **Back to the last working version:** `npx wrangler deployments list --name multiplayer` shows the versions of the app, the newest last, and `--name taroker` those of the rooms. `npx wrangler rollback <version id> --name multiplayer` puts an older one back within seconds, and the same with `--name taroker`. Always put back both, or a device is told again and again that its version is not the right one. Rooms keep what they have stored, so a version that cannot read what a newer one wrote needs care
- **Not to a version from before the profiles** (2 January 2027, commit `9dde142`), or only in an emergency. Devices that have been here since then no longer have their old secret, and the older version knows nothing of the cookie: nothing is lost on the server, but nobody could open their profile until a newer version is online again. Put what is broken right in a new version instead
- **Not across a new kind of Durable Object.** Cloudflare refuses to go back to a version of `taroker` from before a class was added, as `Profile` and `Code` were on 1 January 2027. Then go back in git instead: take the older commit, keep `exports`, the bindings and both classes as they are now, and put that online with `npm run release`. Never delete a class to get around it: everything stored in it would be gone for good
- A game can still be stored from before. If what a room or a game writes down changes, `src/online/upToDate.ts` has to bring the old form into the new one, or those games are stuck. Try it with games made by the version that is online
- An alarm at Cloudflare can ring one or two milliseconds early, and one that is set again for that same moment never rings. On Wyatt's own computer it is always on time. `src/online/server.test.ts` imitates the real thing
- A new address opens a few minutes after it was made, once Cloudflare has a certificate for it

## Reports
What people write with the red flag or B (`REPORTS.md`) is in the D1 database `taroker`, in the table `reports`. `npm run reports` fetches the new ones into `docs/reports/`, with the sign-in to Cloudflare of this computer. Nobody can read them from outside.

Until A 1.0 there was a store named `BAD_MOVES` for the bad moves from testing. Everything in it was fetched; it is not used any more and can be deleted in the dashboard under Storage & Databases, KV. It costs nothing if it stays.

## Without Cloudflare: this computer as the server
For when everyone is in the same Wi-Fi and Cloudflare cannot be used. `npm run wifi` builds the game, prints an address such as `http://192.168.1.20:8787`, and serves the app and the rooms from this computer.
- Everyone opens that address, also on this computer, so that the QR code and Copy Link lead to the right place
- If the Mac asks whether `node` may accept incoming connections: Allow
- It works for as long as the command runs and the computer is awake. Ctrl+C ends it
- Phones do not keep their screen lit here, because browsers only allow that at `https` addresses

## Profiles
What somebody owns, earned and did: `SHOP.md`, "Where things are kept". The rules are plain code in `src/profile/`, and `server/profiles.ts` only keeps them at Cloudflare.
- A profile is found by a long random number. Nobody else is ever sent it, not even at the same table. Who it belongs to, with username, passcode and recovery code, is in the D1 database `taroker`, in the tables `people`, `devices`, `tries` and `resets` (`src/profile/signing.ts`, `server/migrations/0002_people.sql`)
- **Each device has one key, in a cookie that only the server can read and set** (HttpOnly, Secure, SameSite=Strict). It is good for 400 days and renewed at every visit. The server keeps only what comes out of it. Which profiles a device has is asked from the server, so an emptied localStorage loses nothing. Cookies are set again by the browser itself, so Safari's seven days do not touch them
- The secret that a device kept in localStorage before A 1.0 is shown to the server one last time, and deleted once the cookie has come back
- Without the secret `SAFE` no passcode can be checked. **It is made once by `npm run secrets`, which shows nothing and never replaces one.** If it were lost, everybody would need a new passcode; whoever is signed in stays signed in
- **Somebody lost their passcode and their recovery code:** `npm run reset-passcode -- <username>` shows a code such as `RAVEN CROWN 7314`, good for one day and one use. They type their username, then "Forgot it?", then the code. Be sure that it is them: whoever has the code has the profile
- In D1, a device writes one row a day for each of its profiles, and one more when the character, the name or a setting has changed. A sign-in or a new passcode writes a handful. So fifty people need a few hundred of the 100,000 rows
- The device numbers everything it asks for. The same number gives the same answer, so nothing is paid or bought twice, and a report that could not be sent waits on the device (`src/profile/sync.ts`)
- At a table the room counts the game and reports it. If a profile cannot be reached, the room tries again every minute, even after everybody has left
- On the page at GitHub, and while the app is being built, there is no server. There the device answers by itself

## Notifications
What is sent, and to whom: `PROFILES.md`, "Notifications". The addresses of the devices and what each is to show are in D1, in the tables `pushes` and `news`.
- They are signed with the secret `PUSH`, which `npm run secrets` makes once, without showing it. If it were lost, a new one is made the same way, and every device gets a new address at its next visit
- What is sent is empty. Google, Apple, Mozilla and Microsoft only learn that there is something, not what
- **On the free plan:** for each device that wants it about five rows a week for the new week, and three for each friend who is announced. Twenty devices are told at once, and after five seconds the next twenty
- `public/sw.js` never answers for a page or a file. It must stay that way, or an old version of the game could stay on somebody's phone

## Since A 1.0
A D1 database for usernames, device keys, friends and reports, and secrets for the server, all made by scripts: `PROFILES.md`, `REPORTS.md`. Wyatt does nothing for it except to allow Cloudflare's page if it asks again. Write D1's limits and the daily use into the table above.
