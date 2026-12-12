# Contribute a discovery

A good exhibit lets another person follow a surprising detail all the way back to the original file. A one-line correction is a welcome first contribution. [中文贡献指引](#中文贡献指引)

## Correct a record

1. In an exhibit, open **Sources**, expand the stage and download the evidence JSON. Note the numerical repository ID, UTC time and Git SHA.
2. Use the [historical correction form](.github/ISSUE_TEMPLATE/correction.yml) in the repository's **New issue** menu. Identify the claim, primary source, field or line and what is still uncertain. A screenshot is most useful alongside a durable source link.
3. Fix the input or rule that produced the error. Regenerate the record. Review translations, charts, static images and the [register](docs/collection.md). Link to the previous revision in the PR and explain any change to a published reading, capture date or coverage flag.
4. Omit raw archive dumps, private data, stargazer identities and credentials. [Report sensitive problems privately](SECURITY.md).

A maintainer can verify a historical reading with `pnpm data:stars react --refresh`. The default check reports drift. Use `--write` only after identifying the better source. A historical correction may need the corresponding Git archive rebuilt at the same pinned head.

## Add an exhibit

Use Node.js 24.12 or newer, pnpm 11.25.0 and Git 2.45 or newer. A normal website build needs no collected cache. During research, downloads can be substantial. Keep `.cache/` private. Never run code found in an old repository.

### 1. Find one verifiable moment

The example uses an existing exhibit so each command is reproducible.

```sh
pnpm install --frozen-lockfile
pnpm data:stars --find facebook/react
pnpm data:stars --inspect 2013-05-29-14 facebook/react
pnpm data:stars --identity 2013-05-29-14 893
```

Explore former names too. Check the **embedded** UTC time, non-fork status, default branch, numeric ID, integer balance in [0, 99] and full SHA. A proposed change from a fork can point at the real base commit. The head of that fork is ineligible. Daily totals, present-day survivors and screenshots alone are insufficient. If no observation qualifies, file a research lead through the [exhibit suggestion form](.github/ISSUE_TEMPLATE/exhibit.yml). Keep it out of the published catalog.

See [the star evidence protocol](docs/star-evidence.md) and [identity changes](docs/star-evidence.md#identity-across-transfers). The current activity collector needs a creation date on or after 1 September 2012 UTC and at least one indexed star event. The full 30-day window must end by 1 May 2025 at 00:00 UTC. The latest possible early reading is therefore 1 April 2025 at 00:00 UTC. For earlier or later candidates, propose a tested source extension first. The live explorer works independently of this archive window.

### 2. Pin and prepare

- Add a unique lowercase slug, human-readable name, exact current `owner/repository` and category to [data/collection.json](data/collection.json). Slugs use up to 80 letters, digits and hyphens, starting with a letter or digit. Categories are `web`, `tools`, `cli`, `infra`, `apps` and `ai`. Append to avoid renumbering exhibits. Check for [reserved slugs](scripts/verify.ts). Use `matchedTo` only for reproduced [same-hour matches](docs/contemporaries.md).
- Add the same slug to [targets.ts](scripts/stars/targets.ts) with the numeric ID, all reviewed names and pinned `[hour, line]` observations, oldest first. Document any alias evidence and retirement boundaries.
- For an optional release frame, add the exact peeled commit to [releases.ts](scripts/git/releases.ts) and verify the public tag. Omit a release without a reliable tag.

Run `pnpm data:prepare` with your slug. For React, this reads the reviewed archive and checks existing snapshots.

```sh
pnpm data:prepare react
```

The command collects or rechecks star evidence, fetches missing current metadata and reconstructs Git snapshots. Repeating it resumes an interrupted new candidate. It checks existing star and Git records without advancing them. It never writes a story. While a new entry lacks its source files, the build should fail.

### 3. Review the text

Follow [the Git review checklist](docs/git-snapshots.md#review-text-before-redistribution). Choose representative paths in [selection.ts](scripts/git/selection.ts) if heuristics miss the actual entry point. Check the license at every revision, including nested terms and third-party material. Approve only the exact reviewed license blob in [reviewed.ts](scripts/git/reviewed.ts). Uncertain rights mean measurements and links only. After changing the review, rerun the Git collector with the saved latest SHA to keep the comparison fixed.

The following POSIX shell commands use React as an example. Replace `react` throughout with your candidate’s slug. The first collector run writes the reviewed material. The second verifies the saved output without modifying it.

```sh
head_sha=$(node -p "require('./data/git/react.json').snapshots.find(s=>s.id==='now').sha")
node scripts/git/collect.ts --slug react --now "$head_sha" --verify-tags
node scripts/git/collect.ts --slug react --check --verify-tags
```

In PowerShell, assign the first command with `$head_sha = node -p "require('./data/git/react.json').snapshots.find(s=>s.id==='now').sha"` and use the same two collector commands.

Inspect the resulting excerpts for unrelated quotations, keys, tokens, invitations, email lists, unsafe markup and misleading truncation. Keep original attribution bundles intact. Review any change to the redaction rules across the entire catalog.

### 4. Tell the story

Create `data/stories/SLUG.json` using the [Story type](src/lib/schema.ts) and [Svelte example](data/stories/svelte.json). A sentence about a specific demo, error message or surprising directory often says more than a summary of milestones.

| Field | Editorial check |
| --- | --- |
| `hook` and `headline` | One concise, independently checkable discovery. Check numbers against the precise revision. |
| `story` | Explain the initial problem, an implementation choice and what changed. Cite the claim in each paragraph. |
| `events` | Use dated evidence. Map the date to the event itself, not an unrelated commit or later repost. |
| `then` and `now` | Describe observable behaviors in each version. Name the evidence keys in `thenSource` and `nowSource`. |
| `note` | Clearly separate the curator’s interpretation from observed facts and unknown causes. |
| `sources` | Give a descriptive title and an HTTPS primary link. The keys `early` and `latest` already resolve to the two pinned trees. |

Write each visitor-facing field in English and Simplified Chinese. Leave quoted source text, URLs, source titles, file paths, licenses and identifiers in their original language. Check the two versions for equivalent meaning. Avoid implying that a release caused a rise simply because the dates coincide.

### 5. Test and submit

```sh
pnpm data:catalog
pnpm format
pnpm check
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Open both languages. Check mobile and desktop, first and last revisions, missing-file notices, comparison, discovery through the home search and the downloaded card. If changing the collection or interface, regenerate the relevant [media](docs/architecture.md#capture-media). Keep only intentional media changes.

Review the files under `data/`, `scripts/` and `docs/`. Include the archive URL and line, reconstruction commands and limitations in your PR. Keep `dist/` and caches out of Git. A maintainer should review sources, redistribution permissions and the live exhibit before merging.

## Other contributions

- **Public repository explorer.** Include a test case for both input formats, including a historical alias that should stay local. For a network change, test cancellation, quota handling and the ten-request ceiling with simulated GitHub responses. [Run a live check](docs/explorer.md#local-checks) separately.
- **Translations.** Short shared labels are in [words.ts](src/lib/words.ts). Components use the locale helper. [The architecture guide](docs/architecture.md#languages) describes extending locales.
- **Collectors.** Add offline fixtures for a real failure condition, document changed counting rules and compare previous records with a pinned replay. Do not add live requests to normal CI.
- **Design.** Include before and after screenshots for each affected breakpoint. Check focus order, reduced motion and dark mode.

## 中文贡献指引

- **报告错误**　从展品内的「资料来源」复制 UTC 时间、提交 SHA 和仓库 ID，在 GitHub 新建历史纠错 Issue，附上原始链接、字段或行号与修正理由。敏感信息请按 [SECURITY.md](SECURITY.md) 私下报告。
- **建议项目**　可以先提选题。正式收录要求同一条公开事件里能核对仓库 ID、默认分支版本与 0 至 99 的星数余额。现有索引要求仓库创建时间不早于 2012 年 9 月 1 日，早期观测不晚于 2025 年 4 月 1 日 00:00 UTC，且至少存在一条加星事件。仅有今天的保留星标、按天汇总或首提交不足以入馆。
- **准备材料**　在 `data/collection.json` 和 `scripts/stars/targets.ts` 配置同一个 slug。运行 `pnpm data:prepare SLUG`，中断后可重复执行。采集器会先重放事件，再补当前元数据及 Git 快照。已有的档案只校验、不推进版本。许可审查按[快照说明](docs/git-snapshots.md)操作，无法确认许可时仅保留测量和原文链接。
- **撰写故事**　参照 [Svelte](data/stories/svelte.json) 补齐中英文。每段注明依据，区分事实、解读和未知。原文保留原语种。核对改名前后的仓库名在搜索框中是否都能命中本地馆藏。
- **提交检查**　执行上面的测试命令，复核移动端、深浅模式与两种语言。更新索引、分享卡和相关媒体，不提交原始缓存。PR 说明史料、命令、许可检查及不确定性。
