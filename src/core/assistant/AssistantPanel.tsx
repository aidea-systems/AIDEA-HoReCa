import { ArrowUpRight, Info, Send, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { unitHref, useAccess } from '@/core/access/useAccess'
import { useCurrentContext } from '@/core/context/current'
import type { AssistantScript } from '@/core/packs'
import { EmptyState, SkeletonText, StatusChip } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Input } from '@/design/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/design/ui/sheet'

import { STUB_GROUP_SCRIPTS, STUB_UNIT_SCRIPTS } from './stub-scripts'

type Message =
  | { id: number; from: 'user'; text: string }
  | { id: number; from: 'assistant'; script: AssistantScript; reportHref: string }
  | { id: number; from: 'assistant'; text: string }

const FREE_TEXT_REPLY = 'This demo answers the suggested questions only.'

/**
 * Right-side panel with scripted sample answers (spec 5.5). It offers up to
 * four suggested questions from the current pack. A question whose report the
 * persona may not open is not offered.
 */
export function AssistantPanel() {
  const context = useCurrentContext()
  const access = useAccess()
  const [open, setOpen] = useState(false)
  // One conversation per context: switching unit starts a fresh one and keeps the old.
  const [conversations, setConversations] = useState<Record<string, Message[]>>({})
  const [thinkingIn, setThinkingIn] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const nextId = useRef(1)
  const endRef = useRef<HTMLDivElement>(null)
  const contextKey = `${context.kind}:${context.node.id}`
  const messages = conversations[contextKey] ?? []
  const thinking = thinkingIn === contextKey

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, thinking])

  const inUnit = context.kind === 'unit'
  const scripts = inUnit ? (context.pack?.assistant.length ? context.pack.assistant : STUB_UNIT_SCRIPTS) : STUB_GROUP_SCRIPTS
  const suggestions = scripts
    .flatMap((script) => {
      if (inUnit) {
        return access.canOpenUnitPath(context.node.id, script.reportPath)
          ? [{ script, reportHref: unitHref(context.node.id, script.reportPath) }]
          : []
      }
      const screen = script.reportPath === '' ? 'portfolio' : script.reportPath
      if (screen !== 'portfolio' && screen !== 'compare' && screen !== 'exceptions') return []
      return access.canOpenGroup(screen) ? [{ script, reportHref: script.reportPath ? `/group/${script.reportPath}` : '/group' }] : []
    })
    .slice(0, 4)

  const append = (key: string, message: Message) =>
    setConversations((current) => ({ ...current, [key]: [...(current[key] ?? []), message] }))

  const reply = (message: Message, userText: string) => {
    const key = contextKey
    append(key, { id: nextId.current++, from: 'user', text: userText })
    setThinkingIn(key)
    window.setTimeout(() => {
      append(key, message)
      setThinkingIn((current) => (current === key ? null : current))
    }, 450)
  }

  const ask = (script: AssistantScript, reportHref: string) =>
    reply({ id: nextId.current++, from: 'assistant', script, reportHref }, script.question)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const text = draft.trim()
    if (!text || thinking) return
    setDraft('')
    reply({ id: nextId.current++, from: 'assistant', text: FREE_TEXT_REPLY }, text)
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label="AI assistant" data-slot="assistant-trigger" className="max-md:size-11">
          <Sparkles aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" data-slot="assistant-panel" className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[420px]">
        <SheetHeader className="border-b border-border pr-12">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="text-lg font-semibold">AI assistant</SheetTitle>
            <StatusChip label="Sample answers" icon={Info} />
          </div>
          <SheetDescription>
            {context.node.name}
            {context.pack ? ` · ${context.pack.label}` : ''}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
          {messages.map((message) =>
            message.from === 'user' ? (
              <p key={message.id} className="ml-auto w-fit max-w-[85%] rounded-lg bg-primary-soft px-3 py-2 text-base text-foreground">
                {message.text}
              </p>
            ) : 'script' in message ? (
              <article key={message.id} className="space-y-3 rounded-lg border border-border bg-surface p-3">
                <p className="text-base text-foreground">{message.script.answer}</p>
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Reporting period</dt>
                    <dd className="text-foreground">{message.script.period}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Source figures</dt>
                    <dd>
                      <ul>
                        {message.script.sources.map((source) => (
                          <li key={source.label} className="flex justify-between gap-3 text-foreground">
                            <span>{source.label}</span>
                            <span className="font-medium">{source.value}</span>
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Completeness</dt>
                    <dd className="text-foreground">{message.script.completeness}</dd>
                  </div>
                </dl>
                <Link
                  to={message.reportHref}
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  Open report
                  <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </article>
            ) : (
              <p key={message.id} className="rounded-lg border border-border bg-surface p-3 text-base text-foreground">
                {message.text}
              </p>
            ),
          )}
          {thinking ? (
            <div role="status" aria-busy="true" className="rounded-lg border border-border bg-surface p-3">
              <span className="sr-only">Preparing a sample answer</span>
              <SkeletonText lines={3} />
            </div>
          ) : null}

          {suggestions.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Suggested questions</p>
              <ul className="space-y-1.5">
                {suggestions.map(({ script, reportHref }) => (
                  <li key={script.id}>
                    <button
                      type="button"
                      disabled={thinking}
                      onClick={() => ask(script, reportHref)}
                      className="flex min-h-9 w-full items-center rounded-lg border border-border bg-surface px-3 py-1.5 text-left text-sm text-foreground hover:bg-surface-muted disabled:opacity-50 max-md:min-h-11"
                    >
                      {script.question}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : messages.length === 0 ? (
            <EmptyState
              size="sm"
              icon={Sparkles}
              title="No suggested questions here"
              description="There are no sample answers for your role in this area."
            />
          ) : null}
          <div ref={endRef} />
        </div>

        <form onSubmit={submit} className="flex items-center gap-2 border-t border-border p-3">
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask a question"
            aria-label="Ask the assistant"
            className="max-md:h-11"
          />
          <Button type="submit" size="icon" aria-label="Send" disabled={!draft.trim() || thinking} className="max-md:size-11">
            <Send aria-hidden />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}
