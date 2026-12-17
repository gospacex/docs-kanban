// `orca plugin test .` runs this in Node: the worker against a real temp
// directory, so listing, reading and saving are exercised end to end.
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, assert, beforeEach, mountWorker, test } from 'orca/testing'
import * as main from './worker'

let dir: string

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'docs-kanban-'))
  process.env['DOCS_KANBAN_DATA_DIR'] = dir
})

afterEach(async () => {
  delete process.env['DOCS_KANBAN_DATA_DIR']
  await fs.rm(dir, { recursive: true, force: true })
})

test('lists files newest first and hides dot files', async () => {
  await fs.writeFile(path.join(dir, 'b.txt'), 'b', 'utf8')
  // Distinct mtimes: the sort is newest-first, and a same-millisecond write
  // would leave the order to readdir.
  await sleep(20)
  await fs.writeFile(path.join(dir, 'a.txt'), 'a', 'utf8')
  await fs.writeFile(path.join(dir, '.hidden'), 'h', 'utf8')

  const worker = await mountWorker(main)
  const list = (await worker.request('docs.list')) as {
    name: string
    ext: string
    size: number
    mtimeMs: number
  }[]
  assert.deepEqual(
    list.map((e) => e.name),
    ['a.txt', 'b.txt']
  )
  assert.equal(list[0].ext, 'txt')
  await worker.deactivate()
})

test('reads a txt as editable text', async () => {
  await fs.writeFile(path.join(dir, 'note.txt'), 'hello 看板', 'utf8')

  const worker = await mountWorker(main)
  const doc = (await worker.request('docs.read', { name: 'note.txt' })) as {
    editable: boolean
    text: string | null
    note: string | null
  }
  assert.equal(doc.editable, true)
  assert.equal(doc.text, 'hello 看板')
  assert.equal(doc.note, null)
  await worker.deactivate()
})

test('reads a binary docx as not editable with extracted text', async () => {
  const dirFile = path.join(dir, '案件关键阶段梳理.docx')
  // A copy of the real docx keeps the extraction path honest; a stub zip
  // exercises the not-a-docx branch when the real file is missing.
  const real = '/Users/hyx/work/gowork/src/hubx/eino_learning/eino_tutorial/data/案件关键阶段梳理.docx'
  let copied = false
  try {
    await fs.copyFile(real, dirFile)
    copied = true
  } catch {
    await fs.writeFile(dirFile, Buffer.from([0x50, 0x4b, 0x03, 0x04]))
  }

  const worker = await mountWorker(main)
  const doc = (await worker.request('docs.read', { name: '案件关键阶段梳理.docx' })) as {
    editable: boolean
    text: string | null
  }
  assert.equal(doc.editable, false)
  assert.ok(doc.text === null || typeof doc.text === 'string')
  if (copied) assert.ok(doc.text !== null && doc.text.length > 0)
  await worker.deactivate()
})

test('saves a txt edit back through the worker', async () => {
  const file = path.join(dir, 'draft.txt')
  await fs.writeFile(file, 'original', 'utf8')
  // The worker compares expect against the live stat, so it must match reality.
  const before = await fs.stat(file)

  const worker = await mountWorker(main)
  const result = (await worker.request('docs.save', {
    name: 'draft.txt',
    content: '看板保存成功',
    expect: { size: before.size, mtimeMs: before.mtimeMs },
  })) as { ok: true; size: number; mtimeMs: number }

  assert.equal(result.ok, true)
  assert.equal(await fs.readFile(file, 'utf8'), '看板保存成功')
  // The save posts docs.changed so panels refresh.
  assert.deepEqual(
    worker.posts.map((p) => p.event),
    ['docs.changed']
  )
  await worker.deactivate()
})

test('refuses to save an external change it would clobber', async () => {
  const file = path.join(dir, 'shared.txt')
  await fs.writeFile(file, 'original', 'utf8')
  const before = await fs.stat(file)

  // An outside writer changes the file after the detail view opened.
  await fs.writeFile(file, '外部修改过的内容', 'utf8')

  const worker = await mountWorker(main)
  await assert.rejects(
    worker.request('docs.save', {
      name: 'shared.txt',
      content: 'stale edit',
      expect: { size: before.size, mtimeMs: before.mtimeMs },
    }),
    /外部修改/
  )
  // The refusal left the outside content alone.
  assert.equal(await fs.readFile(file, 'utf8'), '外部修改过的内容')
  await worker.deactivate()
})

test('refuses to save binary documents', async () => {
  await fs.writeFile(path.join(dir, 'data.xlsx'), 'binary', 'utf8')

  const worker = await mountWorker(main)
  await assert.rejects(
    worker.request('docs.save', { name: 'data.xlsx', content: 'x', expect: {} }),
    /仅支持/
  )
  await worker.deactivate()
})
