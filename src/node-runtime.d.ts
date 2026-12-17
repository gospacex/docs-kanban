// The worker runs as plain Node, and the manifest keeps the plugin dependency-free,
// so the handful of Node builtins the worker and its tests touch are declared
// here instead of via @types/node. Only what this plugin actually calls.

declare module 'node:fs' {
  export namespace promises {
    export function readdir(dir: string): Promise<string[]>
    export function stat(path: string): Promise<DirentStats>
    export function readFile(path: string, encoding: 'utf8'): Promise<string>
    export function readFile(path: string): Promise<Buffer>
    export function writeFile(path: string, data: string, encoding: 'utf8'): Promise<void>
    export function writeFile(path: string, data: Buffer): Promise<void>
    export function mkdtemp(prefix: string): Promise<string>
    export function rm(path: string, options: { recursive: boolean; force: boolean }): Promise<void>
    export function copyFile(src: string, dest: string): Promise<void>
  }
}

type DirentStats = {
  isFile(): boolean
  size: number
  mtimeMs: number
}

declare module 'node:path' {
  const path: {
    join(...parts: string[]): string
    extname(name: string): string
    basename(name: string): string
    delimiter: string
    sep: string
  }
  export default path
}

declare module 'node:os' {
  export function tmpdir(): string
}

declare module 'node:zlib' {
  export function inflateRawSync(data: Buffer): Buffer
}

declare const process: { env: Record<string, string | undefined> }

declare class Buffer extends Uint8Array {
  static from(list: number[]): Buffer
  static byteLength(string: string, encoding?: 'utf8'): number
  readUInt32LE(offset: number): number
  readUInt16LE(offset: number): number
  toString(encoding?: 'utf8', start?: number, end?: number): string
  subarray(start?: number, end?: number): Buffer
}
