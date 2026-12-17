// The plugin's Node worker: owns the data folder on disk.
//
// It lists the directory, reads one document, and saves .txt edits back through
// fs, with the answers cached for the panel. The panel never touches the disk:
// it asks with plugin.request and gets JSON back.
//
// Node builtins only (fs, path, zlib): a worker main runs as plain Node, no npm
// packages, no build step.

import { promises as fs } from 'node:fs'
import path from 'node:path'
import { inflateRawSync } from 'node:zlib'
import type { OrcaWorkerApi } from 'orca/worker'
import type { DocContent, DocEntry } from './protocol'
import { isListableName, resolveDataDir } from './data-dir'

const LIST_CACHE_MS = 2000
const TEXT_LIMIT = 256 * 1024

type ListCache = { at: number; entries: DocEntry[] }

let listCache: ListCache | undefined

/** True for files the editor can round-trip as text. */
function isEditableExt(ext: string): boolean {
  return ext === 'txt' || ext === 'md'
}

/** Human label for a document type, shown in the type column. */
export function typeLabel(ext: string): string {
  if (!ext) return '无扩展名'
  if (ext === 'txt') return '纯文本'
  if (ext === 'md') return 'Markdown'
  if (ext === 'docx') return 'Word 文档'
  if (ext === 'doc') return 'Word 文档'
  if (ext === 'xlsx') return 'Excel 表格'
  if (ext === 'xls') return 'Excel 表格'
  if (ext === 'pdf') return 'PDF'
  return ext
}

/** Lists the data folder, one row per file, newest first. Cached briefly. */
async function listDocs(): Promise<DocEntry[]> {
  if (listCache && Date.now() - listCache.at < LIST_CACHE_MS) {
    return listCache.entries
  }
  const dir = resolveDataDir()
  const names = await fs.readdir(dir)
  const entries: DocEntry[] = []
  for (const name of names) {
    if (!isListableName(name)) continue
    const full = path.join(dir, name)
    let stat
    try {
      stat = await fs.stat(full)
    } catch {
      continue // vanished mid-scan; the next refresh shows it again
    }
    if (!stat.isFile()) continue
    entries.push({
      name,
      ext: path.extname(name).slice(1).toLowerCase(),
      size: stat.size,
      mtimeMs: stat.mtimeMs,
    })
  }
  entries.sort((a, b) => b.mtimeMs - a.mtimeMs)
  listCache = { at: Date.now(), entries }
  return entries
}

/** One ZIP central-directory entry: a file inside a .docx. */
type ZipEntry = {
  name: string
  method: number
  /** Offset of the compressed bytes in the whole file. */
  localOffset: number
  compSize: number
  uncompSize: number
}

