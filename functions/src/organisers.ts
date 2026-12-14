// Emails for the dashboard's organisers: sign-in emails and invites (templates in email.ts).
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Auth } from 'firebase-admin/auth';
import { Timestamp, type DocumentData, type Firestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { ApiFailure, parseEmail } from './checkin.js';
import type { Mailer } from './email.js';
import type { AdminDoc, TeamDoc } from './model.js';

/** Where the dashboard runs. Sign-in links only ever lead back to one of these. */
const DASHBOARD_ORIGINS = ['https://manage.checkpad.app', 'https://checkpad-app.web.app', 'https://checkpad-app.firebaseapp.com'];
export const DASHBOARD_URL = DASHBOARD_ORIGINS[0];

/** The page asking for a link, if it's the dashboard (or a local copy, in the emulators). */
function dashboardOrigin(origin: string | undefined) {
	if (origin && DASHBOARD_ORIGINS.includes(origin)) return origin;
	if (origin && process.env.FUNCTIONS_EMULATOR === 'true' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) return origin;
	throw new ApiFailure('invalid', 400);
}

/**
 * Moves a sign-in link from Firebase's default action page on checkpad-app.firebaseapp.com to the
 * same page on manage.checkpad.app (Hosting serves /__/auth/action on every domain), so the email
 * doesn't look like phishing. The project's action URL setting would do this, but Firebase won't
 * let this project change it (EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED), and linkDomain only applies to
 * mobile apps. Emulator links are left alone.
 */
export function onDashboardDomain(link: string) {
	const url = new URL(link);
	if (url.hostname.endsWith('.firebaseapp.com') && url.pathname === '/__/auth/action') url.host = new URL(DASHBOARD_URL).host;
	return url.toString();
}

/**
 * When the email was asked for, in the organiser's team's time zone (Sydney for a super admin, or
 * an organiser yet to set up a team), like "6:24pm AEDT": the letterhead line, so they can tell
 * whether it was them.
 */
export function sentAt(timeZone: string, now = new Date()) {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-AU', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true, timeZoneName: 'short' })
			.formatToParts(now)
			.map((p) => [p.type, p.value]),
	);
	return `${parts.hour}:${parts.minute}${(parts.dayPeriod ?? '').toLowerCase()} ${parts.timeZoneName}`;
}

/** How long a sign-in code works, and how many wrong tries it takes before it stops working. */
export const CODE_TTL_MS = 10 * 60 * 1000;
export const CODE_TRIES = 5;

/** Codes are kept only as a hash, tied to the address, in signInCodes/{hash of the address}. */
const hash = (text: string) => createHash('sha256').update(text).digest();
const codeRef = (db: Firestore, email: string) => db.collection('signInCodes').doc(hash(`email|${email}`).toString('hex'));
const codeHash = (email: string, code: string) => hash(`code|${email}|${code}`);

/**
 * POST /api/auth/sign-in-link with { email, next }: emails a six-digit code and a one-time link,
 * either of which signs in to the dashboard (the link returning to `next`), so an organiser can
 * read the email on one device and sign in on another. A new email replaces the last one's code.
 * Only organisers get one, but the answer is the same either way, so the endpoint can't be used
 * to find out who's on the list or to email strangers.
 */
export async function sendSignInLink(db: Firestore, auth: Auth, mail: Mailer, body: { email?: unknown; next?: unknown }, origin: string | undefined) {
	const email = parseEmail(body.email);
	const base = dashboardOrigin(origin);
	const next = typeof body.next === 'string' && body.next.startsWith('/') && !body.next.startsWith('//') ? body.next : '/events';
	const admin = await db.doc(`admins/${email}`).get();
	if (!admin.exists) {
		logger.info('Sign-in link not sent: not an organiser');
		return { status: 'sent' as const };
	}
	const teamId = (admin.data() as AdminDoc).teamId;
	const team = teamId ? ((await db.doc(`teams/${teamId}`).get()).data() as TeamDoc | undefined) : undefined;
	// The address comes back with the link so that, opened on another device (where the link
	// can't sign in), the page can ask for this email's code instead. It's only used to fill in
	// the code page, never to sign in with the link, so a link someone else sends can't sign
	// you in to their account.
	const link = await auth.generateSignInWithEmailLink(email, {
		url: `${base}/sign-in/link?${new URLSearchParams({ next, email })}`,
		handleCodeInApp: true,
	});
	const code = String(randomInt(1_000_000)).padStart(6, '0');
	await codeRef(db, email).set({ hash: codeHash(email, code), wrongTries: 0, expireAt: Timestamp.fromMillis(Date.now() + CODE_TTL_MS) });
	await mail({
		to: email,
		template: 'sign-in',
		variables: {
			ADDRESS: email,
			// Six plain digits, no space: what Apple Mail and Gmail recognise as a code to offer for
			// autofill or copying (the email spaces the figures out visually instead)
			CODE: code,
			LINK: onDashboardDomain(link),
			SENT_AT: sentAt(team?.timeZone || 'Australia/Sydney'),
		},
		idempotencyKey: `sign-in/${randomUUID()}`,
	});
	return { status: 'sent' as const };
}

