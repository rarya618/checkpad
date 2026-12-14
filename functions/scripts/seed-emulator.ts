// Fills the Firestore emulator with the demo events (demo-events.ts), so the
// attendee site can be tried locally against the real check-in API. Wipes the emulator's
// data first. Run with the emulators going (see CLAUDE.md):
//   npm run seed -w @checkpad/functions
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { demoEvents, demoTeams } from './demo-events.ts';
import type { AdminDoc, AttendeeDoc, EventDoc, SlugDoc, TeamDoc } from '../src/model.ts';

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

// The marketing site's waitlist, which super admins see on the Organisers page. Alex signed up twice.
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
		// What countAttendees would count for the attendees written below, none checked in yet
		counts: { registered: attendees.length, checkedIn: 0, walkIns: 0 },
		walkInCounter: 0,
		walkInTicketPrefix: 'CPWALKIN',
		selfWalkIns: event.selfWalkIns,
		walkInTicketTitle: 'General admission',
		walkInVenue: 'Google Sydney, 1 Pirrama Rd, Pyrmont',
		...(event.ticketUrl && { ticketUrl: event.ticketUrl }),
	};
	batch.set(ref, doc);
	// Claims the link, as the dashboard does when it creates an event (firestore.rules)
	batch.set(db.doc(`slugs/${event.slug}`), { eventId: ref.id } satisfies SlugDoc);
	for (const [ticket, person, daysBefore] of attendees) {
		const registeredAt = Timestamp.fromMillis(new Date(event.startsAt).getTime() - daysBefore * 86_400_000);
		batch.set(ref.collection('attendees').doc(ticket), { ...person, source: 'bevy', checkedInAt: null, registeredAt } satisfies AttendeeDoc);
	}
}

await batch.commit();
await fetch(`http://${HUB}/functions/enableBackgroundTriggers`, { method: 'PUT' });
console.log(`Seeded ${demoEvents.length} events, ${demoTeams.length + 1} teams, ${admins.length} organisers and ${waitlist.length} waitlist signups into ${PROJECT}. Try:`);
for (const event of demoEvents) console.log(`  http://localhost:4321/${event.slug}  (${event.selfCheckInOpen ? 'open' : 'closed'})`);
for (const team of demoTeams) console.log(`  http://localhost:4321/team/${team.slug}`);
console.log(`Dashboard (npm run dev:emulators -w @checkpad/dashboard): sign in as ${admins.map(([email]) => email).join(', ')}`);
