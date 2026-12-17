// The detail view: one document's metadata, its text when it has one, and an
// editable .txt/.md textarea with a save that goes back through the worker.
// Binary documents (docx, xlsx, pdf) show metadata plus extracted text where
// the worker could get it; only .txt/.md can be saved.

import { Button, Callout, CodeView, Heading, KeyValue, Markdown, Row, Stack, Text, Textarea } from 'orca'
import type { DocContent } from './protocol'
import { formatTime, humanSize } from './format'

export type DocDetailProps = {
  doc: DocContent | null
  loading: boolean
  error: string | null
  /** The draft being edited; owned by the parent so a failed save keeps it. */
  draft: string
  saving: boolean
  /** Back to the list view. */
  onBack: () => void
  /** Updates the editable draft. */
  onDraft: (value: string) => void
  /** Drops the draft, restoring what the file holds. */
  onDiscard: () => void
  /** Client of plugin.request('docs.read'). */
  onRetry: () => void
  /** Client of plugin.request('docs.save'). */
  onSave: () => void
}

export function DocDetail({
  doc,
  loading,
  error,
  draft,
  saving,
  onBack,
  onDraft,
  onDiscard,
  onRetry,
  onSave,
}: DocDetailProps) {
  if (loading) return <Text muted>正在读取…</Text>
  if (error) {
    return (
      <Stack gap="xs">
        <Text tone="danger">读取失败：{error}</Text>
        <Button onPress={onRetry}>重试</Button>
      </Stack>
    )
  }
  if (!doc) return null
  const { entry } = doc
  return (
    <Stack gap="md">
      <Row justify="between" align="center">
        <Heading level={2}>{entry.name}</Heading>
        <Button variant="ghost" onPress={onBack}>
          返回
        </Button>
      </Row>
      <KeyValue
        label="文档信息"
        items={[
          { label: '文件名', value: entry.name },
          { label: '类型', value: entry.ext ? `.${entry.ext}` : '无扩展名' },
          { label: '大小', value: humanSize(entry.size) },
          { label: '修改时间', value: formatTime(entry.mtimeMs) },
        ]}
      />
      {doc.note ? <Callout tone="warning" title="说明">{doc.note}</Callout> : null}
      {doc.editable ? (
        <Stack gap="xs">
          <Text weight="medium" size="sm">
            内容（.txt/.md 可编辑，保存仅对纯文本生效）
          </Text>
          <Textarea
            label="文档内容"
            labelHidden
            value={draft}
            placeholder={doc.text === null ? '（无内容）' : undefined}
            onChange={(value) => onDraft(value)}
          />
          <Row gap="xs">
            <Button tone="success" onPress={onSave} disabled={saving}>
              {saving ? '保存中…' : '保存'}
            </Button>
            <Button variant="ghost" onPress={onDiscard} disabled={saving}>
              放弃修改
            </Button>
          </Row>
        </Stack>
      ) : doc.text !== null ? (
        <Stack gap="xs">
          <Text weight="medium" size="sm">
            {entry.ext === 'docx' ? '从 .docx 提取的纯文本（只读）' : '文档内容（只读）'}
          </Text>
          {entry.ext === 'txt' ? (
            <CodeView code={doc.text ?? ''} wrap label="文档内容" />
          ) : (
            <Markdown content={doc.text} />
          )}
          <Text muted size="xs">
            二进制文档仅展示元信息与提取文本；保存仅对 .txt 有效。
          </Text>
        </Stack>
      ) : (
        <Callout tone="neutral" title="无文本内容">
          该文档没有可用的纯文本内容，仅展示上面的元信息。
        </Callout>
      )}
    </Stack>
  )
}