/**
 * POST /api/auth/sign-in-code with { email, code }: swaps the emailed code for a Firebase custom
 * token, which the dashboard signs in with. A code works once, for ten minutes, and stops working
 * after five wrong tries. Every failure is the same "wrong-code", whether there's no code for the
 * address (it isn't an organiser, or never asked), it's expired, used or simply wrong, so this
 * can't be used to find out who's on the list either.
 */
export async function signInWithCode(db: Firestore, auth: Auth, body: { email?: unknown; code?: unknown }) {
	const email = parseEmail(body.email);
	const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : '';
	if (!/^\d{6}$/.test(code)) throw new ApiFailure('wrong-code', 400);
	const ref = codeRef(db, email);
	const right = await db.runTransaction(async (tx) => {
		const saved = await tx.get(ref);
		const stored = saved.get('hash') as Buffer | undefined;
		if (!saved.exists || !stored || (saved.get('expireAt') as Timestamp).toMillis() < Date.now()) return false;
		if (timingSafeEqual(Buffer.from(stored), codeHash(email, code))) {
			tx.delete(ref);
			return true;
		}
		const wrongTries = (saved.get('wrongTries') ?? 0) + 1;
		if (wrongTries >= CODE_TRIES) tx.delete(ref);
		else tx.update(ref, { wrongTries });
		return false;
	});
	// Removed from the list since the email went out: the code goes nowhere
	if (!right || !(await db.doc(`admins/${email}`).get()).exists) throw new ApiFailure('wrong-code', 400);
	// The same account an email link or Google would sign in to, with the address marked as
	// verified, since they've just shown they can read its email (the rules ask for that)
	const user = await auth.getUserByEmail(email).catch((error: { code?: string }) => {
		if (error.code === 'auth/user-not-found') return auth.createUser({ email, emailVerified: true });
		throw error;
	});
	if (!user.emailVerified) await auth.updateUser(user.uid, { emailVerified: true });
	return { token: await auth.createCustomToken(user.uid) };
}

const ROLES: Record<AdminDoc['role'], string> = { 'super-admin': 'a super admin', 'team-admin': 'an admin', organiser: 'an organiser', 'team-member': 'a team member' };

/** Where they were added and as what: no team for super admins, organisers who set up a new team when they first sign in, or a team with no name. */
function joined(role: AdminDoc['role'], team: string | undefined) {
	return team ? `to ${team} as ${ROLES[role]}` : `as ${ROLES[role]}`;
}

/** The team itself is named in joined(). `newTeam` is an organiser who sets up a new team when they first sign in. */
function access(role: AdminDoc['role'], newTeam: boolean) {
	if (role === 'super-admin') return 'You can see and run every team’s events, and manage organisers.';
	if (role === 'team-admin') return 'You can create and edit the team’s events, and add and manage its people.';
	// Setting up the team makes them its admin (teams.ts)
	if (role === 'organiser') return newTeam ? 'You can set up your team, create and edit its events, and add its people.' : 'You can create and edit the team’s events.';
	return 'You can check people in at the team’s events.';
}

const FIRST_EVENT =
	'For your first event: create it, import its attendee list from Bevy, Luma, Humanitix or another platform, then scan its QR code with your own phone and check in as someone on the list. You can undo that check-in on the Attendees page.';

/** What to do first, so the first time they see check-in from an attendee's side isn't on the night. */
function firstSteps(role: AdminDoc['role'], newTeam: boolean) {
	if (role === 'super-admin') return 'Start on the Events page, or add organisers from Organisers.';
	if (role === 'team-admin') return `${FIRST_EVENT} Add the rest of your team from Organisers.`;
	if (role === 'organiser') return newTeam ? `When you first sign in, name your team and say where it meets. ${FIRST_EVENT}` : FIRST_EVENT;
	return 'Before the night, open the event, scan its QR code with your own phone and check in as someone on the list, so you know what attendees see. You can undo that check-in on the Attendees page.';
}

/**
 * After an organiser is added from the dashboard: tells them, and how to sign in. `runId` is the
 * trigger's event ID, so a repeat delivery of the trigger sends nothing new. Documents written
 * outside the dashboard (seeding, the console) have no invitedBy and get no email.
 */
export async function sendInvite(db: Firestore, mail: Mailer, run: { id: string; email: string; admin: DocumentData | undefined }) {
	const admin = run.admin as AdminDoc | undefined;
	if (!admin?.invitedBy) return;
	const [inviter, team] = await Promise.all([
		db.doc(`admins/${admin.invitedBy}`).get(),
		admin.teamId ? db.doc(`teams/${admin.teamId}`).get() : null,
	]);
	const teamName = (team?.data() as TeamDoc | undefined)?.name;
	await mail({
		to: run.email,
		template: 'invite',
		variables: {
			SUBJECT: teamName ? `You’ve been added to ${teamName} on Checkpad` : 'You’ve been added to Checkpad',
			INVITER: inviter.get('name') ?? admin.invitedBy,
			JOINED: joined(admin.role, teamName),
			ACCESS: access(admin.role, !admin.teamId),
			NEXT: firstSteps(admin.role, !admin.teamId),
			ADDRESS: run.email,
			// The sign-in page with their address filled in: one tap from here, but nothing in an
			// email that may be opened days later, or forwarded, signs anyone in by itself
			LINK: `${DASHBOARD_URL}/sign-in?${new URLSearchParams({ email: run.email })}`,
		},
		idempotencyKey: `invite/${run.id}`,
	});
}
