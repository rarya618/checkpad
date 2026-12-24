// The questions someone on the waitlist answers from an emailed link (QuestionsPage), through the
// API (functions/src/screening.ts): they have no access yet, so nothing here needs a sign-in.
import type { ScreeningAnswers } from '@checkpad/shared/screening';

/** 'closed' is a link that's wrong, or whose person has left the waitlist. */
export type QuestionsState = 'open' | 'answered' | 'closed' | 'failed';

async function call(path: 'open' | 'answer', body: object): Promise<{ answered?: boolean; error?: string }> {
	try {
		const res = await fetch(`/api/questions/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
		const json = (await res.json()) as { answered?: boolean; error?: string };
		return res.ok ? json : { error: json.error ?? 'failed' };
	} catch {
		return { error: 'failed' };
	}
}

const stateFor = (error: string): QuestionsState => (error === 'already-answered' ? 'answered' : error === 'not-found' ? 'closed' : 'failed');

/** What a link opens. */
export async function openQuestions(token: string): Promise<QuestionsState> {
	const { answered, error } = await call('open', { token });
	return error ? stateFor(error) : answered ? 'answered' : 'open';
}

/** Sends the answers; null once they're saved. */
export async function sendAnswers(token: string, answers: ScreeningAnswers): Promise<QuestionsState | null> {
	const { error } = await call('answer', { token, ...answers });
	return error ? stateFor(error) : null;
}
