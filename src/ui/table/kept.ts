import { own, readText, writeText } from '../profile/here'

/* What this device remembers of whoever is playing. Without room or permission for it, it still counts until the page is closed. */

export const read = (key: string): string | null => readText('localStorage', own(key))
export const write = (key: string, value: unknown) => writeText('localStorage', own(key), JSON.stringify(value))
