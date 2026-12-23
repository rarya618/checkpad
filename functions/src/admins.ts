// Changes to organisers that the rules can't check, for super admins and team admins in the
// dashboard. A super admin may change anyone, themselves included, but never in a way that leaves
// nobody able to manage organisers: demoting yourself, moving yourself to another address or
// removing yourself needs another super admin who has signed in (an invite to a mistyped address
// doesn't count). A team admin changes and removes their own team's organisers and team members,
// within that team; other admins, and themselves, are for super admins. Moving someone to
// another address moves their record, because the address is its ID.
import { randomUUID } from 'node:crypto';
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';
import { ApiFailure, parseEmail } from './checkin.js';
import type { Mailer } from './email.js';
import type { AdminDoc } from './model.js';
import { sendInvite } from './organisers.js';
import { allowAttempt } from './rateLimit.js';
import { signedInEmail } from './teams.js';

const ROLES: AdminDoc['role'][] = ['super-admin', 'team-admin', 'organiser', 'team-member'];

/** Who's asking: a super admin (team null), or a team admin and their team. */
interface Caller {
	email: string;
	team: string | null;
}

async function caller(db: Firestore, auth: Auth, authorization: string | undefined): Promise<Caller> {
	const email = await signedInEmail(auth, authorization);
	const admin = (await db.doc(`admins/${email}`).get()).data() as AdminDoc | undefined;
	if (admin?.role === 'super-admin') return { email, team: null };
	if (admin?.role === 'team-admin' && admin.teamId) return { email, team: admin.teamId };
	throw new ApiFailure('forbidden', 403);
}

/** Whether a team admin may change or remove this person: their team's organisers and team members, not themselves. */
const managesThem = (me: Caller, id: string, them: AdminDoc) =>
	me.team === null || (id !== me.email && them.teamId === me.team && (them.role === 'organiser' || them.role === 'team-member'));

/** Same limit as signing in records (firestore.rules). */
const MAX_NAME_LENGTH = 200;

interface Changes {
	role: AdminDoc['role'];
	teamId: string | null;
	/** Undefined keeps the name; null clears it. */
	name: string | null | undefined;
	/** Undefined keeps the address. */
	email: string | undefined;
}

function parseChanges(body: Record<string, unknown>): Changes {
	const role = body.role as AdminDoc['role'];
	if (!ROLES.includes(role)) throw new ApiFailure('invalid', 400);
	const teamId = role === 'super-admin' || body.teamId == null ? null : body.teamId;
	if (teamId !== null && (typeof teamId !== 'string' || !teamId)) throw new ApiFailure('invalid', 400);
	let name: string | null | undefined;
	if (body.name === null) name = null;
	else if (body.name !== undefined) {
		if (typeof body.name !== 'string' || body.name.trim().length > MAX_NAME_LENGTH) throw new ApiFailure('invalid', 400);
		name = body.name.trim() || null;
	}
	const email = body.email === undefined ? undefined : parseEmail(body.email);
	return { role, teamId, name, email };
}

/** Refuses a change that would leave `me` as the only super admin who can still sign in. */
async function needAnotherSuperAdmin(db: Firestore, tx: Transaction, me: string) {
	const supers = await tx.get(db.collection('admins').where('role', '==', 'super-admin'));
	if (!supers.docs.some((d) => d.id !== me && d.get('lastSignInAt'))) throw new ApiFailure('last-super-admin', 409);
}

/**
 * PATCH /api/admin/organisers/:email with { role, teamId, name?, email? }: changes someone's role
 * and team, their name, and their address. A new address moves the record there with the same
 * role, team and name, as a fresh invite (the inviteOrganiser trigger emails it), and the old
 * address loses access.
 */
