import { delay, resetWorld, subscribeToWorld } from '../store'

/** "Reset demo data" (spec 7.1): throws every demo action away and restores the seed. */
export async function resetDemoData(): Promise<void> {
  await delay()
  resetWorld()
}

/**
 * Calls back after every demo action and after a reset. The application reads
 * its screens again, so every screen that shows a changed record follows (spec 7.5).
 */
export function onDemoDataChanged(listener: () => void): () => void {
  return subscribeToWorld(listener)
}
