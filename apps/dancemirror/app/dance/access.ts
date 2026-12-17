/**
 * Free vs unlocked. Practising and watching takes are free.
 * The one-time unlock is asked at the moment of value: saving a take to Photos,
 * or keeping more than one practice session.
 */
export const FREE_SESSION_LIMIT = 1

export function canKeepAnotherSession(sessionCount: number, unlocked: boolean): boolean {
  return unlocked || sessionCount < FREE_SESSION_LIMIT
}

export function canSaveTake(unlocked: boolean): boolean {
  return unlocked
}
