/**
 * Compares the current list of linked ids with the wanted list.
 * Returns which ids must be added and which must be removed.
 * Duplicates in the input are ignored.
 */
export function diffIds(
  current: readonly string[],
  wanted: readonly string[]
): { toAdd: string[]; toRemove: string[] } {
  const currentSet = new Set(current);
  const wantedSet = new Set(wanted);
  return {
    toAdd: [...wantedSet].filter((id) => !currentSet.has(id)),
    toRemove: [...currentSet].filter((id) => !wantedSet.has(id)),
  };
}
