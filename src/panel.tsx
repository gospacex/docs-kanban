// 文档看板: a sidebar panel over the data folder.
//
// One panel, two views (list / detail) switched by state — no router: the view
// is an atom, and the worker owns the disk. The panel asks with plugin.request
// and keeps the answers in atoms; a save posts docs.changed, which refreshes
// the list.

import { atom, plugin, read, set, update, type PanelContext } from 'orca'
import type { DocContent, DocEntry } from './protocol'
import { DocDetail } from './DocDetail'
import { DocList } from './DocList'

type View = { kind: 'list' } | { kind: 'detail'; name: string }

const view = atom<View>({ kind: 'list' })
const docs = atom<readonly DocEntry[]>([])
const doc = atom<DocContent | null>(null)
const docLoading = atom(false)
const docError = atom<string | null>(null)
const draft = atom('')
const saving = atom(false)
const listError = atom<string | null>(null)
const listLoading = atom(true)

async function loadList() {
  set(listLoading, true)
  set(listError, null)
  try {
    set(docs, await plugin.request('docs.list'))
  } catch (error) {
    set(listError, error instanceof Error ? error.message : String(error))
  } finally {
    set(listLoading, false)
  }
}

async function loadDoc(name: string) {
  set(docLoading, true)
  set(docError, null)
  try {
    const content = await plugin.request('docs.read', { name })
    set(doc, content)
    set(draft, content.text ?? '')
  } catch (error) {
    set(docError, error instanceof Error ? error.message : String(error))
    set(doc, null)
  } finally {
    set(docLoading, false)
  }
}

export default function Panel() {
  const currentView = read(view)
  const current = currentView.kind === 'detail' ? currentView.name : null
  return current === null ? (
    <DocList
      docs={read(docs)}
      loading={read(listLoading)}
      error={read(listError)}
      onOpen={(name) => {
        set(view, { kind: 'detail', name })
        void loadDoc(name)
      }}
      onRetry={() => void loadList()}
    />
  ) : (
    <DocDetail
      doc={read(doc)}
      loading={read(docLoading)}
      error={read(docError)}
      draft={read(draft)}
      saving={read(saving)}
      onBack={() => {
        set(view, { kind: 'list' })
        set(doc, null)
        set(draft, '')
        void loadList()
      }}
      onDraft={(value) => set(draft, value)}
      onDiscard={() => {
        const content = read(doc)
        if (content) set(draft, content.text ?? '')
      }}
      onRetry={() => void loadDoc(current)}
      onSave={() => void saveDoc(current)}
    />
  )
}

async function saveDoc(name: string) {
  const content = read(doc)
  if (!content || !content.editable) return
  set(saving, true)
  try {
    await plugin.request('docs.save', {
      name,
      content: read(draft),
      expect: { size: content.entry.size, mtimeMs: content.entry.mtimeMs },
    })
    set(draft, content.text ?? '')
    set(view, { kind: 'list' })
    await loadList()
  } catch (error) {
    set(docError, error instanceof Error ? error.message : String(error))
  } finally {
    set(saving, false)
  }
}

export function setup(ctx: PanelContext) {
  void loadList()
  // A restored detail view (persisted across a reload) re-reads its document.
  const restored = read(view)
  if (restored.kind === 'detail') void loadDoc(restored.name)
  ctx.subscriptions.push(
    plugin.on('docs.changed', () => {
      // Another surface saved (or the worker's own write invalidated the cache):
      // refresh the list so it never shows stale rows.
      const current = read(view)
      if (current.kind === 'detail') void loadDoc(current.name)
      else void loadList()
    })
  )
}
