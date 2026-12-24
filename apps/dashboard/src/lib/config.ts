// Base URL of the attendee check-in site (apps/web). Override with VITE_WEB_URL.
export const WEB_URL: string =
	import.meta.env.VITE_WEB_URL ?? (import.meta.env.DEV ? 'http://localhost:4321' : 'https://checkpad.app');

/** "checkpad.app", shown before the slug in link fields. */
export const WEB_HOST = new URL(WEB_URL).host;

/** The organiser guide on the website, linked from the account menu and the phone More sheet. */
export const GUIDE_URL = `${WEB_URL.replace(/\/$/, '')}/docs`;

/** The guide's page on importing: each platform's export, and what an import does. */
export const IMPORT_GUIDE_URL = `${GUIDE_URL}/import-attendees`;

export function checkInUrl(eventSlug: string) {
	return `${WEB_URL.replace(/\/$/, '')}/${eventSlug}`;
}
