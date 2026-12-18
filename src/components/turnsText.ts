/** How many turns someone has had this scene, in words. */
export function turnsText(turns: number): string {
  if (turns === 0) return 'No turns yet'
  return turns === 1 ? '1 turn' : `${turns} turns`
}
