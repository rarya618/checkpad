// Filtering people on Approvals by how they answered registration questions. Organisers choose
// which questions are filters (event.filterQuestions): a multiple-choice question ("Are you a
// student?") makes a good one, free text ("Why do you want to come?") doesn't, so questionStats
// says how many different answers each has. Answers are matched trimmed and ignoring case.

type Answers = Record<string, string> | undefined;

/** The value a filter takes for people who left the question blank. */
export const NO_ANSWER = '';

/** Answers that differ only in case or the spaces around them are the same answer. */
export const answerKey = (answer: string) => answer.trim().toLowerCase();

export interface QuestionStats {
	question: string;
	/** How many people answered it. */
	answered: number;
	/** How many different answers they gave. */
	distinct: number;
}

/** Every question anyone answered, in the order first seen, with how varied its answers are. */
export function questionStats(people: Answers[]): QuestionStats[] {
	const seen = new Map<string, { answered: number; answers: Set<string> }>();
	for (const answers of people) {
		for (const [question, answer] of Object.entries(answers ?? {})) {
			if (!answer.trim()) continue;
			const s = seen.get(question) ?? { answered: 0, answers: new Set() };
			s.answered++;
			s.answers.add(answerKey(answer));
			seen.set(question, s);
		}
	}
	return [...seen].map(([question, s]) => ({ question, answered: s.answered, distinct: s.answers.size }));
}

/** Most people wrote something of their own: free text. */
export const mostlyWrittenIn = (s: QuestionStats) => s.distinct > 8 && s.distinct > s.answered / 2;

export interface AnswerOption {
	/** The answer as most people wrote it; NO_ANSWER for blank. */
	value: string;
	count: number;
}

/** One question's answers, most common first, then "no answer" if anyone left it blank. */
export function answerOptions(people: Answers[], question: string): AnswerOption[] {
	const groups = new Map<string, Map<string, number>>();
	let blank = 0;
	for (const answers of people) {
		const answer = answers?.[question]?.trim() ?? '';
		if (!answer) {
			blank++;
			continue;
		}
		const spellings = groups.get(answerKey(answer)) ?? new Map<string, number>();
		spellings.set(answer, (spellings.get(answer) ?? 0) + 1);
		groups.set(answerKey(answer), spellings);
	}
	const options = [...groups.values()].map((spellings) => {
		const [value] = [...spellings].sort((a, b) => b[1] - a[1])[0];
		return { value, count: [...spellings.values()].reduce((a, b) => a + b, 0) };
	});
	options.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'en-AU', { sensitivity: 'base' }));
	return blank ? [...options, { value: NO_ANSWER, count: blank }] : options;
}

/** Whether someone's answers pass every chosen filter (question → answer). */
export function matchesAnswers(answers: Answers, filters: Map<string, string>) {
	for (const [question, wanted] of filters) {
		if (answerKey(answers?.[question] ?? '') !== answerKey(wanted)) return false;
	}
	return true;
}

// In the URL as repeated ?answer=<question>:<answer>, so a refresh or a shared link keeps them.
// The question is URI-encoded first, so a ":" in it can't be mistaken for the separator.

export function encodeAnswerFilter(question: string, answer: string) {
	return `${encodeURIComponent(question)}:${answer}`;
}

export function decodeAnswerFilters(values: string[], questions: string[]) {
	const filters = new Map<string, string>();
	for (const value of values) {
		const at = value.indexOf(':');
		if (at < 0) continue;
		let question: string;
		try {
			question = decodeURIComponent(value.slice(0, at));
		} catch {
			continue;
		}
		// Only questions still chosen as filters
		if (questions.includes(question)) filters.set(question, value.slice(at + 1));
	}
	return filters;
}
