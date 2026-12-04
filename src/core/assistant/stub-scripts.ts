import type { AssistantScript } from '@/core/packs'

/**
 * Phase 0 stand-in. The real suggested questions come from each pack
 * (`pack.assistant`, taken from the PRD examples) and, for the group layer,
 * from Phase 2. These exist so the panel can be seen working end to end.
 */
export const STUB_UNIT_SCRIPTS: AssistantScript[] = [
  {
    id: 'stub-sales',
    question: 'How did sales compare with last week?',
    answer: 'Sales are 6% above last week. Friday and Saturday carried the increase; weekdays were flat.',
    period: 'Last 7 days against the 7 days before',
    sources: [
      { label: 'Last 7 days', value: '€48,210' },
      { label: 'Previous 7 days', value: '€45,480' },
    ],
    completeness: 'All seven days are imported. Today is partial.',
    reportPath: 'analytics',
  },
  {
    id: 'stub-costs',
    question: 'Which costs moved the most this month?',
    answer: 'Cost of goods rose 2.1 points as a share of revenue, mostly from one supplier price change. Labour is steady.',
    period: 'Month to date against the same days last month',
    sources: [
      { label: 'Cost of goods share', value: '31.4% (was 29.3%)' },
      { label: 'Labour cost share', value: '27.8% (was 27.6%)' },
    ],
    completeness: 'Supplier invoices are complete to yesterday.',
    reportPath: 'finance',
  },
  {
    id: 'stub-stock',
    question: 'Which items are running low?',
    answer: 'Four items are below their reorder point. One of them will run out before the next delivery at the current rate.',
    period: 'Stock on hand now, usage over the last 14 days',
    sources: [
      { label: 'Items below reorder point', value: '4' },
      { label: 'Next scheduled delivery', value: 'In 2 days' },
    ],
    completeness: 'Based on the last full stock count and imported sales since then.',
    reportPath: 'inventory',
  },
  {
    id: 'stub-tasks',
    question: 'What needs attention today?',
    answer: 'Three tasks are overdue and one checklist has not been started. Nothing is blocked.',
    period: 'Today',
    sources: [
      { label: 'Overdue tasks', value: '3' },
      { label: 'Checklists not started', value: '1' },
    ],
    completeness: 'Tasks are live sample data.',
    reportPath: 'tasks',
  },
]

export const STUB_GROUP_SCRIPTS: AssistantScript[] = [
  {
    id: 'stub-group-target',
    question: 'Which business unit is furthest behind target?',
    answer: 'One unit is 11% behind its revenue target for the month. The other eight are within 4% of theirs.',
    period: 'Month to date',
    sources: [
      { label: 'Units on or near target', value: '8 of 9' },
      { label: 'Largest gap', value: '11%' },
    ],
    completeness: 'One unit has an import gap of 3 hours today.',
    reportPath: 'compare',
  },
  {
    id: 'stub-group-exceptions',
    question: 'What is open across the group right now?',
    answer: 'Ten exceptions are open in six units. Three are critical: a failed import, an overdue temperature check and a room out of order.',
    period: 'Now',
    sources: [
      { label: 'Open exceptions', value: '10' },
      { label: 'Critical', value: '3' },
    ],
    completeness: 'Exceptions come from all nine units.',
    reportPath: 'exceptions',
  },
  {
    id: 'stub-group-labour',
    question: 'How does labour cost share compare across units?',
    answer: 'Labour cost share ranges from 24% to 34%. The cafes sit lowest and the hotel highest, as expected for their models.',
    period: 'Last 30 days',
    sources: [
      { label: 'Lowest', value: '24%' },
      { label: 'Highest', value: '34%' },
    ],
    completeness: 'Schedules are complete; actual hours are estimated from them.',
    reportPath: 'compare',
  },
  {
    id: 'stub-group-improved',
    question: 'Which unit improved most this month?',
    answer: 'One restaurant is up 9% on last month, helped by a fuller weekend book. Group revenue is up 3%.',
    period: 'Month to date against last month',
    sources: [
      { label: 'Best change', value: '+9%' },
      { label: 'Group change', value: '+3%' },
    ],
    completeness: 'All units imported to yesterday.',
    reportPath: '',
  },
]
