import { buttonClass } from '@checkpad/shared/button';
import { useState } from 'react';
import type { QuestionStats } from '../lib/answerFilters';
import { MAX_FILTER_QUESTIONS, setFilterQuestions, type DashboardEvent } from '../lib/events';
import { showProblem, showToast } from '../lib/toast';
import Dialog from './Dialog';

// Which registration questions Approvals filters by, for the whole event's organisers. Each
// question says how varied its answers are, since a question with a few set answers ("Are you a
// student?") filters well and free text doesn't.
export default function FilterQuestionsDialog({ event, stats, onClose }: { event: DashboardEvent; stats: QuestionStats[]; onClose: () => void }) {
	// Questions chosen earlier that nobody waiting has answered still show, so they can be unticked
	const all = [...stats, ...event.filterQuestions.filter((q) => !stats.some((s) => s.question === q)).map((question) => ({ question, answered: 0, distinct: 0 }))];
	const [chosen, setChosen] = useState(() => new Set(event.filterQuestions));
	const [saving, setSaving] = useState(false);

	async function save() {
		if (chosen.size > MAX_FILTER_QUESTIONS) return showProblem(`Choose up to ${MAX_FILTER_QUESTIONS} questions.`);
		setSaving(true);
		try {
			// In the order the questions are asked
			await setFilterQuestions(event, all.map((s) => s.question).filter((q) => chosen.has(q)));
			showToast(chosen.size ? `Filtering by ${chosen.size} question${chosen.size === 1 ? '' : 's'}` : 'No question filters');
			onClose();
		} catch {
			setSaving(false);
			showProblem('Couldn’t save that. Check the connection and try again.');
		}
	}

	return (
		<Dialog
			title="Filter by answers"
			description="Choose the registration questions to filter people by. Questions with a few set answers work best. Everyone organising this event sees the same filters."
			onClose={onClose}
			className="w-[560px]"
			footer={
				<div className="flex justify-end gap-3">
					<button type="button" onClick={onClose} className={buttonClass('secondary')}>
						Cancel
					</button>
					<button type="button" onClick={save} className={buttonClass('primary')} data-autofocus>
						{saving ? 'Saving…' : 'Save'}
					</button>
				</div>
			}
		>
			{all.length === 0 ? (
				<p className="text-sm leading-normal">Nobody here has answered a registration question yet. Import a guest list with its questions, and they show up here.</p>
			) : (
				<fieldset className="flex flex-col">
					<legend className="sr-only">Questions to filter by</legend>
					{all.map((s) => (
						<label key={s.question} className="flex cursor-pointer items-start gap-3 border-b border-light-blue py-3 last:border-b-0">
							<input
								type="checkbox"
								checked={chosen.has(s.question)}
								onChange={(e) => setChosen((c) => (e.target.checked ? new Set(c).add(s.question) : new Set([...c].filter((q) => q !== s.question))))}
								className="mt-1 size-4 shrink-0 accent-dark-blue"
							/>
							<span className="flex min-w-0 flex-col gap-0.5">
								<span className="text-base leading-normal break-words">{s.question}</span>
								<span className="text-sm text-med-blue">{describe(s)}</span>
							</span>
						</label>
					))}
				</fieldset>
			)}
		</Dialog>
	);
}

function describe(s: QuestionStats) {
	if (!s.answered) return 'Nobody waiting has answered it';
	const answers = `${s.distinct} different answer${s.distinct === 1 ? '' : 's'}`;
	// Most people writing something of their own: free text
	if (s.distinct > 8 && s.distinct > s.answered / 2) return `${answers}, mostly written in: better searched than filtered`;
	return answers;
}
