import { useEffect, useState } from 'react'
import { timeSlot } from './greetings'
import { localDay } from './quiz'

function schoolTime() {
  const now = new Date()
  return { slot: timeSlot(now), day: localDay(now) }
}

/** Refresh at a time-slot change or local midnight, including after sleep. */
export function useTimeSlot() {
  const [time, setTime] = useState(schoolTime)
  useEffect(() => {
    function refresh() {
      const next = schoolTime()
      setTime(previous => previous.day === next.day && previous.slot === next.slot ? previous : next)
    }
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return time
}
