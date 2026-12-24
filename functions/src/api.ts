// Routes for the check-in API, the dashboard's sign-in emails and codes (organisers.ts), deleting
// and setting up teams (teams.ts), changing, removing and re-inviting organisers (admins.ts), and
// the questions people on the waitlist answer (screening.ts).
// Both sites reach it at /api/... through a Hosting rewrite (firebase.json), so requests arrive
// with the /api prefix; called directly (or in the emulator) they don't. Both work.
import type { ApiError } from '@checkpad/shared/api';
import { editOrganiser, removeOrganiser, resendInvite } from './admins.js';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import type { Request, Response } from 'firebase-functions/https';
import { ApiFailure, checkIn, checkInByName, getEvent, searchNames, teamTarget, walkIn } from './checkin.js';
import type { Mailer } from './email.js';
import { reportError } from './monitoring.js';
import { sendSignInLink, signInWithCode } from './organisers.js';
import { allowAttempt, DAY_MS, searchRateLimit } from './rateLimit.js';
import { answerQuestions, openQuestions, sendQuestions } from './screening.js';
import { deleteTeam, setUpTeam } from './teams.js';

const SLUG = '([a-z0-9-]+)';
const EVENT_ROUTE = new RegExp(`^/events/${SLUG}/?$`);
const ACTION_ROUTE = new RegExp(`^/events/${SLUG}/(check-in|check-in-by-name|walk-in)/?$`);
const SEARCH_ROUTE = new RegExp(`^/events/${SLUG}/search/?$`);
const TEAM_ROUTE = new RegExp(`^/teams/${SLUG}/?$`);
const SIGN_IN_ROUTE = /^\/auth\/sign-in-link\/?$/;
const SIGN_IN_CODE_ROUTE = /^\/auth\/sign-in-code\/?$/;
const ADMIN_TEAM_ROUTE = /^\/admin\/teams\/([A-Za-z0-9_-]+)\/?$/;
const ONBOARDING_TEAM_ROUTE = /^\/onboarding\/team\/?$/;
const ADMIN_INVITE_ROUTE = /^\/admin\/organisers\/([^/]+)\/invite\/?$/;
const ADMIN_QUESTIONS_ROUTE = /^\/admin\/waitlist\/([^/]+)\/questions\/?$/;
const QUESTIONS_ROUTE = /^\/questions\/(open|answer)\/?$/;
const ADMIN_ORGANISER_ROUTE = /^\/admin\/organisers\/([^/]+)\/?$/;

// Sign-in emails per network and per address in ten minutes: plenty for organisers who mistype
// or ask again, and few enough that the endpoint can't be used to flood someone's inbox
const SIGN_IN_LIMIT_PER_IP = 30;
const SIGN_IN_LIMIT_PER_EMAIL = 5;

// Tries at a sign-in code. Each code also stops after five wrong tries (organisers.ts), but asking
// for new codes would otherwise allow more guesses: these cap them per address, so a one-in-a-million
// code can't be guessed in practice (at most 30 tries a day), while a person with a typo is fine
const CODE_LIMIT_PER_IP = 30;
const CODE_LIMIT_PER_EMAIL = 10;
const CODE_LIMIT_PER_EMAIL_PER_DAY = 30;

// Opening and answering the waitlist's questions, per network in ten minutes. The links can't be
// guessed; this keeps a script from running up database reads
const QUESTIONS_LIMIT_PER_IP = 60;

/** The attendee's address: Hosting's CDN passes it on; otherwise the first forwarded hop. */
function clientIp(req: Request) {
	const header = (name: string) => [req.headers[name]].flat()[0];
	return header('fastly-client-ip') ?? header('x-forwarded-for')?.split(',')[0].trim() ?? req.ip ?? 'unknown';
}

function fail(res: Response, status: number, error: ApiError['error']) {
	res.status(status).json({ error } satisfies ApiError);
}

