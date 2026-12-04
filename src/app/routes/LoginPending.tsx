import { Link } from 'react-router'

import { Button } from '@/design/ui/button'

import { NotBuiltYet } from '../pages/NotBuiltYet'

/** /login exists as a route (spec 5.4). The sign-in screen itself is Phase 2. */
export function LoginPending() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center bg-background p-6">
      <NotBuiltYet title="Sign in" context="AIDEA HoReCa" phase={2}>
        <Button asChild className="w-fit">
          <Link to="/">Continue to the application</Link>
        </Button>
      </NotBuiltYet>
    </div>
  )
}
