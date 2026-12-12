import type { FileRef } from './history.ts'
import { sourceLanguage } from './metrics.ts'

// A path here is a preference, not a promise that it existed at every date.
// The tree at that SHA is authoritative, particularly across major rewrites.
const sources: Record<string, string[]> = {
  react: [
    'src/core/React.js',
    'src/browser/ui/React.js',
    'src/React.js',
    'packages/react/src/ReactHooks.js',
    'packages/react/src/React.js',
  ],
  vue: [
    'src/main.js',
    'src/core/instance/index.ts',
    'src/core/instance/index.js',
    'src/core/index.ts',
    'src/compiler.js',
  ],
  deno: ['cli/main.rs', 'cmd/main.go', 'main.go'],
  docker: ['container.go', 'daemon/container.go', 'cmd/dockerd/main.go', 'docker.go'],
  svelte: [
    'compiler/index.js',
    'src/compile/index.ts',
    'src/compiler/index.ts',
    'packages/svelte/src/compiler/index.js',
  ],
  kubernetes: ['pkg/kubelet/kubelet.go', 'cmd/kubelet/kubelet.go', 'cmd/apiserver/apiserver.go'],
  ollama: ['server/routes.go', 'server/main.go', 'main.go'],
  typescript: ['src/compiler/parser.ts', 'tsc/internal/parser/parser.go'],
  excalidraw: ['packages/excalidraw/components/App.tsx', 'src/components/App.tsx', 'src/index.tsx'],
  nextjs: [
    'server/render.js',
    'packages/next/next-server/server/render.tsx',
    'packages/next/src/server/next-server.ts',
  ],
  fzf: ['fzf', 'main.go'],
  'home-assistant': ['homeassistant/core.py', 'homeassistant/bootstrap.py', 'start.py'],
  ruff: [
    'src/linter.rs',
    'crates/ruff_linter/src/linter.rs',
    'crates/ruff/src/commands/linter.rs',
    'crates/ruff/src/main.rs',
  ],
  electron: ['atom/app/atom_main.cc', 'lib/browser/api/app.ts'],
  bat: ['src/main.rs', 'src/bin/bat/main.rs'],
  babel: [
    'lib/6to5/transform.js',
    'packages/babel-core/src/index.ts',
    'packages/babel-core/src/api/node.js',
  ],
  lazygit: ['gui.go', 'pkg/app/app.go', 'main.go', 'hello-world.go'],
  grafana: ['src/app/app.js', 'public/app/app.ts', 'pkg/server/server.go'],
  prettier: ['src/printer.js', 'src/main/core.js', 'index.js', 'bin/prettier', 'bin/jscodefmt'],
  axios: ['lib/axios.js'],
  nanogpt: ['model.py'],
  mermaid: [
    'src/main.js',
    'packages/mermaid/src/mermaid.ts',
    'packages/core/src/mermaid.ts',
    'packages/core/src/index.ts',
  ],
  hugo: ['hugolib/index.go', 'hugolib/hugo_sites.go', 'main.go'],
  ripgrep: ['src/main.rs', 'crates/core/main.rs'],
  keras: ['models.py', 'keras/models.py', 'keras/src/models/model.py'],
  'express-yui': ['lib/yui.js', 'lib/index.js', 'index.js'],
  'express-grunt': ['app.coffee'],
  'vscode-plugin': ['client/src/extension.ts', 'src/extension.ts'],
  mistral: [
    'mistral/engine/workflow.py',
    'mistral/engine/default_engine.py',
    'mistral/engine/engine.py',
  ],
  'scrollmonitor-react': ['index.js'],
  custompacket: [
    'plugin/src/ifteam/CustomPacket/MainLoader.php',
    'CustomPacket.js',
    'ModPE/CustomPacket.js',
  ],
}

const manifests: Record<string, string[]> = {
  react: ['packages/react/package.json'],
  deno: ['cli/Cargo.toml'],
  svelte: ['packages/svelte/package.json'],
  typescript: ['packages/typescript/package.json'],
  excalidraw: ['packages/excalidraw/package.json'],
  nextjs: ['packages/next/package.json'],
  ruff: ['crates/ruff/Cargo.toml', 'crates/ruff_cli/Cargo.toml'],
  electron: ['npm/package.json'],
  babel: ['packages/babel-core/package.json'],
  mermaid: ['packages/mermaid/package.json'],
  'vscode-plugin': ['client/package.json'],
}

export function selectFiles(slug: string, files: FileRef[]) {
  const paths = new Map(files.map((f) => [f.path, f]))
  const prefer = (names: string[]) => names.map((p) => paths.get(p)).find((f) => f !== undefined)
  const code =
    prefer(Object.hasOwn(sources, slug) ? sources[slug] : []) ??
    files.find((f) => /^(?:src\/)?(?:index|main|lib)\.\w+$/.test(f.path) && sourceLanguage(f.path)) ??
    files.find((f) => sourceLanguage(f.path))
  const manifest = prefer([
    ...(Object.hasOwn(manifests, slug) ? manifests[slug] : []),
    'go.mod',
    'Cargo.toml',
    'package.json',
    'pyproject.toml',
  ])
  // The Next.js root README is a symlink. Pick the actual regular file by
  // exact name in the monorepo without resolving any upstream symlinks.
  const readme =
    files.find((f) => /^readme(?:\.(?:md|markdown|rst|txt|adoc))?$/i.test(f.path)) ??
    (slug === 'nextjs' ? paths.get('packages/next/README.md') : undefined)
  const license =
    files.find((f) => /^licen[cs]e-mit$/i.test(f.path)) ??
    files.find((f) => /^licen[cs]e(?:\.(?:md|txt|rst))?$/i.test(f.path)) ??
    (slug === 'fzf' ? paths.get('fzf') : undefined)
  const notices: FileRef[] = []
  const nestedLicenses: FileRef[] = []
  for (const file of files) {
    const end = file.path.lastIndexOf('/') + 1
    const dir = file.path.slice(0, end)
    if (dir && !code?.path.startsWith(dir) && !readme?.path.startsWith(dir)) continue
    const name = file.path.slice(end)
    if (
      /^(?:notice|patents|copying|copyright(?:notice)?|thirdpartynotice(?:text|s)?)(?:\.(?:md|txt|rst))?$/i.test(
        name,
      )
    ) {
      notices.push(file)
    }
    // TypeScript and Next.js mirror the root license in the selected package.
    // If those terms ever diverge, require a separate review before display.
    if (dir && /^licen[cs]e(?:[.-].*)?$/i.test(name) && file.blob !== license?.blob) {
      nestedLicenses.push(file)
    }
  }
  return { code, manifest, readme, license, notices, nestedLicenses }
}
