import chatLimits from '../shared/chat-limits.json'

type Message = { role: 'character' | 'user'; text: string }

// Preserve what the player saw, including older messages whose origin is unknown.
export function prepareChatHistory(history: Message[]) {
  const start = Math.max(0, history.length - chatLimits.maxMessages)
  const messages = history.slice(start).map((message) => ({
    role: message.role === 'character' ? 'assistant' : 'user',
    content: message.text.slice(0, message.role === 'character' ? chatLimits.maxAssistantMessageChars : chatLimits.maxUserMessageChars),
  }))
  const encoder = new TextEncoder()
  // If the message count cut off a question, don't keep its answer alone.
  if (start > 0 && history[start - 1].role === 'user') {
    while (messages.length > 1 && messages[0].role === 'assistant') messages.shift()
  }
  // Bound encoded size by removing a question and its following answers as a unit.
  while (messages.length > 1 && encoder.encode(JSON.stringify(messages)).length > chatLimits.maxHistoryBytes) {
    const removed = messages.shift()
    if (removed?.role === 'user') {
      while (messages.length > 1 && messages[0].role === 'assistant') messages.shift()
    }
  }
  return messages
}
