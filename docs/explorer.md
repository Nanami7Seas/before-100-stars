# Explore a public repository

Paste `owner/repo` or an HTTPS GitHub repository address into the home page selector or the dedicated explorer at `/explore/`. A project with zero stars can still have years of Git history. Compare a verifiable root commit with the head of its current default branch, including file counts and sizes, commit subjects and README previews.

The [explorer](../src/lib/explorer.ts) reads public GitHub data in the visitor’s browser. **An online report cannot verify a star balance at a past commit.** Curated exhibits have a separate [star evidence review](star-evidence.md) and [Git collection process](git-snapshots.md). A lookup never adds an exhibit.

When an address matches a saved exhibit, you can open it offline. The local lookup ignores capitalization. Current repository names take precedence over former addresses. An ambiguous former name produces no match. The dedicated explorer offers a choice of the current address or the one entered. GitHub may reassign a name after a transfer, so a live response links back to an exhibit only by matching the numeric repository ID.

## What the dates and counts mean

1. **Current metadata.** The [repository response](https://docs.github.com/en/rest/repos/repos#get-a-repository) supplies the numeric ID, canonical name, default branch, description, primary language, creation time, fork status, archive status and current `stargazers_count`. The capture time comes from the HTTP date where exposed, otherwise from the client clock. Metadata and Git objects can be returned at different instants.
2. **Latest commit.** [List commits](https://docs.github.com/en/rest/commits/commits#list-commits) starts at the named default branch with `per_page=1`. The first result supplies a commit SHA and tree SHA. Subsequent requests use pinned object IDs, even if the branch advances.
3. **Verified root.** The explorer reads the page number from the [pagination header](https://docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api) with `rel="last"`. It asks for that page again starting at the pinned head SHA. The final page must yield a distinct, parentless commit with a committer timestamp no later than the head and without a further page of commits. When a pinned page carries both a last link to itself and a next link, the client checks the following page on the same SHA. It must return an empty list without another next link. Otherwise the initial revision and count stay unknown. Only then is the page number shown as a commit count. A missing last page on a commit with parents leaves the count and origin unknown.
4. **File counts and bytes.** A [recursive Git tree](https://docs.github.com/en/rest/git/trees#get-a-tree) counts regular files with modes `100644` and `100755`. Generated files, docs, images and checked-in dependencies count. Symlinks and submodules are skipped. The size sums uncompressed blob sizes once per regular path, even if two paths reference one object. Git LFS pointers contribute only their own bytes. This measures the regular files in one revision. It excludes compressed Git history, and does not measure source lines. The UI uses binary units such as KiB. No extra size requests are made.

   GitHub can truncate trees at 100,000 entries or 7 MB. The explorer then withholds both totals. An absent or invalid size or a sum above JavaScript’s safe integer range suppresses bytes alone. Local display keeps at most 3,000 paths **after** calculating the totals. Either kind of clipping sets `treePartial`.
5. **README.** The explorer prefers a root README, then a matching file under `.github/` or `docs/`. It recognizes extensionless files and `.md`, `.markdown`, `.rst`, `.adoc` and `.txt`, ignoring case. It fetches an eligible [Git blob](https://docs.github.com/en/rest/git/blobs#get-a-blob) by SHA and checks the returned ID and size. Previews use at most 24,576 UTF-16 code units and preserve complete Unicode characters. Binary data with NUL bytes, invalid UTF-8, Git LFS pointers and files over 1 MiB have no preview. A complete tree without a matching regular file reports `missing`. An incomplete tree without a match reports `unavailable`.

Git timestamps come from committers and may predate repository creation. Forks can include their parent’s history. Imported code, merges of unrelated histories, force pushes and changes to the default branch can all obscure a project’s beginning. The root shown here is the parentless commit on the last page of GitHub’s listing for the selected head. More than one root can be reachable. The curated collector separately follows the first-parent history of its archived observation.

| `history` | Interpretation |
| --- | --- |
| `empty` | GitHub explicitly reported an empty repository or returned an empty first page. |
| `single` | The sole commit has no parents. Both snapshots point to it. |
| `root` | The listing reaches a verified parentless commit. |
| `partial` | The head is known. A reliable earlier endpoint is missing. |
| `unavailable` | Metadata is available but the commit listing could not be read or validated. |

## How many creation-week stars remain?

For projects with at least one current star, the client requests [repository star history](https://docs.github.com/en/rest/activity/starring#get-repository-star-history) at 30 weeks per page. It reads the newest page and, when present, the last page indicated by GitHub. It skips page numbers above the API’s limit of 100. The oldest row must cover the repository creation timestamp within seven days of its returned start. Seven nonnegative day counts must sum to its total, which cannot exceed the observed current count.

GitHub reports Sunday first and does not guarantee UTC day boundaries. A calendar week can include fewer than seven days of repository activity. GitHub’s [description of the underlying model](https://blog.github.com/engineering/architecture-optimization/from-2500-requests-to-24-rebuilding-star-history-without-the-stargazers/) explains why removed stars disappear. **The result counts surviving stars assigned to the creation week.** It cannot establish an earlier star balance, a crossing of 100 stars, or how many people ever starred the repository. A verified zero differs from missing coverage. A currently zero-star project skips this optional query.

## Request budget and privacy

Each lookup uses at most ten sequential anonymous GETs against `https://api.github.com` with REST version `2026-03-10`. One metadata request, two commit pages, at most one pagination check, two trees, two blobs and two star pages cover the complete comparison. Shared object IDs are read once per lookup. Browsers may also send [CORS preflight requests](https://docs.github.com/en/rest/using-the-rest-api/using-cors-and-jsonp-to-make-cross-origin-requests). A deployment with a restrictive content security policy needs to allow `https://api.github.com` in `connect-src`.

The browser counts decoded response bytes as they arrive, before parsing JSON. Per-response limits are 8 MiB for recursive trees, 2 MiB for blob envelopes, 1 MiB for other successful responses and 64 KiB for error bodies. Oversized responses stop streaming. When an optional resource exceeds its limit, previously collected evidence remains visible with a warning. This local safeguard can exclude large trees even if GitHub did not flag them as truncated.

- Only submitting a lookup, retrying or choosing **Refresh** can initiate API calls. Opening an explorer share link (`/explore/?repo=octocat%2FHello-World`) just fills in the address. Editing the address or closing a report aborts outstanding work and clears the displayed result.
- GitHub receives the repository coordinates and the visitor’s connection details. The client sends no access token, cookies or referrer. Fetch requests use `cache: 'no-store'`. Shared links contain the repository address. Your browser history and the host serving that link can see it. Only enter public addresses.
- Accept only a bare repository coordinate or an HTTPS URL at `github.com`, optionally ending in `.git` or `/`. Credentials, ports, query strings, fragments, file paths and additional domains are rejected. A redirect stops the lookup. Use the latest repository address after a transfer.
- Treat every third-party string as untrusted text. Render README previews with text nodes such as `<pre>{readme.text}</pre>`. Never interpret HTML, run embedded code, fetch embedded images, or forward private-looking content to logs. The explorer ignores download URLs and never requests stargazer identities.
- GitHub’s [anonymous limit](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) is typically 60 requests per hour per source IP, shared across other anonymous clients. No automatic retries run. On HTTP 403 or 429, honor `Retry-After` or the exhausted quota’s reset time. Wait at least one minute for an unspecified secondary limit. A 404 can include a private repository.

## Reusing reports within a tab

The explorer stores up to three completed public reports, each at most 256 KiB of serialized UTF-8, in `sessionStorage` under `b100:explore:v1`. If access fails, the open page can still reuse reports in memory. Only an explicit lookup reads the cache. Reopening a share link or reloading the page never displays a cached report automatically.

Each report has a fixed ten-minute lifetime from completion. A cache hit preserves the original capture timestamp. The status bar shows whether GitHub or the local cache supplied the report. **Refresh** bypasses the previous entry. A cancellation or temporary failure preserves the previous complete capture until its expiry. If the repository becomes inaccessible or moves, the entry is removed. A report already on screen is marked expired when its time runs out, without any background requests. A subsequent explicit lookup drops expired entries. Closing a result leaves the cache available in the tab.

The saved report can include public repository metadata, two commit IDs and subjects, path lists, plain-text README previews and aggregate star data. The explorer discards raw responses, account objects and request headers. It skips incomplete histories, warnings, missing file totals, address changes and common credential-like patterns. The pattern check can miss secrets accidentally disclosed by a public repository. Treat stored content as untrusted. The reader rechecks types, repository names, object IDs, timestamps, paths, size limits and count consistency before reuse. A local cache is never used as historical evidence.

## Local checks

The [browser capture](media/explorer.png) shows a real anonymous lookup of [octocat/Hello-World](https://github.com/octocat/Hello-World) on 12 December 2026. The repository had three commits. The first and last showed the same two-word greeting. The single file changed from 12 to 13 bytes. When the file count stays the same and the displayed sizes differ, the share card highlights that size change. The current count and weekly retained stars in the image belong to that visit. Replaying the query can return different counts. These optional live captures are separate from the reproducible offline media command.

The [Chinese capture](media/explorer-zh.png) records a second visit that day. [YahooArchive/express-yui](https://github.com/YahooArchive/express-yui) had 17 stars, 663 reachable commits and two roots. GitHub's last page showed [a three-file package dated 7 February 2013 UTC](https://github.com/YahooArchive/express-yui/commit/d417a9ed3b6f6c2676585a3b7b75b3b2f42ce91d). Following first parents from the [archived observation](../data/stars/express-yui.json) leads to [a different root dated 22 February](https://github.com/YahooArchive/express-yui/commit/62338f3ed628d2c90ff9c83d3831a5fabd1f0285). Both belong to the history of the [155-file head](https://github.com/YahooArchive/express-yui/commit/6258b30322d4c3c263770dc485589828b08dbf61). When the repository ID matches an exhibit and the roots differ, the explorer links to the museum's first-parent root.

With a local copy of the Git objects, compare the full graph and first-parent line.

```sh
git --git-dir=.cache/git/express-yui.git rev-list --max-parents=0 6258b30322d4c3c263770dc485589828b08dbf61
git --git-dir=.cache/git/express-yui.git rev-list --first-parent --max-parents=0 6258b30322d4c3c263770dc485589828b08dbf61
```

Run the explorer tests even if no local clone or API access is available.

```sh
node --test tests/explorer.test.ts
```

The [tests](../tests/explorer.test.ts) inject a finite sequence of local responses and require no network. They check origin restrictions, pinned pagination, the ten-GET upper bound, malformed data, clipped trees, file sizes, inert README text, anonymous quotas, cancellation and surviving-star semantics. They also exercise expiry, refresh, disabled storage and corrupted cache entries. The [browser tests](../tests/browser/explorer.spec.ts) stub the API to check opt-in, history, cancellation and sharing across screen sizes.

For a manual online check, run `pnpm dev` and use a small public repository. Inspect the request sequence in the browser’s Network panel. The second commit page should use the first response’s SHA and all API requests should target GitHub. If the report is cacheable, reload the page, submit the same address and check for zero additional API calls. Choose **Refresh** to request a new capture.

`exploreRepository(input, options)` accepts an external abort signal and a total time budget, defaulting to 45 seconds. Failed metadata requests reject with `ExploreError`, including an optional ISO `retryAt`. Later failures can return usable evidence with `warnings`. Explicit cancellation always rejects with `cancelled`. Use `exploreMessage(code, lang)` for localized messages.
