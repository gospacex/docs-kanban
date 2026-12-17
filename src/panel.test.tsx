// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses.
// The worker is stubbed through mockHost requests; the panel's own state is real.

import { assert, hostError, mount, mockHost, test } from 'orca/testing'
import * as panel from './panel'

// Already newest-first, as the worker sorts them.
const entries = [
  { name: '案件关键阶段梳理.pdf', ext: 'pdf', size: 243378, mtimeMs: 1772100000000 },
  { name: '案件关键阶段梳理.txt', ext: 'txt', size: 3023, mtimeMs: 1772000000000 },
]

// What docs.read answers for the .txt row.
const doc = {
  entry: entries[1],
  editable: true,
  text: '看板列表内容',
  note: null,
}

test('lists the data folder rows and opens a detail view', async () => {
  const view = await mount(panel, {
    host: mockHost({
      requests: {
        'docs.list': entries,
        'docs.read': doc,
      },
    }),
  })

  // The list view draws one row per document, in the order the worker sorted.
  const rows = view.findAll({ type: 'ListItem' })
  assert.equal(rows.length, 2)
  assert.ok(rows[0].text.startsWith('案件关键阶段梳理.pdf'))
  assert.ok(rows[1].text.startsWith('案件关键阶段梳理.txt'))

  // Pressing a row asks the worker for that document.
  await view.press({ type: 'ListItem', key: '案件关键阶段梳理.txt' })
  // The detail view draws once the async read lands.
  await view.settled()
  assert.ok(view.find({ type: 'Heading', text: '案件关键阶段梳理.txt' }))

  await view.unmount()
})

test('edits a txt draft and saves it through the worker', async () => {
  const view = await mount(panel, {
    host: mockHost({
      requests: {
        'docs.list': entries,
        'docs.read': doc,
        'docs.save': { ok: true, size: 3023 + 9, mtimeMs: 1772200000000 },
      },
    }),
  })

  await view.press({ type: 'ListItem', key: '案件关键阶段梳理.txt' })
  await view.settled()
  await view.type({ label: '文档内容' }, '编辑后的内容', { replace: true })
  await view.press({ text: '保存' })

  // A successful save returns to the list with the fresh rows.
  assert.ok(view.find({ type: 'ListItem', text: /^案件关键阶段梳理\.pdf/ }))

  await view.unmount()
})

test('shows an error callout when the worker fails', async () => {
  const view = await mount(panel, {
    host: mockHost({
      requests: {
        'docs.list': () => {
          throw hostError('worker_down', 'worker 不可用')
        },
      },
    }),
  })

  assert.ok(view.find({ text: /读取失败/ }))
  await view.unmount()
})
