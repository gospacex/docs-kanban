# 文档看板

A right-sidebar panel that manages the documents in the tutorial's `data`
folder: a list view (name, type, size, modified time) and a detail view that
shows content and saves `.txt` edits back through the plugin's own worker.

- **List view** — one row per file in the data folder, newest first. The
  worker reads the real directory with Node `fs` and caches the answer; the
  panel asks with `plugin.request('docs.list')`.
- **Detail view** — opens on a row press. Shows metadata, then the document's
  text when it has one. `.txt`/`.md` are editable and save back to the file
  (the worker re-stats and re-reads the original first, refusing an edit that
  would clobber an outside change). Binary documents (`.docx`, `.xlsx`,
  `.pdf`) are read-only: metadata plus, for `.docx`, plain text extracted
  from the zip without any external tool. Saving is `.txt` only and the UI
  says so.

Orca transpiles `src/panel.tsx` and `src/worker.ts` when they load, so there is
no build step and no build folder: edit, save, and the panel reloads.
`orca plugin types .` (also run by `orca plugin dev watch`) writes the editor
typings to `.orca/types/`, which `tsconfig.json` extends; run
`npx tsc -p .` to type-check. `orca plugin test .` runs the panel and worker
tests in Node, and `orca plugin check .` renders each scenario in
`src/panel.check.ts` once.

## Develop

```sh
orca plugin validate .
orca plugin dev watch .    # loads this folder into Orca and prints its logs and reloads; Ctrl-C unloads it
```

Orca names the publisher after where the plugin is installed from: the GitHub
or GitLab owner of its repository, or `local` for a folder. See
https://github.com/stablyai/orca/blob/main/docs/reference/plugin-authoring.md.
