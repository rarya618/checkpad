// Attendee CSVs from registration platforms, read into an import plan. Columns are matched
// by name, never by platform, so Bevy, Luma, Humanitix and lookalike exports go through the same steps.
// Anything with a meaning beyond its name hangs off a column too: a status column filters
// out the waitlist (or marks it, when the organiser asks for it), a lone name column is split. The platform is recognised only to name it
// in the dialog and to record where each attendee came from (`source`).
import { parseCsv } from './csv';
import { looksLikeEmail } from './checkIn';
import type { RosterAttendee } from './roster';

export type ImportSource = 'bevy' | 'luma' | 'humanitix' | 'csv';

export const sourceName: Record<ImportSource, string> = { bevy: 'Bevy', luma: 'Luma', humanitix: 'Humanitix', csv: 'CSV' };

export interface ImportRow {
	firstName: string;
	lastName: string;
	email: string;
	/**
	 * Ticket number, or the platform's ID for the person when it has no tickets (Luma's guest_id).
	 * Humanitix numbers tickets within an order ("2nd"), so theirs is the order ID and that number.
	 */
	ticket: string;
	ticketType: string;
	/** Question → answer, for the file's registration questions; blank answers left out. */
	answers: Record<string, string>;
	/** When they registered on the platform; absent when the file has no date we can read. */
	registeredAt?: Date;
	/** What was paid for the ticket, when the file says. */
	payment?: ImportPayment;
	/** On the platform's waitlist, added because the organiser asked: out of the counts unless they check in. */
	waitlisted?: true;
}

/**
 * One ticket's money, as the platform reports it: amounts in cents under the names in
 * `moneyColumns`, and the codes used. Saved apart from the attendee, for organisers only.
 */
export interface ImportPayment {
	amounts: Record<string, number>;
	currency?: string;
	discountCode?: string;
	accessCode?: string;
	gateway?: string;
}

// Money columns → the names their amounts are saved under. Humanitix's report has them per
// ticket, so they add up across an order. Bevy writes "hidden" for some, which is left out.
const moneyColumns: Record<string, string> = {
	price: 'price',
	paid: 'paid',
	ticketpricepaid: 'paid', // Bevy
	amount: 'paid', // Luma
	amounttax: 'tax',
	amountdiscount: 'discount',
	humanitixpassedonfees: 'passedOnFees',
	humanitixabsorbedfees: 'absorbedFees',
	amexsurcharge: 'amexSurcharge',
	customtax: 'customTax',
	zipfeeabsorbed: 'zipFee',
	afterpayfeeabsorbed: 'afterpayFee',
	refunds: 'refunds',
	feerebate: 'feeRebate',
	yourearnings: 'earnings',
	refundedfees: 'refundedFees',
	discountredeemed: 'discount',
	taxonsales: 'taxOnSales',
	taxonbookingfees: 'taxOnBookingFees',
};
const codeColumns: Record<string, Exclude<keyof ImportPayment, 'amounts'>> = {
	currency: 'currency',
	discountcodeused: 'discountCode',
	couponcode: 'discountCode',
	accesscodeused: 'accessCode',
	accesscode: 'accessCode',
	gateway: 'gateway',
};

/** "$1,234.50" → 123450, "-$5.00" or "($5.00)" → -500; anything else is left out. */
export function parseCents(text: string): number | undefined {
	const m = text.trim().match(/^(-)?\(?(-)?\s*(?:[A-Z]{3}\s*)?[$€£¥]?\s*(\d{1,3}(?:,\d{3})*|\d+)(?:\.(\d{1,2}))?\s*(?:[A-Z]{3})?\)?$/i);
	if (!m) return undefined;
	const [, minus, innerMinus, whole, frac = ''] = m;
	const cents = Number(whole.replace(/,/g, '')) * 100 + Number(frac.padEnd(2, '0'));
	return minus || innerMinus || /^\(.*\)$/.test(text.trim()) ? -cents : cents;
}

/** Statuses that mean someone registered and is no longer coming, saved as declines. */
export type DeclineStatus = 'declined' | 'not-going' | 'cancelled' | 'refunded';

/** Someone the file says is no longer coming: their record, saved apart from the list. */
export interface ImportDecline extends Omit<ImportRow, 'payment'> {
	status: DeclineStatus;
	/** Saved by an earlier import already, so it's updated, keeping when it was first seen. */
	saved: boolean;
	// `ticket` is the saved decline's or the list's spelling of it, when either has one
}

