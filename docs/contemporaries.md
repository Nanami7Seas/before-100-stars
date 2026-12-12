# Finding projects from the same hour

Three minutes and 45 seconds separate two public events on 29 May 2013. One records [React](../data/stars/react.json) at one star. The other records [Express YUI](../data/stars/express-yui.json), also at one star. The second project earned its place in this collection through a rule we could have applied to that hour's evidence alone.

The museum starts with 25 deliberately chosen projects. We looked for contemporaries in the same archive files, including smaller projects that may have faded from view. We froze the matching rules before inspecting the candidate names and kept every first-ranked strict match. We checked their later trajectories only after selection. This is a retrospective convenience sample, with important limits below.

## Replay the selection

Run from the repository root with the Node version specified in [package.json](../package.json). The [matcher](../scripts/stars/peers.ts) streams existing GH Archive hours from `.cache/stars/` by default. No GitHub credentials are needed.

```sh
node scripts/stars/peers.ts --anchor react --limit 3
node scripts/stars/peers.ts --json --limit 10
node scripts/stars/peers.ts --check
```

For a fresh checkout, add `--download` to populate only the missing archive hours. The first command below needs a single file of about 4 MiB. The full replay needs about 450 MiB compressed across 25 files. A normal site build uses the reviewed summaries and needs none of these downloads.

```sh
node --use-env-proxy scripts/stars/peers.ts --anchor react --download --check
node --use-env-proxy scripts/stars/peers.ts --download --check
```

- `--anchor` selects one of the original 25 exhibit slugs. The list stays fixed when the catalog grows.
- `--limit` changes how many ranked candidates are printed per anchor. The default is one. Selection always uses the entire qualifying set.
- `--json` prints one JSON object per anchor, with coordinates for independent inspection. It excludes descriptions, account handles and event participants. A missing strict match yields a null `selectedId` even when relaxed candidates are shown.
- `--check` compares the choice with `matchedTo` in the [collection](../data/collection.json) and verifies the numeric repository ID, event type, archive URL and line, revision, counter, timestamp and event hash in the [star evidence](../data/stars/) for both projects. A discrepancy exits with an error.

Raw GH Archive files can contain unrelated personal data. Keep them local and out of version control. Share repository IDs, timestamps, hashes and line numbers when reporting a mismatch.

## Matching rules

1. Start with the **first pinned observation** in each anchor's [archive coordinates](../scripts/stars/targets.ts). Read that one compressed file. Use embedded UTC timestamps, since old archive hour labels sometimes use a local time zone. Require an absolute difference of at most 3,600 seconds.
2. Apply the same [evidence checks](star-evidence.md) to both sides. Only public non-forks with a default-branch push or a newly opened pull request against the default branch qualify. Require the archived star counter to be an integer between zero and 99 inclusive, and a full revision for that event. Exclude all 25 original repository IDs and other projects from the same owner as the anchor.
3. Use the language in the archived repository metadata. Match case-insensitively, grouping JavaScript, TypeScript and CoffeeScript together. The language displayed on a museum card comes from source files at that revision and can differ.
4. Require a candidate description of at least 20 characters after trimming and at most 300 before trimming, using JavaScript string lengths. A small case-insensitive word filter excludes descriptions mentioning homework, assignment, bootcamp, personal page, personal website, personal site, personal blog, course or training camp. This English-language heuristic can miss examples and discard real software.
5. Compute age in fractional 24-hour days from GitHub repository creation to that repository's event. A repository may have imported history or spent time in private. Apply the following cutoffs to the **candidate**, using the anchor's age and stars as the reference.

| Rule | A · strict | B · relaxed only |
| --- | ---: | ---: |
| Maximum candidate age in days | 180 | 365 |
| Maximum absolute difference in stars | `max(4, ceil(0.20 × anchor stars))` | `max(8, ceil(0.33 × anchor stars))` |
| Allowed ratio of candidate age + 7 to anchor age + 7 | 0.25 to 4, inclusive | Any |

Keep the qualifying event nearest in time for each candidate repository ID. Equal time gaps retain the first line in the archive. Rank A ahead of B. Within each group, prefer the same event type, then the smallest distance below, then the smallest numeric repository ID. Adding seven days keeps the ratio well-defined for newborn repositories.

```text
distance = abs(candidate stars − anchor stars) / (anchor stars + 5)
         + 0.3 × abs(ln((candidate days + 7) / (anchor days + 7)))
         + 0.1 × absolute time gap in seconds / 3600
```

**Only the first A candidate is selected.** Across all 25 anchors there were 415 strict matches and 467 relaxed matches, counted per anchor after deduplication. Nineteen anchors had no strict match.

