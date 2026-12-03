type Message = { role: 'character' | 'user'; text: string }

// Old fixed replies are useful to keep in the visible history, but should not
// teach the model that it cannot answer or leave an unanswered user message.
export function prepareChatHistory(history: Message[], legacyReplies: string[]) {
  const filtered: Message[] = []
  for (const message of history) {
    if (message.role === 'character' && legacyReplies.includes(message.text)) {
      if (filtered.at(-1)?.role === 'user') filtered.pop()
      continue
    }
    filtered.push(message)
  }
  return filtered.slice(-20).map((message) => ({
    role: message.role === 'character' ? 'assistant' : 'user',
    content: message.text.slice(0, 1000),
  }))
}
