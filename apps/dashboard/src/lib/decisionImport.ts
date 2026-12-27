// Decisions made outside Checkpad, read back into Approvals: a CSV with a guest ID and approve or
// decline on each row, worked out in a spreadsheet or by an AI tool from the platform's guest list.
// Only people still to review are decided: a decision already made here stays, the answers'
// (autoDecline.ts) included, and so does anyone the file is unclear about.
import { fileType } from './attendeeImport';
import { parseCsv } from './csv';
import type { ApprovalRequest, Decision } from './requests';

export interface DecisionRow {
	ticket: string;
	name: string;
	/** Why, when the file says: shown before importing, and kept for people it declines. */
	reason: string;
}

export interface DecisionPlan {
	approve: DecisionRow[];
	decline: DecisionRow[];
	/** In the file with a decision, but already approved or declined here. */
	alreadyDecided: number;
	/** Reason → spreadsheet row numbers (the header is row 1). */
	skipped: Map<string, number[]>;
}

export type DecisionFileError = { kind: 'not-csv'; fileType: string } | { kind: 'missing-columns'; missing: string[] };

const idColumns = ['guestid', 'ticket', 'ticketnumber', 'ticketid', 'id'];
// Not the platform's own status column: a guest list says who's pending there, not what to do
const decisionColumns = ['decision', 'recommendation', 'approveordecline', 'approvedecline'];
const reasonColumns = ['reason', 'reasons', 'reasoning', 'rationale', 'why', 'explanation'];

const decisions: Record<string, Decision> = {
	approve: 'approve', approved: 'approve', accept: 'approve', accepted: 'approve', yes: 'approve',
	decline: 'decline', declined: 'decline', reject: 'decline', rejected: 'decline', no: 'decline',
};

const MAX_REASON = 500; // firestore.rules

const key = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

export async function readDecisionFile(file: File): Promise<string | DecisionFileError> {
	if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') return { kind: 'not-csv', fileType: fileType(file.name) };
	return file.text();
}

export function planDecisions(text: string, requests: ApprovalRequest[]): DecisionPlan | DecisionFileError {
	const [header, ...rows] = parseCsv(text)
		.map((cells, i) => ({ cells, row: i + 1 }))
		.filter(({ cells }) => cells.some((c) => c.trim() !== ''));
	const keys = (header?.cells ?? []).map(key);
	const find = (names: string[]) => keys.indexOf(names.find((n) => keys.includes(n)) ?? '-');
	const id = find(idColumns);
	const decisionCol = find(decisionColumns);
	const reasonCol = find(reasonColumns);
	const missing = [...(id < 0 ? ['guest ID'] : []), ...(decisionCol < 0 ? ['decision'] : [])];
	if (missing.length) return { kind: 'missing-columns', missing };

	const plan: DecisionPlan = { approve: [], decline: [], alreadyDecided: 0, skipped: new Map() };
	const skip = (reason: string, row: number) => plan.skipped.set(reason, [...(plan.skipped.get(reason) ?? []), row]);
	const waiting = new Map(requests.map((r) => [r.ticket.toLowerCase(), r]));

	const byGuest = new Map<string, { row: number; decision: string; reason: string }[]>();
	for (const { cells, row } of rows) {
		const ticket = (cells[id] ?? '').trim().toLowerCase();
		if (!ticket) {
			skip('No guest ID', row);
			continue;
		}
		const entry = { row, decision: key(cells[decisionCol] ?? ''), reason: (cells[reasonCol] ?? '').trim().slice(0, MAX_REASON) };
		byGuest.set(ticket, [...(byGuest.get(ticket) ?? []), entry]);
	}

	for (const [ticket, entries] of byGuest) {
		const skipAll = (reason: string) => entries.forEach((e) => skip(reason, e.row));
		const request = waiting.get(ticket);
		const [first] = entries;
		const decision = Object.hasOwn(decisions, first.decision) ? decisions[first.decision] : null;
		if (!request) skipAll('Not waiting for approval here');
		else if (entries.some((e) => (Object.hasOwn(decisions, e.decision) ? decisions[e.decision] : null) !== decision)) skipAll('Listed twice with different decisions');
		else if (!decision) skipAll('No clear approve or decline');
		else if (request.decision) plan.alreadyDecided++;
		else plan[decision].push({ ticket: request.ticket, name: `${request.firstName} ${request.lastName}`.trim(), reason: first.reason });
	}
	for (const list of plan.skipped.values()) list.sort((a, b) => a - b);
	return plan;
}
