import { useId } from 'react'

import { Label } from '@/design/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/design/ui/select'

import { eventOption } from '../lib/events'

/** The event a nightclub screen shows: guest lists, VIP tables, ticketing. The choice lives in the address (`?event=`). */
export function EventSelect({ events, value, onChange }: { events: { id: string; name: string; businessDate: Date }[]; value?: string; onChange: (eventId: string) => void }) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Event</Label>
      <Select value={value ?? ''} onValueChange={onChange} disabled={events.length === 0}>
        <SelectTrigger id={id} className="w-full sm:w-96 max-md:h-11">
          <SelectValue placeholder="Loading events" />
        </SelectTrigger>
        <SelectContent>
          {events.map((event) => (
            <SelectItem key={event.id} value={event.id}>
              {eventOption(event)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
