/** An archive hour and one-based line number locate one public event.
 * Never infer an event's time from its filename (especially before 2015). */
export type Location = [hour: string, line: number]
export interface Target {
  repoId: number
  aliases: string[]
  observations: Location[]
  /** Exclude later reuse of a name, starting with the first observed star under its successor. */
  retired?: Record<string, string>
}

export const targets: Record<string, Target> = {
  react: {
    repoId: 10270250,
    aliases: ['facebook/react'],
    observations: [
      ['2013-05-29-14', 893],
      ['2013-05-31-20', 1335],
      ['2014-10-19-8', 8011],
      ['2018-06-13-3', 33885],
      ['2018-06-21-21', 34373],
    ],
  },
  vue: {
    repoId: 11730342,
    aliases: ['yyx990803/seed', 'yyx990803/vue', 'vuejs/vue'],
    retired: { 'yyx990803/vue': '2015-10-18T05:21:50Z' },
    observations: [
      ['2014-01-26-21', 1845],
      ['2014-03-14-18', 521],
      ['2018-06-13-3', 5028],
      ['2018-06-21-21', 38331],
    ],
  },
  deno: {
    repoId: 133442384,
    aliases: ['ry/deno', 'denoland/deno'],
    retired: { 'ry/deno': '2018-08-03T00:26:45Z' },
    observations: [
      ['2018-05-29-11', 60051],
      ['2018-06-05-14', 50099],
    ],
  },
  docker: {
    repoId: 7691631,
    aliases: ['dotcloud/docker', 'docker/docker', 'moby/moby'],
    observations: [
      ['2013-03-26-13', 1161],
      ['2013-04-04-11', 1441],
    ],
  },
  svelte: {
    repoId: 74293321,
    aliases: ['sveltejs/svelte'],
    observations: [
      ['2016-11-28-9', 36089],
      ['2016-11-30-21', 1765],
    ],
  },
  kubernetes: {
    repoId: 20580498,
    aliases: ['GoogleCloudPlatform/kubernetes', 'kubernetes/kubernetes'],
    observations: [
      ['2014-06-10-11', 12207],
      ['2014-06-12-10', 457],
    ],
  },
  ollama: {
    repoId: 658928958,
    aliases: ['jmorganca/ollama', 'ollama/ollama'],
    observations: [['2023-07-18-0', 73508]],
  },
  typescript: {
    repoId: 20929025,
    aliases: ['Microsoft/TypeScript', 'microsoft/TypeScript'],
    observations: [
      ['2014-07-21-10', 11880],
      ['2014-07-24-4', 12940],
    ],
  },
  excalidraw: {
    repoId: 231283452,
    aliases: ['vjeux/excalibur', 'excalidraw/excalibur', 'excalidraw/excalidraw'],
    observations: [['2020-01-04-2', 27486]],
  },
  nextjs: {
    repoId: 70107786,
    aliases: ['zeit/next.js', 'vercel/next.js'],
    observations: [
      ['2016-10-25-15', 61347],
      ['2017-03-17-7', 40971],
    ],
  },
  fzf: {
    repoId: 13807606,
    aliases: ['junegunn/fzf'],
    observations: [
      ['2014-01-29-9', 14909],
      ['2015-01-16-20', 1589],
    ],
  },
  'home-assistant': {
    repoId: 12888993,
    aliases: ['balloob/home-assistant', 'home-assistant/home-assistant', 'home-assistant/core'],
    observations: [['2014-04-23-13', 18545]],
  },
  ruff: {
    repoId: 523043277,
    aliases: ['charliermarsh/ruff', 'astral-sh/ruff'],
    observations: [['2022-08-31-8', 7839]],
  },
  electron: {
    repoId: 9384267,
    aliases: ['atom/atom-shell', 'atom/electron', 'electron/electron'],
    observations: [
      ['2014-05-06-5', 5438],
      ['2014-05-07-16', 7334],
    ],
  },
  bat: {
    repoId: 130464961,
    aliases: ['sharkdp/bat'],
    observations: [['2018-04-30-22', 5013]],
  },
  babel: {
    repoId: 24560307,
    aliases: ['sebmck/6to5', '6to5/6to5', 'babel/babel'],
    observations: [
      ['2014-10-03-3', 1965],
      ['2014-10-27-20', 6617],
    ],
  },
  lazygit: {
    repoId: 134017286,
    aliases: ['jesseduffield/lazygit'],
    observations: [['2018-08-05-1', 17063]],
  },
  grafana: {
    repoId: 15111821,
    aliases: ['torkelo/grafana', 'grafana/grafana'],
    retired: { 'torkelo/grafana': '2014-05-01T11:49:34Z' },
    observations: [
      ['2014-01-23-10', 4619],
      ['2014-02-11-3', 10732],
    ],
  },
  prettier: {
    repoId: 75104123,
    aliases: ['jlongster/jscodefmt', 'jlongster/prettier', 'prettier/prettier'],
    observations: [['2017-01-10-14', 1036]],
  },
  axios: {
    repoId: 23088740,
    aliases: ['mzabriskie/axios', 'axios/axios'],
    observations: [
      ['2014-09-14-20', 5811],
      ['2016-12-04-23', 10723],
    ],
  },
  nanogpt: {
    repoId: 582822129,
    aliases: ['karpathy/nanoGPT'],
    observations: [['2022-12-29-20', 27225]],
  },
  mermaid: {
    repoId: 26066727,
    aliases: ['knsv/mermaid', 'mermaid-js/mermaid'],
    observations: [
      ['2014-11-28-9', 939],
      ['2017-01-06-3', 7173],
    ],
  },
  hugo: {
    repoId: 11180687,
    aliases: ['spf13/hugo', 'gohugoio/hugo'],
    observations: [['2013-08-05-7', 2451]],
  },
  ripgrep: {
    repoId: 53631945,
    aliases: ['BurntSushi/rep', 'BurntSushi/xrep', 'BurntSushi/ripgrep'],
    observations: [
      ['2016-09-23-3', 72],
      ['2016-09-25-8', 23019],
    ],
  },
  keras: {
    repoId: 33015583,
    aliases: ['fchollet/keras', 'keras-team/keras'],
    observations: [
      ['2015-03-28-11', 12188],
      ['2015-05-12-3', 20772],
    ],
  },
  'express-yui': {
    repoId: 9967895,
    aliases: ['yahoo/express-yui', 'YahooArchive/express-yui'],
    observations: [['2013-05-29-14', 1634]],
  },
  'express-grunt': {
    repoId: 14483410,
    aliases: ['eunjae-lee/node-express-boilerplate', 'eunjae-lee/node-express-grunt-boilerplate'],
    retired: { 'eunjae-lee/node-express-boilerplate': '2013-11-20T05:18:38Z' },
    observations: [['2014-01-26-21', 2568]],
  },
  'vscode-plugin': {
    repoId: 66512956,
    aliases: ['Polymer/vscode-plugin'],
    observations: [['2016-10-25-15', 24195]],
  },
  mistral: {
    repoId: 13968255,
    aliases: ['stackforge/mistral', 'openstack/mistral'],
    observations: [['2014-04-23-13', 18087]],
  },
  'scrollmonitor-react': {
    repoId: 72553342,
    aliases: ['stutrek/react-scrollmonitor', 'stutrek/scrollmonitor-react'],
    retired: { 'stutrek/react-scrollmonitor': '2016-12-03T11:41:05Z' },
    observations: [['2017-01-10-14', 24692]],
  },
  custompacket: {
    repoId: 26754389,
    aliases: ['if-Team/CustomPacket'],
    observations: [['2014-11-28-9', 2569]],
  },
}
