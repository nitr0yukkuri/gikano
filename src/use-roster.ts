import { useCallback, useEffect, useRef, useState } from 'react'
import type { CharacterId } from './characters'
import {
  BASE_CHARACTERS, chooseStarter, openLetter, grantQuizTicket, initialRoster, QUIZ_TICKET_GOAL, type Letter,
  isBaseCharacter, openRosterDb, readRoster, updateRoster, type BaseCharacterId, type Roster,
} from './roster'

type Status = 'loading' | 'ready' | 'unavailable'

export function useRoster({ existingUser, previousId, solved }: { existingUser: boolean; previousId: CharacterId; solved: number }) {
  const [status, setStatus] = useState<Status>(() => typeof indexedDB === 'undefined' ? 'unavailable' : 'loading')
  const [roster, setRoster] = useState<Roster | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dbRef = useRef<IDBDatabase | null>(null)
  const channelRef = useRef<BroadcastChannel | null>(null)
  const initialRef = useRef({ existingUser, previousId })

  const refresh = useCallback(async () => {
    if (!dbRef.current) return
    try {
      const latest = await readRoster(dbRef.current)
      if (latest) setRoster(latest)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '加入記録を読み取れませんでした。')
    }
  }, [])

  useEffect(() => {
    if (typeof indexedDB === 'undefined') return
    let alive = true
    openRosterDb().then(async (db) => {
      if (!alive) { db.close(); return }
      dbRef.current = db
      const { roster: initial } = await updateRoster(db, (current) => ({
        next: current ?? initialRoster(initialRef.current.existingUser, initialRef.current.previousId), result: undefined,
      }))
      if (!alive) return
      setRoster(initial)
      setStatus('ready')
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('gikano-roster')
        channel.onmessage = () => void refresh()
        channelRef.current = channel
      }
    }).catch((cause) => {
      if (!alive) return
      setStatus('unavailable')
      setError(cause instanceof Error ? cause.message : '加入記録を保存できません。')
    })
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      alive = false
      window.removeEventListener('focus', onFocus)
      channelRef.current?.close()
      channelRef.current = null
      dbRef.current?.close()
      dbRef.current = null
    }
  }, [refresh])

  const mutate = useCallback(async <T,>(change: (current: Roster) => { next: Roster; result: T }): Promise<T | null> => {
    const db = dbRef.current
    if (!db || busy) return null
    setBusy(true)
    setError('')
    try {
      const outcome = await updateRoster(db, (current) => {
        if (!current) throw new Error('加入記録を読み取れませんでした。')
        return change(current)
      })
      setRoster(outcome.roster)
      channelRef.current?.postMessage('changed')
      return outcome.result
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '加入記録を保存できませんでした。')
      return null
    } finally {
      setBusy(false)
    }
  }, [busy])

  useEffect(() => {
    if (status !== 'ready' || !roster?.starterId || roster.grants.quiz || roster.owned.length === BASE_CHARACTERS.length || solved < QUIZ_TICKET_GOAL || busy || error) return
    void mutate((current) => ({ next: grantQuizTicket(current, solved), result: true }))
  }, [status, roster, solved, busy, mutate, error])

  return {
    status, roster, busy, error,
    isOwned: (id: CharacterId) => status === 'unavailable' || !isBaseCharacter(id) || Boolean(roster?.owned.includes(id)),
    chooseStarter: (id: BaseCharacterId) => mutate((current) => ({ next: chooseStarter(current, id), result: true })),
    open: (letter: Letter) => mutate((current) => ({
      next: openLetter(current, letter, solved, new Date().toISOString()), result: true,
    })),
    dismissReveal: (letter: Letter) => mutate((current) => {
      if (current.pendingReveal !== letter.id || current.festival.includes(letter.id) !== letter.festival) {
        throw new Error('ほかのタブで手紙が更新されました。')
      }
      return { next: { ...current, pendingReveal: null }, result: true }
    }),
  }
}
