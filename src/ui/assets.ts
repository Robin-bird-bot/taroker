/** Turns "/art/x.png" into an address that also works when the game is hosted inside a folder. */
export const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, '')
