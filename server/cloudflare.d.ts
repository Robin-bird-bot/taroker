/* The few things of Cloudflare that `index.ts` uses. Their whole list is a file of 500 kilobytes, and gets in the way of the browser's. */

interface DurableObjectStorage {
  get<Value>(key: string): Promise<Value | undefined>
  put(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<boolean>
  deleteAll(): Promise<void>
  setAlarm(time: number): Promise<void>
  deleteAlarm(): Promise<void>
}
interface DurableObjectState {
  storage: DurableObjectStorage
  blockConcurrencyWhile(work: () => Promise<void>): Promise<void>
  waitUntil(work: Promise<unknown>): void
  acceptWebSocket(socket: ServerSocket): void
  getWebSockets(): ServerSocket[]
  setWebSocketAutoResponse(pair: WebSocketRequestResponsePair): void
  getWebSocketAutoResponseTimestamp(socket: ServerSocket): Date | null
}
interface ServerSocket extends WebSocket {
  serializeAttachment(value: unknown): void
  deserializeAttachment(): unknown
}
declare class WebSocketRequestResponsePair {
  constructor(request: string, response: string)
}
declare const WebSocketPair: new () => { 0: WebSocket; 1: ServerSocket }
interface ResponseInit {
  webSocket?: WebSocket
}
interface Fetcher {
  fetch(request: Request | string): Promise<Response>
}
interface DurableObjectNamespace<Object> {
  getByName(name: string): Object & Fetcher
}
interface KVNamespace {
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}
declare module 'cloudflare:workers' {
  export class DurableObject<Env> {
    protected ctx: DurableObjectState
    protected env: Env
    constructor(ctx: DurableObjectState, env: Env)
  }
}
