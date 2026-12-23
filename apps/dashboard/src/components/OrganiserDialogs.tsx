import { buttonClass } from '@checkpad/shared/button';
import { useId, useState, type ReactNode } from 'react';
import x from '../assets/x.svg';
import { looksLikeEmail } from '../lib/checkIn';
import { signOut, useSession } from '../lib/auth';
import { inviteOrganiser, isOrganiser, needsTeam, removeOrganiser, rolesFor, updateOrganiser, useMe, useOrganisers, type Organiser, type OrganiserChangeError, type Role } from '../lib/organisers';
import { teamName, useTeams } from '../lib/teams';
import { useShowProblems } from '../lib/showProblems';
import { showProblem, showToast } from '../lib/toast';
import Dialog from './Dialog';
import { SelectField, TextField } from './Field';

// Figma "Organisers – add organiser", "– edit organiser" and "– remove organiser", at 75% scale.

function CloseButton({ onClose }: { onClose: () => void }) {
	return (
		<button type="button" aria-label="Close" onClick={onClose} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
			<img src={x} alt="" width={18} height={18} />
		</button>
	);
}

/** Cancel and the submit, for the form with this ID when they sit outside it in the dialog's footer. The submit is never disabled for what's missing (pressed, the dialog
 *  says what is); `disabled` is only for while a change saves. */
function Actions({ form, onCancel, submit, disabled }: { form?: string; onCancel: () => void; submit: ReactNode; disabled?: boolean }) {
	return (
		<div className="flex justify-end gap-3">
			<button type="button" onClick={onCancel} className={buttonClass('secondary')}>
				Cancel
			</button>
			<button type="submit" form={form} disabled={disabled} className={`${buttonClass('primary')} disabled:opacity-50`}>
				{submit}
			</button>
		</div>
	);
}

// The Team select's "New team" option (not in Figma): an organiser invited to start their own
// team, which they name when they first sign in (OnboardingPage)
const NEW_TEAM = 'new';

/** The team ID to save for the Team select's value. */
const teamIdFor = (team: string) => (team === NEW_TEAM || team === '' ? null : team);

/** What's wrong with a typed address, once Send or Save has been pressed. */
function emailProblem(email: string) {
	if (looksLikeEmail(email)) return null;
	return email.trim() ? 'That doesn’t look like an email. Check it, like jane@example.com.' : 'Enter their email.';
}

/**
 * The role, as a list to choose from, and the team select (team IDs, or NEW_TEAM); super admins
 * see every team, so their team is fixed to "All teams". Only organisers can start a new team: team members and admins join an
 * existing one. A team's admin adds people only to their own team, up to admin.
 */
function RoleAndTeam({ role, team, setRole, setTeam, teamError }: { role: Role; team: string; setRole: (r: Role) => void; setTeam: (t: string) => void; teamError?: string | null }) {
	const me = useMe();
	const superAdmin = me.role === 'super-admin';
	const teams = (useTeams() ?? []).filter((t) => superAdmin || t.id === me.teamId);
	return (
		<>
			<fieldset className="flex flex-col gap-1.5">
				<legend className="pb-1.5 text-sm leading-normal">Role</legend>
				{/* Every role with what it can do, so choosing one doesn't mean opening each to compare */}
				{rolesFor(me).map((r) => (
					<label
						key={r.id}
						className="flex cursor-pointer items-start gap-3 rounded-lg bg-off-white px-4 py-2.5 leading-normal outline-2 -outline-offset-2 outline-transparent transition-colors hover:bg-light-blue/30 has-checked:bg-light-blue/40 has-checked:outline-med-blue has-focus-visible:outline-med-blue"
					>
						<input
							type="radio"
							name="role"
							value={r.id}
							checked={role === r.id}
							onChange={() => {
								setRole(r.id);
								if (r.id !== 'organiser' && team === NEW_TEAM) setTeam(teams[0]?.id ?? '');
							}}
							className="mt-1 size-4 shrink-0 accent-dark-blue focus-visible:outline-none"
						/>
						<span className="flex min-w-0 flex-col">
							<span className="text-base font-bold">{r.label}</span>
							<span className="text-sm text-pretty text-med-blue">{r.description}</span>
						</span>
					</label>
				))}
			</fieldset>
			<SelectField
				label="Team"
				noun="teams"
				value={role === 'super-admin' ? '' : team}
				disabled={role === 'super-admin' || !superAdmin}
				onChange={(e) => setTeam(e.target.value)}
				error={teamError}
				hint={role === 'organiser' && team === NEW_TEAM ? 'They’ll name the team and say where it meets when they first sign in.' : undefined}
				className="has-disabled:opacity-60"
			>
				{role === 'super-admin' && <option value="">All teams</option>}
				{role === 'organiser' && superAdmin && <option value={NEW_TEAM}>New team</option>}
				{teams.map((t) => (
					<option key={t.id} value={t.id}>
						{t.name}
					</option>
				))}
			</SelectField>
		</>
	);
}

