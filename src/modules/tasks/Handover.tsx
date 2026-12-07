import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Check, MessageSquarePlus } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { formatDateTime } from '@/core/format'
import { EmptyState, ErrorState, LoadingRegion, SkeletonRows, StatusChip } from '@/design/patterns'
import { Button } from '@/design/ui/button'
import { Textarea } from '@/design/ui/textarea'
import { acknowledgeHandover, addHandover, type HandoverView } from '@/data/repositories'

import { Field, FormDialog, SelectField, actionMessage, useUnit } from '../shared'

/** Shift handover: what the next shift needs to know, newest first, and whether it was read. */
export function Handover({ notes, onWrite }: { notes: { data?: HandoverView[]; isPending: boolean; isError: boolean; refetch: () => unknown }; onWrite?: () => void }) {
  const { may, userName } = useUnit()
  const acknowledge = useMutation({
    mutationFn: (noteId: string) => acknowledgeHandover(noteId, userName),
    onSuccess: () => toast.success('Marked as read'),
    onError: (error) => toast.error(actionMessage(error)),
  })
  const write = onWrite ? (
    <Button variant="outline" onClick={onWrite} className="max-md:h-11">
      <MessageSquarePlus aria-hidden />
      Write a handover note
    </Button>
  ) : undefined

  if (notes.isPending) {
    return (
      <LoadingRegion label="Loading handover notes" className="rounded-lg border border-border bg-surface">
        <SkeletonRows rows={3} />
      </LoadingRegion>
    )
  }
  if (notes.isError) return <ErrorState title="The handover notes could not be loaded" message="Nothing was lost. Try again to read the sample data." onRetry={() => void notes.refetch()} />
  if (!notes.data || notes.data.length === 0) return <EmptyState title="No handover notes yet" description="A note tells the next shift what is still open." action={write} />

  return (
    <div data-slot="handover" className="space-y-3">
      {write ? <div className="flex justify-end">{write}</div> : null}
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {notes.data.map((note) => (
          <li key={note.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{note.shift} shift</span> · {note.by} · {formatDateTime(note.at)}
              </p>
              {note.acknowledgedBy ? (
                <StatusChip tone="good" label={`Read by ${note.acknowledgedBy}`} />
              ) : may('edit', 'tasks') ? (
                <Button variant="outline" size="sm" disabled={acknowledge.isPending} onClick={() => acknowledge.mutate(note.id)} className="max-md:h-11">
                  <Check aria-hidden />
                  Mark as read
                </Button>
              ) : (
                <StatusChip tone="warn" label="Not read yet" />
              )}
            </div>
            <p className="text-base whitespace-pre-line text-foreground">{note.text}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

const handoverSchema = z.object({ shift: z.string().min(1, 'Choose the shift that is ending.'), text: z.string().trim().min(5, 'Write what the next shift needs to know.').max(800, 'Keep the note under 800 characters.') })
type HandoverValues = z.infer<typeof handoverSchema>

export function HandoverDialog({ open, shifts, onOpenChange }: { open: boolean; shifts: string[]; onOpenChange: (open: boolean) => void }) {
  const { unitId, userName } = useUnit()
  const form = useForm<HandoverValues>({ resolver: zodResolver(handoverSchema), defaultValues: { shift: '', text: '' } })
  const errors = form.formState.errors
  const shift = useWatch({ control: form.control, name: 'shift' })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Write a handover note"
      description="The note is shown to the next shift until someone marks it as read."
      submitLabel="Save note"
      form={form}
      onSubmit={async (values) => {
        await addHandover({ unitId, shift: values.shift, text: values.text, by: userName })
        toast.success('Handover note saved')
      }}
    >
      <SelectField label="Shift that is ending" value={shift} onChange={(value) => form.setValue('shift', value, { shouldValidate: form.formState.isSubmitted })} options={shifts.map((shift) => ({ value: shift, label: shift }))} error={errors.shift?.message} />
      <Field label="What does the next shift need to know?" error={errors.text?.message}>
        {(control) => <Textarea {...control} rows={5} {...form.register('text')} />}
      </Field>
    </FormDialog>
  )
}
