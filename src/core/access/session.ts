import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { personaById, usePersonas } from './personas'
import type { Persona } from './types'

interface SessionState {
  /** null until someone signs in. The shell sends them to the sign-in screen. */
  personaId: string | null
  /** Signing in and switching persona are the same thing here: no real authentication exists (spec 2.2). */
  setPersona: (personaId: string) => void
  signOut: () => void
}

/** Who the presenter is signed in as. Kept in the browser, so a reload stays signed in. */
export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      personaId: null,
      setPersona: (personaId) => set({ personaId }),
      signOut: () => set({ personaId: null }),
    }),
    { name: 'aidea-session' },
  ),
)

/** Has anyone signed in? */
export const useSignedIn = () => useSessionStore((state) => state.personaId !== null)

export function usePersona(): Persona {
  const personas = usePersonas()
  return personaById(personas, useSessionStore((state) => state.personaId))
}
