// Fills the Firestore emulator with the demo events (demo-events.ts), so the
// attendee site can be tried locally against the real check-in API. Wipes the emulator's
// data first. Run with the emulators going (see CLAUDE.md):
//   npm run seed -w @checkpad/functions
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { demoEvents, demoTeams } from './demo-events.ts';
import type { AdminDoc, AttendeeDoc, EventDoc, ScreeningDoc, SlugDoc, TeamDoc } from '../src/model.ts';

// A demo- project with the emulator host always set, so this can never write to production.
const PROJECT = 'demo-checkpad';
const FIRESTORE = (process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080');

// The same three people on every event: try these emails, or any other for a walk-in
// registered: days before the event they signed up, for the Registrations chart
const attendees: [string, Omit<AttendeeDoc, 'checkedInAt' | 'source'>, number][] = [
	['GOOGA263293408', { email: 'attendee@sample.com', firstName: 'Sample', lastName: 'Attendee', answers: { 'How did you hear about us?': 'Meetup newsletter', 'What do you hope to learn?': 'Getting started with Gemini' } }, 12],
	['GOOGA263288757', { email: 'attendee-2@sample.com', firstName: 'Another', lastName: 'Attendee', answers: { 'How did you hear about us?': 'A friend' } }, 5],
	['GOOGA263290115', { email: 'jane@example.com', firstName: 'Jane', lastName: 'Doe', answers: { 'How did you hear about us?': 'Meetup newsletter', 'What do you hope to learn?': 'Flutter tips' } }, 1],
];

// Dashboard sign-ins, one per role (the Figma "Organisers" table). Sign in through the Auth
// emulator's Google page or an email link with any of these; anyone else gets "No access".
const admins: [string, Pick<AdminDoc, 'role' | 'teamId'> & { name?: string }][] = [
	['russal@example.com', { role: 'super-admin', teamId: null, name: 'Russal Arya' }],
	['ada@example.com', { role: 'team-admin', teamId: 'gdg-sydney', name: 'Ada Chen' }],
	['priya@example.com', { role: 'organiser', teamId: 'gdg-sydney', name: 'Priya Natarajan' }],
	['tom@example.com', { role: 'team-member', teamId: 'gdg-sydney', name: 'Tom Becker' }],
	['sam@example.com', { role: 'organiser', teamId: 'gdg-sydney' }],
	// Invited to start a new team: signing in shows onboarding
	['nina@example.com', { role: 'organiser', teamId: null }],
];

// A record for Approvals to show (the dashboard's history.ts): at September Meetup, Sample came
// and Jane didn't. Future Meetup has guests waiting for approval on Luma, from first-timers to
// Jane, whom the team has a note about, and someone on its waitlist.
const cameToSeptember = new Set(['GOOGA263293408']);
const requests: [string, { email: string; firstName: string; lastName: string; answers?: Record<string, string> }, number][] = [
	['gst-sample', { email: 'attendee@sample.com', firstName: 'Sample', lastName: 'Attendee', answers: { 'Are you a student?': 'No', 'Why do you want to come?': 'Back for more Gemini' } }, 9],
	['gst-jane', { email: 'jane@example.com', firstName: 'Jane', lastName: 'Doe', answers: { 'Are you a student?': 'Yes' } }, 6],
	['gst-pat', { email: 'pat@example.com', firstName: 'Pat', lastName: 'Kim', answers: { 'Are you a student?': 'Yes', 'Why do you want to come?': 'First GDG event, keen to meet people' } }, 3],
	['gst-riley', { email: 'riley@example.com', firstName: 'Riley', lastName: 'Shaw' }, 2],
];
// September Meetup needed approval too, all settled since, for Analytics: two of the people on its
// list were approved, someone was declined and someone pulled out before anyone decided
const approvals: [string, string][] = [
	['GOOGA263293408', 'approved'],
	['GOOGA263290115', 'approved'],
	['gst-declined', 'declined'],
	['gst-withdrew', 'withdrew'],
];
const notes: [string, { note: string; flagged: boolean }][] = [
	['jane@example.com', { note: 'Said she’d try to make it to the next one', flagged: false }],
	['riley@example.com', { note: 'Messaged the speakers to recruit them, ahead of their first event', flagged: true }],
];

// The marketing site's waitlist, which super admins see on the Waitlist page. Alex signed up twice.
// Casey has been sent the questions and Devi has answered them.
const waitlist = ['alex@example.com', 'casey@example.com', 'alex@example.com', 'devi@example.com'];

// Triggers stay off while the data is wiped and written back. The wipe would otherwise run
// countAttendees for every deleted attendee a moment later, against the events written back
// under the same IDs, and the counts would end wherever the race left them (2 of 1 checked in).
// So the counts are written directly below instead.
const HUB = process.env.FIREBASE_EMULATOR_HUB ?? '127.0.0.1:4400';
await fetch(`http://${HUB}/functions/disableBackgroundTriggers`, { method: 'PUT' });
await fetch(`http://${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
const db = getFirestore(initializeApp({ projectId: PROJECT }));
const batch = db.batch();

for (const team of demoTeams) {
	batch.set(db.doc(`teams/${team.slug}`), { name: team.name, slug: team.slug, walkInTicketPrefix: 'CPWALKIN', country: 'AU', city: 'Sydney', timeZone: 'Australia/Sydney' } satisfies TeamDoc);
}
// A team with no events or members, which Manage team can delete. Nowhere set, like a team
// from before teams had one: its new events start in Sydney time.
batch.set(db.doc('teams/gdg-melbourne'), { name: 'GDG Melbourne', slug: 'gdg-melbourne', walkInTicketPrefix: 'CPWALKIN' } satisfies TeamDoc);
const now = Timestamp.now();
waitlist.forEach((email, i) => batch.set(db.collection('waitlist').doc(), { email, createdAt: Timestamp.fromMillis(now.toMillis() - (waitlist.length - i) * 86_400_000) }));
batch.set(db.doc('screenings/casey@example.com'), { token: 'demo-questions-casey'.padEnd(32, '0'), sentAt: now, sentBy: 'russal@example.com' } satisfies ScreeningDoc);
batch.set(db.doc('screenings/devi@example.com'), {
	token: 'demo-questions-devi'.padEnd(32, '0'),
	sentAt: now,
	sentBy: 'russal@example.com',
	answers: {
		name: 'Devi Nair',
		group: 'Rust Sydney',
		groupUrl: 'https://www.meetup.com/rust-sydney/',
		description: 'Two short talks and pizza, then a hack hour.\nMostly working developers, plus a few students.',
		size: '31-100',
		frequency: 'monthly',
		platform: 'meetup',
		nextEvent: new Date(now.toMillis() + 30 * 86_400_000).toISOString().slice(0, 10),
		uses: ['self-check-in', 'walk-ins', 'analytics'],
	},
	answeredAt: now,
} satisfies ScreeningDoc);
for (const [email, { name, ...access }] of admins) {
	// Sam and Nina are still "Invited": no name or sign-in yet
	const doc: AdminDoc = { ...access, invitedAt: now, invitedBy: 'russal@example.com', ...(name && { name, lastSignInAt: now }) };
	batch.set(db.doc(`admins/${email}`), doc);
}

for (const event of demoEvents) {
	const ref = db.doc(`events/${event.slug}`);
	const doc: EventDoc = {
		slug: event.slug,
		name: event.name,
		description: event.description,
		status: event.selfCheckInOpen ? 'open' : 'closed',
		startsAt: Timestamp.fromDate(new Date(event.startsAt)),
		endsAt: Timestamp.fromDate(new Date(event.endsAt)),
		timeZone: event.timeZone,
		teamIds: event.teamSlug ? [event.teamSlug] : [],
		ownerTeamId: event.teamSlug ?? null,
		// What countAttendees would count for the attendees written below
		counts: { registered: attendees.length, checkedIn: event.slug === 'gdg-september-meetup' ? cameToSeptember.size : 0, walkIns: 0 },
		walkInCounter: 0,
		walkInTicketPrefix: 'CPWALKIN',
		selfWalkIns: event.selfWalkIns,
		walkInTicketTitle: 'General admission',
		walkInVenue: 'Google Sydney, 1 Pirrama Rd, Pyrmont',
		...(event.ticketUrl && { ticketUrl: event.ticketUrl }),
		// Imported from files that say who's waiting for approval or no longer coming
		...(['gdg-september-meetup', 'gdg-future-meetup'].includes(event.slug) && { declinesRecordedAt: now }),
	};
	batch.set(ref, doc);
	// Claims the link, as the dashboard does when it creates an event (firestore.rules)
	batch.set(db.doc(`slugs/${event.slug}`), { eventId: ref.id } satisfies SlugDoc);
	for (const [ticket, person, daysBefore] of attendees) {
		const registeredAt = Timestamp.fromMillis(new Date(event.startsAt).getTime() - daysBefore * 86_400_000);
		const came = event.slug === 'gdg-september-meetup' && cameToSeptember.has(ticket);
		const checkedInAt = came ? Timestamp.fromMillis(new Date(event.startsAt).getTime() + 20 * 60_000) : null;
		batch.set(ref.collection('attendees').doc(ticket), { ...person, source: 'bevy', checkedInAt, ...(came && { checkInImported: true }), registeredAt } satisfies AttendeeDoc);
	}
	if (event.slug === 'gdg-september-meetup') {
		for (const [ticket, outcome] of approvals) batch.set(ref.collection('approvals').doc(ticket), { outcome, settledAt: now, settledBy: 'priya@example.com' });
	}
	if (event.slug === 'gdg-future-meetup') {
		for (const [ticket, person, daysAgo] of requests) {
			const seen = Timestamp.fromMillis(now.toMillis() - daysAgo * 86_400_000);
			batch.set(ref.collection('requests').doc(ticket), { ...person, source: 'luma', registeredAt: seen, requestSeenAt: seen, importedAt: seen, importedBy: 'priya@example.com' });
		}
		batch.set(ref.collection('attendees').doc('gst-wes'), {
			email: 'wes@example.com',
			firstName: 'Wes',
			lastName: 'Morgan',
			source: 'luma',
			checkedInAt: null,
			waitlisted: true,
			registeredAt: now,
		} satisfies AttendeeDoc);
	}
}
for (const [email, note] of notes) batch.set(db.doc(`teams/gdg-sydney/people/${email}`), { ...note, updatedAt: now, updatedBy: 'priya@example.com' });

await batch.commit();
await fetch(`http://${HUB}/functions/enableBackgroundTriggers`, { method: 'PUT' });
console.log(`Seeded ${demoEvents.length} events, ${demoTeams.length + 1} teams, ${admins.length} organisers and ${waitlist.length} waitlist signups into ${PROJECT}. Try:`);
for (const event of demoEvents) console.log(`  http://localhost:4321/${event.slug}  (${event.selfCheckInOpen ? 'open' : 'closed'})`);
for (const team of demoTeams) console.log(`  http://localhost:4321/team/${team.slug}`);
console.log(`Waitlist questions: http://localhost:5173/questions?t=${'demo-questions-casey'.padEnd(32, '0')}`);
console.log(`Dashboard (npm run dev:emulators -w @checkpad/dashboard): sign in as ${admins.map(([email]) => email).join(', ')}`);
