// Cloud Functions for checkpad-app. Deployed with:
//   npx -y firebase-tools@latest deploy --only functions
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated, onDocumentDeleted, onDocumentWritten } from 'firebase-functions/firestore';
import { onRequest } from 'firebase-functions/https';
import { onSchedule } from 'firebase-functions/scheduler';
import { createHandler } from './api.js';
import { mailer, resendApiKey } from './email.js';
import { createEventPageHandler } from './eventPage.js';
import { tracked } from './monitoring.js';
import { sendInvite } from './organisers.js';
import { runCheckInSchedules } from './schedule.js';
import { cleanUpEvent, countChange } from './triggers.js';

initializeApp();
const db = getFirestore();

/**
 * The attendee check-in API (see api.ts for routes). Runs next to Firestore in Sydney.
 * Public, because attendees aren't signed in; the Hosting rewrite serves it at /api.
 * At most 10 instances, so a traffic spike or abuse can't run up the bill.
 */
export const api = onRequest(
	{ region: 'australia-southeast1', invoker: 'public', maxInstances: 10, memory: '256MiB', secrets: [resendApiKey] },
	createHandler(db, getAuth(), () => mailer(db)),
);

/**
 * Event links (/<slug>) with the event's name and date in the HTML, for link previews
 * (eventPage.ts). Every attendee opening a link comes through here, but Hosting's CDN keeps
 * each page for a few minutes, so it's capped like the API.
 */
export const eventPage = onRequest(
	{ region: 'australia-southeast1', invoker: 'public', maxInstances: 10, memory: '256MiB' },
	createEventPageHandler(db),
);

// Next to the database in Sydney. Every check-in runs this, so it's capped like the API.
const trigger = { region: 'australia-southeast1', maxInstances: 10, memory: '256MiB' } as const;

/** Keeps each event's counts in step with its attendees (triggers.ts). */
export const countAttendees = onDocumentWritten({ ...trigger, document: 'events/{eventId}/attendees/{ticket}' }, (event) =>
	tracked('countAttendees', () =>
		countChange(db, { id: event.id, eventId: event.params.eventId, before: event.data?.before.data(), after: event.data?.after.data() }),
	),
);

/** Deletes a deleted event's attendees, prize draw and links (triggers.ts). */
export const cleanUpDeletedEvent = onDocumentDeleted({ ...trigger, document: 'events/{eventId}' }, (event) =>
	tracked('cleanUpDeletedEvent', () => cleanUpEvent(db, event.params.eventId)),
);

/** Emails an organiser added from the dashboard (organisers.ts). */
export const inviteOrganiser = onDocumentCreated({ ...trigger, document: 'admins/{email}', secrets: [resendApiKey] }, (event) =>
	tracked('inviteOrganiser', () => sendInvite(db, mailer(db), { id: event.id, email: event.params.email, admin: event.data?.data() })),
);

/**
 * Opens and closes self check-in on the events' schedules (schedule.ts). Every minute, so it
 * switches within a minute of the time; one instance, so two runs never race.
 */
export const checkInSchedules = onSchedule(
	{ schedule: 'every 1 minutes', region: 'australia-southeast1', maxInstances: 1, memory: '256MiB', retryCount: 0 },
	() => tracked('checkInSchedules', () => runCheckInSchedules(db)).then(() => undefined),
);
