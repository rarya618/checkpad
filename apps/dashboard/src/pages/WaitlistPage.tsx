import { buttonClass } from '@checkpad/shared/button';
import { formatDate } from '@checkpad/shared/format';
import { useState } from 'react';
import { Link } from 'react-router';
import clipboard from '../assets/clipboard-list.svg';
import file from '../assets/file.svg';
import mail from '../assets/mail.svg';
import more from '../assets/more.svg';
import trash from '../assets/trash.svg';
import AnswersDialog from '../components/AnswersDialog';
import Menu from '../components/Menu';
import { AddOrganiserDialog } from '../components/OrganiserDialogs';
import PageHeader from '../components/PageHeader';
import RemoveFromWaitlistDialog from '../components/RemoveFromWaitlistDialog';
import { downloadCsv } from '../lib/csv';
import { useMe } from '../lib/organisers';
import { sendQuestions, type SendQuestionsError } from '../lib/screenings';
import { showProblem, showToast } from '../lib/toast';
import { useIsDesktop } from '../lib/useMediaQuery';
import { useWaitlist } from '../lib/waitlist';
import { waitlistCsv, type WaitlistPerson, type WaitlistStatus } from '../lib/waitlistStatus';
import { usePageArrival, useTransitionLink } from '../lib/pageTransition';

// The marketing site's waitlist (not in Figma), one row per email, newest first. A super admin can
// send someone questions about their events (QuestionsPage), then read the answers and invite or
// decline them; whoever is waiting on that decision comes first. Inviting someone already known
// needs no questions. Super admins only: App.tsx sends anyone else to Events, and the rules refuse them (firestore.rules).
export default function WaitlistPage() {
	usePageArrival();
	const [inviting, setInviting] = useState<string | null>(null);
	const [reading, setReading] = useState<string | null>(null);
	const [removing, setRemoving] = useState<string | null>(null);
	const { people } = useWaitlist(useMe());
	const read = people?.find((p) => p.email === reading);
	const removed = people?.find((p) => p.email === removing);
	return (
		<>
			<PageHeader title="Waitlist" actions={<WaitlistActions />} />
			<div className="flex flex-col gap-5 px-6 pt-3.5 pb-7">
				<WaitlistTable onInvite={setInviting} onRead={setReading} onRemove={setRemoving} />
			</div>
			{read?.screening?.answers && (
				<AnswersDialog
					person={read}
					onInvite={() => {
						setReading(null);
						setInviting(read.email);
					}}
					onClose={() => setReading(null)}
				/>
			)}
			{inviting && <AddOrganiserDialog email={inviting} onClose={() => setInviting(null)} />}
			{removed && <RemoveFromWaitlistDialog person={removed} onClose={() => setRemoving(null)} />}
		</>
	);
}

const SYDNEY = 'Australia/Sydney';

function WaitlistActions() {
	const waitlist = useWaitlist(useMe()).people;
	const analytics = useTransitionLink('/waitlist/analytics');
	return (
		<div className="flex flex-wrap gap-2.5">
			<Link to="/waitlist/analytics" onClick={analytics} className={buttonClass('secondary')}>
				Analytics
			</Link>
			<button
				type="button"
				disabled={!waitlist?.length}
				onClick={() => downloadCsv('checkpad-waitlist.csv', waitlistCsv(waitlist!))}
				className={`${buttonClass('primary')} disabled:opacity-50`}
			>
				Download CSV
			</button>
		</div>
	);
}

// Navy for someone who's in, med-blue for the one that needs a decision, as the menu's badge is
const pills: Record<WaitlistStatus, string> = {
	Waiting: 'bg-light-blue text-dark-blue',
	'Questions sent': 'bg-light-blue text-dark-blue',
	Answered: 'bg-med-blue text-white',
	Declined: 'bg-light-blue text-dark-blue',
	Invited: 'bg-dark-blue text-white',
	Organiser: 'bg-dark-blue text-white',
};

interface RowActions {
	onInvite: (email: string) => void;
	/** Opens their answers. */
	onRead: (email: string) => void;
	/** Asks before removing them. */
	onRemove: (email: string) => void;
}

