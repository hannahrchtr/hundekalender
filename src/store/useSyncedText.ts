import { useState } from 'react'

/**
 * Textfeld, das Änderungen von einem anderen Handy übernimmt, aber nicht,
 * während hier gerade getippt wird. Ohne das würde ein veralteter Text beim
 * nächsten Tippen die fremde Änderung überschreiben.
 */
export function useSyncedText(saved: string) {
  const [text, setText] = useState(saved)
  const [seen, setSeen] = useState(saved)
  const [focused, setFocused] = useState(false)
  const [edited, setEdited] = useState(false)

  if (saved !== seen) {
    setSeen(saved)
    if (!focused || !edited) setText(saved)
  }

  return {
    text,
    edited,
    setText: (next: string) => { setText(next); setEdited(true) },
    onFocus: () => { setFocused(true); setEdited(false) },
    onBlur: () => setFocused(false),
  }
}
