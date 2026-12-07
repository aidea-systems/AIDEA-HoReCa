import { useQueryClient } from '@tanstack/react-query'
import { LogOut, Monitor, Moon, RotateCcw, Sun, UserRound } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { createAccess, personaById, usePersona, usePersonas, useSessionStore } from '@/core/access'
import { useOrg } from '@/core/context'
import { useDisabledModules } from '@/core/entitlements'
import { usePacks } from '@/core/packs'
import { useThemeStore, type ThemePreference } from '@/design/theme/theme'
import { Avatar, AvatarFallback } from '@/design/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/design/ui/dropdown-menu'
import { resetDemoData } from '@/data/repositories'

import { PersonaSummary } from './PersonaSummary'

const THEMES: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

const initials = (name: string) =>
  name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')

/** User menu: persona switcher, theme, reset demo data (spec 5.1), and the way back to the sign-in screen. */
export function UserMenu() {
  const persona = usePersona()
  const personas = usePersonas()
  const disabled = useDisabledModules()
  const setPersona = useSessionStore((state) => state.setPersona)
  const signOut = useSessionStore((state) => state.signOut)
  const theme = useThemeStore((state) => state.preference)
  const setTheme = useThemeStore((state) => state.setPreference)
  const org = useOrg()
  const packs = usePacks()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const switchPersona = (id: string) => {
    if (id === persona.id) return
    const next = personaById(personas, id)
    setPersona(next.id)
    // Each persona starts where the spec says they land (section 6).
    void navigate(createAccess(next, org, packs, disabled).home())
  }

  const reset = async () => {
    // Restores the seed: demo actions and switched-off modules are gone.
    await resetDemoData()
    await queryClient.invalidateQueries()
    toast.success('Demo data restored')
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-slot="user-menu-trigger"
          aria-label={`User menu: ${persona.name}, ${persona.label}`}
          className="flex size-9 shrink-0 items-center justify-center rounded-full max-md:size-11"
        >
          <Avatar className="size-8">
            <AvatarFallback className="bg-surface-muted text-xs font-medium text-foreground">{initials(persona.name)}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="space-y-0.5 font-normal">
          <p className="text-sm font-medium text-foreground">{persona.name}</p>
          <p className="text-xs text-muted-foreground" data-slot="persona-label">
            {persona.label}
          </p>
          <p className="text-xs text-muted-foreground">{persona.summary}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <UserRound aria-hidden />
              Switch persona
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-[min(70vh,30rem)] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto">
              <DropdownMenuRadioGroup value={persona.id} onValueChange={switchPersona}>
                {personas.map((entry) => (
                  <DropdownMenuRadioItem key={entry.id} value={entry.id} className="items-start max-md:min-h-11">
                    <PersonaSummary persona={entry} />
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as ThemePreference)}>
          {THEMES.map((entry) => (
            <DropdownMenuRadioItem key={entry.value} value={entry.value} className="max-md:min-h-11">
              <entry.icon aria-hidden />
              {entry.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void reset()} className="max-md:min-h-11">
          <RotateCcw aria-hidden />
          Reset demo data
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            // Back to the sign-in screen. Demo data is kept: only the persona is forgotten.
            signOut()
            void navigate('/login')
          }}
          className="max-md:min-h-11"
        >
          <LogOut aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
