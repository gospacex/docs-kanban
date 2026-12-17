// The list view: one row per document in the data folder, newest first.
// State lives in the parent panel; a row press asks it to open the detail view.

import { Button, EmptyState, List, ListItem, Stack, Text } from 'orca'
import type { DocEntry } from './protocol'
import { formatTime, humanSize } from './format'

export type DocListProps = {
  docs: readonly DocEntry[]
  loading: boolean
  error: string | null
  /** Opens the detail view for one document. */
  onOpen: (name: string) => void
  /** Re-reads the directory after a failure. */
  onRetry: () => void
}

export function DocList({ docs, loading, error, onOpen, onRetry }: DocListProps) {
  return (
    <Stack gap="xs">
      <Text muted size="xs">
        {loading ? '正在读取…' : `${docs.length} 个文档`}
      </Text>
      {error ? (
        <Stack gap="xs">
          <Text tone="danger">读取失败：{error}</Text>
          <Button onPress={onRetry}>重试</Button>
        </Stack>
      ) : docs.length === 0 ? (
        <EmptyState title="没有文档" description="数据目录里还没有可列出的文档" icon="file-text" />
      ) : (
        <List>
          {docs.map((doc) => (
            <ListItem
              key={doc.name}
              title={doc.name}
              description={`${doc.ext ? `.${doc.ext}` : '无扩展名'} · ${humanSize(doc.size)} · 修改于 ${formatTime(doc.mtimeMs)}`}
              icon={doc.ext === 'txt' || doc.ext === 'md' ? 'file-text' : 'file'}
              onPress={() => onOpen(doc.name)}
            />
          ))}
        </List>
      )}
    </Stack>
  )
}
