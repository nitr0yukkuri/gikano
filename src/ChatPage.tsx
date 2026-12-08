import type { CSSProperties, FormEvent, RefObject } from 'react'
import { ChevronRight, Heart, Send, Sparkles } from 'lucide-react'
import type { Character } from './characters'
import type { useConversation } from './use-conversation'
import type { useDialogueReveal } from './use-dialogue-reveal'
import { CharacterStage, type StageAvatarProps } from './CharacterStage'
import { MessageText } from './MessageText'

type Props = {
  active: Character
  conversation: ReturnType<typeof useConversation>
  reveal: ReturnType<typeof useDialogueReveal>
  endRef: RefObject<HTMLDivElement | null>
  chatPinnedRef: RefObject<boolean>
  onChangeCharacter: () => void
  avatar?: StageAvatarProps
  onComposerFocus?: (focused: boolean) => void
}

export function ChatPage({ active, conversation, reveal, endRef, chatPinnedRef, onChangeCharacter, avatar, onComposerFocus }: Props) {
  const activeId = active.id
  const { conversations, affinities, errors, draft, pending, activeReveal, latestMessage, choices, setDraft, sendText } = conversation
  const hasUnvalidated = conversations[activeId].some((message) => message.pendingValidation)
  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (text) void sendText(text)
  }
  function chooseReply(choice: string) { void sendText(choice, 'choice') }
  return (
    <div className="conversation-layout" style={{ '--character-accent': active.accent } as CSSProperties}>
      <CharacterStage character={active} affinity={affinities[activeId]} avatar={avatar} />
      <section className="chat-panel" aria-label={`${active.name}との会話`}>
        <header className="chat-header">
          <div className="chat-identity"><img src={active.image} alt="" /><div><span className="chat-overline"><Heart size={10} fill="currentColor" aria-hidden="true" /> ふたりの会話</span><h1>{active.name}</h1></div></div>
          <button className="change-character" onClick={onChangeCharacter}>相手を選ぶ <ChevronRight size={15} /></button>
        </header>
        <div className="chat-messages" aria-label="会話の履歴" onScroll={(event) => {
          const element = event.currentTarget
          chatPinnedRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48
        }}>
          <div className="conversation-start"><span /> <Heart size={11} aria-hidden="true" /> ふたりの時間 <span /></div>
          {conversations[activeId].map((message, index) => (
            <div key={`${index}-${message.role}`} className={`message message--${message.role}`}>
              {message.role === 'character' && <img className="message-avatar" src={active.image} alt="" />}
              <div className="message-body">
                <span className="message-name">{message.role === 'character' ? active.name : 'あなた'}</span>
                <p className={activeReveal?.messageIndex === index && reveal.isRevealing ? 'is-revealing' : undefined} aria-hidden={activeReveal?.messageIndex === index && reveal.isRevealing || undefined} onClick={activeReveal?.messageIndex === index && reveal.isRevealing ? reveal.showAll : undefined}><MessageText text={message.text} shown={activeReveal?.messageIndex === index && reveal.isRevealing ? reveal.text.length : undefined} /></p>
                {message.pendingValidation && <span className="message-unsaved">未保存</span>}
                {activeReveal?.messageIndex === index && reveal.isRevealing && <button type="button" className="reveal-all" onClick={reveal.showAll}>すべて表示</button>}
              </div>
            </div>
          ))}
          {choices.length > 0 && <div className="reply-choices" aria-label="返事の選択肢">
            <p>返事を選ぶ</p>
            {choices.map((choice) => <button key={choice} type="button" disabled={pending} onClick={() => chooseReply(choice)}><span aria-hidden="true">◆</span>{choice}</button>)}
          </div>}
          <div ref={endRef} />
        </div>
        <div className="composer-wrap">
          {errors[activeId] && <p className="demo-note" role="status"><Sparkles size={13} aria-hidden="true" /> {errors[activeId]}</p>}
          {!pending && latestMessage?.role === 'user' && latestMessage.text.trim() && <div className="retry-note"><span>返事が届いていません。</span><button type="button" onClick={() => void sendText(latestMessage.text, 'retry')}>もう一度送信</button></div>}
          {!pending && hasUnvalidated && <p className="retry-unsaved">{latestMessage?.role === 'user' && latestMessage.pendingValidation ? 'この発言は再読み込みすると消えます。' : '未確認の発言は再読み込みすると消えます。必要ならコピーして再送してください。'}</p>}
          <form className="composer" onSubmit={sendMessage}>
            <label className="sr-only" htmlFor="message">メッセージ</label>
            <input id="message" value={draft} onChange={(event) => setDraft(event.target.value)} onFocus={() => onComposerFocus?.(true)} onBlur={() => onComposerFocus?.(false)} maxLength={500} placeholder="メッセージを入力…" autoComplete="off" />
            <button type="submit" disabled={pending || !draft.trim()}><Send size={17} aria-hidden="true" /> <span>送信</span></button>
          </form>
        </div>
      </section>
    </div>
  )
}