/**
 * `email` fills in the address, for someone invited from the waitlist, who starts a new team.
 * `teamId` picks the team, for adding someone from that team's heading on the Organisers page.
 */
export function AddOrganiserDialog({ email: initialEmail = '', teamId, onClose }: { email?: string; teamId?: string; onClose: () => void }) {
	const form = useId();
	const teams = useTeams() ?? [];
	const me = useMe();
	const superAdmin = me.role === 'super-admin';
	// A team's admin sees only their own team, so someone already in another one shows only as a failed add
	const organisers = useOrganisers(me) ?? [];
	const [email, setEmail] = useState(initialEmail);
	const [role, setRole] = useState<Role>('organiser');
	const [team, setTeam] = useState((superAdmin ? undefined : me.teamId) ?? teamId ?? (initialEmail ? NEW_TEAM : (teams[0]?.id ?? '')));
	const taken = looksLikeEmail(email) && isOrganiser(organisers, email);
	const valid = looksLikeEmail(email) && !taken && (role === 'super-admin' || team !== '');
	const { attempted, ref, show } = useShowProblems();
	const teamError = attempted && role !== 'super-admin' && team === '' ? 'Choose their team.' : null;

	return (
		<Dialog title="Add organiser" description="We’ll email them an invite. They can sign in with Google or a code we email them." onClose={onClose} className="w-[450px]" closeButton={<CloseButton onClose={onClose} />} footer={<Actions form={form} onCancel={onClose} submit="Send invite" />}>
			<form
				id={form}
				ref={ref}
				noValidate
				className="flex flex-col gap-5"
				onSubmit={(e) => {
					e.preventDefault();
					if (!valid) return show();
					const address = email.trim();
					inviteOrganiser(address, role, teamIdFor(team)).catch(() =>
						showProblem(superAdmin ? `Couldn’t add ${address}. Try again.` : `Couldn’t add ${address}. If they’re in another team, ask a super admin to move them.`),
					);
					showToast(`Invite sent to ${address}`);
					onClose();
				}}
			>
				<TextField
					label="Email"
					type="email"
					value={email}
					onChange={(e) => setEmail(e.target.value)}
					placeholder="sam@example.com"
					autoComplete="off"
					error={taken ? 'This person is already an organiser.' : attempted ? emailProblem(email) : null}
					data-autofocus
				/>
				<RoleAndTeam role={role} team={team} setRole={setRole} setTeam={setTeam} teamError={teamError} />
			</form>
		</Dialog>
	);
}

const LAST_SUPER_ADMIN = 'Someone else needs to be a super admin, and to have signed in, before you change this. Otherwise nobody could manage organisers.';

