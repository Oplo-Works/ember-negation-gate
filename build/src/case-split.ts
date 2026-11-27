// Pre-committed deterministic 25/25 stratified split across the 50 synthetic
// cases (locked on Day 2 before any Day-3 measurement). Stratified by
// (category, expected.warranted, id) alternating 0/1 so both halves span all
// 11 clinical categories.
//
// TUNING_CASES: used on Day 2 for development and sanity checks.
// HELD_OUT_CASES: locked until Day 3 measurement; never tuned against.

export const TUNING_CASES: readonly string[] = [
  'case-001',
  'case-003',
  'case-005',
  'case-008',
  'case-010',
  'case-014',
  'case-016',
  'case-017',
  'case-018',
  'case-019',
  'case-021',
  'case-024',
  'case-025',
  'case-026',
  'case-031',
  'case-036',
  'case-037',
  'case-041',
  'case-043',
  'case-044',
  'case-045',
  'case-046',
  'case-048',
  'case-049',
  'case-050',
];

export const HELD_OUT_CASES: readonly string[] = [
  'case-002',
  'case-004',
  'case-006',
  'case-007',
  'case-009',
  'case-011',
  'case-012',
  'case-013',
  'case-015',
  'case-020',
  'case-022',
  'case-023',
  'case-027',
  'case-028',
  'case-029',
  'case-030',
  'case-032',
  'case-033',
  'case-034',
  'case-035',
  'case-038',
  'case-039',
  'case-040',
  'case-042',
  'case-047',
];

const TUNING_SET = new Set(TUNING_CASES);
const HELD_OUT_SET = new Set(HELD_OUT_CASES);

export function isTuningCase(id: string): boolean {
  return TUNING_SET.has(id);
}

export function isHeldOutCase(id: string): boolean {
  return HELD_OUT_SET.has(id);
}
