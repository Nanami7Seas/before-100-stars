<p align="center">
  <a href="README.md">English</a> ·
  <a href="docs/collection.md">全部 31 个项目</a> ·
  <a href="CONTRIBUTING.md#中文贡献指引">贡献一段历史</a>
</p>

![Before 100 Stars，每个伟大的仓库都从零颗星开始。](docs/media/cover-zh.png)

# Before 100 Stars

**看看熟悉的开源项目最初是什么模样，也能回到自己仓库的起点。**

<!-- demo:start -->
[在线体验](https://nanami7seas.github.io/before-100-stars/zh/) · [一颗星的 React](https://nanami7seas.github.io/before-100-stars/zh/project/react/) · [探索公开仓库](https://nanami7seas.github.io/before-100-stars/zh/explore/) · [本地运行](#本地运行)
<!-- demo:end -->

**45 颗星**时，[Svelte 的 README](data/git/svelte.json) 除了标题就一句「Coming soon...」。翻开目录，273 个文件里已经有 **208 个**在 `test/` 下面。

## 时间机器

![实际网站中的 React 时间机器，依次展示根提交、五次历史星数记录、一个发布标签和最近一次快照](docs/media/time-machine.gif)

只有一颗星时，React 用「Hello John」打招呼。到了最近一次快照，[同一个例子改为问候 Taylor](data/stories/react.json)。在八个时间点里任选一处停下来读代码，或并排对照两个版本。那份一星快照和最近一版里，[只有六个文件路径完全相同](docs/media/paths.png)。文件改名或挪动后就不算同一路径，路径相同也可能改过内容。

首页精选六个项目。搜 `React`、`facebook/react` 或 Vue 的旧名 `yyx990803/seed`，也可以浏览[全部 31 个项目](docs/collection.md)。点击下表的星数就能查到原始事件的位置。

| 项目 | 历史星数 | 值得翻一翻的细节 |
| --- | ---: | --- |
| [React](data/stories/react.json) | [1](data/stars/react.json) | 一句问候，藏在 317 个文件里。 |
| [Vue](data/stories/vue.json) | [21](data/stars/vue.json) | 几年后，[相差 6,683 颗星的两次观测](docs/media/june.png)指向同一次 Git 提交。 |
| [Svelte](data/stories/svelte.json) | [45](data/stars/svelte.json) | 四分之三以上的文件都在 `test/` 目录。 |
| [Deno](data/stories/deno.json) | [83](data/stars/deno.json) | 用 Go 搭配 V8，README 提醒读者「Segfaulty.」，容易出现段错误。 |
| [Ollama](data/stories/ollama.json) | [12](data/stars/ollama.json) | 只有一个 Mac 下载链接，Windows 版还在「即将推出」一栏。 |
| [Home Assistant](data/stories/home-assistant.json) | [3](data/stars/home-assistant.json) | 已经能播放十小时版的「萨克斯哥」。 |

[中文首页](docs/media/museum-zh.png) · [React 展品](docs/media/react-zh.png) · [今昔对比](docs/media/compare.png) · [手机版](docs/media/mobile.png)

## 探索自己的仓库

在同一个搜索框粘贴公开 GitHub 仓库地址，或输入 `owner/repository`。可以先试试 `octocat/Hello-World`。即使仓库只有零颗星，也可能藏着多年的开发历史。

![在实际网站中查询公开仓库，比较根提交和默认分支最新提交](docs/media/explorer-zh.png)

遇到馆藏外的仓库，浏览器会向 GitHub 查询默认分支的最新提交，并尝试沿历史找到一个没有父提交的可核验起点。资料齐全时，可以对比两版 README、文件树、文件数和文件总大小。导入或合并过的仓库可能有多个根提交。**这里无法据此推断早期星数。**

- 输入过程中、浏览馆藏时都不会请求 GitHub API。提交一次在线查询最多发出 10 次匿名请求。[查询说明](docs/explorer.md)列出了目录截断、限流和刷新机制。
- 可以分享当前视图、下载海报，还能把展品的 SVG 徽章放进 README。自选仓库的分享链接会预填地址，由对方决定何时发起查询。
- 内置英文与简体中文。访客无需注册或填写密钥。网站不接入第三方统计或付费服务。

## 本地运行

需要 **Node.js 24.12+** 和 **pnpm 11.25.0**，测试与数据采集还需 **Git 2.45+**。仓库已经包含经过审核的 JSON 数据。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

默认可直接打开[博物馆](http://127.0.0.1:4321/zh/)、[一颗星的 React](http://127.0.0.1:4321/zh/project/react/) 或[公开仓库探索](http://127.0.0.1:4321/zh/explore/)。端口占用时以 Astro 打印的地址为准。

```sh
pnpm check
pnpm test
pnpm build
pnpm preview
```

构建会核验证据、生成 `dist/`，再检查静态页面与资源。可以通过公开仓库的手动工作流[发布到 GitHub Pages](docs/deploy.md#中文速查)。使用 GitHub 自带域名、HTTPS 与标准 Linux 运行器，在[免费额度](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)内托管费用为零。

## 从星数追到源码

**「百星前」**指同一条公开归档事件记录了一个非派生仓库的默认分支提交，以及 0 至 99 颗星的读数。我们还会核对今天的仓库数字 ID。计数器可能滞后，仓库此前也可能达到过百星。有人会取消收藏，事件归档也可能缺失，所以不能把累计加星次数当成历史星数。

首辑的 **143 份快照对应 142 个不同的提交**。在早期观测点，23 个项目可直接阅读 README 与源码节选，另外 8 个保留测量结果和上游链接。活动图统计截至 2025 年 4 月底（UTC）的加星记录。近期星数和 Git 快照各自标有采集时间。

[React 和 Express YUI](docs/media/activity.png) 各有一条一星记录，只相隔 **225 秒**。随后 30 天，索引分别记录了 1,499 次和 2 次加星。我们先按规则选取了[六个同期项目](docs/contemporaries.md)，再查看它们后来的发展。这个样本无法代表普通项目成功的概率。

[归档坐标和 SQL](docs/star-evidence.md) · [统计口径与许可](docs/git-snapshots.md) · [系统架构与测试](docs/architecture.md) · [发布验收](docs/release-review.md)

## 参与贡献

一条有明确日期的原始资料就能帮我们[纠正一处错误](CONTRIBUTING.md#中文贡献指引)。也欢迎改进翻译或[推荐项目](CONTRIBUTING.md#add-an-exhibit)。配置项目与归档记录后，执行 `pnpm data:prepare SLUG` 即可采集证据，支持中断续做。每篇故事都需人工审核。

[安全报告](SECURITY.md) · [首发文案](docs/launch.md)

## 许可

博物馆的原创代码与文字采用 [MIT 许可](LICENSE)。历史资料、字体和第三方依赖沿用各自条款，详见[来源与鸣谢](docs/credits.md)。本项目独立运营，与 GitHub 及收录项目无隶属关系。
