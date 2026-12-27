// Kept apart from registry.ts so code that needs only the groups (and tests that mock the
// registry) does not load every module's data hooks.

/** The groups Home starts with (docs/design/canvas/Main.dc.html). Users rename and reorder them (#31). */
export const defaultHomeGroups = [
  { id: 'money', name: 'Money' },
  { id: 'body-mind', name: 'Body & mind' },
  { id: 'creative', name: 'Creative' },
  { id: 'household', name: 'Household' },
] as const;

export type DefaultHomeGroupId = (typeof defaultHomeGroups)[number]['id'];
