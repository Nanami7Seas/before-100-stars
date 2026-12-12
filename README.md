<p align="center">
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="docs/collection.md">All 31 projects</a> ·
  <a href="CONTRIBUTING.md">Contribute a discovery</a>
</p>

![Before 100 Stars. Every great repository started with zero stars.](docs/media/cover-en.png)

# Before 100 Stars

**Discover how great software began. Explore the origins of your own.**

<!-- demo:start -->
[Live demo](https://nanami7seas.github.io/before-100-stars/) · [React at one star](https://nanami7seas.github.io/before-100-stars/project/react/) · [Explore your repo](https://nanami7seas.github.io/before-100-stars/explore/) · [Run locally](#run-it)
<!-- demo:end -->

At **45 stars**, [Svelte’s README](data/git/svelte.json) was a heading and two words. “Coming soon...” Open the tree and you’ll find **208 of its 273 files** under `test/`.

## The time machine

![React’s first commit, five historical counter readings, a release tag and the latest saved revision, captured from the running site](docs/media/time-machine.gif)

React said “Hello John” at one star. In the latest saved version, [the same example greets Taylor](data/stories/react.json). Pause on any of these eight snapshots to read the code or compare two versions side by side. [Only six file paths match exactly](docs/media/paths.png) between the one-star tree and the latest one. Files can move or change contents.

Start with the six featured projects or search [all 31](docs/collection.md). Try `React`, `facebook/react` or Vue’s old name, `yyx990803/seed`. Each number below links to the public event record.

| Project | Recorded stars | One thing to look for |
| --- | ---: | --- |
| [React](data/stories/react.json) | [1](data/stars/react.json) | A greeting hiding in a tree of 317 files. |
| [Vue](data/stories/vue.json) | [21](data/stars/vue.json) | Later, [two readings 6,683 stars apart](docs/media/june.png) point to the same Git commit. |
| [Svelte](data/stories/svelte.json) | [45](data/stars/svelte.json) | More than three quarters of its files were under `test/`. |
| [Deno](data/stories/deno.json) | [83](data/stars/deno.json) | Go, V8 and a warning in the README. “Segfaulty.” |
| [Ollama](data/stories/ollama.json) | [12](data/stars/ollama.json) | One Mac download. Windows was “coming soon.” |
| [Home Assistant](data/stories/home-assistant.json) | [3](data/stars/home-assistant.json) | An option to play ten hours of Epic Sax Guy. |

[Browse the museum](docs/media/museum.png) · [Compare revisions](docs/media/compare.png) · [Mobile view](docs/media/mobile.png) · [中文夜间模式](docs/media/museum-zh.png)

## Bring a repository

Paste a public GitHub URL or type `owner/repository` in the same search box. Try `octocat/Hello-World`. Even a project with zero stars can have a long history.

![A live public GitHub repository lookup comparing a root commit with the default branch head](docs/media/explorer.png)

For a project outside the collection, the browser asks GitHub for the default branch head and checks for a reachable commit with no parents. Compare the two READMEs, file trees, counts and sizes where available. An imported project can have several roots. This view makes **no claim about historical star counts**.

- Typing and opening an exhibit use **zero GitHub API requests**. A submitted lookup uses at most ten anonymous requests. The [explorer guide](docs/explorer.md) covers incomplete trees, limits and refreshes.
- Share the selected view, save a poster or embed an exhibit’s SVG badge in a README. Sharing a custom lookup opens a form so the recipient can decide when to fetch fresh data.
- English and Simplified Chinese are built in. Visitors need no account or API key. The site uses no analytics or paid services.

## Run it

Use **Node.js 24.12+** and **pnpm 11.25.0**. Tests and data collection also need **Git 2.45+**. The reviewed JSON is included.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

At Astro’s default address, open [the museum](http://127.0.0.1:4321/), [React](http://127.0.0.1:4321/project/react/) or [the public repository explorer](http://127.0.0.1:4321/explore/). If the port is busy, use the address Astro prints.

```sh
pnpm check
pnpm test
pnpm build
pnpm preview
```

The build checks evidence, generates `dist/` and inspects the static pages and assets. [Deploy on GitHub Pages](docs/deploy.md) from a public repository with a manual workflow. GitHub’s included domain, HTTPS and standard Linux runners keep hosting free within its [usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## Follow the evidence

**Before 100** means one archived public event recorded a 0–99 star balance and a specific default-branch revision for a non-fork repository. We check its numeric ID against current metadata. The counter can lag. It may have crossed 100 earlier. Star removals and archive gaps keep us from reconstructing the balance by adding up events.

The first edition contains **143 snapshots of 142 distinct commits**. At the early reading, 23 exhibits include both a README and sample code here. Eight offer measurements and upstream links. Star activity covers indexed additions through April 2025 UTC. Current counts and Git revisions have separate capture dates.

[React and Express YUI](docs/media/activity.png) each showed one star just **225 seconds apart**. The index recorded 1,499 and 2 additions respectively in the next 30 days. The [six contemporaries](docs/contemporaries.md) were selected before checking later activity. Their different paths tell us little about a typical project’s odds of success.

[Archive coordinates and SQL](docs/star-evidence.md) · [Counting rules and permissions](docs/git-snapshots.md) · [Architecture and tests](docs/architecture.md) · [Release review](docs/release-review.md)

## Contributing

[Correct a record](CONTRIBUTING.md#correct-a-record) with one dated source, improve a translation or [propose an exhibit](CONTRIBUTING.md#add-an-exhibit). Once a project and its event are pinned, `pnpm data:prepare SLUG` collects the evidence and resumes interrupted work. A person reviews each story.

[Security reports](SECURITY.md) · [Launch copy](docs/launch.md)

## License

[MIT](LICENSE) covers the museum’s own code and editorial work. Historical material, fonts and third-party libraries retain their own terms. See [credits and source notes](docs/credits.md). Before 100 Stars is independent of GitHub and the featured projects.
