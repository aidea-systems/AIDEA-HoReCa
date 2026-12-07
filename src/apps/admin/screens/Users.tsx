import { useQuery } from '@tanstack/react-query'
import { Smartphone } from 'lucide-react'
import { useState } from 'react'

import { ADMIN_SCREEN_LABELS, describeGrant, GROUP_SCREEN_LABELS, grantReach, ROLE_TEMPLATES, roleById, type RoleTemplate } from '@/core/access'
import { useOrg } from '@/core/context'
import { DataTable, EmptyState, PageHeader, RecordDrawer, StatusChip, SummaryFacts, type DataTableColumn } from '@/design/patterns'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design/ui/tabs'
import { listUsers, type UserAccountView } from '@/data/repositories'

/** "front-desk" becomes "Front desk". Module and data-category slugs have no other names yet. */
const words = (slug: string) => {
  const text = slug.replace(/-/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const listOf = (values: readonly string[] | '*', all: string) => (values === '*' ? all : values.map(words).join(', '))
const countOf = (values: readonly string[] | '*', all: string, one: string) => (values === '*' ? all : `${values.length} ${values.length === 1 ? one : `${one}s`}`)
const kindLabel = (role: RoleTemplate) => (role.kind === 'platform' ? 'Platform' : 'Industry')

function Detail({ label, children }: { label: string; children: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-base text-foreground">{children}</dd>
    </div>
  )
}

/**
 * Users and roles (spec 8.8): every user with their grants as "role at place",
 * and the role templates, platform and industry. Read-only in this demo: there
 * is no real authentication, so nobody can be invited.
 */
export function Users() {
  const org = useOrg()
  const users = useQuery({ queryKey: ['users'], queryFn: listUsers })
  const [userId, setUserId] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<string | null>(null)

  const placeName = (nodeId: string) => org.byId.get(nodeId)?.name ?? 'Unknown place'
  const grantsOf = (user: UserAccountView) => user.grants.map((grant) => describeGrant(grant, placeName(grant.at)))
  const rows = users.data ?? []
  const user = rows.find((entry) => entry.id === userId)
  const role = roleId ? roleById(roleId) : undefined
  const holdersOf = (id: string) => rows.filter((entry) => entry.grants.some((grant) => grant.roleId === id))
  const rolesInUse = ROLE_TEMPLATES.filter((entry) => holdersOf(entry.id).length > 0)

  const userColumns: DataTableColumn<UserAccountView>[] = [
    {
      id: 'name',
      header: 'Person',
      sortValue: (entry) => entry.name,
      cell: (entry) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium text-foreground">{entry.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{entry.persona}</span>
        </span>
      ),
    },
    {
      id: 'grants',
      header: 'Role at place',
      cell: (entry) => (
        <span className="block whitespace-normal">
          {grantsOf(entry).map((grant) => (
            <span key={grant} className="block">
              {grant}
            </span>
          ))}
        </span>
      ),
    },
    {
      id: 'position',
      header: 'Position',
      hideOnPhone: true,
      cell: (entry) =>
        entry.external ? (
          <StatusChip label="External" />
        ) : entry.positions.length > 0 ? (
          <span className="text-muted-foreground">{entry.positions.map((position) => position.jobTitle).join(', ')}</span>
        ) : (
          <span className="text-muted-foreground">Group office</span>
        ),
    },
    {
      id: 'device',
      header: 'Works on',
      hideOnPhone: true,
      cell: (entry) => (entry.device === 'phone' ? <StatusChip label="Phone" icon={Smartphone} /> : <span className="text-muted-foreground">Any screen</span>),
    },
  ]

  const roleColumns: DataTableColumn<RoleTemplate>[] = [
    { id: 'role', header: 'Role', sortValue: (entry) => entry.label, cell: (entry) => <span className="font-medium text-foreground">{entry.label}</span> },
    { id: 'kind', header: 'Template', sortValue: kindLabel, cell: (entry) => <StatusChip label={kindLabel(entry)} tone={entry.kind === 'platform' ? 'accent' : 'neutral'} /> },
    { id: 'summary', header: 'What it is for', hideOnPhone: true, cell: (entry) => <span className="block max-w-xl whitespace-normal text-muted-foreground">{entry.summary}</span> },
    { id: 'modules', header: 'Modules', hideOnPhone: true, cell: (entry) => countOf(entry.modules, 'All', 'module') },
    { id: 'holders', header: 'Held by', align: 'right', hideOnPhone: true, sortValue: (entry) => holdersOf(entry.id).length, cell: (entry) => holdersOf(entry.id).length },
  ]

  const usersStatus = users.isPending ? 'loading' : users.isError ? 'error' : undefined

  return (
    <div data-slot="users" className="space-y-6">
      <PageHeader title={ADMIN_SCREEN_LABELS.users} context={`${org.root.name} · Administration`} />

      <Tabs defaultValue="users" className="gap-4">
        <TabsList>
          <TabsTrigger value="users" className="px-3">
            Users
          </TabsTrigger>
          <TabsTrigger value="roles" className="px-3">
            Role templates
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <DataTable
            label="Users"
            rows={rows}
            columns={userColumns}
            getRowId={(entry) => entry.id}
            searchText={(entry) => `${entry.name} ${entry.persona} ${grantsOf(entry).join(' ')}`}
            searchPlaceholder="Search people, roles or places"
            filters={[
              {
                id: 'role',
                label: 'Role',
                options: rolesInUse.map((entry) => ({ value: entry.id, label: entry.label })),
                matches: (entry, value) => entry.grants.some((grant) => grant.roleId === value),
              },
            ]}
            pageSize={12}
            status={usersStatus}
            error={{ title: 'The users could not be loaded', message: 'Nothing was lost. Try again to read the sample data.', onRetry: () => void users.refetch() }}
            empty={{ title: 'No users yet', description: 'People appear here once they are given a role at a place.' }}
            onRowClick={(entry) => setUserId(entry.id)}
            selectedRowId={userId ?? undefined}
          />
        </TabsContent>

        <TabsContent value="roles">
          <DataTable
            label="Role templates"
            rows={ROLE_TEMPLATES}
            columns={roleColumns}
            getRowId={(entry) => entry.id}
            filters={[
              {
                id: 'kind',
                label: 'Template',
                options: [
                  { value: 'platform', label: 'Platform' },
                  { value: 'industry', label: 'Industry' },
                ],
                matches: (entry, value) => entry.kind === value,
              },
            ]}
            pageSize={12}
            empty={{ title: 'No role templates', description: 'Role templates appear here once they are defined.' }}
            onRowClick={(entry) => setRoleId(entry.id)}
            selectedRowId={roleId ?? undefined}
          />
        </TabsContent>
      </Tabs>

      <RecordDrawer
        open={user !== undefined}
        onOpenChange={(open) => {
          if (!open) setUserId(null)
        }}
        title={user?.name ?? ''}
        subtitle={user?.persona}
        chip={user?.external ? <StatusChip label="External" /> : undefined}
        summary={
          user ? (
            <SummaryFacts
              facts={[
                { label: 'Demo persona', value: user.persona },
                { label: 'Works on', value: user.device === 'phone' ? 'Phone' : 'Any screen' },
                { label: 'Grants', value: user.grants.length },
                { label: 'On the payroll', value: user.external ? 'No, external' : user.positions.length > 0 ? 'Yes' : 'Group office' },
              ]}
            />
          ) : undefined
        }
        tabs={
          user
            ? [
                {
                  id: 'access',
                  label: 'Access',
                  content: (
                    <ul className="divide-y divide-border">
                      {user.grants.map((grant) => {
                        const place = org.byId.get(grant.at)
                        return (
                          <li key={`${grant.roleId}:${grant.at}`} className="space-y-0.5 py-2.5">
                            <p className="text-base font-medium text-foreground">{describeGrant(grant, placeName(grant.at))}</p>
                            <p className="text-sm text-muted-foreground">
                              {place ? `${grantReach(grant, place.kind)}. ` : ''}
                              {roleById(grant.roleId)?.summary ?? ''}
                            </p>
                          </li>
                        )
                      })}
                    </ul>
                  ),
                },
                {
                  id: 'positions',
                  label: 'Positions',
                  content:
                    user.positions.length === 0 ? (
                      <EmptyState size="sm" title="No position in a unit" description={user.external ? 'An external promoter is not an employee.' : 'This person works at group level.'} />
                    ) : (
                      <ul className="divide-y divide-border">
                        {user.positions.map((position) => (
                          <li key={`${position.unitId}:${position.jobTitle}`} className="py-2.5">
                            <p className="text-base text-foreground">{position.jobTitle}</p>
                            <p className="text-sm text-muted-foreground">
                              {position.department} · {placeName(position.unitId)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    ),
                },
              ]
            : []
        }
      />

      <RecordDrawer
        open={role !== undefined}
        onOpenChange={(open) => {
          if (!open) setRoleId(null)
        }}
        title={role?.label ?? ''}
        subtitle={role ? `${kindLabel(role)} role template` : undefined}
        chip={role ? <StatusChip label={kindLabel(role)} tone={role.kind === 'platform' ? 'accent' : 'neutral'} /> : undefined}
        summary={
          role ? (
            <div className="space-y-3">
              <p className="text-base text-foreground">{role.summary}</p>
              <dl className="space-y-3">
                <Detail label="Modules">{listOf(role.modules, 'Every module of the unit')}</Detail>
                <Detail label="Data categories">{listOf(role.categories, 'Every kind of data')}</Detail>
                <Detail label="May">{listOf(role.actions, 'View, create, edit, approve and manage')}</Detail>
                <Detail label="Group layer">{role.group?.length ? role.group.map((screen) => GROUP_SCREEN_LABELS[screen]).join(', ') : 'No group screens'}</Detail>
                <Detail label="Administration">{role.admin?.length ? role.admin.map((screen) => ADMIN_SCREEN_LABELS[screen]).join(', ') : 'No administration screens'}</Detail>
              </dl>
            </div>
          ) : undefined
        }
        tabs={
          role
            ? [
                {
                  id: 'holders',
                  label: 'Held by',
                  content:
                    holdersOf(role.id).length === 0 ? (
                      <EmptyState size="sm" title="Nobody holds this role" description="No user of the sample organization has been granted it." />
                    ) : (
                      <ul className="divide-y divide-border">
                        {holdersOf(role.id).map((holder) => (
                          <li key={holder.id} className="py-2.5">
                            <p className="text-base text-foreground">{holder.name}</p>
                            <p className="text-sm text-muted-foreground">
                              {holder.grants
                                .filter((grant) => grant.roleId === role.id)
                                .map((grant) => describeGrant(grant, placeName(grant.at)))
                                .join('; ')}
                            </p>
                          </li>
                        ))}
                      </ul>
                    ),
                },
              ]
            : []
        }
      />
    </div>
  )
}
