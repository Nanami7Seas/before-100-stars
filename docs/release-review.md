# First edition review · 首发验收

**12 December 2026** · [Exhibits and evidence](collection.md) · [Reproduction commands](architecture.md#quality-checks) · [Publication checklist](deploy.md) · [中文结论](#中文结论)

The first edition is live in [English](https://nanami7seas.github.io/before-100-stars/) and [简体中文](https://nanami7seas.github.io/before-100-stars/zh/). The figures below distinguish the first GitHub Pages deployment from measurements on local production builds.

## Seven ways through the museum

| Perspective | What to check | Finding |
| --- | --- | --- |
| First visit | Go from the [home page](media/museum.png) to a real early reading. Search by a past repository name, filter by year, change language, return with the browser’s Back button. | React’s one-star observation has a dated commit, an earlier root and a later tag. The two Git-only stops have no invented counts. Empty searches have a reset action. |
| Independent developer | Read the [time machine](media/time-machine.gif), choose two revisions, check the path lists and try a small public repository. | [React’s two trees](media/paths.png) at `27eb172` and `bd1b10d` share six exact paths. The comparison links both sides. A changed path cannot establish deletion of the code. The [explorer](explorer.md) uses Git even at zero stars. A [live 17-star repository](media/explorer-zh.png) exposed two distinct roots. |
| Skeptical reader | Reopen the archive row, verify the target branch SHA and repository ID, then separate events from counters. | React and Express YUI each had a one-star reading. Their events were 225 seconds apart. The following 30 days contained [1,499 and 2 observed additions](media/activity.png), respectively. This comparison establishes no cause. |
| First contributor | Follow [the contribution guide](../CONTRIBUTING.md) for an existing exhibit. | Replaying `pnpm data:prepare react` verified its one-star record and eight Git snapshots against the local cache. Corrections, source selection and translation have separate entry points. Editorial review still requires a person. |
| Show HN reader | Share the [four observations in June](media/june.png), a snapshot or a comparison. | A reader can reopen the same selection. Vue’s two different star readings point to the very same Git revision. The number of stars alone cannot identify the age of the code. |
| Product designer | Compare [desktop](media/compare.png), [mobile](media/mobile.png) and [Chinese dark mode](media/react-zh.png). Try the keyboard, scrubbing, touch, dialog dismissal and reduced motion. | Browser testing exposed a timeline pointer conflict and WebKit focus restoration. Both were corrected. Saving a card now waits for PNG encoding, with a retry action and a regression test for stale responses. |
| Maintainer | Check a frozen install, collection replay, static output, a simulated subdirectory and the [manual release workflow](../.github/workflows/pages.yml). | The web build runs without calling upstream repositories. The optional refresh job stages a review artifact. Publication requires a separate manual action. |

## What the collection establishes

- The [register](collection.md) has **25 curated projects and six contemporaries**. Each has a public archived counter under 100, a non-fork repository ID reconciled with GitHub and an exact default-branch commit. Another 21 independently observed readings on 16 projects make 52 in total. A count can lag. We cannot exclude an earlier rise above 99 followed by unstars.
- Replaying the [star evidence](star-evidence.md), [contemporary selection](contemporaries.md) and [Git reconstruction](git-snapshots.md) from their input caches agreed with the stored collection. The source package includes the derived records, source coordinates and checksums. Raw hourly dumps, Git object caches and personal research logs stay out of the package. Cold reconstruction needs network access and can encounter changed or missing upstream data.
- **143 snapshots of 142 distinct revisions** contain 456,744 regular file entries across snapshots. There are 273 unordered snapshot pairs within projects. Files repeat across revisions. A count of author identifiers can overcount or undercount people. A dependency total covers the selected manifest. Read the linked paths before comparing projects.
- **23 early snapshots** include local README and code text. Excalidraw, Next.js, lazygit, Prettier, Axios, Hugo, Express Grunt Boilerplate and ScrollMonitor-React use original links at the early observation. Across all stages there are 107 README texts, 105 code texts and 66 version-specific notice entries. Excerpts, omissions and redactions are identified on the relevant versions.
- The editorial collection includes 31 bilingual stories, 105 dated entries and 117 named source references in addition to revision links. The [timeline](media/milestones.png) connects dates to activity where the archive covers that month. The 2026 Git heads and API counts were captured separately. The activity index stops at **30 April 2025 UTC**. [Gaps](../data/coverage.json) affect the 30-day observations of Ollama, Home Assistant, ripgrep and Mistral (OpenStack).

## Static release checks

The [first Pages run](https://github.com/Nanami7Seas/before-100-stars/actions/runs/48954395089) published [31e41bb](https://github.com/Nanami7Seas/before-100-stars/commit/31e41bb4712728649f1e840b4a5efd63c3992fba) over HTTPS. It took 2 minutes 44 seconds from dispatch to completion, including 13 seconds in the deployment job. [CI on Linux](https://github.com/Nanami7Seas/before-100-stars/actions/runs/48954338725) passed in Chromium, Firefox and WebKit and completed the bilingual collection tour. The separate data refresh workflow was left idle.

On the public site we opened the home page, React and the repository explorer in both languages. We downloaded a comparison poster and reopened the [same six shared paths](https://nanami7seas.github.io/before-100-stars/project/react/?tab=readme&view=compare&left=early&right=release&paths=both). Both social images for React, the badge, evidence, sitemap and notices loaded. A missing page returned HTTP 404. An exhausted anonymous GitHub quota returned the reset time while the collection remained available. These checks do not measure sustained throughput or social network caching.

| Local production build | HTML documents including 404 | Social images | Internal links checked | Uncompressed bytes |
| --- | ---: | ---: | ---: | ---: |
| Root, no configured owner | 69 | 66 | 2,538 | 63,368,142 |
| /before-100-stars/ with simulated origin and repository | 69 | 66 | 2,810 | 63,599,827 |

The owner-independent build omits canonical and alternate-language link tags. With [a configured site](deploy.md#configure-the-destination), the inspector requires absolute canonical, language, Open Graph and sitemap URLs. The site limit in the build is **100,000,000 bytes**. The hosted origin must match the final deployed site.

### Browser evidence

- Chrome, Firefox and WebKit each passed 51 scenarios at both base paths, 306 executions. The tests include the 62 localized exhibit URLs with upstream requests blocked, two languages, keyboard and touch controls, reduced motion, search, untrusted inputs, large trees, PNG downloads, badges, live request budgeting and cancellation. Viewports range from 320 to 1,440 CSS pixels. These are Playwright engines and simulated devices on Windows. Physical iPhones and Android devices were outside this review.
- Automated accessibility scans ran against nine initial routes and a report opened through the home page. They cover axe WCAG 2.0/2.1 A and AA rules. There is no claim of complete conformance or a full screen-reader audit.
- The [extended tour](../tests/tour.mjs) at each base path exercised all 143 stages, 429 document views and 273 comparisons **per language**. It checked actual controls and both path counts against complete lists for English at 1,280 px and Chinese at 360 px.
- A lossless encoding pass compacted 31 JSON exports, 31 SVG badges and 66 PNGs. All other files were unchanged by that pass. On the subdirectory build, decoding the changed files confirmed the same JSON values, SVG content and all RGBA pixels. A subsequent text fix lets the online poster highlight byte changes for equal file counts. The final cross-browser runs include both size changes and file count changes.

### Home page measurements

Lighthouse 13.8.0 mobile emulation on Chrome 158, default simulated throttling, local Astro production preview. One run per locale and base. These are lab observations. The live network and browser caches can change results.

| Route | Performance | Accessibility | SEO | CLS | Transfer bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| / | 97 | 100 | 100 | 0.00007 | 516,229 |
| /zh/ | 98 | 100 | 100 | 0.00102 | 370,266 |
| /before-100-stars/ | 97 | 100 | 100 | 0.00007 | 516,492 |
| /before-100-stars/zh/ | 98 | 100 | 100 | 0.00102 | 370,550 |

Reproduce with [the production preview](deploy.md#local-production-preview). While that preview is running use the printed URL, including any base path, in Chrome DevTools → Lighthouse → Mobile. Select Performance, Accessibility and SEO. For the automated size check the [home page suite](../tests/browser/home.spec.ts) independently sums the navigation and resource timings. At a 390 px viewport the largest decoded load observed across the four cases was 623,702 bytes. The test rejects a transfer or decoded load over 1,000,000 bytes and a layout shift sum over 0.1.

### Verification boundaries

[The live explorer](explorer.md#local-checks) is opt-in. During this review a real HTTP 403 stopped a lookup on the first request. The UI displayed the anonymous quota reset time from GitHub. A regression test verifies that failed refreshes retain the last successful report and a time label. After the reset, anonymous Chrome requests for [octocat/Hello-World](media/explorer.png) and [YahooArchive/express-yui](media/explorer-zh.png) each used ten GETs. Reopening the first report and switching languages in the same tab used no further GETs. Its one regular file changed from 12 to 13 bytes. We also checked both reachable Express YUI roots against the local Git object graph. Offline tests do not depend on a live quota. Visiting a shared explorer link only prefills its address.

The [license review](credits.md#release-checks) included 348 checks against cached Git objects and 66 notice hashes. The published artifacts exclude local research logs, Git mirrors, browser installers, credentials, package caches and installed tooling. Build jobs and data refresh use the [free hosting safeguards](deploy.md#before-either-manual-run).

## 中文结论

首发首页展示 6 个项目，可在本地搜索全部 31 份档案。每份档案均有一条低于 100 颗星的公开观测和可核对的默认分支提交。143 份快照对应 142 个不同的 Git 提交，可作 273 组项目内对比。在线查询只展示从当前公开历史可验证的信息，无法确定首次越过百星的时刻。

根路径和项目子目录均通过三种浏览器检查，共执行 306 项。两种构建的英文首页 Lighthouse 性能均为 97 分，中文均为 98 分，无障碍与 SEO 均为 100 分。最大实测首页传输量约 517 KB。以上结果来自本地生产预览。

[首次上线](https://github.com/Nanami7Seas/before-100-stars/actions/runs/48954395089)从触发到完成用时 2 分 44 秒，其中部署任务用时 13 秒。线上已验证中英文首页、React 档案、仓库探索入口、对比海报下载、分享链接、证据文件及 404 响应。GitHub 匿名请求额度耗尽时，页面显示恢复时间，馆藏仍可浏览。尚未验证持续高流量、社交平台缓存、真机或完整读屏体验。再次发布前请核对[免费条件与部署步骤](deploy.md#中文速查)。