/** What became of an approval request on the platform; `withdrew` is them no longer coming before anyone approved them. */
export type ApprovalOutcome = 'approved' | 'declined' | 'waitlisted' | 'withdrew';

/** Someone the file says is waiting for approval on the platform: saved for organisers to review. */
export interface ImportRequest extends Omit<ImportRow, 'payment' | 'waitlisted'> {
	/** Saved by an earlier import already, so it's updated, keeping when it was first seen and any decision. */
	saved: boolean;
}

/** Someone the file has as checked in who isn't checked in here yet, and when they arrived. */
export interface ImportCheckIn {
	ticket: string;
	at: Date;
}

export interface ImportPlan {
	fileName: string;
	source: ImportSource;
	rowCount: number;
	/** Every registration question in the file, as its column headers, in the file's order. */
	allQuestions: string[];
	/** The questions whose answers are saved: all of them, less those the organiser leaves out. */
	questions: string[];
	added: ImportRow[];
	updated: ImportRow[];
	unchanged: number;
	/** Reason → spreadsheet row numbers (the header is row 1). */
	skipped: Map<string, number[]>;
	/** Everyone the file says is no longer coming (declined, not going, cancelled, refunded), saved for Analytics. */
	declines: ImportDecline[];
	/** Of them, people on the list who haven't checked in here: taken off it when the organiser asks. Their tickets. */
	leaving: string[];
	/** Of them, people already checked in here, who stay on the list whatever the organiser chooses. Their tickets. */
	declinedCheckedIn: string[];
	/** Saved declines whose ticket the file has as coming again: their decline is removed. */
	undeclined: string[];
	/** Everyone waiting for approval on the platform, saved apart from the list for organisers to review (requests.ts). */
	requests: ImportRequest[];
	/** Saved requests the file no longer has as waiting: settled on the platform, so their request is removed and the outcome kept for Analytics. */
	resolvedRequests: { ticket: string; outcome: ApprovalOutcome }[];
	/** Rows on the platform's waitlist: skipped, or added as waitlisted when `addWaitlist`. */
	waitlist: number[];
	/** The file has a status column, so it says who's no longer coming (Bevy's exports don't). */
	tracksStatus: boolean;
	/**
	 * Check-ins the file records for people who aren't checked in here, imported only when the
	 * organiser asks. Check-ins made here always stay as they are.
	 */
	checkIns: ImportCheckIn[];
	/** Rows checked in on the platform with no check-in time we can read. */
	checkInsWithoutTime: number[];
	/**
	 * New tickets whose email another ticket has, as rows: skipped unless `keepSharedEmails`,
	 * then added as people of their own. Emails of walk-ins aren't counted: those are always skipped.
	 */
	sharedEmails: number[];
	/** Every imported ticket's payment, new, updated or unchanged. */
	payments: { ticket: string; payment: ImportPayment }[];
	/** People on the list whose saved answers include a question left out, which an import removes. */
	answersRemoved: number;
	/** People on the list but not in this file whose answers lose the questions left out: ticket → what's left. */
	strippedAnswers: { ticket: string; answers: Record<string, string> }[];
}

export interface ImportOptions {
	/** Import every ticket, even when its email is on another ticket: one buyer's email on a group's tickets. */
	keepSharedEmails?: boolean;
	/** Questions not to save answers to; answers already saved to them are removed. */
	skipQuestions?: string[];
	/** Tickets of the declines earlier imports saved for this event. */
	savedDeclines?: string[];
	/** Tickets of the approval requests earlier imports saved for this event. */
	savedRequests?: string[];
	/** Add people on the waitlist, marked as waitlisted, rather than skipping them. */
	addWaitlist?: boolean;
}

export type ImportError =
	| { kind: 'not-csv'; fileName: string; fileType: string }
	| { kind: 'missing-columns'; fileName: string; missing: string[] };

