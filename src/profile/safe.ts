/*
 * What is done with passcodes and keys before they are kept. Six digits are few, so a passcode is only ever kept mixed with a
 * secret that the server alone has: whoever had the whole database could still not try them. docs/PROFILES.md, "Keeping it safe"
 */

const bytesOf = (text: string) => new TextEncoder().encode(text)
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromText = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0))

/** For what is long and random already. Nobody can find it out from this. */
export const lockOf = async (key: string) => hex(await crypto.subtle.digest('SHA-256', bytesOf(key)))
export const anyKey = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer)
/** Takes the same time wherever they differ. */
export function isSame(a: string, b: string): boolean {
  let other = a.length ^ b.length
  for (let i = 0; i < a.length; i++) other |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0)
  return other === 0
}

export interface Safe {
  /** A mark of these, which only the server can make. */
  mark(...parts: string[]): Promise<string>
  /** Something that has to be shown again. `of`: whose it is. It cannot be opened for anybody else. */
  seal(text: string, of: string): Promise<string>
  /** Null if it was sealed with another secret or for somebody else. */
  open(sealed: string, of: string): Promise<string | null>
}
export function safeWith(secret: string): Safe {
  const key = crypto.subtle.importKey('raw', bytesOf(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sign = async (text: string) => crypto.subtle.sign('HMAC', await key, bytesOf(text))
  let sealing: Promise<CryptoKey> | null = null
  const sealer = () => (sealing ??= sign('sealing').then((bytes) => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])))
  return {
    mark: async (...parts) => hex(await sign(parts.join('\n'))),
    async seal(text, of) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      return `${toText(iv)}.${toText(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytesOf(of) }, await sealer(), bytesOf(text))))}`
    },
    async open(sealed, of) {
      try {
        const [iv, text] = sealed.split('.').map(fromText)
        return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: bytesOf(of) }, await sealer(), text))
      } catch {
        return null
      }
    },
  }
}
