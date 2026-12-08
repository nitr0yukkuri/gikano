import { Fragment, type ReactNode } from 'react'

type Token = { kind: 'text' | 'code' | 'block'; content: string; start: number }

// ```lang\n...``` becomes a code block, `...` inline code. Unclosed backticks stay as text.
const CODE = /```[^\n`]*\n?([\s\S]*?)```|`([^`\n]+)`/g

export function tokenizeMessage(text: string): Token[] {
  const tokens: Token[] = []
  let last = 0
  for (const match of text.matchAll(CODE)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ kind: 'text', content: text.slice(last, index), start: last })
    if (match[1] !== undefined) {
      const offset = match[1] ? match[0].indexOf(match[1], 3) : 3
      tokens.push({ kind: 'block', content: match[1].replace(/\n$/, ''), start: index + offset })
    } else {
      tokens.push({ kind: 'code', content: match[2], start: index + 1 })
    }
    last = index + match[0].length
  }
  if (last < text.length) tokens.push({ kind: 'text', content: text.slice(last), start: last })
  return tokens
}

/** Plain text without code markers, for reading aloud. */
export function speakableText(text: string) {
  return tokenizeMessage(text).map((token) => token.content).join('')
}

/**
 * A chat message with `code` shown as code. While a reply is being revealed,
 * `shown` is how many characters of the original text are visible; the rest
 * is laid out but hidden so the bubble does not jump.
 */
export function MessageText({ text, shown }: { text: string; shown?: number }) {
  const limit = shown ?? text.length
  return <>{tokenizeMessage(text).map((token, index): ReactNode => {
    const visibleLength = Math.max(0, Math.min(token.content.length, limit - token.start))
    const visible = token.content.slice(0, visibleLength)
    const hidden = token.content.slice(visibleLength)
    const body = <>{visible}{hidden && <span className="reveal-remaining">{hidden}</span>}</>
    if (token.kind === 'code') return <code key={index} className={`message-code${visibleLength ? '' : ' is-pending'}`}>{body}</code>
    if (token.kind === 'block') return <code key={index} className={`message-code-block${visibleLength ? '' : ' is-pending'}`}>{body}</code>
    return <Fragment key={index}>{body}</Fragment>
  })}</>
}
