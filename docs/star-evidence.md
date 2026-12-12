# How to audit a star count

At **21:05:58 UTC on 29 May 2013**, a public pull request against React's default branch carried both a Git revision and a count of **one star**. You can inspect [the original archive hour](https://data.gharchive.org/2013-05-29-14.json.gz), line 893, and [the recorded revision](https://github.com/react/react/tree/27eb172a2fe7d5e74a3c749be441fa81c2cc0e4d). The evidence fits in [one small JSON file](../data/stars/react.json).

## What qualifies as “before 100”

Every **Before 100** marker is backed by a public event that records a counter from **0 through 99** and a specific revision of the same non-fork repository. The reading describes the event as archived. It cannot establish the last moment below 100, rule out an earlier crossing followed by removals, or tell us exactly when GitHub refreshed the counter.

| Archived source | Counter in the event | Revision in the event |
| --- | --- | --- |
| Timeline API, default-branch push | `repository.stargazers` | `payload.head` |
| Timeline API, newly opened PR | `repository.stargazers` | `payload.pull_request.base.sha` |
| Events API, newly opened PR | `payload.pull_request.base.repo.stargazers_count` | `payload.pull_request.base.sha` |

[GH Archive](https://www.gharchive.org/) switched from the Timeline API to the Events API in January 2015. The [parser](../scripts/stars/archive.ts) checks the fields actually present, the default branch, public visibility, numeric repository ID and full SHA. It rejects missing counts. For a PR it takes the target branch's base, even if the proposed change came from a fork. Modern push events alone generally lack the counter.

The event's `created_at` includes a time zone. Some older archive filenames use a different time zone, and a file may contain adjacent-hour events. Always use the embedded timestamp. A commit may predate the repository's public debut or belong to a history later rewritten. The first commit in a Git history does not by itself prove any star count.

## Replay one exhibit

Run these commands from the repository root with the Node and pnpm versions specified in [package.json](../package.json). No GitHub credential is needed for this collector.

```sh
pnpm data:stars --find facebook/react
pnpm data:stars --inspect 2013-05-29-14 facebook/react
pnpm data:stars react
pnpm data:stars react --refresh
```

1. `--find` returns up to twelve early candidate events for each exact, case-sensitive owner/name supplied. Include historical names when available.
2. `--inspect` streams the selected archive and prints eligible event **types**, including counter readings above 99. Check the counter, repository ID, branch, date, description and SHA. The same file can contain unrelated projects.
3. The slug command replays all of that exhibit's [pinned archive locations](../scripts/stars/targets.ts) and its activity query. It uses the [shared coverage record](../data/coverage.json) to check the 30 days following the archived reading, so adding one exhibit needs no additional GitHub-wide query. A difference from the committed evidence fails the check and leaves the published JSON unchanged.
4. `--refresh` bypasses local cache entries and checks the shared coverage query first. Use it to check for upstream changes. The storage object and the [archive download host](https://www.gharchive.org/) serve the same files. The second route is used if the first transfer fails.

The source hash is SHA-256 of the UTF-8 event line before reformatting, excluding LF or CRLF. Count lines from one using LF. Unicode line separators can occur inside a JSON string. A hash lets you detect drift against a pinned version. It carries no upstream signature.

`pnpm data:stars --all` replays the full collection. The first 31 exhibits share 44 compressed archive hours totaling about 652 MiB. The browser, offline tests and production build use the committed summaries only. Raw downloads in `.cache/stars/` may contain unrelated user data. Keep this directory private, out of version control and out of published artifacts. It can be removed after verification.

## Why snapshots can repeat

The [21 follow-up readings](collection.md#later-observations--后续读数) have the same identity, branch and revision checks as the sub-100 records. None is an inferred crossing. There are 16 projects with at least one of these additional readings.

- For seven of the older records, cumulative public additions guided a search for a default-branch push or opened PR around the 1,000th or 10,000th event. The time machine uses the **counter in the chosen row**. For example, the React reading on 19 October 2014 is 9,794.
- For ten other projects we looked within 15 days of the 1,000th indexed addition, or the 10,000th for Axios, Mermaid, Next.js and Deno. From bounded lists of opened PRs we chose the nearest usable candidate with at least ten more commits, a different base SHA and verified ancestry from the early revision to the tagged release. The search started from up to 120 PRs per historical name with additional 42-day searches for Axios, Next.js and fzf. Other usable candidates might exist. The archived PR for Axios reports [9,727 stars](../data/stars/axios.json).
- For React and Vue we looked for archive hours with PRs to both projects between March and July 2018. The two June hours below show how counts and Git history can tell different stories. A snapshot is a dated view. Two genuine readings may therefore share one commit. The verifier rejects inconsistent measurements of the same SHA.

| UTC event time | Project and PR | Archive hour · line | Stars | Base SHA |
| --- | --- | --- | ---: | --- |
| 2018-06-13 03:05:09 | [Vue #8345](../data/stars/vue.json) | 2018-06-13-3 · 5,028 | 97,602 | [52719cc](https://github.com/vuejs/vue/commit/52719ccab8fccffbdf497b96d3731dc86f04c1ce) |
| 2018-06-13 03:41:36 | [React #13033](../data/stars/react.json) | 2018-06-13-3 · 33,885 | 98,163 | [945fc1b](https://github.com/react/react/commit/945fc1bfce5f2a93ac6ff0c53da3fd57e81b5a63) |
| 2018-06-21 21:35:24 | [React #13090](../data/stars/react.json) | 2018-06-21-21 · 34,373 | 104,015 | [da5c87b](https://github.com/react/react/commit/da5c87bdfa287b8493b6e40a02acbe9896fd554a) |
| 2018-06-21 21:39:26 | [Vue #8395](../data/stars/vue.json) | 2018-06-21-21 · 38,331 | 104,285 | [52719cc](https://github.com/vuejs/vue/commit/52719ccab8fccffbdf497b96d3731dc86f04c1ce) |

Use the outer event time consistently. The two projects' readings are 36 minutes and 27 seconds apart in the first hour and 4 minutes and 2 seconds apart in the second. Counter updates can lag. These pairs cannot establish which project crossed 100,000 first. The two Vue records have the same base SHA, without showing whether its branch moved in between. React's two snapshots have 850 and 861 regular files. Both point to the same root README blob, `edacd88e0f994905100fd6a8b6dd6e576711869b`. [See the museum view](media/june.png).

2018 年 6 月的四条事件记录对应三个不同提交。Vue 的两次读数相差 6,683 颗星，基准提交却完全相同。React 的提交不同，根目录 README 却是同一个 Git 文件对象。这些读数有各自的时间戳，不能断言谁先达到十万颗星，也不能证明 Vue 的分支在这段时间里没有移动。

## How to read the chart

GitHub defines [WatchEvent](https://docs.github.com/en/rest/using-the-rest-api/github-event-types#watchevent) as a star action. Only `started` appears. A person can remove a star and later star the project again. Capture can also miss events. A running sum therefore answers a different question from a counter on a repository page.

For example, at [React's October 2014 observation](https://data.gharchive.org/2014-10-19-8.json.gz), line 8011, the recorded counter was **9,794**. By that event's timestamp the index had recorded **10,011** additions under the project's historical name. Neither the timing nor the number of removals can be recovered by subtracting these two figures.

Each `growth.query` is an executable URL for the read-only [ClickHouse Playground](https://clickhouse.com/docs/get-started/sample-datasets/playground). It returns sorted Unix seconds from the public `github_events` index. The service has quotas and no guaranteed availability. Slow or unavailable queries can be replayed later. The committed data continues to work.

| Output | Calculation |
| --- | --- |
| `first` | Earliest indexed star action under the reviewed names, at or after repository creation. |
| `monthly` | Number of indexed additions in each UTC calendar month from the first recorded action to the cutoff. A zero means no rows were found. Activity may have gone unrecorded. |
| `milestones` | Clock time of the 100th, 1,000th, 10,000th and 100,000th indexed action when present. These are event totals. |
| `next30` | Thirty consecutive 86,400-second buckets starting at the original snapshot time. Each includes its lower bound and excludes its upper bound. |
| `eligible` | The full 30-day window falls inside the index and intersects no excluded UTC hour. A false value marks the total as incomplete in the register. |
| `later` | Optional additional counter readings, each with a separate archival citation and SHA. |

The index lacks event IDs. The query collapses duplicate rows with the same actor login and creation second across the reviewed aliases. Distinct logins acting in one second count separately. A repeat action at a later second counts again. Two genuine actions by the same login in a single second would count once. The query returns no actor logins.

This SQL independently checks the recorded **1,499** additions in the 30 days after React’s one-star reading. The same calculation with an hourly or daily grouping can be compared with the [local aggregation](../scripts/stars/growth.ts).

```sql
WITH toDateTime('2013-05-29 21:05:58', 'UTC') AS start_time
SELECT uniqExact((created_at, actor_login))
FROM github_events
WHERE event_type = 'WatchEvent' AND action = 'started'
  AND repo_name = 'facebook/react'
  AND created_at >= start_time
  AND created_at < start_time + INTERVAL 30 DAY
```

### Coverage and exclusions

The index window begins on 1 September 2012, after [GitHub changed watching and starring](https://docs.github.com/en/rest/activity/watching#watching-versus-starring). It ends just before **1 May 2025 UTC**. [OpenDigger documents substantial omissions](https://open-digger.cn/en/docs/user-docs/data-sources/github) starting that month. Current counter captures have their own dates and remain separate. We do not interpolate across the gap.

To assess coverage we check every UTC hour that intersects the window, including the partial hours at the edges. At least one GitHub-wide indexed star action must exist in each hour. A quiet day for an individual project is fine. An hour with no activity across the entire index triggers a gap marker.

The [coverage record](../data/coverage.json) stores the exact ClickHouse `query` and the UTC bounds `from` (inclusive) and `through` (exclusive). The query returns the sorted, unique Unix seconds at the start of every hour with a matching `WatchEvent`. Of 111,000 possible hours, 110,501 were observed. We store only the 499 omitted timestamps in `emptyHours`. Three further hours in `additionalHours` have some indexed rows despite known archive gaps. These are separate exclusions at 17:00 UTC on 30 October 2020, 09:00 UTC on 11 September 2021 and 19:00 UTC on 14 May 2023.

Four projects overlap a globally empty hour. Home Assistant and Mistral both intersect **29 April 2014 at 19:00 UTC**, ripgrep intersects **21 October 2016 at 18:00 UTC** and Ollama intersects **19 July 2023 at 21:00 UTC**. The [register](collection.md) marks those 30-day counts with †. They report additions observed in the available records. We make no estimate for missing activity.

### Reproduce the hourly check

```sh
pnpm verify
pnpm data:stars --coverage
pnpm data:stars --coverage --refresh
```

1. The offline verifier reconstructs the observed seconds by removing `emptyHours` from the full range. It checks `observedHours` and `observedSha256` against this reconstruction. The hash covers the UTF-8 encoding of `JSON.stringify(hours)`, a compact array of ascending integers with no trailing newline. It also checks the SQL, boundaries and additional exclusions and recomputes every project's coverage flag using the [collector's window rule](../scripts/stars/growth.ts).
2. `--coverage` compares the entire record against the cached query result, downloading it if needed. `--all` also performs this comparison before processing exhibits. The two boundary hours have observations in the reviewed index. Missing either one, an unsorted response or a duplicate hour stops collection. A local digest can detect accidental edits. Only replaying the query can test for upstream changes.
3. `--coverage --refresh` downloads a fresh response and reports drift without changing the published record. Inspect the query output and determine whether gaps or corrections changed the selected windows. If the upstream source has changed and the change is accepted, run `pnpm data:stars --coverage --write` to atomically replace the shared file from the reviewed cache. A per-project write never replaces it.
4. Run `pnpm data:stars --all` to identify affected exhibits. Recheck the underlying activity queries, update each affected record and regenerate the register with `pnpm data:catalog` before release. Run `pnpm verify` again. The build rejects stale coverage flags, even if only one edge hour changed.

This check detects full-hour outages. It cannot guarantee capture of every action or eliminate selection bias. The collection deliberately includes projects that later attracted attention. The [six same-hour selections](contemporaries.md) give a little context, but this sample cannot establish the odds that a new project will reach any particular milestone.

GitHub's [current star history endpoint](https://docs.github.com/en/rest/activity/starring#get-repository-star-history) groups stars into calendar periods whose boundaries may differ from UTC. [GitHub explains](https://blog.github.com/engineering/architecture-optimization/from-2500-requests-to-24-rebuilding-star-history-without-the-stargazers/) that the underlying table retains current stars and drops removed ones. Neither this retrospective curve nor a daily estimate can establish the point-in-time count required for a curated exhibit.

## Identity across transfers

The direct observations above carry numeric IDs. The event index only exposes repository names. We review original spellings and transfers, restrict queries to the repository's lifetime and stop using a retired name if later activity suggests reuse. The [manifest](../scripts/stars/targets.ts) sets explicit cutoffs for old names of Vue, Deno, Grafana, Express Grunt and ScrollMonitor-React. These use the first indexed star under the successor name as the boundary. Gaps, previously unknown names and overlapping reuse remain possible.

The early observation and [current metadata](../data/current/) establish the endpoints. Additional identities used for the curves are independently inspectable. Run `pnpm data:stars --identity 2013-08-08-21 2058` to see Vue's original name and ID. Substitute any hour and line below.

| Historical name | GitHub ID | GH Archive hour | Line |
| --- | ---: | --- | ---: |
| `yyx990803/seed` | 11730342 | [2013-08-08-21](https://data.gharchive.org/2013-08-08-21.json.gz) | 2058 |
| `docker/docker` | 7691631 | [2015-09-02-11](https://data.gharchive.org/2015-09-02-11.json.gz) | 2 |
| `atom/electron` | 9384267 | [2015-04-18-7](https://data.gharchive.org/2015-04-18-7.json.gz) | 3 |
| `home-assistant/home-assistant` | 12888993 | [2016-05-13-22](https://data.gharchive.org/2016-05-13-22.json.gz) | 27 |
| `6to5/6to5` | 24560307 | [2015-01-10-13](https://data.gharchive.org/2015-01-10-13.json.gz) | 12 |
| `BurntSushi/rep` | 53631945 | [2016-03-11-2](https://data.gharchive.org/2016-03-11-2.json.gz) | 1500 |
| `BurntSushi/xrep` | 53631945 | [2016-03-28-22](https://data.gharchive.org/2016-03-28-22.json.gz) | 8410 |
| `jlongster/jscodefmt` | 75104123 | [2016-11-29-17](https://data.gharchive.org/2016-11-29-17.json.gz) | 13628 |
| `vjeux/excalibur` | 231283452 | [2020-01-02-6](https://data.gharchive.org/2020-01-02-6.json.gz) | 8917 |
| `excalidraw/excalibur` | 231283452 | [2020-01-02-19](https://data.gharchive.org/2020-01-02-19.json.gz) | 4185 |
| `eunjae-lee/node-express-boilerplate` | 14483410 | [2013-11-17-21](https://data.gharchive.org/2013-11-17-21.json.gz) | 2608 |
| `stutrek/react-scrollmonitor` | 72553342 | [2016-11-01-19](https://data.gharchive.org/2016-11-01-19.json.gz) | 47079 |

## Add or correct evidence

1. Find and inspect an hour. Check the numeric ID against the current repository, verify the commit is retrievable and review transfers. If the PR points at the wrong branch or the counter is missing, look for another event.
2. Add the slug, ID, reviewed names and chronological `[hour, line]` pairs to [targets.ts](../scripts/stars/targets.ts). Include a citation for any intermediate name. The first pair must have a counter below 100.
3. Run `pnpm data:stars SLUG --write` with the actual slug. Review the resulting [JSON](../data/stars/). Re-run without `--write` to verify it. For a correction, first compare fresh observations with the existing record. Keep Git snapshots and editorial references consistent with any SHA changes.
4. Run `node --test tests/stars.test.ts` and the repository's normal validation. Include the original archive link, line, numeric ID and the reason for each change in your PR. Avoid posting complete event payloads.

The project uses GH Archive and ClickHouse for public archival research under the relevant [GitHub terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#h-api-terms) and [information usage policies](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies#7-information-usage-restrictions). The license for the museum's code conveys no additional rights to historical repository material. Keep upstream notices with any permitted excerpts.
