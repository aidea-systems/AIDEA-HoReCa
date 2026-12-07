import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { formatNumber } from '@/core/format'
import { Input } from '@/design/ui/input'
import { addGuestListEntry, type GuestListView } from '@/data/repositories'
import { Field, FormDialog, SelectField, toNumber, useUnit, wholeNumber } from '@/modules/shared'

const guestSchema = z.object({
  listId: z.string().min(1, 'Choose the list.'),
  name: z.string().trim().min(2, 'Enter the name of the guest.'),
  plusOnes: wholeNumber(0, 5, 'A guest may bring up to five people.'),
})
type GuestValues = z.infer<typeof guestSchema>

/**
 * Puts a name on an open guest list: a list owner on Guest lists, a promoter
 * on their own list. A promoter's request carries who they are, so a list of
 * anyone else is refused. Mount it while open: each opening starts empty.
 */
export function AddGuestDialog({ lists, defaultListId, promoterUserId, onClose }: { lists: GuestListView[]; defaultListId?: string; promoterUserId?: string; onClose: () => void }) {
  const { userName } = useUnit()
  const form = useForm<GuestValues>({ resolver: zodResolver(guestSchema), defaultValues: { listId: defaultListId ?? (lists.length === 1 ? lists[0].id : ''), name: '', plusOnes: '0' } })
  const listId = useWatch({ control: form.control, name: 'listId' })
  const errors = form.formState.errors

  return (
    <FormDialog
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={promoterUserId ? 'Register a guest' : 'Add a guest'}
      description="The name goes on a list of the night. A name on a list is not admission: the door decides."
      submitLabel={promoterUserId ? 'Register guest' : 'Add guest'}
      form={form}
      onSubmit={async (values) => {
        const entry = await addGuestListEntry({ listId: values.listId, name: values.name, plusOnes: toNumber(values.plusOnes), by: userName, promoterUserId })
        toast.success(`${entry.name} is on ${entry.listName}`)
      }}
    >
      <SelectField
        label="List"
        value={listId}
        onChange={(value) => form.setValue('listId', value, { shouldValidate: true })}
        options={lists.map((list) => ({ value: list.id, label: `${list.name} · ${formatNumber(list.registered)} of ${formatNumber(list.capacity)}` }))}
        error={errors.listId?.message}
        placeholder="Choose a list"
      />
      <Field label="Name" error={errors.name?.message}>
        {(control) => <Input {...control} autoComplete="off" className="max-md:h-11" {...form.register('name')} />}
      </Field>
      <Field label="Plus-ones" hint="Up to five people with the guest." error={errors.plusOnes?.message}>
        {(control) => <Input {...control} inputMode="numeric" className="w-28 max-md:h-11" {...form.register('plusOnes')} />}
      </Field>
    </FormDialog>
  )
}
