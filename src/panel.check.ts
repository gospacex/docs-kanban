// Scenarios `orca plugin check` renders once each: the panel against a stand-in
// host with the plugin's worker on the same host. Data is stubbed so a check
// never touches the real folder.

import { defineCheck, hostError } from 'orca/testing'

export default defineCheck({
  empty: {
    requests: {
      'docs.list': [],
      'docs.read': {
        entry: { name: 'missing.txt', ext: 'txt', size: 0, mtimeMs: 0 },
        editable: false,
        text: null,
        note: '找不到文件：missing.txt',
      },
    },
  },
  withDocs: {
    requests: {
      'docs.list': [
        { name: '案件关键阶段梳理.txt', ext: 'txt', size: 3023, mtimeMs: 1772000000000 },
        { name: '案件关键阶段梳理.docx', ext: 'docx', size: 9855, mtimeMs: 1772100000000 },
        { name: '按时间线整理给郇.xlsx', ext: 'xlsx', size: 31823495, mtimeMs: 1772200000000 },
      ],
      'docs.read': {
        entry: { name: '案件关键阶段梳理.txt', ext: 'txt', size: 3023, mtimeMs: 1772000000000 },
        editable: true,
        text: '案件关键阶段梳理\n…',
        note: null,
      },
    },
  },
  saveFailure: {
    requests: {
      'docs.list': [
        { name: '案件关键阶段梳理.txt', ext: 'txt', size: 3023, mtimeMs: 1772000000000 },
      ],
      'docs.read': {
        entry: { name: '案件关键阶段梳理.txt', ext: 'txt', size: 3023, mtimeMs: 1772000000000 },
        editable: true,
        text: '原始内容',
        note: null,
      },
      'docs.save': () => {
        throw hostError('conflict', '文件自打开后被外部修改，未保存')
      },
    },
  },
})
