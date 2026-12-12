import {
  Binary,
  Box,
  Boxes,
  Braces,
  ChartNoAxesCombined,
  CodeXml,
  FileText,
  Fish,
  GitBranch,
  House,
  Layers,
  Network,
  Pencil,
  Search,
  ShipWheel,
  Sparkles,
  Terminal,
  Workflow,
  type LucideIcon,
} from 'lucide-preact'

// These are exhibit stamps, not reproductions of the projects' brand assets.
const colors: Record<string, string> = {
  react: '#69c8ec',
  vue: '#67c69a',
  svelte: '#ff8354',
  deno: '#b6aff2',
  nextjs: '#878aa1',
  typescript: '#69a7f5',
  docker: '#82bdfa',
  kubernetes: '#8198ef',
  electron: '#91d6c6',
  'home-assistant': '#5fcce1',
  ollama: '#e8ba89',
  bat: '#f6cb52',
  excalidraw: '#baa8ff',
  axios: '#a993ef',
  ruff: '#c7d968',
  hugo: '#f08c96',
  fzf: '#7fd3bf',
  grafana: '#f7a254',
  lazygit: '#e98670',
  nanogpt: '#efbf62',
  mermaid: '#f8a4ba',
  ripgrep: '#b7c875',
  keras: '#f17774',
  prettier: '#ffcd70',
  babel: '#f3d456',
  'express-yui': '#b092dd',
  'express-grunt': '#f0b276',
  'vscode-plugin': '#74c1d8',
  mistral: '#e67f78',
  'scrollmonitor-react': '#85cbb0',
  custompacket: '#bdcb6a',
}

const pictures: Record<string, LucideIcon> = {
  typescript: Braces,
  nextjs: Layers,
  electron: Boxes,
  kubernetes: ShipWheel,
  'home-assistant': House,
  bat: FileText,
  excalidraw: Pencil,
  axios: Workflow,
  ruff: Sparkles,
  hugo: CodeXml,
  fzf: Terminal,
  grafana: ChartNoAxesCombined,
  lazygit: GitBranch,
  nanogpt: Binary,
  mermaid: Fish,
  ripgrep: Search,
  keras: Network,
  prettier: Braces,
  babel: Box,
  'express-yui': Layers,
  'express-grunt': Boxes,
  'vscode-plugin': CodeXml,
  mistral: Workflow,
  'scrollmonitor-react': ChartNoAxesCombined,
  custompacket: Network,
}

export function color(slug: string) {
  return colors[slug] ?? '#dfb472'
}

export function Stamp({ slug }: { slug: string }) {
  const Icon = pictures[slug] || Terminal
  const illustration = (() => {
    switch (slug) {
      case 'react':
        return (
          <g stroke="currentColor" stroke-width="1.45" fill="none">
            {[0, 60, 120].map((degrees) => (
              <ellipse
                key={degrees}
                cx="12"
                cy="12"
                rx="11"
                ry="4.25"
                transform={`rotate(${degrees} 12 12)`}
              />
            ))}
            <circle cx="12" cy="12" r="2" stroke="none" fill="currentColor" />
          </g>
        )
      case 'vue':
        return (
          <path
            fill-rule="evenodd"
            d="M1 10 23 1 15 23 10 15 5 19 6 13ZM5 10 8 12 18 5ZM11 14 15 18 19 6ZM8 13 8 15 10 13Z"
          />
        )
      case 'svelte':
        return <path d="M12 1h9l-8 9h7L5 24l4-11H3z" />
      case 'deno':
        return (
          <path
            fill-rule="evenodd"
            d="M11 3h2V1h8v2h2v6h-8v2h6v2h-7v2h3v3h-2v-1h-2v3h-2v1h2v2H9v-4H7v2H5v2H2v-2h1v-3H1v-8h2v3h2v2h2v-2h2v-2h2Zm3 0v2h2V3Z"
          />
        )
      case 'docker':
        return (
          <path
            fill-rule="evenodd"
            d="M2 11h8V5h9v6h3v8h-3l-2 2H6l-2-2H2zm10-4v4h5V7zm-8 6v4h4v-4zm7 0v4h3v-4zm5 0v4h4v-4z"
          />
        )
      case 'ollama':
        return (
          <path
            fill-rule="evenodd"
            d="M6 1h2v2h2v3h4V3h2V1h2v3h2v7h-2v3h2v6h-2v2H6v-2H4v-6h2v-3H4V4h2zm1 4H6v4h2V7H7zm10 0v2h-1v2h2V5zM8 9v3H7v4H6v3h2v1h8v-1h2v-3h-1v-4h-1V9zM9 12h2v2H9zm4 0h2v2h-2zm-2 4h2v2h-2z"
          />
        )
      default:
        return null
    }
  })()
  return illustration ? (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
      {illustration}
    </svg>
  ) : (
    <Icon size={24} strokeWidth={2} aria-hidden="true" />
  )
}

export function Disk({ slug, className = '' }: { slug: string; className?: string }) {
  return (
    <span class={`disk ${className}`} aria-hidden="true" style={{ '--plastic': color(slug) }}>
      <svg viewBox="0 0 60 60" shape-rendering="crispEdges">
        <path fill="#211e1b" d="M3 0H51V2H54V5H57V8H60V57H58V60H2V58H0V2H3Z" />
        <path fill="var(--plastic)" d="M3 2H50V4H53V7H56V10H58V56H56V58H3V56H2V4H3Z" />
        <path fill="#fff" opacity=".4" d="M3 2h46v2H4v49H2V4h1z" />
        <path opacity=".2" d="M3 56h52V10h3v46h-2v2H3zM11 2h38v16H11z" />
        <path d="M13 1H47V17H46V18H14V17H13Z" fill="#25231f" />
        <path fill="#dad6c9" d="M18 2H45V16H18Z" />
        <path fill="#faf7ee" d="M18 2H45V4H18ZM18 5H20V14H18Z" />
        <path fill="#a29e96" d="M19 14H45V16H19Z" />
        <path fill="#343331" d="M36 4H41V14H36Z" />
        <path d="M8 26h2v-2h40v2h2v32H8z" fill="#26231d" />
        <path d="M10 27h1v-1h38v1h1v31H10z" fill="#fffae8" />
        <path fill="var(--plastic)" d="M10 53H50V58H10z" />
        <path d="M10 52H50V53H10Z" fill="#29231d" />
        <path fill="#2c2822" d="M4 49h2v3H4zm50 0h2v3h-2zM5 9h4v1H5zM6 6h2v2H6Z" />
        <path
          fill="#9d9586"
          opacity=".62"
          d="M13 43H18V44H13zM13 46H18V47H13zM42 43H47V44H42zM42 46H47V47H42Z"
        />
      </svg>
      <span class="stamp">
        <Stamp slug={slug} />
      </span>
    </span>
  )
}

export function Spark({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      class={className}
      viewBox="0 0 18 18"
      fill="currentColor"
      shape-rendering="crispEdges"
    >
      <path d="M8 0h2v5h2v2h2v1h4v2h-4v1h-2v2h-2v5H8v-5H6v-2H4v-1H0V8h4V7h2V5h2z" />
    </svg>
  )
}

export function TinyStar({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      class={className}
      viewBox="0 0 16 16"
      fill="currentColor"
      shape-rendering="crispEdges"
    >
      <path d="M7 1h2v2h1v2h5v3h-2v2h-2v2h1v3H9v-2H7v2H4v-3h1v-2H3V8H1V5h5V3h1z" />
    </svg>
  )
}
