// Declining people on Approvals by their answers: organisers choose which answers to which
// registration questions decline someone (event.autoDecline). Nothing is saved on the request:
// it's worked out wherever requests are read, so changing the answers applies to everyone at
// once, and to each import. An organiser's own decision always wins, and so does putting someone
// back to review. A blank never declines anyone: the question may have been added after they
// registered, or left out of the import.
import { answerKey } from './answerFilters';
import type { ApprovalRequest } from './requests';

/** Question → the answers that decline someone. */
export type AutoDecline = Record<string, string[]>;

export interface AutoDeclineMatch {
	question: string;
	answer: string;
}

/** The first answer that declines them, or null. */
export function autoDeclineMatch(answers: Record<string, string> | undefined, rule: AutoDecline): AutoDeclineMatch | null {
	for (const [question, declined] of Object.entries(rule)) {
		const answer = answers?.[question]?.trim();
		if (answer && declined.some((d) => answerKey(d) === answerKey(answer))) return { question, answer };
	}
	return null;
}

/** Whether their answers decide: no organiser has approved or declined them, or put them back to review. */
export const answersDecide = (r: Pick<ApprovalRequest, 'decision' | 'autoDeclined' | 'keptInReview'>) => !r.keptInReview && (!r.decision || Boolean(r.autoDeclined));

/** The requests with everyone the answers decline marked as declined. */
export function withAutoDecline(requests: ApprovalRequest[], rule: AutoDecline): ApprovalRequest[] {
	if (!Object.keys(rule).length) return requests;
	return requests.map((r) => {
		const match = answersDecide(r) && autoDeclineMatch(r.answers, rule);
		return match ? { ...r, decision: 'decline', autoDeclined: match } : r;
	});
}
