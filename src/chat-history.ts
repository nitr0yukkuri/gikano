import chatLimits from '../shared/chat-limits.json'

type Message = { role: 'character' | 'user'; text: string }

// Preserve what the player saw, including older messages whose origin is unknown.
export function prepareChatHistory(history: Message[]) {
  const messages = history.slice(-chatLimits.maxMessages).map((message) => ({
    role: message.role === 'character' ? 'assistant' : 'user',
    content: message.text.slice(0, message.role === 'character' ? chatLimits.maxAssistantMessageChars : chatLimits.maxUserMessageChars),
  }))
  const encoder = new TextEncoder()
  // Bound the encoded history, not just its character count. Remove complete
  // oldest turns so the request stays under the server's body limit.
  while (messages.length > 1 && encoder.encode(JSON.stringify(messages)).length > chatLimits.maxHistoryBytes) messages.shift()
  return messages
}
