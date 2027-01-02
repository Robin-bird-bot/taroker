/* Cloudflare's database D1, as far as it is used here. */

export type Value = string | number | null
export interface Result<Row = unknown> {
  results: Row[]
  /** `size_after`: how large the whole database is, in bytes. */
  meta: { changes?: number; size_after?: number }
}
export interface Statement {
  bind(...values: Value[]): Statement
  run<Row = unknown>(): Promise<Result<Row>>
  first<Row = unknown>(): Promise<Row | null>
}
export interface Base {
  prepare(text: string): Statement
  /** All of them or none. */
  batch<Row = unknown>(statements: Statement[]): Promise<Result<Row>[]>
}
