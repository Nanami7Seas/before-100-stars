import { useMemo } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { marked, type MarkedToken, type Token } from 'marked'
import type { Lang } from '../lib/schema'
import { local, number } from '../lib/words'

function entities(text: string) {
  return text.replace(
    /&(?:amp|gt|lt|quot|apos|middot|nbsp|#39);/g,
    (item) =>
      ({
        '&amp;': '&',
        '&gt;': '>',
        '&lt;': '<',
        '&quot;': '"',
        '&apos;': "'",
        '&#39;': "'",
        '&middot;': '·',
        '&nbsp;': ' ',
      })[item] ?? item,
  )
}

// Read only the document's structure. No raw HTML, DOM injection, URL attributes,
// remote badges or third-party styles ever reach the output.
function renderTokens(tokens: Token[], lang: Lang, level = 0): ComponentChildren {
  if (level > 28) return tokens.map((t) => t.raw).join('')
  const nested = (children: Token[]) => renderTokens(children, lang, level + 1)
  return tokens.map((raw, i) => {
    const token = raw as MarkedToken
    switch (token.type) {
      case 'heading': {
        const Tag = token.depth <= 1 ? 'h3' : token.depth === 2 ? 'h4' : 'h5'
        return <Tag key={i}>{nested(token.tokens)}</Tag>
      }
      case 'paragraph':
        return <p key={i}>{nested(token.tokens)}</p>
      case 'list': {
        const Tag = token.ordered ? 'ol' : 'ul'
        return (
          <Tag key={i}>
            {token.items.map((x, j) => (
              <li key={j}>{nested(x.tokens)}</li>
            ))}
          </Tag>
        )
      }
      case 'code':
        return (
          <pre key={i} dir="ltr">
            <code>{token.text}</code>
          </pre>
        )
      case 'blockquote':
        return <blockquote key={i}>{nested(token.tokens)}</blockquote>
      case 'codespan':
        return <code key={i}>{token.text}</code>
      case 'strong':
        return <strong key={i}>{nested(token.tokens)}</strong>
      case 'em':
        return <em key={i}>{nested(token.tokens)}</em>
      case 'del':
        return <s key={i}>{nested(token.tokens)}</s>
      case 'link':
        return (
          <span class="archived-link" key={i}>
            {nested(token.tokens)}
          </span>
        )
      case 'image':
        return token.text ? (
          <span class="alt-text" key={i}>
            {token.text}
          </span>
        ) : null
      case 'text':
        return token.tokens?.length ? nested(token.tokens) : entities(token.text)
      case 'escape':
        return token.text
      case 'hr':
        return <hr key={i} />
      case 'br':
        return <br key={i} />
      case 'space':
        return ' '
      case 'table':
        return (
          <table key={i}>
            <thead>
              <tr>
                {token.header.map((x, j) => (
                  <th key={j}>{nested(x.tokens)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {token.rows.map((row, j) => (
                <tr key={j}>
                  {row.map((x, k) => (
                    <td key={k}>{nested(x.tokens)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )
      case 'html': {
        if (!token.block) return token.raw
        const lines = token.raw.trimEnd().split('\n').length
        const source = (
          <pre class="html-fragment" key={i}>
            {token.raw}
          </pre>
        )
        if (lines < 4 && token.raw.length < 240) return source
        return (
          <details class="archived-html" key={i}>
            <summary>
              {local(lang)('View HTML source', '查看 HTML 原文')} ·{' '}
              {local(lang)(number(lines) + (lines === 1 ? ' line' : ' lines'), number(lines) + ' 行')}
            </summary>
            {source}
          </details>
        )
      }
      case 'checkbox':
        return token.checked ? '[x] ' : '[ ] '
      case 'def':
        return null
      default:
        return raw.raw
    }
  })
}

export function Notebook({ text, lang }: { text: string; lang: Lang }) {
  const nodes = useMemo(() => {
    try {
      return renderTokens(marked.lexer(text), lang)
    } catch {
      return <pre>{text}</pre>
    }
  }, [text, lang])
  return (
    <div class="notebook" dir="auto">
      {nodes}
    </div>
  )
}

const words =
  /(\/\/.*|#.*|\/\*.*|^\s*\*.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:async|await|function|new|in|if|else|export|import|from|package|fn|const|return|class|let|var|type|def|for|pub|use|struct|self|interface|extends|true|false|null|void|switch|case|try|catch|break|require|func)\b)/g

function colorLine(line: string) {
  if (line.length > 800) return line
  return line.split(words).map((text, i) => {
    if (i % 2 === 0) return text
    const style = /^\s*[/*#]/.test(text) ? 'comment' : /^['"]/.test(text) ? 'string' : 'keyword'
    return (
      <span key={i} class={style}>
        {text}
      </span>
    )
  })
}

export function Code({ text, source = false }: { text: string; source?: boolean }) {
  return (
    <pre class="code-lines" dir="ltr">
      <code>
        {text.split(/\r?\n/).map((line, i) => (
          <span key={i} class="code-line">
            <span class="line-num" aria-hidden="true">
              {i + 1}
            </span>
            <span>
              {source ? colorLine(line) : line}
              {'\n'}
            </span>
          </span>
        ))}
      </code>
    </pre>
  )
}
