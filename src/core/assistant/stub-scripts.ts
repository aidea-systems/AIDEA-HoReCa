import type { AssistantScript } from '@/core/packs'

/**
 * Phase 0 stand-in for a unit whose pack has no questions yet. The real ones
 * come from each pack (`pack.assistant`, taken from the PRD examples) as the
 * industry applications are built. The group layer has its own, read from the
 * sample data (`listGroupAssistantAnswers`).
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