// Headers vary between exports ("First Name", "first_name"…), so they're compared on letters
// and digits only. Each list is in order of preference: the first one the file has wins, so
// Bevy's "Ticket number" beats its "Order number", which one person's tickets share.
const columns = {
	firstName: ['firstname', 'first', 'givenname'],
	lastName: ['lastname', 'last', 'surname', 'familyname'],
	name: ['name', 'fullname', 'attendeename', 'guestname'],
	email: ['email', 'emailaddress'],
	ticket: ['ticketnumber', 'ticketno', 'ticketid', 'barcode', 'ticket', 'guestid', 'attendeeid', 'registrationid', 'ordernumber'],
	ticketType: ['tickettitle', 'tickettype', 'ticketname'],
	status: ['approvalstatus', 'attendeestatus', 'registrationstatus', 'status'],
	// Luma's created_at, Bevy's "Paid date (UTC)", Humanitix's "Order date & time"
	registeredAt: ['registeredat', 'registrationdate', 'registrationtime', 'createdat', 'orderdate', 'orderdatetime', 'paiddateutc', 'paiddate'],
	// The time zone of a registration date that doesn't carry one (Humanitix's "AEDT")
	timeZone: ['timezone'],
	// What a ticket number counts within, when it's "1st", "2nd"… (Humanitix's "Order id")
	order: ['orderid'],
	// When they checked in on the platform: Luma's checked_in_at, Bevy's "Check in date (UTC)",
	// Humanitix's "Checked in date"; and whether they did, where it's said apart from the time
	checkedInAt: ['checkedinat', 'checkindateutc', 'checkedindate', 'checkindate', 'checkintime'],
	checkedIn: ['checkedin'],
} as const;
type Column = keyof typeof columns;

// Columns the platforms add themselves. They aren't the organiser's questions, and some
// (phone numbers, payments, wallets, ad clicks) aren't Checkpad's to keep.
const platformColumns = new Set([
	// Bevy
	'ordernumber', 'ticketnumber', 'twitter', 'company', 'title', 'featured', 'tickettitle', 'ticketvenue', 'accesscode',
	'discount', 'price', 'currency', 'numberoftickets', 'paidbyname', 'paidbyemail', 'paiddateutc', 'checkindateutc',
	'ticketpricepaid',
	// Luma
	'guestid', 'phonenumber', 'createdat', 'approvalstatus', 'checkedinat', 'utmsource', 'utmmedium', 'utmcampaign',
	'utmterm', 'utmcontent', 'googleclickid', 'metaclickid', 'xclickid', 'linkedinclickid', 'tiktokclickid',
	'redditclickid', 'yandexclickid', 'referrer', 'referredby', 'qrcodeurl', 'amount', 'amounttax', 'amountdiscount',
	'couponcode', 'ethaddress', 'solanaaddress', 'surveyresponserating', 'surveyresponsefeedback', 'tickettypeid',
	'ticketname',
	// Humanitix
	'event', 'seatinglocation', 'tablenumber', 'seatnumber', 'seatnote', 'reportinggroup', 'package', 'orderid', 'ticketno',
	'orderdatetime', 'timezone', 'buyerfirstname', 'buyerlastname', 'buyermobile', 'buyeremail', 'paid',
	'humanitixpassedonfees', 'humanitixabsorbedfees', 'amexsurcharge', 'customtax', 'zipfeeabsorbed',
	'afterpayfeeabsorbed', 'refunds', 'feerebate', 'yourearnings', 'refundedfees', 'discountcodeused', 'discountredeemed',
	'taxonsales', 'taxonbookingfees', 'gateway', 'accesscodeused', 'checkedin', 'checkedindate', 'eventdate', 'eventtime',
	'qrcodedata', 'saleschannel', 'ordernotes',
]);
// The same kinds of columns from platforms not listed above. Only checked against short
// headers, so a question like "What do you hope to learn?" never matches by accident.
const platformLike = /phone|mobile|address|postcode|zip|card|price|amount|paid|payment|tax|discount|coupon|currency|order|utm|click|referr|wallet|qrcode|date|time|createdat|^id$|guestid|attendeeid|userid|uuid/;

// Statuses that mean the person is coming. A blank status counts as coming.
const coming = new Set(['', 'approved', 'going', 'attending', 'confirmed', 'registered', 'checkedin', 'active', 'valid', 'complete', 'completed']);
// Statuses that mean the person is on the waitlist: skipped, unless the organiser adds them
const onWaitlist = new Set(['waitlist', 'waitlisted', 'onwaitlist', 'onthewaitlist']);
const notComing: Record<string, string> = {
	onwaitlist: 'On the waitlist',
	onthewaitlist: 'On the waitlist',
	waitlist: 'On the waitlist',
	waitlisted: 'On the waitlist',
	declined: 'Declined',
	invited: 'Invited but not registered',
};
// Statuses that mean they're waiting for the organiser's approval: saved for review, not added
const awaitingApproval = new Set(['pending', 'pendingapproval', 'awaitingapproval']);
// Statuses that mean they registered and then stopped coming: saved, not just skipped
const noLongerComing: Record<string, DeclineStatus> = {
	declined: 'declined',
	notgoing: 'not-going',
	cancelled: 'cancelled',
	canceled: 'cancelled',
	refunded: 'refunded',
};

