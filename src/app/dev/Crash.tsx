/** /dev/crash — throws on purpose, to show the error boundary keeps the shell alive. Removed with /dev in Phase 7. */
export function Crash(): never {
  throw new Error('Deliberate error from /dev/crash')
}
