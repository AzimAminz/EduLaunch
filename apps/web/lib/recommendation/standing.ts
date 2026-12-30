/**
 * Where a student stands, as it is worded on screen. The service answers eligible, almost or not_yet; when it could
 * check Syarat Am only (Diploma, DVM and DKM holders: the official source lists no Syarat Khas for them), "eligible"
 * is shown as general_only, so nobody reads it as "you can enter Medicine".
 */
export type Standing = 'eligible' | 'general_only' | 'almost' | 'not_yet';

export const standingOf = (status: Exclude<Standing, 'general_only'>, generalOnly: boolean): Standing => (status === 'eligible' && generalOnly ? 'general_only' : status);