We inspected the counts and language groups before opening the candidate names. Six anchors had strict matches. We planned to check up to four A candidates per anchor in rank order, and use B candidates only if fewer than four projects qualified overall. Each of the six first choices had a retrievable default branch, the archived Git revision, a README and a license statement at that revision. No substitution was needed. The replay reports B to expose near misses.

## The six selections

Times and counts come from the original event on each line, in anchor then candidate order. A source hash covers the exact line, without its line ending.

| Anchor | Contemporary | Stars | Gap | Strict candidates | Archive hour and lines |
| --- | --- | ---: | ---: | ---: | --- |
| React | [Express YUI](../data/stars/express-yui.json) | 1 / 1 | 225 s | 168 | [2013-05-29-14](https://data.gharchive.org/2013-05-29-14.json.gz) · 893 / 1634 |
| Vue | [Express Grunt](../data/stars/express-grunt.json) | 21 / 26 | 277 s | 3 | [2014-01-26-21](https://data.gharchive.org/2014-01-26-21.json.gz) · 1845 / 2568 |
| Home Assistant | [Mistral](../data/stars/mistral.json) | 3 / 3 | 83 s | 44 | [2014-04-23-13](https://data.gharchive.org/2014-04-23-13.json.gz) · 18545 / 18087 |
| Mermaid | [CustomPacket](../data/stars/custompacket.json) | 4 / 4 | 312 s | 198 | [2014-11-28-9](https://data.gharchive.org/2014-11-28-9.json.gz) · 939 / 2569 |
| Next.js | [Polymer IDE](../data/stars/vscode-plugin.json) | 21 / 25 | 2,101 s | 1 | [2016-10-25-15](https://data.gharchive.org/2016-10-25-15.json.gz) · 61347 / 24195 |
| Prettier | [ScrollMonitor React](../data/stars/scrollmonitor-react.json) | 42 / 37 | 1,503 s | 1 | [2017-01-10-14](https://data.gharchive.org/2017-01-10-14.json.gz) · 1036 / 24692 |

## Verify historical names

The first README can suggest an earlier name. A matching repository ID in the archive is how we verify it. These two earlier names predate the selected observations, so adding them to the growth history leaves the original matching scores unchanged.

| Repository ID | Historical name | Event in UTC | Archive hour and line |
| ---: | --- | --- | --- |
| 14483410 | `eunjae-lee/node-express-boilerplate` | CreateEvent · 2013-11-18 05:19:54 | [2013-11-17-21](https://data.gharchive.org/2013-11-17-21.json.gz) · 2608 |
| 14483410 | `eunjae-lee/node-express-grunt-boilerplate` | PushEvent · 2014-01-27 05:20:27 | [2014-01-26-21](https://data.gharchive.org/2014-01-26-21.json.gz) · 2568 |
| 72553342 | `stutrek/react-scrollmonitor` | PushEvent · 2016-11-01 19:55:35 | [2016-11-01-19](https://data.gharchive.org/2016-11-01-19.json.gz) · 47079 |
| 72553342 | `stutrek/scrollmonitor-react` | PushEvent · 2016-11-01 19:57:04 | [2016-11-01-19](https://data.gharchive.org/2016-11-01-19.json.gz) · 48390 |

The last two pushes bracket the name change within 89 seconds. They cannot establish the exact time of the rename. Replay these identity checks separately from the 25-hour selection. Two additional archive files may be downloaded.

```sh
pnpm data:stars --identity 2013-11-17-21 2608
pnpm data:stars --identity 2014-01-26-21 2568
pnpm data:stars --identity 2016-11-01-19 47079
pnpm data:stars --identity 2016-11-01-19 48390
```

The original observations for Express YUI and Mistral use `yahoo/express-yui` and `stackforge/mistral`. The corresponding GitHub paths now redirect to [YahooArchive/express-yui](https://github.com/YahooArchive/express-yui) and [openstack/mistral](https://github.com/openstack/mistral). The [star audit guide](star-evidence.md) explains how name-based activity counts differ from counters verified by repository ID.

## What a match can tell us

The pairs share a time window, language group and approximate starting conditions. They can differ widely in purpose, audience, prior publicity and team size. Five matches belong to the JavaScript family. Older files expose more usable counters than newer ones because the archive schema changed. Sampling one file can miss a closer event across its boundary. Public activity, readable documentation, license availability and the survival of a retrievable Git history all affect what can appear here.

The sample can illustrate different paths, but it cannot estimate a typical project's success rate or prove that any feature caused growth. We selected the projects before checking [30-day coverage](star-evidence.md#coverage-and-exclusions). Home Assistant and Mistral each had three stars. An hour of missing data affects both 30-day windows, so both activity totals carry a gap marker in the [register](collection.md).

For a future cohort, freeze the new anchor set, matching rules and exclusions before examining outcomes. Record access failures and license gaps. Keep the original sample reproducible, including projects that were later retired.
