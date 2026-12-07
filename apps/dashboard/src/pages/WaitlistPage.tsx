import { buttonClass } from '@checkpad/shared/button';
import { formatDate } from '@checkpad/shared/format';
import { useState } from 'react';
import mail from '../assets/mail.svg';
import more from '../assets/more.svg';
import trash from '../assets/trash.svg';
import Menu from '../components/Menu';
import { AddOrganiserDialog } from '../components/OrganiserDialogs';
import PageHeader from '../components/PageHeader';
import { downloadCsv } from '../lib/csv';
import { useMe, useOrganisers } from '../lib/organisers';
import { showProblem } from '../lib/toast';
import { useIsDesktop } from '../lib/useMediaQuery';
import { removeFromWaitlist, useWaitlist, type WaitlistSignup } from '../lib/waitlist';
import { usePageArrival } from '../lib/pageTransition';

// The marketing site's waitlist (not in Figma), one row per email, newest first. Super admins
// only: App.tsx sends anyone else to Events, and the rules refuse them (firestore.rules).
export default function WaitlistPage() {
	usePageArrival();
	const [inviting, setInviting] = useState<string | null>(null);
	return (
		<>
			<PageHeader title="Waitlist" actions={<WaitlistDownload />} />
			<div className="flex flex-col gap-5 px-6 pt-3.5 pb-7">
				<WaitlistTable onInvite={setInviting} />
			</div>
			{inviting && <AddOrganiserDialog email={inviting} onClose={() => setInviting(null)} />}
		</>
	);
}

const SYDNEY = 'Australia/Sydney';

function WaitlistDownload() {
	const waitlist = useWaitlist().signups;
	return (
		<button
			type="button"
			disabled={!waitlist?.length}
			onClick={() => downloadCsv('checkpad-waitlist.csv', [['Email', 'Signed up'], ...waitlist!.map((s) => [s.email, s.signedUpAt])])}
			className={`${buttonClass('primary')} disabled:opacity-50`}
		>
			Download CSV
		</button>
	);
}

function WaitlistTable({ onInvite }: { onInvite: (email: string) => void }) {
	const { signups: waitlist, error } = useWaitlist();
	const organisers = useOrganisers(useMe()) ?? [];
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
						{desktop && <col className="w-[183px]" />}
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
							const organiser = organisers.find((o) => o.email === s.email.trim().toLowerCase());
							const status = (
								<span
									className={`inline-block shrink-0 rounded-full px-3 py-1 text-sm leading-normal font-bold tracking-normal whitespace-nowrap md:px-2.5 md:py-1 md:text-xs ${
										organiser ? 'bg-dark-blue text-white' : 'bg-light-blue text-dark-blue'
									}`}
								>
									{!organiser ? 'Waiting' : organiser.invited ? 'Invited' : 'Organiser'}
								</span>
							);
							return (
								<tr key={s.email} className="border-t border-light-blue">
									<td className="py-3 pr-5">
										{/* Phones: Figma "Organisers (mobile)"'s 48px avatar, level with the name */}
										<div className="flex items-start gap-4 md:items-center md:gap-3">
											<span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-light-blue font-display text-base md:size-9 md:text-sm">
												{s.email.slice(0, 2).toUpperCase()}
											</span>
											<div className="flex min-w-0 flex-col gap-0.5 leading-normal">
												<p className="truncate text-sm text-dark-blue">{s.email}</p>
												<p className="truncate text-sm text-med-blue">
													Signed up {formatDate(new Date(s.signedUpAt), SYDNEY)}
													{s.entryIds.length > 1 && ` · ${s.entryIds.length} times`}
												</p>
												{!desktop && <p className="pt-2.5">{status}</p>}
											</div>
										</div>
									</td>
									{desktop && <td className="py-3 pr-5">{status}</td>}
									<td className="py-3">
										<WaitlistMenu signup={s} invited={!!organiser} onInvite={onInvite} />
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
			<p className="text-sm leading-normal text-med-blue">
				{waitlist.length} {waitlist.length === 1 ? 'person' : 'people'} from the sign-up form on the Checkpad site. Inviting someone doesn’t take them off the list.
			</p>
		</>
	);
}

function WaitlistMenu({ signup, invited, onInvite }: { signup: WaitlistSignup; invited: boolean; onInvite: (email: string) => void }) {
	return (
		<Menu
			label={`Options for ${signup.email}`}
			buttonClassName="rounded-md p-1 hover:bg-light-blue/60"
			items={[
				{ label: 'Invite as organiser', icon: mail, disabled: invited, onSelect: () => onInvite(signup.email) },
				{
					label: 'Remove from waitlist',
					icon: trash,
					separated: true,
					onSelect: () => removeFromWaitlist(signup).catch(() => showProblem(`Couldn’t remove ${signup.email}. Try again.`)),
				},
			]}
		>
			<img src={more} alt="" width={18} height={18} />
		</Menu>
	);
}
