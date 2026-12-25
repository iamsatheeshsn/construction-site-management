// Kept apart from session.ts so the proxy does not load the database.
// The browser only accepts a name with this prefix over HTTPS, and for this site alone.
export const COOKIE = "__Host-cf_session";
