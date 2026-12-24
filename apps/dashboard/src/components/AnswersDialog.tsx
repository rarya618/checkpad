import { buttonClass } from '@checkpad/shared/button';
import { formatDate } from '@checkpad/shared/format';
import type { ReactNode } from 'react';
import { useMe } from '../lib/organisers';
import { setDeclined } from '../lib/screenings';
import { showProblem, showToast } from '../lib/toast';
import { answerRows, type WaitlistPerson } from '../lib/waitlistStatus';
import Dialog from './Dialog';

/**
 * What someone on the waitlist answered, and the decision: invite them or decline. Declining only
 * moves them down the list; nobody is emailed. Once they're declined or invited it's to read back.
 */
export default function AnswersDialog({ person, onInvite, onClose }: { person: WaitlistPerson; onInvite: () => void; onClose: () => void }) {
	const me = useMe();
	const { answers, answeredAt } = person.screening!;
	if (!answers) return null;
	const a = answerRows(answers);
	const decide = (declined: boolean) => {
		setDeclined(me, person.email, declined).catch(() => showProblem(`Couldn’t save that for ${person.email}. Try again.`));
		if (declined) showToast(`Declined ${person.email}`, { label: 'Undo', onClick: () => decide(false) });
		onClose();
	};
	const close = (
		<button type="button" onClick={onClose} className={buttonClass('secondary')}>
			Close
		</button>
	);
	const invite = (
		<button type="button" onClick={onInvite} className={buttonClass('primary')} data-autofocus>
			Invite as organiser
		</button>
	);
	return (
		<Dialog
			title={a.group}
			description={
				<span className="break-words">
					{a.name && `${a.name} · `}
					{person.email}
					{answeredAt && ` · Answered ${formatDate(answeredAt, 'Australia/Sydney')}`}
				</span>
			}
			onClose={onClose}
			className="w-[520px]"
			footer={
				<div className="flex flex-wrap justify-end gap-3">
					{person.status === 'Answered' ? (
						<>
							<button type="button" onClick={() => decide(true)} className={buttonClass('secondary')}>
								Decline
							</button>
							{invite}
						</>
					) : person.status === 'Declined' ? (
						<>
							<button type="button" onClick={() => decide(false)} className={buttonClass('secondary')}>
								Undo decline
							</button>
							{invite}
						</>
					) : (
						close
					)}
				</div>
			}
		>
			<dl className="flex flex-col gap-4">
				<Answer question="Group’s page">
					{a.groupUrl ? (
						<a href={a.groupUrl} target="_blank" rel="noreferrer" className="font-semibold text-med-blue underline">
							{a.groupUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
						</a>
					) : (
						'None given'
					)}
				</Answer>
				{a.description && (
					<Answer question="What their events are like">
						<span className="whitespace-pre-line">{a.description}</span>
					</Answer>
				)}
				<div className="grid gap-4 sm:grid-cols-2">
					<Answer question="People who usually come">{a.size}</Answer>
					<Answer question="How often">{a.frequency}</Answer>
					<Answer question="Where people register">{a.platform}</Answer>
					<Answer question="Next event">{a.nextEvent || 'No date yet'}</Answer>
				</div>
				<Answer question="Would use Checkpad for">
					<ul className="flex list-disc flex-col gap-1 pl-5 marker:text-med-blue">
						{a.uses.map((use) => (
							<li key={use}>{use}</li>
						))}
					</ul>
				</Answer>
			</dl>
		</Dialog>
	);
}

function Answer({ question, children }: { question: string; children: ReactNode }) {
	return (
		<div className="flex min-w-0 flex-col gap-0.5 leading-normal">
			<dt className="text-sm text-med-blue">{question}</dt>
			<dd className="min-w-0 text-base break-words">{children}</dd>
		</div>
	);
}
