// Shared contract between the panel and the worker. Declared names are typed end to
// end (plugin.request on the panel, orca.panels.handle on the worker); any other
// name would carry plain JSON.

/** One row of the 文档目录 listing. */
export type DocEntry = {
  /** Base file name, as read from the directory. */
  name: string
  /** Lower-case extension without the dot; '' when the file has none. */
  ext: string
  /** Size in bytes. */
  size: number
  /** Last-modified time in epoch milliseconds. */
  mtimeMs: number
}

/** What the detail view can show about one document. */
export type DocContent = {
  entry: DocEntry
  /** Whether the editor offers a save for this document (.txt only, for now). */
  editable: boolean
  /** Plain-text content: the file's text, or text extracted from a .docx; null when unavailable. */
  text: string | null
  /** Why it is not editable / why text is missing; null when there is nothing to say. */
  note: string | null
}

declare module 'orca' {
  interface PluginRequests {
    'docs.list': { input: void; output: DocEntry[] }
    'docs.read': { input: { name: string }; output: DocContent }
    'docs.save': {
      input: {
        name: string
        content: string
        /** What the detail view saw, so the worker can refuse an external change. */
        expect?: { size?: number; mtimeMs?: number }
      }
      output: { ok: true; size: number; mtimeMs: number }
    }
  }
  interface PluginPanelEvents {
    'docs.changed': { name: string }
  }
}
