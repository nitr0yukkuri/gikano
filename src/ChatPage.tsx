import { useState, type CSSProperties, type FormEvent, type RefObject } from 'react'
import { ChevronRight, Heart, MessageCircle, Puzzle, Scan, ScrollText, Send, Sparkles } from 'lucide-react'
import type { Outfit } from './types'
import type { Character } from './characters'
import type { useConversation } from './use-conversation'
import type { useDialogueReveal } from './use-dialogue-reveal'
import { CharacterStage, type StageAvatarProps } from './CharacterStage'
import { MessageText } from './MessageText'
import type { MemoryCard } from './use-memories'
import type { useQuiz } from './use-quiz'
import { codeLines } from './quiz'

type Props = {
  active: Character
  outfit: Outfit
  relationshipLabel: string
  conversation: ReturnType<typeof useConversation>
  reveal: ReturnType<typeof useDialogueReveal>
  endRef: RefObject<HTMLDivElement | null>
  chatPinnedRef: RefObject<boolean>
  onChangeCharacter: () => void
  avatar?: StageAvatarProps
  onComposerFocus?: (focused: boolean) => void
  memories?: number[]
  memoryCard?: MemoryCard | null
  quiz?: ReturnType<typeof useQuiz>
}

export function ChatPage({ active, outfit, relationshipLabel, conversation, reveal, endRef, chatPinnedRef, onChangeCharacter, avatar, onComposerFocus, memories, memoryCard, quiz }: Props) {
  const activeId = active.id
  const { conversations, affinities, errors, draft, pending, activeReveal, latestMessage, choices, setDraft, sendText } = conversation
  const hasUnvalidated = conversations[activeId].some((message) => message.pendingValidation)
  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (text) void sendText(text)
  }
  function chooseReply(choice: string) { void sendText(choice, 'choice') }
  // Novel-style window: show the latest exchange; earlier lines are in the log.
  const [logOpen, setLogOpen] = useState(false)
  const [fullBody, setFullBody] = useState(false)
  const messages = conversations[activeId]
  const lastUser = messages.map((message) => message.role).lastIndexOf('user')
  const firstCurrent = Math.max(0, lastUser)
  return (
    <div className={`conversation-layout conversation-layout--novel ${logOpen ? 'is-log-open' : ''} ${fullBody ? 'is-full-body' : ''}`} style={{ '--character-accent': active.accent } as CSSProperties}>
      <CharacterStage outfit={outfit} relationshipLabel={relationshipLabel} character={active} fullBody={fullBody} affinity={affinities[activeId]} avatar={avatar} memories={memories} memoryCard={memoryCard} />
      <button type="button" className="framing-toggle" aria-controls="conversation-panel" aria-expanded={!fullBody} onClick={() => setFullBody(value => !value)}>
        {fullBody ? <MessageCircle size={16} aria-hidden="true" /> : <Scan size={16} aria-hidden="true" />}
        {fullBody ? '会話に戻る' : outfit === 'usual' ? '全身を見る' : 'イラストを見る'}
      </button>
      <section id="conversation-panel" className="chat-panel" hidden={fullBody} aria-label={`${active.name}との会話`}>
        <header className="chat-header">
          <div className="chat-identity"><img src={active.image} alt="" /><div><span className="chat-overline"><Heart size={10} fill="currentColor" aria-hidden="true" /> ふたりの会話</span><h1>{active.name}</h1></div></div>
          <div className="chat-actions">
            {quiz?.available && <button type="button" className="quiz-toggle" disabled={!quiz.canStart} onClick={() => { setLogOpen(false); quiz.start() }}><Puzzle size={14} aria-hidden="true" /> クイズ</button>}
            <button type="button" className="log-toggle" aria-pressed={logOpen} onClick={() => { chatPinnedRef.current = true; setLogOpen((open) => !open) }}><ScrollText size={14} aria-hidden="true" /> {logOpen ? 'ログを閉じる' : 'ログ'}</button>
            <button className="change-character" onClick={onChangeCharacter}>相手を選ぶ <ChevronRight size={15} /></button>
          </div>
        </header>
        <div className="chat-messages" aria-label="会話の履歴" onScroll={(event) => {
          const element = event.currentTarget
          chatPinnedRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48
        }}>
          <div className="conversation-start"><span /> <Heart size={11} aria-hidden="true" /> ふたりの時間 <span /></div>
          {conversations[activeId].map((message, index) => (
            <div key={`${index}-${message.role}`} className={`message message--${message.role}${index < firstCurrent ? ' message--past' : ''}${index === messages.length - 1 ? ' message--latest' : ''}${message.event ? ' message--event' : ''}`}>
              {message.role === 'character' && <img className="message-avatar" src={active.image} alt="" />}
              <div className="message-body">
                <span className="message-name">{message.role === 'character' ? active.name : 'あなた'}</span>
                {message.event && <span className="message-event"><Sparkles size={11} aria-hidden="true" /> 思い出「{message.event}」</span>}
                {message.quiz && <span className="message-quiz"><Puzzle size={11} aria-hidden="true" /> クイズ</span>}
                {message.quizResult && <span className={`message-quiz-result message-quiz-result--${message.quizResult}`}>{message.quizResult === 'correct' ? '◎ 正解' : '△ おしい'}</span>}
                <p className={activeReveal?.messageIndex === index && reveal.isRevealing ? 'is-revealing' : undefined} aria-hidden={activeReveal?.messageIndex === index && reveal.isRevealing || undefined} onClick={activeReveal?.messageIndex === index && reveal.isRevealing ? reveal.showAll : undefined}><MessageText text={message.text} shown={activeReveal?.messageIndex === index && reveal.isRevealing ? reveal.text.length : undefined} /></p>
                {message.pendingValidation && <span className="message-unsaved">未保存</span>}
                {activeReveal?.messageIndex === index && reveal.isRevealing && <button type="button" className="reveal-all" onClick={reveal.showAll}>すべて表示</button>}
              </div>
            </div>
          ))}
          {quiz?.current && !pending && !(activeReveal && reveal.isRevealing) && (() => {
            const current = quiz.current
            const rewardNote = <span>{quiz.rewardsLeft > 0 ? `正解で好感度 +${quiz.reward}（今日あと ${quiz.rewardsLeft} 回）` : '今日の好感度ボーナスは終わり（練習はできます）'}</span>
            if (current.kind === 'spot') return <div className="quiz-lines" aria-label="クイズの答え">
              <p>あやしい行をタップ {rewardNote}</p>
              <ol className="quiz-code" data-language={current.language}>
                {codeLines(current).map((line, lineIndex) => <li key={lineIndex}>{line.trim()
                  ? <button type="button" onClick={() => quiz.answer(lineIndex)} aria-label={`${lineIndex + 1} 行目: ${line.trim()}`}><span className="quiz-code-number" aria-hidden="true">{lineIndex + 1}</span><code>{line}</code></button>
                  : <span className="quiz-code-blank"><span className="quiz-code-number" aria-hidden="true">{lineIndex + 1}</span></span>}</li>)}
              </ol>
            </div>
            return <div className="reply-choices quiz-options" aria-label="クイズの答え">
              <p>答えを選ぶ {rewardNote}</p>
              {(current.options ?? []).map((option, optionIndex) => <button key={option} type="button" onClick={() => quiz.answer(optionIndex)}><span aria-hidden="true">{'ABCD'[optionIndex]}</span><MessageText text={option} /></button>)}
            </div>
          })()}
          {choices.length > 0 && !quiz?.current && <div className="reply-choices" aria-label="返事の選択肢">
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
