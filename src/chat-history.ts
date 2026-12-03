type Message = { role: 'character' | 'user'; text: string }

// Preserve what the player saw, including older messages whose origin is unknown.
export function prepareChatHistory(history: Message[]) {
  return history.slice(-20).map((message) => ({
    role: message.role === 'character' ? 'assistant' : 'user',
    content: message.text.slice(0, 1000),
  }))
}