function WaitlistTable({ onInvite, onRead, onRemove }: RowActions) {
	const { people: waitlist, error } = useWaitlist(useMe());
	const desktop = useIsDesktop();
	if (error) {
		return (
			<div role="alert" className="flex flex-col items-start gap-3 rounded-2xl bg-white px-6 py-5 text-sm leading-normal">
				<p>Couldn’t load the waitlist. Check the connection and reload. The rest of the dashboard still works.</p>
				<button type="button" onClick={() => location.reload()} className={buttonClass('secondary', 'sm')}>
					Reload
				</button>
			</div>
		);
	}
	if (!waitlist) return null;
	if (!waitlist.length) return <p className="text-sm leading-normal text-med-blue">Nobody’s on the waitlist yet.</p>;
	return (
		<>
			<div className="rounded-xl border border-line bg-white px-4 py-4 md:px-6">
				{/* Laid out like the Organisers table: avatar and two lines per person, status as a pill
				    (under the email on phones) */}
				<table className="w-full table-fixed">
					<colgroup>
						<col />
						{desktop && <col className="w-56" />}
						<col className="w-[30px]" />
					</colgroup>
					<thead>
						<tr className="text-left font-display text-sm leading-normal text-dark-blue">
							<th className="pr-5 pb-1.5">Person</th>
							{desktop && <th className="pr-5 pb-1.5">Status</th>}
							<th className="pb-1.5">
								<span className="sr-only">Options</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{waitlist.map((s) => {
							const status = (
								<span className="flex items-center gap-3">
									<span className={`shrink-0 rounded-full px-3 py-1 text-sm leading-normal font-bold tracking-normal whitespace-nowrap md:px-2.5 md:text-xs ${pills[s.status]}`}>{s.status}</span>
									{s.status === 'Answered' && (
										<button type="button" onClick={() => onRead(s.email)} aria-label={`Review ${s.email}’s answers`} className={buttonClass('secondary', 'sm')}>
											Review
										</button>
									)}
								</span>
							);
							return (
								<tr key={s.email}>
									<td className="py-3 pr-5">
										{/* Phones: Figma "Organisers (mobile)"'s 48px avatar, level with the name */}
										<div className="flex items-start gap-4 md:items-center md:gap-3">
											<span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-light-blue font-display text-base md:size-9 md:text-sm">
												{s.email.slice(0, 2).toUpperCase()}
											</span>
											<div className="flex min-w-0 flex-col gap-0.5 leading-normal">
												{/* Known once they've answered the questions */}
												{s.screening?.answers?.name && <p className="truncate text-sm font-semibold text-dark-blue">{s.screening.answers.name}</p>}
												<p className="truncate text-sm text-dark-blue">{s.email}</p>
												<p className="truncate text-sm text-med-blue">
													Signed up {formatDate(new Date(s.signedUpAt), SYDNEY)}
													{s.entryIds.length > 1 && ` · ${s.entryIds.length} times`}
												</p>
												{!desktop && <div className="pt-2.5">{status}</div>}
											</div>
										</div>
									</td>
									{desktop && <td className="py-3 pr-5">{status}</td>}
									<td className="py-3">
										<WaitlistMenu person={s} onInvite={onInvite} onRead={onRead} onRemove={onRemove} />
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
			<p className="text-sm leading-normal text-med-blue">
				{waitlist.length} {waitlist.length === 1 ? 'person' : 'people'} from the sign-up form on the Checkpad site. Send questions to learn about someone’s events before you decide. Inviting or declining someone doesn’t take them off the list.
			</p>
		</>
	);
}

const sendProblems: Record<SendQuestionsError, (email: string) => string> = {
	'already-joined': (email) => `${email} is already an organiser.`,
	'already-answered': (email) => `${email} has already answered.`,
	'not-found': (email) => `${email} isn’t on the waitlist any more.`,
	'rate-limited': (email) => `${email} has had a few of these just now. Try again in ten minutes.`,
	failed: (email) => `Couldn’t send questions to ${email}. Try again.`,
};

function WaitlistMenu({ person, onInvite, onRead, onRemove }: { person: WaitlistPerson } & RowActions) {
	const { email, status, screening } = person;
	const joined = status === 'Invited' || status === 'Organiser';
	const send = async () => {
		const problem = await sendQuestions(email);
		if (problem) showProblem(sendProblems[problem](email));
		else showToast(`Questions sent to ${email}`);
	};
	return (
		<Menu
			label={`Options for ${email}`}
			buttonClassName="rounded-md p-1 hover:bg-light-blue/60"
			items={[
				screening?.answers
					? { label: 'See answers', icon: file, onSelect: () => onRead(email) }
					: { label: status === 'Questions sent' ? 'Send questions again' : 'Send questions', icon: clipboard, disabled: joined, onSelect: send },
				{ label: 'Invite as organiser', icon: mail, disabled: joined, onSelect: () => onInvite(email) },
				{
					label: 'Remove from waitlist',
					icon: trash,
					separated: true,
					onSelect: () => onRemove(email),
				},
			]}
		>
			<img src={more} alt="" width={18} height={18} />
		</Menu>
	);
}
