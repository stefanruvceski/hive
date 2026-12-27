const listLimit = 3;

/** "Run", "Run and Read", "Run, Read and Stretch", "Run, Read, Stretch and 3 more". */
export function naturalList(names: readonly string[]): string {
  if (names.length <= listLimit) {
    return names.length < 2
      ? (names[0] ?? '')
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }
  return `${names.slice(0, listLimit).join(', ')} and ${names.length - listLimit} more`;
}
