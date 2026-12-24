// Questions for people on the waitlist, before they're invited. A super admin sends them from the
// Waitlist page; the emailed link opens a form in the dashboard that needs no sign-in, because
// whoever it's for has no access yet. The answers go to screenings/{email}, which only super
// admins read (firestore.rules), and they decide: answering never gives anyone access.
import { randomBytes, randomUUID } from 'node:crypto';
import type { Auth } from 'firebase-admin/auth';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { ApiFailure, parseEmail } from './checkin.js';
import type { Mailer } from './email.js';
import type { ScreeningDoc } from './model.js';
import { DASHBOARD_URL } from './organisers.js';
import { allowAttempt } from './rateLimit.js';
import { superAdmin } from './teams.js';

/** The choices' IDs, as in packages/shared/src/screening.ts, which has their words (a test compares them). */
export const CHOICES = {
	size: ['up-to-30', '31-100', '101-300', 'over-300'],
	frequency: ['weekly', 'monthly', 'quarterly', 'yearly', 'first'],
	platform: ['bevy', 'luma', 'humanitix', 'eventbrite', 'meetup', 'other'],
	uses: ['self-check-in', 'staff-check-in', 'walk-ins', 'approvals', 'prize-draw', 'analytics', 'export'],
};

/** The longest description, as in packages/shared/src/screening.ts (the same test). */
export const DESCRIPTION_LIMIT = 1000;

/** Emails to one address in ten minutes, so nobody's inbox can be flooded from the dashboard. */
const SEND_LIMIT = 3;

/**
 * POST /api/admin/waitlist/:email/questions: emails someone on the waitlist a link to the
 * questions, or the same link again if they haven't answered. sentAt moves only once the email has
 * gone; the link is saved first, so it never arrives before it works.
 */
export async function sendQuestions(db: Firestore, auth: Auth, mail: () => Mailer, authorization: string | undefined, address: string) {
	const me = await superAdmin(db, auth, authorization);
	const email = parseEmail(address);
	if (!(await allowAttempt(db, email, 'questions', Date.now(), SEND_LIMIT))) throw new ApiFailure('rate-limited', 429);
	const ref = db.doc(`screenings/${email}`);
	const token = await db.runTransaction(async (tx) => {
		const [waiting, admin, before] = await Promise.all([
			tx.get(db.collection('waitlist').where('email', '==', email).limit(1)),
			tx.get(db.doc(`admins/${email}`)),
			tx.get(ref),
		]);
		if (waiting.empty) throw new ApiFailure('not-found', 404);
		if (admin.exists) throw new ApiFailure('already-joined', 409);
		const saved = before.data() as ScreeningDoc | undefined;
		if (saved?.answers) throw new ApiFailure('already-answered', 409);
		if (saved) return saved.token;
		const token = randomBytes(24).toString('base64url');
		tx.create(ref, { token, sentAt: null, sentBy: me } satisfies ScreeningDoc);
		return token;
	});
	const sender = await db.doc(`admins/${me}`).get();
	await mail()({
		to: email,
		template: 'questions',
		variables: {
			INVITER: sender.get('name') ?? me,
			ADDRESS: email,
			// In the query string, which error reports leave out (errorTracking.ts)
			LINK: `${DASHBOARD_URL}/questions?${new URLSearchParams({ t: token })}`,
		},
		idempotencyKey: `questions/${randomUUID()}`,
	});
	await ref.update({ sentAt: FieldValue.serverTimestamp(), sentBy: me });
	return { status: 'sent' as const };
}

/** The questions a link is for. The same answer whether the link is mistyped or its person has left the waitlist. */
function byToken(db: Firestore, token: unknown) {
	if (typeof token !== 'string' || !/^[\w-]{32}$/.test(token)) throw new ApiFailure('not-found', 404);
	return db.collection('screenings').where('token', '==', token).limit(1);
}

/** POST /api/questions/open with { token }: whether the link works, and whether it's been answered. Never whose it is. */
export async function openQuestions(db: Firestore, body: Record<string, unknown>) {
	const [found] = (await byToken(db, body.token).get()).docs;
	if (!found) throw new ApiFailure('not-found', 404);
	return { answered: found.get('answers') !== undefined };
}

/** POST /api/questions/answer with { token, …answers }: saves the answers, once. */
export async function answerQuestions(db: Firestore, body: Record<string, unknown>) {
	const query = byToken(db, body.token);
	const answers = parseAnswers(body);
	await db.runTransaction(async (tx) => {
		const [found] = (await tx.get(query)).docs;
		if (!found) throw new ApiFailure('not-found', 404);
		if (found.get('answers') !== undefined) throw new ApiFailure('already-answered', 409);
		tx.update(found.ref, { answers, answeredAt: FieldValue.serverTimestamp() });
	});
	return { status: 'answered' as const };
}

const invalid = () => new ApiFailure('invalid', 400);

/** Text up to `max`, trimmed; '' when it's left out. */
function text(value: unknown, max: number) {
	if (value === undefined) return '';
	if (typeof value !== 'string' || value.trim().length > max) throw invalid();
	return value.trim();
}

function choice(value: unknown, choices: string[]) {
	if (typeof value !== 'string' || !choices.includes(value)) throw invalid();
	return value;
}

/** A web address, since the Waitlist page links to it: http or https, with https:// added if it was left off. */
function webAddress(value: unknown) {
	const typed = text(value, 500);
	if (!typed) return '';
	const url = URL.parse(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`);
	if (!url || !['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) throw invalid();
	return url.href;
}

/** A real day, "2027-02-18". */
function day(value: unknown) {
	const typed = text(value, 10);
	if (!typed) return '';
	const date = /^\d{4}-\d{2}-\d{2}$/.test(typed) ? new Date(`${typed}T00:00:00Z`) : null;
	if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== typed) throw invalid();
	return typed;
}

export function parseAnswers(body: Record<string, unknown>): NonNullable<ScreeningDoc['answers']> {
	const name = text(body.name, 100);
	const group = text(body.group, 100);
	if (!name || !group) throw invalid();
	const platform = choice(body.platform, CHOICES.platform);
	const platformOther = platform === 'other' ? text(body.platformOther, 100) : '';
	if (platform === 'other' && !platformOther) throw invalid();
	if (!Array.isArray(body.uses) || !body.uses.length) throw invalid();
	const picked = new Set(body.uses.map((u) => choice(u, CHOICES.uses)));
	const groupUrl = webAddress(body.groupUrl);
	const description = text(body.description, DESCRIPTION_LIMIT);
	const nextEvent = day(body.nextEvent);
	return {
		name,
		group,
		...(groupUrl && { groupUrl }),
		...(description && { description }),
		size: choice(body.size, CHOICES.size),
		frequency: choice(body.frequency, CHOICES.frequency),
		platform,
		...(platformOther && { platformOther }),
		...(nextEvent && { nextEvent }),
		uses: CHOICES.uses.filter((u) => picked.has(u)),
	};
}