/** A super admin edits someone's name, address, role and team, their own included; a team's admin, their team's organisers and team members. */
export function EditOrganiserDialog({ organiser, onClose }: { organiser: Organiser; onClose: () => void }) {
	const form = useId();
	const teams = useTeams() ?? [];
	const session = useSession();
	const self = session?.email === organiser.email;
	const [name, setName] = useState(organiser.name ?? '');
	const [email, setEmail] = useState(organiser.email);
	const [role, setRole] = useState<Role>(organiser.role);
	const [team, setTeam] = useState(organiser.teamId ?? (needsTeam(organiser) ? NEW_TEAM : (teams[0]?.id ?? '')));
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<OrganiserChangeError | null>(null);
	const shown = organiser.name ?? organiser.email;
	const address = email.trim().toLowerCase();
	const moving = address !== organiser.email;
	const valid = looksLikeEmail(email) && (role === 'super-admin' || team !== '');
	const { attempted, ref, show } = useShowProblems();
	const teamError = attempted && role !== 'super-admin' && team === '' ? 'Choose their team.' : null;

	return (
		<Dialog
			title={self ? 'Edit your details' : `Edit ${shown}`}
			description="Changes apply straight away."
			onClose={onClose}
			className="w-[450px]"
			closeButton={<CloseButton onClose={onClose} />}
			footer={<Actions form={form} onCancel={onClose} submit={saving ? 'Saving…' : 'Save changes'} disabled={saving} />}
		>
			<form
				id={form}
				ref={ref}
				noValidate
				className="flex flex-col gap-5"
				onSubmit={async (e) => {
					e.preventDefault();
					if (saving) return;
					if (!valid) return show();
					setSaving(true);
					setError(null);
					const result = await updateOrganiser(organiser.id, { role, teamId: teamIdFor(team), name: name.trim() || null, email: address });
					setSaving(false);
					if (result) return setError(result);
					if (moving) showToast(self ? `Sign in with ${address} from now on` : `Invite sent to ${address}`);
					onClose();
					// Your own record has moved: this address can't use the dashboard any more
					if (self && moving) signOut();
				}}
			>
				<TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder={organiser.invited ? 'Set when they first sign in' : ''} autoComplete="off" data-autofocus />
				<TextField
					label="Email"
					type="email"
					value={email}
					onChange={(e) => {
						setEmail(e.target.value);
						if (error === 'email-taken') setError(null);
					}}
					autoComplete="off"
					error={error === 'email-taken' ? 'This address is already on the list.' : attempted ? emailProblem(email) : null}
					hint={
						moving
							? self
								? 'You’ll be signed out, then sign in with the new address. The old one stops working.'
								: 'They get an invite at the new address, and the old one stops working.'
							: undefined
					}
				/>
				<RoleAndTeam role={role} team={team} setRole={setRole} setTeam={setTeam} teamError={teamError} />
				{(error === 'last-super-admin' || error === 'failed') && (
					<p role="alert" className="text-sm leading-normal text-error">
						{error === 'last-super-admin' ? LAST_SUPER_ADMIN : `Couldn’t save ${self ? 'your' : `${shown}’s`} changes. Try again.`}
					</p>
				)}
			</form>
		</Dialog>
	);
}

/** A super admin takes someone off the list, themselves included while another super admin can sign in; a team's admin, their team's organisers and team members. */
export function RemoveOrganiserDialog({ organiser, onClose }: { organiser: Organiser; onClose: () => void }) {
	const session = useSession();
	const self = session?.email === organiser.email;
	const name = organiser.name ?? organiser.email;
	const teams = useTeams();
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<OrganiserChangeError | null>(null);
	const scope =
		organiser.role === 'super-admin' ? 'every event and team' : organiser.teamId ? `${teamName(teams, organiser.teamId)}’s events` : 'the dashboard';
	return (
		<Dialog
			title={self ? 'Remove yourself?' : `Remove ${name}?`}
			description={
				self
					? `You lose access to ${scope} and are signed out straight away. Check-ins you made stay in the records.`
					: `They lose access to ${scope} straight away. Check-ins they made stay in the records.`
			}
			onClose={onClose}
			className="w-[450px]"
			closeButton={<CloseButton onClose={onClose} />}
		>
			<form
				className="flex flex-col gap-5"
				onSubmit={async (e) => {
					e.preventDefault();
					if (saving) return;
					setSaving(true);
					const result = await removeOrganiser(organiser.id);
					setSaving(false);
					if (result) return setError(result);
					onClose();
					if (self) signOut();
				}}
			>
				{error && (
					<p role="alert" className="text-sm leading-normal text-error">
						{error === 'last-super-admin' ? LAST_SUPER_ADMIN : `Couldn’t remove ${self ? 'you' : name}. Try again.`}
					</p>
				)}
				<Actions onCancel={onClose} submit={self ? 'Remove myself' : 'Remove organiser'} disabled={saving} />
			</form>
		</Dialog>
	);
}
