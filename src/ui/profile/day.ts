/** Days since 1 January 1970, by the clock of this device. A new one begins at midnight here. */
export const today = (now = Date.now()) => Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 864e5)