const MAX_QUESTIONS = 50; // firestore.rules
const MAX_QUESTION = 300;
const MAX_ANSWER = 1000;

const key = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, '');

function detectSource(keys: string[]): ImportSource {
	const has = (k: string) => keys.includes(k);
	if (has('guestid') && (has('approvalstatus') || has('qrcodeurl'))) return 'luma';
	if (has('ticketnumber') && (has('ordernumber') || has('tickettitle'))) return 'bevy';
	if (has('qrcodedata') || (has('orderid') && has('ticketno') && has('buyeremail'))) return 'humanitix';
	return 'csv';
}

/** "Excel file" for .xlsx, or the extension in capitals. */
export function fileType(name: string) {
	const ext = name.split('.').pop()?.toLowerCase() ?? '';
	if (ext === 'xlsx' || ext === 'xls') return 'Excel file';
	if (ext === 'numbers') return 'Numbers file';
	return ext ? `${ext.toUpperCase()} file` : 'File';
}

/** "Mary Jane Smith" → ["Mary Jane", "Smith"]; one word is a first name only. */
function splitName(name: string): [string, string] {
	const words = name.split(/\s+/).filter(Boolean);
	if (words.length < 2) return [words[0] ?? '', ''];
	return [words.slice(0, -1).join(' '), words[words.length - 1]];
}

// The time zones Humanitix's events are in, as it abbreviates them, and their UTC offsets
const zoneOffsets: Record<string, string> = {
	UTC: 'Z', GMT: 'Z', BST: '+01:00', AWST: '+08:00', ACST: '+09:30', ACDT: '+10:30', AEST: '+10:00', AEDT: '+11:00',
	NZST: '+12:00', NZDT: '+13:00', HST: '-10:00', AKST: '-09:00', AKDT: '-08:00', PST: '-08:00', PDT: '-07:00',
	MST: '-07:00', MDT: '-06:00', CST: '-06:00', CDT: '-05:00', EST: '-05:00', EDT: '-04:00',
};

/**
 * "2026-08-21T03:12:45.123Z" (Luma), "2026-08-21 03:12:45" (Bevy) or "2026-08-21 1:12 pm"
 * (Humanitix), UTC unless it or `zone` says otherwise. Anything else is left out rather than
 * guessed: "08/09/2026" could be either month, and so could a time zone we don't know.
 */
export function parseRegisteredAt(text: string, zone = ''): Date | undefined {
	const m = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?\s*([ap]m)?)?\s*(Z|[A-Z]{3,4}|[+-]\d{2}:?\d{2})?$/i);
	if (!m) return undefined;
	const [, y, mo, d, hour = '0', mi = '00', s = '00', frac = '', meridiem, ownZone] = m;
	// Date would roll 30 February over to 2 March
	if (Number(d) < 1 || Number(d) > new Date(Date.UTC(Number(y), Number(mo), 0)).getUTCDate()) return undefined;
	let h = Number(hour);
	if (meridiem) {
		if (h < 1 || h > 12) return undefined;
		h = (h % 12) + (meridiem.toLowerCase() === 'pm' ? 12 : 0);
	}
	const z = (ownZone ?? zone.trim()) || 'Z';
	const offset = /^[+-]/.test(z) ? z.replace(/^([+-]\d{2})(\d{2})$/, '$1:$2') : z.toUpperCase() === 'Z' ? 'Z' : zoneOffsets[z.toUpperCase()];
	if (!offset) return undefined;
	const date = new Date(`${y}-${mo}-${d}T${String(h).padStart(2, '0')}:${mi}:${s}${frac}${offset}`);
	return Number.isNaN(date.getTime()) ? undefined : date;
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Sat 10th Oct 2026, 11:25 am AEDT" (Humanitix's check-in times), or any format parseRegisteredAt reads. */
export function parseCheckedInAt(text: string): Date | undefined {
	const m = text.match(/^(?:[a-z]+,?\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?\s+(\d{4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]m)?)\s*([a-z]{3,4}|[+-]\d{2}:?\d{2})?$/i);
	if (!m) return parseRegisteredAt(text);
	const [, d, mon, y, time, zone = ''] = m;
	const mo = months.indexOf(mon.toLowerCase()) + 1;
	if (!mo) return undefined;
	return parseRegisteredAt(`${y}-${String(mo).padStart(2, '0')}-${d.padStart(2, '0')} ${time}`, zone);
}

