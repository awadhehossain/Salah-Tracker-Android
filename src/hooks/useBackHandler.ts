import { useEffect, useRef } from 'react'
import { pushBackHandler } from '../lib/backButton'

/** While `active`, Android's back button calls `onBack` instead of leaving the app. */
export function useBackHandler(active: boolean, onBack: () => void) {
  const ref = useRef(onBack)
  useEffect(() => {
    ref.current = onBack
  })
  useEffect(() => {
    if (!active) return
    return pushBackHandler(() => ref.current())
  }, [active])
}