/** Parses a zip's central directory (no external unzip needed). */
function readZipEntries(buf: Buffer): ZipEntry[] {
  // End-of-central-directory record: scan backwards from the end.
  let eocd = -1
  for (let i = buf.length - 22; i >= 0 && i > buf.length - 22 - 65536; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) return []
  const count = buf.readUInt16LE(eocd + 10)
  const dirOffset = buf.readUInt32LE(eocd + 16)
  const entries: ZipEntry[] = []
  let p = dirOffset
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break
    const method = buf.readUInt16LE(p + 10)
    const compSize = buf.readUInt32LE(p + 20)
    const uncompSize = buf.readUInt32LE(p + 24)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const localOffset = buf.readUInt32LE(p + 42)
    entries.push({
      name: buf.toString('utf8', p + 46, p + 46 + nameLen),
      method,
      localOffset,
      compSize,
      uncompSize,
    })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

/** Word text out of a .docx zip, tags stripped. null when it is not a docx. */
function docxText(buf: Buffer): string | null {
  if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) return null
  const found = readZipEntries(buf).find((e) => e.name === 'word/document.xml')
  if (!found || found.method !== 8) return null
  const p = found.localOffset + 30
  const nameLen = buf.readUInt16LE(found.localOffset + 26)
  const extraLen = buf.readUInt16LE(found.localOffset + 28)
  const start = p + nameLen + extraLen
  const raw = buf.subarray(start, start + found.compSize)
  let xml: Buffer
  try {
    xml = inflateRawSync(raw)
  } catch {
    return null
  }
  const text = xml
    .toString('utf8')
    .replace(/<w:p[ >]/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text.length > 0 ? text : null
}

function notFound(name: string): DocContent {
  return {
    entry: {
      name,
      ext: path.extname(name).slice(1).toLowerCase(),
      size: 0,
      mtimeMs: 0,
    },
    editable: false,
    text: null,
    note: `找不到文件：${name}`,
  }
}

/** One document: metadata plus as much text as it offers. */
async function readDoc(name: string): Promise<DocContent> {
  const dir = resolveDataDir()
  const full = path.join(dir, name)
  let stat
  try {
    stat = await fs.stat(full)
  } catch {
    return notFound(name)
  }
  if (!stat.isFile()) {
    return {
      entry: {
        name,
        ext: path.extname(name).slice(1).toLowerCase(),
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      },
      editable: false,
      text: null,
      note: '不是文件',
    }
  }
  const ext = path.extname(name).slice(1).toLowerCase()
  const base: DocContent = {
    entry: { name, ext, size: stat.size, mtimeMs: stat.mtimeMs },
    editable: isEditableExt(ext),
    text: null,
    note: null,
  }
  if (isEditableExt(ext)) {
    try {
      const content = await fs.readFile(full, 'utf8')
      base.text = content.length > TEXT_LIMIT ? content.slice(0, TEXT_LIMIT) : content
      base.note = content.length > TEXT_LIMIT ? '文本超过显示上限，仅显示前 256 KiB' : null
      return base
    } catch (error) {
      base.note = `读取失败：${error instanceof Error ? error.message : String(error)}`
      return base
    }
  }
  if (ext === 'docx') {
    try {
      const buf = await fs.readFile(full)
      const text = docxText(buf)
      if (text !== null) {
        base.text = text.length > TEXT_LIMIT ? text.slice(0, TEXT_LIMIT) : text
        base.note = '从 .docx 提取的纯文本；保存仅对 .txt 有效'
        return base
      }
    } catch (error) {
      return {
        ...base,
        note: `提取失败：${error instanceof Error ? error.message : String(error)}`,
      }
    }
  }
  base.note = base.editable ? null : '二进制文档：仅展示元信息，保存仅对 .txt 有效'
  return base
}

export type SaveResult = { ok: true; size: number; mtimeMs: number } | { ok: false; reason: string }

/**
 * Saves an edit. The panel passes what the detail view saw (size, mtime); the
 * worker re-stats and re-reads the original first, so a file another editor
 * changed since the view opened is refused, never clobbered.
 */
async function saveDoc(
  name: string,
  content: string,
  expect: { size?: number; mtimeMs?: number }
): Promise<SaveResult> {
  const dir = resolveDataDir()
  const full = path.join(dir, name)
  const ext = path.extname(name).slice(1).toLowerCase()
  if (!isEditableExt(ext)) {
    return { ok: false, reason: `保存仅支持 .txt / .md：${name}` }
  }
  let stat
  try {
    stat = await fs.stat(full)
  } catch (error) {
    return { ok: false, reason: `找不到文件：${error instanceof Error ? error.message : String(error)}` }
  }
  if (expect.size !== undefined && stat.size !== expect.size) {
    return { ok: false, reason: `文件自打开后被外部修改（大小 ${stat.size} ≠ ${expect.size}），未保存` }
  }
  if (expect.mtimeMs !== undefined && Math.abs(stat.mtimeMs - expect.mtimeMs) > 1000) {
    return { ok: false, reason: `文件自打开后被外部修改（时间变化），未保存` }
  }
  try {
    const original = await fs.readFile(full, 'utf8')
    if (original === content) return { ok: false, reason: '内容未变化，未保存' }
    await fs.writeFile(full, content, 'utf8')
    listCache = undefined
    // The fresh stat is what the list and the detail view should show next.
    const saved = await fs.stat(full)
    return { ok: true, size: saved.size, mtimeMs: saved.mtimeMs }
  } catch (error) {
    return { ok: false, reason: `保存失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

export default function activate(orca: OrcaWorkerApi) {
  orca.panels.handle('docs.list', async () => listDocs())
  orca.panels.handle('docs.read', async (input) => readDoc((input as { name: string }).name))
  orca.panels.handle('docs.save', async (input, context) => {
    const { name, content, expect } = input as {
      name: string
      content: string
      expect?: { size?: number; mtimeMs?: number }
    }
    const result = await saveDoc(name, content, expect ?? {})
    if (result.ok) {
      orca.panels.post('docs.changed', { name }, { panel: context.panel.id })
      return result
    }
    throw new Error(result.reason)
  })
  orca.log('docs-kanban worker ready')
}
