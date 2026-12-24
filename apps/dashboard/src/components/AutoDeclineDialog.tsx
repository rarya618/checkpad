import { buttonClass } from '@checkpad/shared/button';
import { useState } from 'react';
import { answerKey, answerOptions, mostlyWrittenIn, NO_ANSWER, questionStats } from '../lib/answerFilters';
import { answersDecide, autoDeclineMatch, type AutoDecline } from '../lib/autoDecline';
import { MAX_FILTER_QUESTIONS, setAutoDecline, type DashboardEvent } from '../lib/events';
import type { ApprovalRequest } from '../lib/requests';
import { showProblem, showToast } from '../lib/toast';
import Dialog from './Dialog';

// Which answers decline someone on Approvals, for the whole event (autoDecline.ts). Offers the
// answers people waiting have given, so questions most people answered in their own words are
// left out: no two match. Says how many people the ticked answers decline before it's saved.
export default function AutoDeclineDialog({ event, requests, onClose }: { event: DashboardEvent; requests: ApprovalRequest[]; onClose: () => void }) {
	const people = requests.map((r) => r.answers);
	const stats = questionStats(people);
	const asked = stats.filter((s) => !mostlyWrittenIn(s) || s.question in event.autoDecline).map((s) => s.question);
	// Questions and answers chosen earlier that nobody waiting gave still show, so they can be unticked
	const questions = [...asked, ...Object.keys(event.autoDecline).filter((q) => !asked.includes(q))].map((question) => {
		const given = answerOptions(people, question).filter((o) => o.value !== NO_ANSWER);
		const earlier = (event.autoDecline[question] ?? []).filter((a) => !given.some((o) => answerKey(o.value) === answerKey(a)));
		return { question, options: [...given, ...earlier.map((value) => ({ value, count: 0 }))] };
	});
	const [rule, setRule] = useState<AutoDecline>(event.autoDecline);
	const [saving, setSaving] = useState(false);

	const isOn = (question: string, answer: string) => (rule[question] ?? []).some((a) => answerKey(a) === answerKey(answer));
	function toggle(question: string, answer: string, on: boolean) {
		const others = (rule[question] ?? []).filter((a) => answerKey(a) !== answerKey(answer));
		const { [question]: _, ...rest } = rule;
		const next = on ? [...others, answer] : others;
		setRule(next.length ? { ...rest, [question]: next } : rest);
	}

	const undecided = requests.filter(answersDecide);
	const declines = undecided.filter((r) => autoDeclineMatch(r.answers, rule)).length;
	const on = Object.keys(rule).length > 0;

	async function save() {
		if (Object.keys(rule).length > MAX_FILTER_QUESTIONS) return showProblem(`Choose answers to up to ${MAX_FILTER_QUESTIONS} questions.`);
		setSaving(true);
		try {
			await setAutoDecline(event, rule);
			showToast(!on ? 'Auto-decline is off' : `Auto-decline is on: ${declines} ${declines === 1 ? 'person' : 'people'} declined`);
			onClose();
		} catch {
			setSaving(false);
			showProblem('Couldn’t save that. Check the connection and try again.');
		}
	}

	return (
		<Dialog
			title="Auto-decline"
			description="Tick the answers that decline someone. Any one of them is enough, now and in later imports. People you’ve decided on yourself aren’t changed."
			onClose={onClose}
			className="w-[560px]"
			footer={
				<div className="flex flex-wrap items-center justify-end gap-3">
					{questions.length > 0 && (
						<p role="status" className="mr-auto text-sm leading-normal max-sm:w-full">
							{on ? `Declines ${declines} of ${undecided.length} undecided` : 'Off: no answers ticked'}
						</p>
					)}
					<button type="button" onClick={onClose} className={buttonClass('secondary')}>
						Cancel
					</button>
					<button type="button" onClick={save} className={buttonClass('primary')} data-autofocus>
						{saving ? 'Saving…' : 'Save'}
					</button>
				</div>
			}
		>
			{questions.length === 0 ? (
				<p className="text-sm leading-normal">
					{stats.length ? 'Everyone waiting answered in their own words, so there are no set answers to decline by.' : 'Nobody waiting has answered a registration question yet. Import a guest list with its questions, and their answers show up here.'}
				</p>
			) : (
				<>
					{questions.map(({ question, options }) => (
						<fieldset key={question} className="min-w-0 border-b border-light-blue pb-4 last:border-b-0">
							<legend className="pb-1 text-base leading-normal font-semibold break-words">{question}</legend>
							{options.map((o) => (
								<label key={o.value} className="flex cursor-pointer items-start gap-3 py-1.5 max-md:min-h-11 max-md:items-center">
									<input
										type="checkbox"
										checked={isOn(question, o.value)}
										onChange={(e) => toggle(question, o.value, e.target.checked)}
										className="mt-1 size-4 shrink-0 accent-dark-blue max-md:mt-0"
									/>
									<span className="min-w-0 text-base leading-normal break-words">
										{o.value} <span className="text-sm text-med-blue tabular-nums">({o.count})</span>
									</span>
								</label>
							))}
						</fieldset>
					))}
				</>
			)}
		</Dialog>
	);
}
