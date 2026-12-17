// The directory this plugin manages. This is the plugin's configured target —
// the data folder of the eino tutorial — not a path borrowed from elsewhere.
// Tests override it with DOCS_KANBAN_DATA_DIR so they never touch the real folder.
export const DEFAULT_DATA_DIR =
  '/Users/hyx/work/gowork/src/hubx/eino_learning/eino_tutorial/data'

/** Resolved once per request: the env override wins over the default. */
export function resolveDataDir(): string {
  const override = process.env['DOCS_KANBAN_DATA_DIR']
  return override && override.length > 0 ? override : DEFAULT_DATA_DIR
}

/** Names the listing hides: dot files and this plugin's own folder. */
export function isListableName(name: string): boolean {
  return !name.startsWith('.') && name !== 'docs-kanban'
}
