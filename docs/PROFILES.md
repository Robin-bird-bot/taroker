# Profiles, friends, notifications

Decided with Wyatt, 1 January 2027. How it looks: `design/table-prototype.html`, code `design/feel/profiles-friends-reports.js`, `.css`, pictures `design/update-a1-0/`. Builds on the profile of phase 9 (`SHOP.md`, "Where things are kept"). **It takes the place of the eight-letter code "Use on another device":** take that out of the settings.

## Who is playing?
The first screen after "Click to start", before the split between the two games. Up to **three profiles on one device,** each with its character, name and @username. An empty place is "Add Profile": **New Profile** or **I Have One.**
- A link or QR code to a table does not stop here: it goes straight on with the profile used last **[assumed]**
- Somebody new who comes by such a link may play at once without a username, and is asked after the game. Nothing they earned is lost **[assumed]**
- **Everybody who already plays keeps everything.** The first time, their profile is there with their name, and is asked for a username and a passcode. "Later" is possible; they can play, but not have friends or move **[assumed]**
- "Switch" on the profile page leads back here. Not during a game

## Username and passcode
- **Username:** 3 to 16 of a to z, 0 to 9, `_` and `.`, only once in the whole game, no difference between capitals. It never changes **[assumed]**. Names that could be taken for Wyatt or the game are not available (list in code)
- **The name in the game is something else:** free, not unique, can be changed at any time under You. In lobbies, friends and the leaderboard the @username stands small beneath it
- **Passcode:** six digits, **chosen by the player,** typed twice. Nobody sends it to them. Each digit lights a candle
- **A device stays signed in.** The passcode is only needed to bring the profile to another device
- **"Always Ask"** on the profile page turns that around for this account, on every device: the passcode is needed each time the profile is opened. A lock shows on its card

### When the passcode is forgotten
1. **On a device that is still signed in:** profile page, "New Passcode". The old one is not asked for. With Always Ask on it is, because then being signed in proves nothing
2. **The recovery code:** two words and four digits, such as `RAVEN CROWN 7314`. Made when the profile is made, shown then, and later on the profile page of a device that is signed in. "Forgot it?" under the passcode takes it and lets them choose a new one. The code is used up by that, and a new one is shown
3. **Wyatt:** `npm run reset-passcode -- <username>` gives a code for one use, good for a day. He decides whether it is really them
- No email and no phone number, so nothing to keep safe and nothing to send. Say so on no screen; it just is so

### Keeping it safe
Six digits are few. So:
- **Five wrong tries for a username: locked for 15 minutes,** then an hour, then a day. The recovery code counts separately in the same way. Also a limit for each address, 20 wrong tries an hour. The same answer and the same time whether the username does not exist or the code is wrong
- Somebody who is locked out by others can still play on devices that are signed in
- **Never keep or log a passcode.** Keep an HMAC-SHA-256 of it with a salt for each profile and a secret of the server. Slow hashing does not fit into the free plan's time for each request, and would not help much against a million possibilities; the secret does. The recovery code is kept encrypted with the same secret, because it has to be shown again
- A script makes the secrets and hands them to `wrangler secret put` without showing them. **Never ask Wyatt for one, never print one, never write one into a file that git knows**
- A device gets a long random key for the profile; the server keeps only its hash. **The key is in a secure HttpOnly cookie that the server sets, never in localStorage** (Wyatt, 1 January 2027): Safari clears localStorage after seven days without a visit, and no script on the page can read such a cookie. It is renewed at every visit. Whoever has the cookie but an empty localStorage finds their profiles again: which ones there are on this device is asked from the server, and not only kept in the browser. A new passcode signs out all other devices **[assumed]**
- Whoever asks for a profile gets only what that person shows. Test this with the raw answers, not with the screen

### Where it is kept
A small **D1** database for what has to be unique or looked up by name: usernames, hashed codes, tries, device keys, friends, reports. Everything you own stays in the profile's Durable Object. Check D1's current free limits first and write them into `ONLINE.md`. If D1 does not fit, say why and choose something else; **nothing that needs a payment card.**

## The profile page
Your picture with its frame, name, @username; switch between Taroker and Warot: games played, won and lost against people and against bots, most used, best win rates (from `STATS.md`, same rule about few uses).
- **An eye on each part: shown or hidden for others.** At first everything is shown. A hidden part says "Hidden"
- On your own: Character, New Passcode, Recovery Code, and Stay Signed In or Always Ask
- **The picture is the one you have now,** also on the leaderboard and in friends' lists: it goes by the profile, not by an old copy
- Opened from: your picture, a friend, a portrait in a lobby

## Friends
Main menu, top right, with the number that is online.
- **Add** by @username. The other one gets a request and accepts or declines. Nobody is told about a decline. At most 200 friends, 20 open requests **[assumed]**
- Online ones first, with what they do: in the menu, playing, at an open table. **Join** an open table (a password is still asked for), **Watch** a game where that is allowed, **Invite** to your table. Else: when they were last there
- Remove a friend: on their profile, asks once more. Block: they can no longer send requests **[assumed]**
- **When one comes online** a small ribbon slides in at the top with picture and name, in a game too, for 4 seconds. Never over the cards, never more than one at a time, not again for the same friend within ten minutes. A bell beside each friend switches it off for them, a setting for all
- **Free plan:** one sleeping WebSocket for each open app, in the profile's Durable Object; it tells the friends' objects once when it comes and once when it goes. No polling. Gone for less than a minute does not count. Work out what 50 people with 10 friends each use in a day and put it into the report

## Notifications
Settings, **New week:** Off, Notify. **Friends online:** Off, In the game, Notify. At first Off and In the game. Only asks the browser for permission when somebody chooses Notify, never by itself. If it was refused, the setting says how to allow it.
- **New week:** Sunday, when the weekly bounties change: "New weekly bounties". Later Wednesday for cosmetics, with the next update
- **Friends online:** only if the game is not open, and for each friend at most once in four hours **[assumed]**
- A tap opens the game at the right page
- **iPhone and iPad:** only from iOS 16.4 on, and only when the game was added to the Home Screen and opened from there. Anywhere else the setting shows a ? that says so, with the two steps (Share, Add to Home Screen). That needs a web app manifest, icons and a service worker. **The service worker must not hold back new versions:** pages from the network first
- Web Push with VAPID keys made by a script, the private one as a secret of the Worker. Send **without content** and let the service worker fetch what is new with the device's key: then nothing has to be encrypted within the 10 ms. Every push must show a notification, or the iPhone takes the permission away. Remove addresses that answer 404 or 410
- Everybody on Sunday: in small groups one after the other with an alarm, not all in one request

**How it is built:** who is told what is in `src/profile/push.ts`, what is shown in `public/sw.js`, the settings in `src/ui/profile/notify.ts` and `NotifySettings.tsx`. The alarm is the one of the list of open tables. Each device says for itself and for each of its profiles what it wants, so Notify on the phone changes nothing on the computer. Without the secret `PUSH` nothing is sent and everything else goes on

## Tests
- Two people take the same username at the same moment: one gets it
- A profile made before this update, with cards, decks, tickets and stats: nothing is missing afterwards, also if the step is broken off in the middle
- Six tries in a row, from one and from several addresses; time runs on; the right code during a lock does not open it
- Two devices at once; a new passcode signs the other out; Always Ask on both
- Recovery code: right, wrong, used twice
- Three profiles on one device never see each other's cards, decks, name colors or settings that belong to the profile
- Hidden parts are not in the answer at all
- Friend requests in both directions at once; remove during a game; online, connection lost, back again
