# How the museum works

The site is an [Astro](https://docs.astro.build/en/basics/rendering-modes/) static build with [Preact islands](https://docs.astro.build/en/guides/integrations-guide/preact/). A visitor can follow a project back to a dated source even if GitHub, ClickHouse and GH Archive are down. Running the optional public repository explorer needs a network connection. The static host must still serve the site and its local data files.

## Evidence flow

```mermaid
flowchart LR
  H[GH Archive hour] --> O[Counter + ID + SHA]
  C[ClickHouse public events] --> G[Observed additions]
  O --> S[Star record]
  G --> S
  O --> R[Bare Git object reader]
  R --> A[Snapshots and notices]
  R --> T[Full path indexes]
  M[GitHub repository API] --> N[Dated current metadata]
  E[Reviewed bilingual story] --> V[Offline release checks]
  S --> V
  A --> V
  N --> V
  T --> V
  V --> B[Astro build]
  B --> P[Static pages, evidence, badges and cards]
  P --> F[Static output checks]
  P --> U[Visitor browser]
  U -->|Submitted public repo lookup| GHA[GitHub REST API]
```

1. [Catalog entries](../data/collection.json) provide durable slugs, current names and display categories. The [schema](../src/lib/schema.ts) separates each kind of information. A project joins the site only through the catalog.
2. [Star collection](star-evidence.md) pins an observation in a specific public event. Additional counter readings require their own events. The public index supplies only activity. Monthly counts, rolling 24-hour bins, gaps and milestones use UTC and a fixed cutoff.
3. [Git reconstruction](git-snapshots.md) reads bare objects at immutable SHAs. File paths for large trees are stored separately. [Current metadata](../scripts/current.ts) uses one sequential GitHub REST request per selected repository, confirms its ID, rejects redirects and protects earlier output if the quota runs out.
4. A person checks histories, sources, archived licenses and editorial claims. [The offline gate](../scripts/verify.ts) enforces the data contract. This step can detect a broken chain of records, inconsistent counts, unknown references or changed notices. It does not independently download external evidence or vet the meaning of prose.
5. [The collection reader](../src/lib/collection.ts) runs at build time. The home page receives summaries and local search fields. It initially features six projects. A project receives its own archive. Large trees load only when opened. [The final inspection](../scripts/inspect-site.ts) checks internal destinations, fragment IDs, canonical links, sitemaps, social images, exported records, SVG badges and output size.
6. [Explore a repo](explorer.md) is an isolated browser client. It sends no credentials. The project is never added to the collection automatically.

## Runtime behavior

| Route relative to the base | Purpose |
| --- | --- |
| `/` and `/zh/` | Six featured exhibits. `?show=all#collection` opens the full register and `q` searches aliases and text. `category=peers` filters same-hour selections. `language`, `year`, `sort` and `view=list` are shareable. |
| `/project/react/?stage=early&tab=code` | Time machine. Stages come directly from that exhibit’s available evidence. |
| `/project/react/?month=2019-02#growth` | Monthly activity with linked historical events. Only months covered by the index are selectable. |
| `/project/react/?view=compare&left=first&right=now&tab=readme` | Paired snapshots. `#growth`, `#story` and `#sources` address evidence sections. |
| `/project/react/?view=compare&paths=both` | Exact path matches. Use `paths=left` or `paths=right` to list the paths unique to one side. The share card records the intersection size for the selected pair. |
| `/explore/?repo=octocat%2FHello-World` | Prefills the form. Submit to use a cached result or request public data. Refresh to bypass the cache. |
| `/methodology/` | Methods, uncertainty, references, selection and corrections. |
| `/records/react.json` | Exhibit, readings, citations, measurements and version-specific notices. |
| `/trees/` | Additional immutable path lists named by SHA. |
| `/badges/react.svg` and `/og/en-react.png` | Build-time assets. Badges update when a new edition is built and deployed. |
| `/coverage.json` | Hours without indexed star events, known incomplete hours, source SQL and a digest of observed hours. |
| `/notices.txt` | Bundled software and font notices generated from installed packages. |

All main pages are also available with a `/zh/` prefix. Paths honor an optional deployment base. Deep links use ordinary directory indexes. Serve missing paths with an HTTP 404 response and the 404 page.

### Search and public repository lookups

Search resolves project names and known repository aliases locally. A visitor can open a featured project, browse the full list or enter a public GitHub address. On the home page, only a submitted request for a project outside the collection can initiate GitHub API traffic. On the dedicated explorer page, a visitor can also explicitly submit a known repository for a live comparison, or use the local exhibit link without spending any API quota. Shared explorer links prefill the form. They carry the repository name and fetch no historical material on their own.

The [explorer](explorer.md) compares a verified parentless commit with the captured default branch head when both are available. It bounds each lookup to ten anonymous requests, including optional evidence. GitHub generally allows [60 requests per IP address per hour](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Shared networks may reach the limit sooner. Eligible results use a short-lived tab cache, with manual refresh. Local storage holds the display preference. Treat names in URLs as public. Avoid putting tokens, private URLs or private repository names into a lookup.

Visitors can download a poster drawn locally in Canvas. A link to a custom lookup can produce newer data when opened again. Exhibit links refer to the selected stage in the deployed edition. Save the evidence JSON and commit SHA for a durable citation.

### Languages

The default is English. Simplified Chinese uses localized routes, metadata, controls, errors, captions and editorial content. README text, upstream titles, commit messages, license notices, URLs, numeric IDs and code retain their original language.

To add a locale, extend `Lang` and `Copy` in [schema.ts](../src/lib/schema.ts), the route list in [paths.ts](../src/lib/paths.ts), the shared dictionary and locale helper in [words.ts](../src/lib/words.ts) and the language switcher, hreflang and Open Graph locale in [Shell.astro](../src/layouts/Shell.astro). Add all story fields, date formats, labels, poster fonts and output checks. Type checking identifies missing translations in dictionaries. Component strings also need editorial review. The system deliberately has no machine-translation dependency.

### Trust boundaries

Readmes pass through a [small token renderer](../src/components/Notebook.tsx) using Marked’s lexer. It creates Preact elements for known text structures. HTML is escaped as source text. Links and images do not create remote requests. The explorer uses inert text. Only first-party static files and the user-triggered GitHub REST service are fetched by the application. External source links open through user action.

GitHub identities can move, clocks can be wrong and historical code can contain private material. Review [security procedures](../SECURITY.md) and [credits](credits.md) before changing a collector.

## Update an edition

Work in a local branch with a clean diff. Collectors can make network requests. The site build uses the committed results.

| Command | Effect |
| --- | --- |
| `pnpm data:prepare react` | Resume one configured exhibit. Recheck saved history and fill missing data. |
| `pnpm data:current --slug react` | Refresh one dated counter. Omit `--slug react` for all projects. Add `--missing` to fill missing records only. |
| `pnpm data:stars react` | Recheck the pinned archive event and activity query. `--refresh` bypasses the private cache. `--write` explicitly updates the evidence. |
| `pnpm data:stars --all` | Replay all pinned records. The first edition uses about 652 MiB of compressed hourly archives plus activity and coverage queries. |
| `pnpm data:stars --coverage` | Compare global hourly evidence with the [committed complement](../data/coverage.json). The normal offline gate reconstructs the observed hours, checks their digest and evaluates all 30-day windows. |
| `pnpm data:peers --check` | Reproduce the six contemporary selections from the original anchor hours. Use `--download` on a cold cache. |
| `node scripts/git/collect.ts --slug react` | Refresh one default branch head. Review changes to permissions, source paths and the story. |
| `pnpm data:git --check --offline` | Rebuild and compare every saved snapshot from a populated cache. |
| `pnpm data:git --verify-tags` | Refresh default heads and check tag commits. Uses public Git access. |
| `pnpm data:prune` | Preview obsolete path lists. Review before adding `--write`. Run only after collection has finished. |
| `pnpm data:catalog` | Regenerate the bilingual evidence register after accepting changes. |

`GH_TOKEN` is optional for the current-metadata collector. Set it in the environment only for that process. The API normally permits 60 anonymous requests per IP per hour. Other clients share this allowance. A rejected transfer, changed identity, quota failure or history rewrite requires review. A failed batch preserves completed projects. Keep caches private. Historical and live collectors never run as dependencies of `dev`, `test` or `build`.

The [refresh workflow](../.github/workflows/refresh.yml) runs only when a maintainer selects **Run workflow**. Confirm the [free hosting safeguards](deploy.md#before-either-manual-run) first. The default refreshes current metadata. Enable `git_snapshots` to refresh default branch heads and verify tags, or `replay` to recheck the larger historical inputs. Each successful run uploads candidate JSON and the register for **one day**. It cannot commit, open a pull request, publish pages or deploy. Download, compare and review the artifact against the same base commit before accepting it. Recheck editorial claims and [permissions](git-snapshots.md#review-text-before-redistribution) even after a green build.

## Quality checks

```sh
pnpm install --frozen-lockfile
pnpm format:check
pnpm check
pnpm test
pnpm verify
pnpm data:catalog --check
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm test:tour
```

The Node tests run without external requests. Playwright starts an isolated production preview on loopback, reads its actual port and stops it on completion. On Windows the suite can use installed Chrome. Set `PW_CHANNEL=chrome` for that channel elsewhere. Linux CI installs Chromium with system dependencies. Browser tests keep the upstream API simulated so results are deterministic and check request destinations, cancellation, partial states and unsafe strings.

For a cross-engine check, install the [Playwright browsers](https://playwright.dev/docs/browsers) with `pnpm exec playwright install firefox webkit`. Set `PW_BROWSER` to `firefox` or `webkit` before `pnpm test:e2e`. The default is `chromium`. The Chromium suite exercises the clipboard directly. Other engines exercise the selectable fallback with clipboard access disabled. Firefox uses a narrow touch viewport without mobile emulation. The [CI workflow](../.github/workflows/check.yml) checks pushes to main and pull requests. It exercises all three engines and runs the full tour.

Run the [extended collection tour](../tests/tour.mjs) before a release or after changing the archive. It visits every stage in a desktop English window and a narrow Chinese window. Each visit checks the displayed Git commit, file, line, author and commit totals and all three views. It selects every unordered pair of stages in each exhibit, independently recomputes path counts from complete lists with set intersection and checks viewport overflow. It blocks off-site requests. This additional check uses Chromium and the current production build.

The lockfile overrides vulnerable transitive `css-what` versions in the SVG and HTML build tools. See the [selector serialization](https://github.com/advisories/GHSA-4x64-245j-54h4), [parsing](https://github.com/advisories/GHSA-2xp8-p559-r942) and [nested serialization](https://github.com/advisories/GHSA-9j36-46c5-8qff) advisories. Version 8.1.0 requires a modern Node runtime. Remove the override when the upstream tools accept the patched range. Check the frozen install, `pnpm audit`, the build and both HTML and SVG handling when updating.

For a live smoke test, use [the explorer procedure](explorer.md#local-checks) outside automated CI. Keep the loopback preview open only while needed. Capture no private information.

## Capture media

Run `pnpm build` and `pnpm media` with matching site settings and a browser installed. Use a machine with CJK fonts for the Chinese screenshots. [The capture script](../scripts/media.mjs) opens real local routes, presses Play, waits for each observed SHA and encodes those browser frames using gifenc. It shortens pauses. It also produces the README covers using the same drawing code as the share cards and copies the distribution notices alongside the captures. All generated editorial assets go to [media](media/). Check title wrapping, fonts, counters and clipping before including changes in a release.
