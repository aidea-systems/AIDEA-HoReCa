import { zodResolver } from '@hookform/resolvers/zod'
import { ChevronRight, UsersRound } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'

import { usePersonasQuery, useSessionStore } from '@/core/access'
import { EmptyState, ErrorState, LoadingRegion, Skeleton } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { Label } from '@/design/ui/label'

import { PersonaSummary } from '../shell/PersonaSummary'
import { SampleDataBadge } from '../shell/TopBar'

/** Sign-in accepts any input (spec 6): nothing is checked, because there is nothing to check it against. */
const credentials = z.object({ email: z.string(), password: z.string() })
type Credentials = z.infer<typeof credentials>

/**
 * Sign in (spec 8.1): the wordmark, an email and password form, and the
 * "Continue as" persona list. There is no real authentication (spec 2.2): the
 * form opens the first persona, and the list opens the one that is chosen.
 */
export function SignIn() {
  const personas = usePersonasQuery()
  const setPersona = useSessionStore((state) => state.setPersona)
  const navigate = useNavigate()
  const form = useForm<Credentials>({ resolver: zodResolver(credentials), defaultValues: { email: '', password: '' } })

  const continueAs = (personaId: string) => {
    setPersona(personaId)
    // "/" sends each persona to where the spec says they land (section 6).
    void navigate('/')
  }

  const first = personas.data?.[0]
  const submit = form.handleSubmit(() => {
    if (first) continueAs(first.id)
  })

  return (
    <main data-slot="sign-in" className="flex min-h-dvh flex-col items-center bg-background px-4 py-10 md:justify-center">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-2xl font-semibold tracking-tight text-foreground">
            AIDEA <span className="font-normal text-muted-foreground">HoReCa</span>
          </p>
          <SampleDataBadge />
        </div>

        <section aria-labelledby="sign-in-title" className="space-y-4 rounded-lg border border-border bg-surface p-6">
          <div className="space-y-1">
            <h1 id="sign-in-title" className="text-xl font-semibold tracking-tight text-foreground">
              Sign in
            </h1>
            <p className="text-sm text-muted-foreground">
              This demo has no real sign-in. Any email and password open it{first ? ` as the ${first.label}` : ''}.
            </p>
          </div>
          <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="sign-in-email">Email</Label>
              <Input id="sign-in-email" type="email" autoComplete="username" className="max-md:h-11" {...form.register('email')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sign-in-password">Password</Label>
              <Input id="sign-in-password" type="password" autoComplete="current-password" className="max-md:h-11" {...form.register('password')} />
            </div>
            <Button type="submit" size="lg" className="w-full max-md:h-11" disabled={!first}>
              Sign in
            </Button>
          </form>
        </section>

        <section aria-labelledby="continue-as-title" className="rounded-lg border border-border bg-surface">
          <div className="space-y-1 border-b border-border px-6 py-4">
            <h2 id="continue-as-title" className="text-lg font-semibold text-foreground">
              Continue as
            </h2>
            <p className="text-sm text-muted-foreground">Each persona sees a different application. You can switch at any time from the user menu.</p>
          </div>
          {personas.isPending ? (
            <LoadingRegion label="Loading personas" className="space-y-3 px-6 py-4">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="space-y-1.5">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-3 w-56" />
                </div>
              ))}
            </LoadingRegion>
          ) : personas.isError ? (
            <ErrorState size="sm" title="The personas could not be loaded" message="Nothing was lost. Try again to read the sample data." onRetry={() => void personas.refetch()} />
          ) : personas.data.length === 0 ? (
            <EmptyState size="sm" icon={UsersRound} title="No personas to continue as" description="The sample data holds no users." />
          ) : (
            <ul aria-label="Personas" className="divide-y divide-border">
              {personas.data.map((persona) => (
                <li key={persona.id}>
                  <button
                    type="button"
                    data-persona={persona.id}
                    onClick={() => continueAs(persona.id)}
                    className="flex min-h-11 w-full items-center gap-3 px-6 py-2.5 text-left hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-offset-[-2px]"
                  >
                    <span className="min-w-0 flex-1">
                      <PersonaSummary persona={persona} withName />
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
