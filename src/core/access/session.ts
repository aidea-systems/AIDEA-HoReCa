import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { personaById, usePersonas } from './personas'
import type { Persona } from './types'

interface SessionState {
  /** null until the presenter picks someone: the first persona is used. */
  personaId: string | null
  setPersona: (personaId: string) => void
}

/** Who the presenter is signed in as. No real authentication exists (spec 2.2). */
export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      personaId: null,
      setPersona: (personaId) => set({ personaId }),
    }),
    { name: 'aidea-session' },
  ),
)

export function usePersona(): Persona {
  const personas = usePersonas()
  return personaById(personas, useSessionStore((state) => state.personaId))
}
