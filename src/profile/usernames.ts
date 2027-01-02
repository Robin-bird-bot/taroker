/*
 * Usernames: 3 to 16 of a to z, 0 to 9, `_` and `.`, each only once in the whole game. It is not the name that is seen in a
 * game, which is free. docs/PROFILES.md
 */

export const SHORTEST_USERNAME = 3
export const LONGEST_USERNAME = 16
/** What somebody types, with everything left out that cannot be in one. */
export const typedUsername = (text: string) => text.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, LONGEST_USERNAME)
export const isUsername = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9_.]{3,16}$/.test(value)

/** Could be taken for Wyatt or for the game itself, wherever it stands in a name. */
const NEVER = ['wyatt', 'taroker', 'warot', 'tarotpoker', 'tarotwar', 'admin', 'moderator', 'official']
/** The same, but only as the whole name. */
const NOT_ALONE = ['mod', 'mods', 'staff', 'support', 'help', 'system', 'server', 'owner', 'root', 'team', 'dev', 'developer', 'game', 'bot', 'bots', 'you', 'player', 'guest', 'everyone', 'nobody', 'null', 'undefined', 'anonymous', 'righty', 'lefty', 'reaper', 'thereaper', 'claude']
/** As it is read: dots and lines do not change it, and neither does a number that looks like a letter. */
const asRead = (username: string) => username.replace(/[_.]/g, '').replace(/[013457]/g, (number) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' })[number]!)
export const isReserved = (username: string) => NEVER.some((name) => asRead(username).includes(name)) || [username, asRead(username)].some((name) => NOT_ALONE.includes(name.replace(/[_.]/g, '')))