/** `mail` gives the mailer when a request needs one (email.ts): secrets can only be read then. */
export function createHandler(db: Firestore, auth: Auth, mail: () => Mailer) {
	return async (req: Request, res: Response) => {
		const path = req.path.replace(/^\/api(?=\/)/, '');
		try {
			let match: RegExpMatchArray | null;
			if ((match = path.match(EVENT_ROUTE)) || (match = path.match(TEAM_ROUTE))) {
				if (req.method !== 'GET') return fail(res, 405, 'invalid');
				// Hosting's CDN may keep these for 15 seconds: opening check-in in the dashboard
				// reaches attendees within that, and a room scanning at once costs one function call
				res.set('Cache-Control', 'public, max-age=0, s-maxage=15');
				const body = path.startsWith('/events/') ? await getEvent(db, match[1]) : await teamTarget(db, match[1]);
				return void res.json(body);
			}
			if ((match = path.match(ACTION_ROUTE))) {
				if (req.method !== 'POST') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				const [, slug, action] = match;
				if (!(await allowAttempt(db, clientIp(req), slug))) return fail(res, 429, 'rate-limited');
				const body = (req.body ?? {}) as Record<string, unknown>;
				const run = { 'check-in': checkIn, 'check-in-by-name': checkInByName, 'walk-in': walkIn }[action as 'check-in'];
				return void res.json(await run(db, slug, body));
			}
			// A POST, so names typed stay out of the request logs
			if ((match = path.match(SEARCH_ROUTE))) {
				if (req.method !== 'POST') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				const slug = match[1];
				if (!(await allowAttempt(db, clientIp(req), `${slug}|search`, Date.now(), searchRateLimit()))) return fail(res, 429, 'rate-limited');
				return void res.json(await searchNames(db, slug, (req.body ?? {}) as Record<string, unknown>));
			}
			if (SIGN_IN_ROUTE.test(path)) {
				if (req.method !== 'POST') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				const body = (req.body ?? {}) as Record<string, unknown>;
				const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
				const allowed =
					(await allowAttempt(db, clientIp(req), 'sign-in', Date.now(), SIGN_IN_LIMIT_PER_IP)) &&
					(await allowAttempt(db, email, 'sign-in', Date.now(), SIGN_IN_LIMIT_PER_EMAIL));
				if (!allowed) return fail(res, 429, 'rate-limited');
				return void res.json(await sendSignInLink(db, auth, mail(), body, [req.headers.origin].flat()[0]));
			}
			if (SIGN_IN_CODE_ROUTE.test(path)) {
				if (req.method !== 'POST') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				const body = (req.body ?? {}) as Record<string, unknown>;
				const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
				const now = Date.now();
				const allowed =
					(await allowAttempt(db, clientIp(req), 'sign-in-code', now, CODE_LIMIT_PER_IP)) &&
					(await allowAttempt(db, email, 'sign-in-code', now, CODE_LIMIT_PER_EMAIL)) &&
					(await allowAttempt(db, email, 'sign-in-code', now, CODE_LIMIT_PER_EMAIL_PER_DAY, DAY_MS));
				if (!allowed) return fail(res, 429, 'rate-limited');
				return void res.json(await signInWithCode(db, auth, body));
			}
			if ((match = path.match(ADMIN_TEAM_ROUTE))) {
				if (req.method !== 'DELETE') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				return void res.json(await deleteTeam(db, auth, req.headers.authorization, match[1]));
			}
			if ((match = path.match(ADMIN_INVITE_ROUTE))) {
				if (req.method !== 'POST') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				return void res.json(await resendInvite(db, auth, mail, req.headers.authorization, decodeURIComponent(match[1]).toLowerCase()));
			}
			if ((match = path.match(ADMIN_ORGANISER_ROUTE))) {
				res.set('Cache-Control', 'no-store');
				const id = decodeURIComponent(match[1]).toLowerCase();
				if (req.method === 'PATCH') return void res.json(await editOrganiser(db, auth, req.headers.authorization, id, (req.body ?? {}) as Record<string, unknown>));
				if (req.method === 'DELETE') return void res.json(await removeOrganiser(db, auth, req.headers.authorization, id));
				return fail(res, 405, 'invalid');
			}
			if ((match = path.match(ADMIN_QUESTIONS_ROUTE))) {
				if (req.method !== 'POST') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				return void res.json(await sendQuestions(db, auth, mail, req.headers.authorization, decodeURIComponent(match[1])));
			}
			// POSTs, so the link's token stays out of the request logs
			if ((match = path.match(QUESTIONS_ROUTE))) {
				if (req.method !== 'POST') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				if (!(await allowAttempt(db, clientIp(req), 'questions', Date.now(), QUESTIONS_LIMIT_PER_IP))) return fail(res, 429, 'rate-limited');
				const run = match[1] === 'open' ? openQuestions : answerQuestions;
				return void res.json(await run(db, (req.body ?? {}) as Record<string, unknown>));
			}
			if (ONBOARDING_TEAM_ROUTE.test(path)) {
				if (req.method !== 'POST') return fail(res, 405, 'invalid');
				res.set('Cache-Control', 'no-store');
				return void res.json(await setUpTeam(db, auth, req.headers.authorization, (req.body ?? {}) as Record<string, unknown>));
			}
			return fail(res, 404, 'not-found');
		} catch (error) {
			if (error instanceof ApiFailure) return fail(res, error.status, error.code);
			logger.error('Check-in API failed', { path, method: req.method, error });
			await reportError(error, 'api');
			return fail(res, 500, 'server');
		}
	};
}