// Values of a "checked in" column that mean they did
const checkedInValues = new Set(['checkedin', 'yes', 'y', 'true', '1']);

/** Same questions and answers, whatever their order. */
function sameAnswers(a: Record<string, string> = {}, b: Record<string, string> = {}) {
	const ak = Object.keys(a);
	return ak.length === Object.keys(b).length && ak.every((k) => a[k] === b[k]);
}

export async function planImport(file: File, roster: RosterAttendee[], options: ImportOptions = {}): Promise<ImportPlan | ImportError> {
	if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
		return { kind: 'not-csv', fileName: file.name, fileType: fileType(file.name) };
	}
	return planFromText(file.name, await file.text(), roster, options);
}

export function planFromText(
	fileName: string,
	text: string,
	roster: Pick<
		RosterAttendee,
		'ticket' | 'email' | 'firstName' | 'lastName' | 'ticketType' | 'answers' | 'registeredAt' | 'checkedInAt' | 'walkIn' | 'mergedTickets' | 'otherEmails' | 'waitlisted'
	>[],
	options: ImportOptions = {},
): ImportPlan | ImportError {
	const [header = [], ...rows] = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ''));
	const keys = header.map(key);
	const index = Object.fromEntries(
		(Object.keys(columns) as Column[]).map((c) => {
			const found = (columns[c] as readonly string[]).find((name) => keys.includes(name));
			return [c, found ? keys.indexOf(found) : -1];
		}),
	) as Record<Column, number>;

	const missing = [
		...(index.firstName < 0 && index.name < 0 ? ['first name'] : []),
		...(index.email < 0 ? ['email'] : []),
		...(index.ticket < 0 ? ['ticket number'] : []),
	];
	if (missing.length) return { kind: 'missing-columns', fileName, missing };

	// Every other column with a header is one of the organiser's questions
	const used = new Set(Object.values(index));
	const questionColumns: { col: number; question: string }[] = [];
	const seenQuestions = new Set<string>();
	header.forEach((h, col) => {
		const question = h.trim().slice(0, MAX_QUESTION);
		const k = keys[col];
		if (used.has(col) || !k || platformColumns.has(k) || /^__.*__$/.test(question) || seenQuestions.has(question)) return;
		if (question.split(/\s+/).length <= 3 && platformLike.test(k)) return;
		if (questionColumns.length >= MAX_QUESTIONS) return;
		seenQuestions.add(question);
		questionColumns.push({ col, question });
	});

	// Answers to questions left out aren't kept, here or on anyone already on the list
	const skipQuestions = new Set(options.skipQuestions ?? []);
	const keptColumns = questionColumns.filter((q) => !skipQuestions.has(q.question));

	const moneyCols = keys.flatMap((k, col) => (moneyColumns[k] ? [{ col, name: moneyColumns[k] }] : []));
	const codeCols = keys.flatMap((k, col) => (codeColumns[k] ? [{ col, name: codeColumns[k] }] : []));

	const byTicket = new Map(roster.filter((a) => a.ticket).map((a) => [a.ticket!.toLowerCase(), a]));
	const savedDeclines = new Map((options.savedDeclines ?? []).map((t) => [t.toLowerCase(), t]));
	const savedRequests = new Map((options.savedRequests ?? []).map((t) => [t.toLowerCase(), t]));
	// One ticket per person, unless asked otherwise: people register twice (once under an account
	// handle, say), and the counts and turnout are per person. Walk-ins count too, always, so a
	// late list doesn't add them again.
	// Emails of tickets an organiser merged in count as theirs, and those tickets never come back
	const onList = new Set(roster.flatMap((a) => [a.email.toLowerCase(), ...(a.otherEmails ?? [])]));
	const merged = new Set(roster.flatMap((a) => a.mergedTickets ?? []).map((t) => t.toLowerCase()));
	const walkedIn = new Set(roster.filter((a) => a.walkIn).map((a) => a.email.toLowerCase()));
	const seen = new Set<string>();
	const seenEmails = new Set<string>();
	const plan: ImportPlan = {
		fileName,
		source: detectSource(keys),
		rowCount: rows.length,
		allQuestions: questionColumns.map((q) => q.question),
		questions: keptColumns.map((q) => q.question),
		added: [],
		updated: [],
		unchanged: 0,
		skipped: new Map(),
		declines: [],
		requests: [],
		resolvedRequests: [],
		leaving: [],
		declinedCheckedIn: [],
		undeclined: [],
		waitlist: [],
		tracksStatus: index.status >= 0,
		checkIns: [],
		checkInsWithoutTime: [],
		sharedEmails: [],
		payments: [],
		answersRemoved: 0,
		strippedAnswers: [],
	};
	const skip = (reason: string, row: number) => plan.skipped.set(reason, [...(plan.skipped.get(reason) ?? []), row]);

	rows.forEach((cells, i) => {
		const cell = (col: number) => (col >= 0 ? (cells[col] ?? '').trim() : '');
		const rowNumber = i + 2;

		const status = cell(index.status);
		const declined = noLongerComing[key(status)];
		const waitlisted = onWaitlist.has(key(status));
		const pending = awaitingApproval.has(key(status));
		if (waitlisted) plan.waitlist.push(rowNumber);
		if (!coming.has(key(status)) && !declined && !pending && !(waitlisted && options.addWaitlist)) return skip(notComing[key(status)] ?? `Status is “${status}”`, rowNumber);

		let firstName = cell(index.firstName);
		let lastName = cell(index.lastName);
		if (!firstName && index.name >= 0) [firstName, lastName] = splitName(cell(index.name));
		const answers: Record<string, string> = {};
		for (const { col, question } of keptColumns) {
			const answer = cell(col).slice(0, MAX_ANSWER);
			if (answer) answers[question] = answer;
		}
		// "2nd" in an order is a ticket number only with the order's ID: "S6TFX6HG-2"
		let ticket = cell(index.ticket);
		const nth = ticket.match(/^(\d+)(?:st|nd|rd|th)$/i);
		if (nth && cell(index.order)) ticket = `${cell(index.order)}-${Number(nth[1])}`;
		const row: ImportRow = { firstName, lastName, email: cell(index.email), ticket, ticketType: cell(index.ticketType), answers, ...(waitlisted && { waitlisted: true as const }) };
		const registeredAt = parseRegisteredAt(cell(index.registeredAt), cell(index.timeZone));
		if (registeredAt) row.registeredAt = registeredAt;
		if (moneyCols.length || codeCols.length) {
			const payment: ImportPayment = { amounts: {} };
			for (const { col, name } of moneyCols) {
				const cents = parseCents(cell(col));
				if (cents !== undefined) payment.amounts[name] = cents;
			}
			for (const { col, name } of codeCols) {
				const code = cell(col).slice(0, 100);
				if (code) payment[name] = code;
			}
			// Free tickets with no code aren't worth a record: no payment means nothing was paid
			if (Object.values(payment.amounts).some((cents) => cents !== 0) || payment.discountCode || payment.accessCode) row.payment = payment;
		}

		if (!row.email) return skip('No email address', rowNumber);
		// The rest match what the database accepts (firestore.rules), so one bad row can't stop the import
		if (!looksLikeEmail(row.email)) return skip('Email address isn’t valid', rowNumber);
		row.email = row.email.toLowerCase();
		if (!row.firstName) return skip('No first name', rowNumber);
		if (row.firstName.length > 100 || row.lastName.length > 100 || row.ticketType.length > 100) return skip('Name or ticket type is too long', rowNumber);
		if (!row.ticket) return skip('No ticket number', rowNumber);
		if (row.ticket.length > 100 || row.ticket.includes('/') || /^\.\.?$|^__.*__$/.test(row.ticket)) return skip('Ticket number can’t be used', rowNumber);
		if (seen.has(row.ticket.toLowerCase())) return skip('Same ticket number as an earlier row', rowNumber);
		seen.add(row.ticket.toLowerCase());
		if (merged.has(row.ticket.toLowerCase()) && !byTicket.has(row.ticket.toLowerCase())) return skip('Merged with another ticket on the list', rowNumber);

		// Approved or declined on the platform since the last import: no longer a request
		const requestedAs = savedRequests.get(row.ticket.toLowerCase());
		if (requestedAs && !pending) {
			const outcome = declined === 'declined' ? 'declined' : declined ? 'withdrew' : waitlisted ? 'waitlisted' : 'approved';
			plan.resolvedRequests.push({ ticket: requestedAs, outcome });
		}
		if (pending) {
			const { payment: _, waitlisted: __, ...person } = row;
			plan.requests.push({ ...person, ticket: requestedAs ?? row.ticket, saved: requestedAs !== undefined });
			return;
		}

		const existing = byTicket.get(row.ticket.toLowerCase());
		if (declined) {
			// The whole record, for Analytics; what this file doesn't say comes from the list
			const { payment: _, ...person } = row;
			if (existing) {
				if (!person.ticketType && existing.ticketType) person.ticketType = existing.ticketType;
				if (!plan.allQuestions.length && existing.answers) person.answers = existing.answers;
				if (!person.registeredAt && existing.registeredAt) person.registeredAt = existing.registeredAt;
			}
			const savedAs = savedDeclines.get(row.ticket.toLowerCase());
			plan.declines.push({ ...person, ticket: savedAs ?? existing?.ticket ?? row.ticket, status: declined, saved: savedAs !== undefined });
			// Walk-ins have Checkpad's own tickets, so a file never declines one
			if (existing && !existing.walkIn) (existing.checkedInAt ? plan.declinedCheckedIn : plan.leaving).push(existing.ticket!);
			return;
		}
		const wasDeclined = savedDeclines.get(row.ticket.toLowerCase());
		if (wasDeclined) plan.undeclined.push(wasDeclined);
		// A ticket already on the list is updated whatever its email; a new one needs a new email
		if (!existing && (onList.has(row.email) || seenEmails.has(row.email))) {
			if (walkedIn.has(row.email)) return skip('Already on the list as a walk-in', rowNumber);
			plan.sharedEmails.push(rowNumber);
			if (!options.keepSharedEmails) return skip(onList.has(row.email) ? 'Already on the list with another ticket' : 'Same email as an earlier row', rowNumber);
		}
		seenEmails.add(row.email);
		// Without a separate "checked in" column, a check-in time is enough
		const checkedIn = index.checkedIn >= 0 ? checkedInValues.has(key(cell(index.checkedIn))) : cell(index.checkedInAt) !== '';
		if (checkedIn && !existing?.checkedInAt) {
			const at = parseCheckedInAt(cell(index.checkedInAt));
			// The database won't take a check-in from the future (firestore.rules)
			if (at && at.getTime() <= Date.now()) plan.checkIns.push({ ticket: row.ticket, at });
			else plan.checkInsWithoutTime.push(rowNumber);
		}
		// Saved with every import, so a refund on the platform shows up here too
		if (row.payment) plan.payments.push({ ticket: row.ticket, payment: row.payment });
		if (!existing) plan.added.push(row);
		else if (
			existing.firstName !== row.firstName ||
			existing.lastName !== row.lastName ||
			(row.ticketType && existing.ticketType !== row.ticketType) ||
			(plan.allQuestions.length > 0 && !sameAnswers(existing.answers, row.answers)) ||
			// Off the waitlist with a place, or back on it
			!!existing.waitlisted !== !!row.waitlisted ||
			// Lists imported before Checkpad kept registration dates get them on the next import
			(row.registeredAt && existing.registeredAt?.getTime() !== row.registeredAt.getTime())
		)
			plan.updated.push(row);
		else plan.unchanged++;
	});
	if (skipQuestions.size) {
		for (const a of roster) {
			const answers = a.answers ?? {};
			if (!Object.keys(answers).some((q) => skipQuestions.has(q))) continue;
			plan.answersRemoved++;
			// People in the file get their answers replaced above; the rest are trimmed here
			if (a.ticket && !seen.has(a.ticket.toLowerCase())) {
				plan.strippedAnswers.push({ ticket: a.ticket, answers: Object.fromEntries(Object.entries(answers).filter(([q]) => !skipQuestions.has(q))) });
			}
		}
	}
	return plan;
}

export function importCount(plan: ImportPlan) {
	return plan.added.length + plan.updated.length + plan.unchanged;
}

export function skippedCount(plan: ImportPlan) {
	return [...plan.skipped.values()].reduce((n, rows) => n + rows.length, 0);
}

/** "rows 18, 47 and 90" */
export function rowList(rows: number[]) {
	if (rows.length === 1) return `row ${rows[0]}`;
	return `rows ${rows.slice(0, -1).join(', ')} and ${rows[rows.length - 1]}`;
}