export async function editOrganiser(db: Firestore, auth: Auth, authorization: string | undefined, id: string, body: Record<string, unknown>) {
	const me = await caller(db, auth, authorization);
	const changes = parseChanges(body);
	// A team admin keeps people in their team, and makes them no more than an admin
	if (me.team !== null && (changes.role === 'super-admin' || changes.teamId !== me.team)) throw new ApiFailure('forbidden', 403);
	return db.runTransaction(async (tx) => {
		const ref = db.doc(`admins/${id}`);
		const snap = await tx.get(ref);
		if (!snap.exists) throw new ApiFailure('not-found', 404);
		const before = snap.data() as AdminDoc;
		if (!managesThem(me, id, before)) throw new ApiFailure('forbidden', 403);
		// An organiser without a team is one invited to start their own; nobody else goes teamless
		if (changes.teamId === null && (changes.role === 'team-member' || changes.role === 'team-admin')) throw new ApiFailure('invalid', 400);
		if (changes.teamId !== null && !(await tx.get(db.doc(`teams/${changes.teamId}`))).exists) throw new ApiFailure('invalid', 400);
		const moving = changes.email !== undefined && changes.email !== id;
		if (id === me.email && (changes.role !== 'super-admin' || moving)) await needAnotherSuperAdmin(db, tx, me.email);
		const name = changes.name === undefined ? (before.name ?? null) : changes.name;
		if (moving) {
			const target = db.doc(`admins/${changes.email}`);
			if ((await tx.get(target)).exists) throw new ApiFailure('email-taken', 409);
			tx.create(target, {
				role: changes.role,
				teamId: changes.teamId,
				name,
				invitedAt: FieldValue.serverTimestamp(),
				invitedBy: me.email,
				// Their own choices go with them
				...(before.removeDeclinedOnImport !== undefined && { removeDeclinedOnImport: before.removeDeclinedOnImport }),
				...(before.addWaitlistOnImport !== undefined && { addWaitlistOnImport: before.addWaitlistOnImport }),
			});
			tx.delete(ref);
		} else {
			tx.update(ref, { role: changes.role, teamId: changes.teamId, ...(changes.name !== undefined && { name }) });
		}
		return { status: 'saved' as const, email: moving ? changes.email! : id };
	});
}

/**
 * DELETE /api/admin/organisers/:email: takes someone off the list, yourself included while another
 * super admin can sign in. Team admins take off their team's organisers and team members.
 */
export async function removeOrganiser(db: Firestore, auth: Auth, authorization: string | undefined, id: string) {
	const me = await caller(db, auth, authorization);
	await db.runTransaction(async (tx) => {
		const ref = db.doc(`admins/${id}`);
		const snap = await tx.get(ref);
		if (!snap.exists) throw new ApiFailure('not-found', 404);
		if (!managesThem(me, id, snap.data() as AdminDoc)) throw new ApiFailure('forbidden', 403);
		if (id === me.email) await needAnotherSuperAdmin(db, tx, me.email);
		tx.delete(ref);
	});
	return { status: 'removed' as const };
}

/** Resent invites per address in ten minutes, so nobody's inbox can be flooded from the dashboard. */
const RESEND_LIMIT = 3;

/**
 * POST /api/admin/organisers/:email/invite: emails someone who hasn't signed in yet their invite
 * again, from whoever resent it. invitedAt is when the latest one went out, so it moves only once
 * the email has. The same people can resend an invite as can change it.
 */
export async function resendInvite(db: Firestore, auth: Auth, mail: () => Mailer, authorization: string | undefined, id: string) {
	const me = await caller(db, auth, authorization);
	const ref = db.doc(`admins/${id}`);
	const snap = await ref.get();
	if (!snap.exists) throw new ApiFailure('not-found', 404);
	const them = snap.data() as AdminDoc;
	if (!managesThem(me, id, them)) throw new ApiFailure('forbidden', 403);
	if (them.lastSignInAt) throw new ApiFailure('already-joined', 409);
	if (!(await allowAttempt(db, id, 'resend-invite', Date.now(), RESEND_LIMIT))) throw new ApiFailure('rate-limited', 429);
	await sendInvite(db, mail(), { id: randomUUID(), email: id, admin: { ...them, invitedBy: me.email } });
	await ref.update({ invitedAt: FieldValue.serverTimestamp(), invitedBy: me.email });
	return { status: 'sent' as const };
}
