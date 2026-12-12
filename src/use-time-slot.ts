import { useEffect, useState } from 'react'
import { timeSlot, type TimeSlot } from './greetings'

/** Morning, day, evening or night, updated each minute. */
export function useTimeSlot(): TimeSlot {
  const [slot, setSlot] = useState(() => timeSlot())
  useEffect(() => {
    const timer = window.setInterval(() => setSlot(timeSlot()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return slot
}
