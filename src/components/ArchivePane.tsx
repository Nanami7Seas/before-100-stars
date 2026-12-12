import { useEffect, useRef, useState } from 'preact/hooks'
import {
  ArrowUpRight,
  BookOpen,
  Code2,
  FileText,
  FolderTree,
  Info,
  Maximize2,
  ScrollText,
  X,
} from 'lucide-preact'
import type { GitSnapshot, Lang } from '../lib/schema'
import type { Exhibit } from '../lib/museum'
import { common, local, number } from '../lib/words'
import { viewFile } from '../lib/paths'
import { artifactTabs, type ArtifactTab } from '../lib/time'
import { FileBrowser } from './FileBrowser'
import { Code, Notebook } from './Notebook'

interface Props {
  lang: Lang
  project: Exhibit
  snapshot: GitSnapshot
  tab: ArtifactTab
  onChange: (tab: ArtifactTab) => void
  paired?: boolean
}

const icons = { readme: BookOpen, tree: FolderTree, code: Code2 }

export function ArtifactTabs({
  lang,
  tab,
  onChange,
}: {
  lang: Lang
  tab: ArtifactTab
  onChange: Props['onChange']
}) {
  const labels = { readme: 'README', tree: common.tree[lang], code: common.source[lang] }
  return (
    <div class="artifact-tabs" role="group" aria-label={local(lang)('Repository view', '仓库视图')}>
      {artifactTabs.map((key) => {
        const Icon = icons[key]
        return (
          <button key={key} aria-pressed={key === tab} onClick={() => onChange(key)}>
            <Icon size={16} aria-hidden="true" />
            {labels[key]}
          </button>
        )
      })}
    </div>
  )
}

export function ArchivePane({ lang, project, snapshot, tab, onChange, paired = false }: Props) {
  const t = local(lang)
  const [raw, setRaw] = useState(false)
  const [modal, setModal] = useState<'document' | 'license'>()
  const dialog = useRef<HTMLDialogElement>(null)
  const doc = tab === 'tree' ? undefined : snapshot[tab]
  const { license, sha } = snapshot
  const url = viewFile(project.repo, sha, doc?.path)
  const title =
    doc?.path ?? (tab === 'tree' ? common.tree[lang] : tab === 'readme' ? 'README' : common.source[lang])
  const licenseText = license ? project.git.notices[license.notice] : undefined
  useEffect(() => {
    if (modal) dialog.current?.showModal()
  }, [modal])
  useEffect(() => {
    if (dialog.current?.open) dialog.current.close()
  }, [sha])
  const content = () => {
    if (tab === 'tree')
      return <FileBrowser lang={lang} repo={project.repo} snapshot={snapshot} onFile={onChange} />
    if (!doc || doc.text === undefined || !doc.text.trim()) {
      const missing =
        tab === 'readme'
          ? t('No README was identified in this revision.', '这个版本没有找到 README。')
          : t('No source sample was identified in this revision.', '这个版本没有找到可用的源码样本。')
      const reason = !doc
        ? missing
        : doc.text === undefined && doc.bytes > 0
          ? t(
              'The file exists. Its text is available at the original source only. We could not confirm permission or a safe text format for this edition.',
              '该文件存在。本馆未能确认这个版本的转载许可或安全文本格式，请前往原始页面阅读。',
            )
          : t('The file was empty.', '当时文件内容为空。')
      return (
        <div class="no-artifact">
          <FileText size={28} aria-hidden="true" />
          <h4>{title}</h4>
          <p>{reason}</p>
          <div class="row">
            <button class="button small" onClick={() => onChange('tree')}>
              {common.tree[lang]}
            </button>
            <a href={url} class="button small" target="_blank" rel="noopener noreferrer">
              {common.full[lang]} <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      )
    }
    return (
      <>
        {tab === 'readme' && !raw && /\.m(?:d|arkdown)$/i.test(doc.path) ? (
          <Notebook text={doc.text} lang={lang} />
        ) : (
          <Code text={doc.text} source={tab === 'code'} />
        )}
        {doc.truncated && (
          <p class="clip-end">
            {t('Excerpt ends here.', '节选到此为止。')}{' '}
            <a class="underline" href={url} target="_blank" rel="noopener noreferrer">
              {common.full[lang]}
            </a>
          </p>
        )}
      </>
    )
  }
  const canToggle = tab === 'readme' && doc?.text && /\.m(?:d|arkdown)$/i.test(doc.path)
  const toolbar = (
    <>
      <a href={url} target="_blank" rel="noopener noreferrer" class="path-out" title={common.full[lang]}>
        <bdi>{title}</bdi> <ArrowUpRight size={14} />
      </a>
      <div class="tools-right">
        {doc && <span class="file-bytes">{number(doc.bytes)} B</span>}
        {canToggle && (
          <button class="read-mode" aria-pressed={raw} onClick={() => setRaw(!raw)}>
            {raw ? t('Reader', '阅读') : t('Raw', '原文')}
          </button>
        )}
      </div>
    </>
  )
  return (
    <div class="archive-pane">
      {!paired && (
        <div class="window-top">
          <ArtifactTabs lang={lang} tab={tab} onChange={onChange} />
        </div>
      )}
      <div class="doc-title">
        {toolbar}
        <button
          class="icon-button"
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true })
            setModal('document')
          }}
          title={t('Expand', '放大')}
          aria-label={t('Expand', '放大') + ' ' + title}
        >
          <Maximize2 size={15} />
        </button>
      </div>
      <div
        key={sha + '-' + tab}
        class="archive-scroll"
        tabIndex={0}
        role="region"
        aria-label={title + ' ' + sha.slice(0, 7)}
      >
        {content()}
      </div>
      <div class="doc-note">
        <Info size={14} aria-hidden="true" />
        <span>
          {tab === 'tree'
            ? t('Folder counts include nested files.', '目录计数包含下级文件。')
            : t('Historical text only. Do not run archived commands.', '仅供查阅。请勿执行历史命令。')}
          {doc?.truncated && t(' Excerpt.', ' 节选。')}
          {doc?.redacted &&
            t(' Invitation codes or sensitive values redacted.', ' 已遮盖邀请码或敏感值。')}
        </span>
        {licenseText && (
          <button
            class="license-link"
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true })
              setModal('license')
            }}
          >
            <ScrollText size={14} aria-hidden="true" />
            {t('License', '许可')}
          </button>
        )}
      </div>
      <dialog
        class="sheet-dialog"
        ref={dialog}
        onClose={() => setModal(undefined)}
        aria-label={modal === 'license' ? t('License & notices', '许可和声明') : title}
      >
        {modal && (
          <>
            <div class="doc-title">
              {modal === 'license' && license ? (
                <a
                  href={viewFile(project.repo, sha, license.path)}
                  class="path-out"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('License & notices', '许可和声明')} · {sha.slice(0, 7)} <ArrowUpRight size={15} />
                </a>
              ) : (
                toolbar
              )}
              <button
                class="icon-button"
                aria-label={common.close[lang]}
                onClick={() => dialog.current?.close()}
              >
                <X size={20} />
              </button>
            </div>
            <div class="archive-scroll" tabIndex={0} key={tab} role="region" aria-label={title}>
              {modal === 'license' ? <pre class="license-text">{licenseText}</pre> : content()}
            </div>
          </>
        )}
      </dialog>
    </div>
  )
}
