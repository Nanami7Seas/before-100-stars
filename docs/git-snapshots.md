# Reproduce a Git snapshot

React's [one-star observation](../data/stars/react.json) records a revision at **21:05:58 UTC on May 29, 2013**. The [commit](https://github.com/react/react/commit/27eb172a2fe7d5e74a3c749be441fa81c2cc0e4d) is timestamped **21:01:22 UTC**. The event provides the star count. Git supplies the files and history. Both times matter.

## Check one exhibit

Use Node and pnpm as specified in [package.json](../package.json) and Git 2.45 or newer for [explicit control over lazy fetching](https://git-scm.com/docs/git/2.45.0). Run from the project root after installing dependencies. Public Git access needs no GitHub token.

```sh
node scripts/git/collect.ts --slug react --check --verify-tags
node scripts/git/collect.ts --slug react --check --offline
node --test tests/git.test.ts tests/git-prune.test.ts
```

The first command obtains missing objects and checks the public release tag. It rebuilds the saved head, even if the project has moved on. The second verifies the same files from a warm cache. Both return a nonzero status on a difference and leave the exhibit unchanged.

Inspect the evidence independently in the local bare clone.

```sh
git --git-dir=.cache/git/react.git rev-list --count 27eb172a2fe7d5e74a3c749be441fa81c2cc0e4d
git --git-dir=.cache/git/react.git ls-tree -r 27eb172a2fe7d5e74a3c749be441fa81c2cc0e4d
git --git-dir=.cache/git/react.git cat-file blob 27eb172a2fe7d5e74a3c749be441fa81c2cc0e4d:README.md
```

This revision has 17 reachable commits and 317 regular files. The README introduces `HelloMessage` and greets John. Compare the [snapshot JSON](../data/git/react.json) with the [original README](https://github.com/react/react/blob/27eb172a2fe7d5e74a3c749be441fa81c2cc0e4d/README.md). Avoid dumping arbitrary blobs to shared logs. Older READMEs can contain credentials.

## How the collector chooses revisions

| Stage | Rule |
| --- | --- |
| `first` | Follow the first parent of the **archived early SHA** at every merge until the root. This can predate public availability or contain imported work. A root alone establishes no star count. |
| `early` | Use the SHA supplied by the [public observation](star-evidence.md), without a time-based approximation. |
| `later1`, `later2` | Use separate observed balances and their exact SHAs in archival order, when available. |
| `release` | Use the reviewed, immutable commit in [releases.ts](../scripts/git/releases.ts). A tag can be on a release branch. Its commit date can precede the announcement, and a package version inside the tree may differ from the tag. |
| `now` | Pin the default branch head observed during collection, or the explicit `--now` SHA. The latest GitHub counter is independently dated in [data/current](../data/current/). |

`committedAt` uses Git's committer timestamp in UTC. Git timestamps are supplied by the committer. They can be inaccurate. `capturedAt` records when the stored Git archive was generated and remains unchanged on an identical replay. `defaultBranch` describes the branch at collection. Historical branch names live in the star observations.

The Vue archive illustrates why ancestry matters. Its [early root](https://github.com/vuejs/vue/commit/83fac017f96f34c92c3578796a7ddb443d4e1f17) is from 2013. The [v2 history](https://github.com/vuejs/vue/commit/a879ec06ef9504db8df2a19aac0d07609fe36131) starts in 2016. The collector explicitly requests old objects by SHA. `separateHistory` signals that the early SHA is outside the current head's ancestry. Read each commit and author total in its own history. If an object disappears upstream, the collector fails and preserves the existing archive.

## What the numbers measure

- **Files** count regular Git entries with modes `100644` and `100755`, including docs, tests, images, generated files and vendored material. Symbolic links and submodules are excluded. Paths come from [`git ls-tree -r -z`](https://git-scm.com/docs/git-ls-tree). For more than 3,000 files the archive embeds a root listing with `treePartial` set. [data/trees](../data/trees/) holds every regular path for each such SHA in a UTF-8 JSON array.
- **Shared paths** compare the complete, case-sensitive strings for these entries. A move from `a/index.ts` to `b/index.ts` contributes one path to each exclusive group. A rewritten `a/index.ts` at the same location contributes one shared path. The [pair counts](../src/lib/collection.ts) are built from the full indexes. The [interactive view](../src/components/PathComparison.tsx) fetches large lists on demand and checks the group size before offering links to the two immutable revisions. It cannot tell how much code survived.
- **Source lines** count nonblank physical lines in selected UTF-8 source files up to 1 MiB, including comments. Identical blobs at two paths count twice. Binary data and Git LFS pointers are excluded. The [rules](../scripts/git/metrics.ts) skip conventional test, fixture, documentation, dependency and build paths, generated headers, minified files and reviewed exceptions such as Kubernetes' `Godeps`, TypeScript's compiled `bin/tc.js` and Ollama's embedded llama.cpp files. Deno’s `test_cases` and Grafana’s `test-fixtures` are excluded. TypeScript's handwritten `src/harness` infrastructure still counts. Integrated or adapted code can retain earlier projects' copyright headers, including in Electron. The counts measure file contents and cannot establish authorship. Unmarked generated code may remain and some handwritten code may be excluded.
- **Language totals** use those same lines, assigned by extension or a recognized script interpreter. For instance, `.h` counts as C and `.tsx` as TypeScript. A mixed-language file gets one label. This differs from GitHub Linguist's byte-based approach. Zero eligible lines can mean a README-only revision or an unsupported format.
- **Commits** include all ancestors reachable from the selected commit, including merged branches. **Author IDs** count distinct, nonempty, trimmed and lowercased [Git author email fields](https://git-scm.com/docs/pretty-formats) across those commits. We ignore mailmap rewrites, aliases may inflate totals, shared addresses may collapse identities, and bots count. The calculation only stores an aggregate. Upstream attribution notices can independently include contact details.
- **Dependencies** describe one [selected manifest](../scripts/git/selection.ts). Inspect its path, especially for monorepos. npm counts `dependencies` keys, Cargo counts top-level `[dependencies]` keys including optional and workspace references, Python counts explicit `project.dependencies` entries and Go counts `require` entries without `// indirect`. None resolves a lockfile. Development, peer, build and platform-specific tables are outside these counts. An omitted value means unavailable. A package can show zero ordinary dependencies while declaring development dependencies, as in early Vue.

Manifest definitions are documented by [npm](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/), [Cargo](https://doc.rust-lang.org/cargo/reference/specifying-dependencies.html), [PyPA](https://packaging.python.org/en/latest/specifications/pyproject-toml/) and [Go](https://go.dev/ref/mod).

## Review text before redistribution

Public visibility alone [does not grant redistribution rights](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository). The application license covers this project's own code. Upstream excerpts retain the terms of their respective versions.

1. Inspect the actual tree at each SHA, including any nearer license, copyright header and third-party content in the chosen file. Use `git --git-dir=.cache/git/react.git ls-tree 27eb172a2fe7d5e74a3c749be441fa81c2cc0e4d LICENSE` to see the license blob ID. Read the license itself before adding an ID to [reviewed.ts](../scripts/git/reviewed.ts). A new or missing license defaults to links and measurements.
2. Confirm [the chosen paths](../scripts/git/selection.ts). A README and an illustrative source file are stored as inert text, capped at 24 KiB and 3 KiB respectively. The Git blob ID and byte length describe the original. We read the regular Next.js package README directly, without following the root symlink.
3. Check `archive.notices[snapshot.license.notice]`. The key is SHA-256 of the notice bundle. It includes the reviewed license and applicable files such as `NOTICE` and `PATENTS` in the root and parent directories of selected excerpts. A nested license with a different blob ID requires separate review. The historical fzf executable contains the complete MIT header. Early Grafana supplies an Apache 2.0 header, so we also bundle [the full terms](../scripts/git/Apache-2.0.txt). Polymer's extension combines a Microsoft MIT notice with [external BSD terms](https://github.com/Polymer/polymer.github.io/blob/77e2f9b445d82eb182ead6951a4079aaaf473183/LICENSE.txt). We include [the pinned copy](../scripts/git/Polymer-BSD.txt) alongside its third-party notices. Keep these materials with the excerpts. Review any external reuse separately.
4. Search every parent directory manually for additional notices, including variant names such as `THIRD_PARTY_NOTICES`. The collector recognizes common forms only. For example, the [Mermaid core notice](https://github.com/mermaid-js/mermaid/blob/37aed1afb1cba9288486adfc4e586b4785714bb1/packages/core/THIRD_PARTY_NOTICES) covers particular implementations outside the selected entry point and README. Recheck that scope if the excerpt changes. Include any newly applicable notice before copying text.
5. Check the generated diff for untrusted HTML, private material and third-party quotations. Automated redaction is incomplete by nature. Render text as text, never execute upstream scripts or load historical embeds, and link to the precise SHA for context.

`truncated` means the excerpt stops before the end of the file, either at the byte limit or an [editorially reviewed section](../scripts/git/reviewed.ts). Historical Keras excerpts end before a literary translation. Ruff excerpts stop before separately attributed testimonials.

`redacted` means the retained text itself differs from the original prefix. The collector screens for common credential patterns before clipping, including matches that cross the cutoff. A match wholly beyond the visible excerpt does not set this flag. It also replaces Slack shared invitation codes and Discord invite codes with `[redacted]`, even for short, public names. A historical invitation can expire or lead to a different destination. The flag alone gives no evidence that a repository leaked a secret.

## Add or refresh an exhibit

Follow [the star evidence guide](star-evidence.md) first. Add the project to [the collection](../data/collection.json) and save its verified star archive. Then run `node scripts/git/collect.ts --slug react` with your project's slug. The command updates one exhibit, taking `early` and all `later` revisions from its evidence. For a local candidate outside the collection, supply `--repo owner/name --early <full-sha>`. A candidate alone is insufficient for publication.

For a release stage, inspect the [advertised refs](https://git-scm.com/docs/git-ls-remote) and copy the commit ID to [releases.ts](../scripts/git/releases.ts). Annotated tags expose a second row ending in `^{}`. Use that peeled row. Lightweight tags use the single row. Omit the stage if there is no suitable tag.

```sh
git ls-remote --tags https://github.com/react/react.git "refs/tags/v16.8.0*"
node scripts/git/collect.ts --slug react --verify-tags
node scripts/git/collect.ts --all --check --offline
```

`pnpm data:git` refreshes every current Git head. Review changed paths, license coverage, measurements and editorial claims before publishing. If a repository transfers, verify the numeric GitHub ID against its evidence and review the cached origin URL. Automatic refresh requires a fast-forward from the saved Git head, even in a fresh CI clone. A changed history stops that update and preserves the previous archive. Reconcile any changed identity or history before replacing an established archive.

The [collector](../scripts/git/history.ts) makes a [partial bare clone](https://git-scm.com/docs/git-clone/2.54.0), retrieves selected trees, then fetches missing candidate blobs in batches. It never checks out upstream code, applies filters, initializes submodules or installs upstream dependencies. A broken connection can be retried from the same cache. New tree files are written before each archive is atomically replaced. Successful projects survive a failure elsewhere. The command exits unsuccessfully if any exhibit failed.

Keep `.cache/git/` private and out of builds. The original 25-project cache occupied roughly 600 MiB on disk. GitHub [limits repeated read operations](https://docs.github.com/en/repositories/creating-and-managing-repositories/repository-limits). Reuse the local cache and collect individual projects when possible. Browsing, tests and static builds use committed JSON and do not require this cache.

## Retire old path listings

A changed Git head can leave a full path listing for the previous SHA. The collector keeps it until the maintainer runs the [cleanup command](../scripts/git/prune.ts). Finish all collection jobs first. Run the preview from the project root, review the proposed paths, then explicitly apply it.

```sh
pnpm data:prune
pnpm data:prune --write
```

The preview writes nothing. Each existing snapshot in `data/git/*.json` protects its SHA, including shared revisions and projects outside the catalog. Only regular files directly in `data/trees/` named with 40 lowercase hexadecimal characters followed by `.json` can be removed. The script validates their JSON path arrays and aborts on missing or malformed evidence, unfinished temporary files, symlinks, junctions or unexpected directories. It rechecks references and file identity before each removal. If a check or filesystem operation fails partway through, inspect the message and preview again.

## 中文速查

先按[星数证据说明](star-evidence.md)核实仓库 ID、公开事件与完整 SHA。用 `node scripts/git/collect.ts --slug react --check --verify-tags` 复核一个项目，缓存齐全后用 `--check --offline` 离线重放。去掉 `--check` 会刷新档案。普通浏览、构建和测试都无需下载馆藏仓库。

首提交沿早期 SHA 的第一父系回溯，可能早于项目公开。`separateHistory` 表示早期提交不在当前分支的祖先中。文件总数含测试、文档和第三方材料，源码行数按规则筛选后统计非空行，包含注释。作者数按去重邮箱计算，依赖数只看选定的单份清单。完整目录、大文件省略、凭据脱敏和版权审查规则见上文。缺少已核实的转载许可时，保留路径、统计与原始链接。

`truncated` 表示已截取片段。除字节上限外，Keras 的文学译文和 Ruff 的外部评价也设有截取边界。采集器先在完整内容中检查常见凭据模式，再截取片段。历史邀请可能失效或改指其他社区，Slack 共享邀请和 Discord 邀请中的代码也统一替换为 `[redacted]`。仅当展出的文字经过替换时，才会标记 `redacted`，该标记本身不能证明仓库曾泄露凭据。

自动刷新会检查新提交是否沿用已存历史，遇到历史改写时保留原档。刷新结束后，用 `pnpm data:prune` 预览过期的完整路径清单。核对后才运行 `pnpm data:prune --write`。清理程序读取所有已存档案，保留任何快照仍引用的 SHA，拒绝链接、目录联接和异常文件。请勿与采集任务并行运行。
