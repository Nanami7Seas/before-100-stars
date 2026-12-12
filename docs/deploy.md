# Publish on GitHub Pages

The release is a directory of static files. Visitors need no account, API key or installed software. The project ships without an assumed repository owner or live URL. The steps below are for a maintainer who has decided to publish. With the default workflow, local checks, the data workflow and ordinary pushes cannot publish a site.

[中文速查](#中文速查) · [Local preview](#local-production-preview) · [Test a subdirectory](#configure-the-destination) · [Publish](#github-pages) · [Check the release](#after-verifying-a-public-url)

## Keep hosting free

**This setup targets ¥0 per month and ¥0 per year within GitHub’s current limits.** Use a public repository on GitHub Free, the [included HTTPS address](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) and standard GitHub-hosted Ubuntu runners. No paid domain, additional hosting, credit card or visitor credentials are needed. The application serves its own fonts and reviewed records and adds no analytics. [Pages logs visitor IP addresses](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) for security.

| Resource | GitHub policy | Project budget or practice |
| --- | --- | --- |
| Published files | [1 GB published site limit, 1 GB recommended source repository size](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | `pnpm build` rejects `dist/` above 100,000,000 bytes, roughly a tenth of the site limit. Keep research caches out of Git. |
| Bandwidth | [100 GB per month, soft limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | Aim for at most 1 MB on the initial home page load. At that size, 100,000 cold loads alone would use about 100 GB. Allow room for exhibits, downloads, embeds and bots. |
| Deployment | [10-minute Pages deployment timeout](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) | Target under three minutes for deployment. Measure separately from CI and the build. GitHub’s soft ten-builds-per-hour rule exempts this custom Actions workflow. |
| Compute | [Standard runners are free for public repositories](https://docs.github.com/en/actions/reference/runners/github-hosted-runners#standard-github-hosted-runners-for-public-repositories) | Use `ubuntu-latest` only. [Larger runners are billable even for public repositories](https://docs.github.com/en/billing/concepts/product-billing/github-actions). |
| Storage | [Free plan storage allowances](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | CI uploads no artifact. Manual publication and data refresh each request one-day artifact retention. Actions dependency caches are disabled. |
| Public lookups | [Normally 60 anonymous requests per IP per hour](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) | At most ten requests per lookup. Six full-cost lookups would exhaust a fresh, otherwise unused allowance. Shared IPs and secondary limits can reduce that. Opening an exhibit uses none. |

### Before either manual run

1. **Check the repository owner’s billing settings.** An owner with no valid payment method is [blocked at quota exhaustion](https://docs.github.com/en/billing/concepts/product-billing/github-actions). There is no reason to add a card. If payment is already available, verify an applicable **$0 Actions budget** covering metered usage including artifact storage with [Stop usage when budget limit is reached](https://docs.github.com/en/billing/how-tos/set-up-budgets) enabled. Alerts alone allow further use. [Budgets apply prospectively](https://docs.github.com/en/billing/concepts/budgets-and-alerts). If that protection is unavailable or uncertain, keep the build local.
2. **Review storage headroom.** [GitHub’s billing guide](https://docs.github.com/en/billing/concepts/product-billing/github-actions) describes metered private usage and lists 500 MB of artifact storage shared with GitHub Packages on Free, plus a separate 10 GB cache allowance per repository. The metered storage pool and the 1 GB Pages site limit are separate. Check the owner’s other usage. If metered, an artifact of 100 MB held for 24 hours adds 2,400 MB-hours, equivalent to about 3.3 MB averaged over a 30-day month. GitHub accrues metered storage hourly. The [published overage rates](https://docs.github.com/en/billing/concepts/product-billing/github-actions) are $0.25 per GB-month for metered shared storage and $0.07 per GB-month for cache beyond the included limit if expanded. A payment method and no effective spending cap can result in charges. Deleting files stops future accrual and leaves previous usage intact. A 90% [included usage alert](https://docs.github.com/en/billing/concepts/budgets-and-alerts) is a good reason to pause optional refreshes.
3. **Confirm `free_only`** only after verifying those conditions. The manual workflow input records the operator’s confirmation. It cannot inspect the owner’s payment methods, budget or remaining quota. Leave it unchecked if you cannot verify the free setup. Jobs require a public repository. A change to private visibility or to a paid runner warrants a new review.

### When to pause

- On an API rate limit, follow [GitHub’s retry guidance](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#exceeding-the-rate-limit). Respect `Retry-After` or an exhausted primary quota’s reset time. Wait at least a minute if a secondary limit gives neither. Pause live queries and use local exhibits. Never distribute tokens to bypass limits. [API terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service#h-api-terms) and [information usage rules](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies#7-information-usage-restrictions) apply. Keep research public, minimize personal data and preserve [upstream permissions](credits.md#reuse).
- If storage, billing policy or runner settings change, stop manual runs and [disable affected workflows](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows) while investigating. Use [Actions for this repository’s software lifecycle](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features#actions) only. GitHub can restrict excessive use.
- Keep this a free educational project. [Pages usage restrictions](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) exclude commercial SaaS, online stores and sites primarily facilitating sales. Avoid sensitive transactions. Excess traffic can result in HTTP 429, support contact or suspended service. Reduce large downloads and embeds first. To stop serving the site, choose **Settings → Pages → … → [Unpublish site](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site)**. This preserves the repository. A later deployment can bring it back.

## Local production preview

Start at the repository root with Node.js 24.12+, pnpm 11.25.0 and Git 2.45+.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
pnpm preview
```

Open the printed loopback URL. Astro may select another port if 4321 is in use. Check `/`, `/zh/`, `/project/react/` and `/explore/`. Stop preview with Ctrl+C before switching builds. An unconfigured build uses root-relative links and omits the sitemap, repository promotion and origin-dependent canonical and language links. Local sharing links point back to that machine.

Install Chromium once with `pnpm exec playwright install chromium` before running `pnpm test:e2e` and `pnpm test:tour`. A clean Linux runner can use `pnpm exec playwright install --with-deps chromium`. [Cross-browser instructions](architecture.md#quality-checks) cover Firefox, WebKit and system Chrome.

## Configure the destination

The [Astro configuration](../astro.config.mjs) reads these environment variables at build time. The Pages workflow supplies the real destination automatically. For a local test of a project subdirectory, use the reserved test host below. Do not publish a test build.

| Variable | Meaning |
| --- | --- |
| `SITE_URL` | Public HTTPS root including any subdirectory. Sets the base path, canonical URLs, alternate locales, OG image URLs, sitemap and credits in generated images. |
| `REPOSITORY_URL` | Public GitHub project URL without a branch or query. Enables GitHub navigation and direct correction links. Leave unset for an unpublished repository. |
| `ASTRO_TELEMETRY_DISABLED=1` | Optional build tooling preference. |

In a POSIX shell, run the following in one session.

```sh
export SITE_URL=https://museum.example.test/before-100-stars/
pnpm build
pnpm test:e2e
pnpm preview
```

In PowerShell, set the variable for the current process.

```powershell
$env:SITE_URL = "https://museum.example.test/before-100-stars/"
pnpm build
pnpm test:e2e
pnpm preview
```

Use the local preview origin with `/before-100-stars/` and `/before-100-stars/zh/`. Reopen a nested page directly in a new tab. Keep the variables consistent between build, browser checks, media and preview. To return to a root-relative build, unset the variables or start a fresh shell, then rebuild. A build containing absolute links for one owner or base path needs rebuilding for a different destination.

## GitHub Pages

1. When authorized, put the reviewed source in a public repository, for example `before-100-stars`. Use `main` as the default branch. Enable issue reporting and [private security reporting](../SECURITY.md) or provide alternative contacts. Select **Settings → Pages → Build and deployment → Source → GitHub Actions**. Leave the custom domain blank and enable **Enforce HTTPS**.
2. Wait for [Check the museum](../.github/workflows/check.yml) on the intended revision. It checks pushes to `main` and pull requests. It does not publish. Review third-party notices and the [release checklist](release-review.md).
3. On the default branch, choose **Actions → Publish to GitHub Pages → Run workflow**, [verify the free setup](#before-either-manual-run) and check `free_only`. The [manual workflow](../.github/workflows/pages.yml) obtains the public HTTPS base from Pages, validates the build, runs Chromium tests and uploads `dist/`. Only the deployment job receives `pages: write` and `id-token: write`. See [GitHub’s workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) if permissions or environment protection block deployment.
4. Copy the **actual** URL from the successful deployment. A typical project address is `https://<owner>.github.io/before-100-stars/` and Chinese lives at `zh/` below it. Use the returned URL even if the host or path differs. Verify HTTPS before sharing it.

[Prepare an evidence update](../.github/workflows/refresh.yml) runs separately and only on request, with the same `free_only` check. It produces a one-day review artifact. Download and compare the records before accepting any data change. It has no automatic commit or publish step. See [how to update an edition](architecture.md#update-an-edition).

### Optional publishing branch

If you prefer to build locally, use a dedicated publishing branch instead of the manual Pages workflow. After installing dependencies and browser binaries, the static build and its collection checks can run without contacting upstream repositories. Set the actual `SITE_URL` and `REPOSITORY_URL`, run the local checks above and inspect the output. Only when authorized to publish, place **the contents of `dist/`** plus an [empty `.nojekyll` file](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) at the root of a separate branch such as `gh-pages`. Keep `index.html` and `_astro/` at that root. Avoid copying the project source or local caches.

Select **Settings → Pages → Deploy from a branch → gh-pages → /(root)**. This changes the release trigger. Every subsequent push to that branch can publish immediately, without the manual workflow’s checks. Protect the branch and repeat the free-usage review before pushing. [GitHub still deploys through its own Actions run](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-from-a-branch). The file skips Jekyll. The Pages limits still apply.

## After verifying a public URL

- Open the English and Chinese home pages in a fresh browser. Load `?show=all#collection`, search `facebook/react`, refresh `zh/project/react/` and compare two trees. The collection should work with third-party requests blocked.
- Verify `og/en-react.png`, `og/zh-react.png`, `badges/react.svg`, `records/react.json`, `sitemap-index.xml`, `404.html` and `notices.txt` under the actual base. Check the response to an unknown address is HTTP 404.
- Download a poster and open its copied link. Test [a live repository lookup](explorer.md#local-checks) separately with GitHub API access enabled. Open its link in a new browser profile and check that the recipient can decide when to submit it.
- Set the GitHub **About → Website** field to the verified HTTPS root. Run `pnpm demo:link` with that root as its only argument or set `SITE_URL` to the real URL first. Include the project path, without `zh/`, query or fragment. This command edits only the marked rows in both READMEs. It makes no network requests. Check the home, React and custom repository links in both languages before committing those changes. [Launch materials](launch.md) are separate drafts.

### Static files and rollback

Serve the contents of `dist/` directly with trailing-slash directory indexes and HTTPS. Copy and native share features need a secure browser context. Allow the same origin and `https://api.github.com` for user-initiated lookups. Astro uses inline theme and hydration scripts. Test changes to content restrictions on built HTML.

Keep the Git directory, credentials, environment files, `.cache/`, `.research/`, browser traces and installed dependencies out of the Pages artifact. Record the good source revision and lockfile. Temporary artifacts expire after one day. For rollback, restore the last reviewed revision on the default branch, repeat validation and run the manual workflow again. Deploy all files from the same build together.

## 中文速查

1. **先在本地验证。** 安装 Node.js 24.12+、pnpm 11.25.0 与 Git 2.45+，按[本地预览](#local-production-preview)运行。测试子目录时，构建、浏览器检查与预览都要使用同一组环境变量。示例域名只供本地测试。
2. **授权后再公开。** 使用 GitHub Free 公开仓库、GitHub 自带的 HTTPS 域名和标准 Linux 运行器。项目以 100 MB 为构建体积上限，首页首次加载目标为 1 MB 以内。[官方 Pages 限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)包括每月 100 GB 软流量限制。政策或用量变化时先减少传输、暂停非必要更新，不会自动购买服务。
3. **先核对发布条件。** 发布与更新资料前都要按[免费配置核对表](#before-either-manual-run)检查仓库所有者的账单状态。未绑定有效付款方式时，超额会被阻止，无需绑卡。若已有付款方式，须确认适用于该仓库并覆盖 Actions 计量存储的 0 美元预算已启用「达到限额即停止使用」，仅开通知无法拦截费用。工作流无法读取账单，无法确认时先在本地运行。
4. **手动发布。** 选择 **Settings → Pages → Source → GitHub Actions**，启用 HTTPS，等待主分支检查通过，再到 **Actions → Publish to GitHub Pages → Run workflow** 勾选 `free_only`。工作流会读取实际地址，只部署 `dist/`。不需要额外密钥、付费域名或第三方平台。数据更新也只手动触发，候选资料保留一天，需人工审核，不会自动提交或上线。
5. **核对真实地址。** 按[发布后检查](#after-verifying-a-public-url)验证首页、`zh/`、直接打开的项目页、公开仓库查询、分享链接与图片。确认线上地址有效后，执行 `pnpm demo:link` 并传入完整英文站点根地址，保留项目子路径。检查两份 README 的改动后再提交。记下成功版本的提交编号，方便重新构建和回退。
6. **注意额度与停用。** [GitHub Free 的计量产物与 Packages 共用 500 MB 存储额度](https://docs.github.com/en/billing/concepts/product-billing/github-actions)，按小时累计，与 Pages 发布体积上限分开计算。每仓 10 GB 的缓存额度另计。接近额度时暂停手动任务，必要时[禁用工作流](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)。如需暂停访问，选择 **Settings → Pages → … → Unpublish site**，保留仓库。API 限流只影响在线查询。
7. **可选本地构建。** 如改用[专门的发布分支](#optional-publishing-branch)，分支根目录只放 `dist/` 里的文件和空的 `.nojekyll`。在 Pages 选择 **Deploy from a branch → gh-pages → /(root)** 后，推送到该分支即可触发上线。这些操作需单独授权。GitHub 仍用内置 Actions 部署，不会绕过配额。
