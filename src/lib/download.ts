export function downloadText(filename: string, text: string, type = 'application/json'): void {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Safari liest die Datei erst nach dem Klick; sofortiges Freigeben bricht den Download ab.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
