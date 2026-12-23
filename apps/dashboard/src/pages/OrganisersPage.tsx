import { buttonClass } from '@checkpad/shared/button';
import { findCountry } from '@checkpad/shared/countries';
import { useId, useState } from 'react';
import { useSearchParams } from 'react-router';
import chevron from '../assets/chevron-down.svg';
import copyLink from '../assets/copy-link.svg';
import magnifyingGlass from '../assets/magnifying-glass.svg';
import more from '../assets/more.svg';
import searchEmpty from '../assets/search-empty.svg';
import shield from '../assets/shield.svg';
import sliders from '../assets/sliders.svg';
import trash from '../assets/trash.svg';
import users from '../assets/users.svg';
import DeleteTeamDialog from '../components/DeleteTeamDialog';
import EmptyState from '../components/EmptyState';
import FilterSelect from '../components/FilterSelect';
import ManageTeamDialog from '../components/ManageTeamDialog';
import Menu, { type MenuItem } from '../components/Menu';
import { AddOrganiserDialog, EditOrganiserDialog, RemoveOrganiserDialog } from '../components/OrganiserDialogs';
import PageHeader from '../components/PageHeader';
import TeamLink, { teamUrl } from '../components/TeamLink';
import { useSession } from '../lib/auth';
import {
	canAddOrganisers,
	canManageOrganiser,
	groupOrganisers,
	initialsOf,
	invitedLabel,
	narrowGroups,
	resendInvite,
	roleLabel,
	roles,
	rolesFor,
	useMe,
	useOrganisers,
	type Organiser,
	type OrganiserFilter,
	type OrganiserGroup,
	type Role,
} from '../lib/organisers';
import { usePageArrival } from '../lib/pageTransition';
import { useTeams, type Team } from '../lib/teams';
import { showProblem, showToast } from '../lib/toast';
import { useMediaQuery } from '../lib/useMediaQuery';

// The Organisers page: one compact list of everyone, grouped by team, each team folding to its
// heading. A search and a filter (in the URL, ?show=invited) narrow it, opening whatever they
// leave. Only super admins see every team: everyone else sees their own, without the search, as
// firestore.rules lets them read only their team. A team's admins add people to it, and change
// and remove its organisers and team members.

type Dialog =
	| { kind: 'add'; teamId?: string }
	| { kind: 'edit' | 'remove'; organiser: Organiser }
	| { kind: 'team'; team: Team | null }
	| { kind: 'delete-team'; team: Team };

const plural: Record<Role, string> = { 'super-admin': 'Super admins', 'team-admin': 'Admins', organiser: 'Organisers', 'team-member': 'Team members' };

// The teams folded away, remembered on this device
const FOLDED_KEY = 'checkpad:organisers-folded';
function savedFolds() {
	try {
		return new Set<string>(JSON.parse(localStorage.getItem(FOLDED_KEY) ?? '[]'));
	} catch {
		return new Set<string>();
	}
}

export default function OrganisersPage() {
	usePageArrival();
	const me = useMe();
	const superAdmin = me.role === 'super-admin';
	const organisers = useOrganisers(me);
	const teams = useTeams();
	const roomy = useMediaQuery('(min-width: 1024px)');
	const [params, setParams] = useSearchParams();
	const [query, setQuery] = useState('');
	const [dialog, setDialog] = useState<Dialog | null>(null);
	const close = () => setDialog(null);

	const asked = params.get('show');
	const filter: OrganiserFilter = asked === 'invited' || roles.some((r) => r.id === asked) ? (asked as OrganiserFilter) : 'everyone';
	const narrowed = filter !== 'everyone' || query.trim() !== '';

	// While a search or filter narrows the list, everything it leaves starts open; those folds
	// last until it changes, and the remembered ones come back after
	const [folded, setFolded] = useState(savedFolds);
	const [narrowFolded, setNarrowFolded] = useState(new Set<string>());
	const folds = narrowed ? narrowFolded : folded;
	function saveFolds(next: Set<string>) {
		if (narrowed) return setNarrowFolded(next);
		setFolded(next);
		localStorage.setItem(FOLDED_KEY, JSON.stringify([...next]));
	}
	function search(text: string) {
		setQuery(text);
		setNarrowFolded(new Set());
	}
	function choose(value: string) {
		setNarrowFolded(new Set());
		setParams(value === 'everyone' ? {} : { show: value }, { replace: true });
	}

	const loaded = organisers !== undefined && teams !== undefined;
	const groups = loaded ? groupOrganisers(organisers, superAdmin ? teams : teams.filter((t) => t.id === me.teamId)) : [];
	const shown = superAdmin ? narrowGroups(groups, filter, query) : groups;
	const people = shown.reduce((n, g) => n + g.people.length, 0);
	const allFolded = shown.length > 0 && shown.every((g) => folds.has(g.id));
	const countOf = (role: Role) => organisers?.filter((o) => o.role === role).length ?? 0;

	const actions: RowActions = {
		canManage: (o) => canManageOrganiser(me, o),
		managesAnyone: canAddOrganisers(me),
		onEdit: (organiser) => setDialog({ kind: 'edit', organiser }),
		onRemove: (organiser) => setDialog({ kind: 'remove', organiser }),
	};

	return (
		<>
			<PageHeader
				title="Organisers"
				actions={
					canAddOrganisers(me) && (
						// Phones: a row of their own under the title, sharing its width
						<div className="flex gap-2 max-md:w-full max-md:*:flex-1 *:whitespace-nowrap max-md:*:px-3">
							{superAdmin && (
								<button type="button" onClick={() => setDialog({ kind: 'team', team: null })} className={buttonClass('secondary')}>
									New team
								</button>
							)}
							<button type="button" onClick={() => setDialog({ kind: 'add' })} className={buttonClass('primary')}>
								Add organiser
							</button>
						</div>
					)
				}
			/>
			{loaded && (
				<div className="flex flex-col gap-4 px-6 pt-1 pb-7">
					{superAdmin && (
						<div className="flex items-center gap-3">
							<label className="flex h-9 min-w-0 flex-1 items-center gap-3 rounded-lg border border-dark-blue/32 px-3 focus-within:outline-2 focus-within:outline-med-blue md:max-w-90">
								<img src={magnifyingGlass} alt="" width={15} height={15} />
								<span className="sr-only">Search by name, email or team</span>
								<input
									type="search"
									value={query}
									onChange={(e) => search(e.target.value)}
									placeholder={roomy ? 'Search by name, email or team' : 'Search'}
									autoComplete="off"
									spellCheck={false}
									className="min-w-0 flex-1 bg-transparent text-base tracking-tight outline-none placeholder:text-dark-blue/70"
								/>
							</label>
							<div className="shrink-0">
								<FilterSelect small label="Show" value={filter} onChange={choose}>
									<option value="everyone">{`Everyone (${organisers.length})`}</option>
									<option value="invited">{`Invited (${organisers.filter((o) => o.invited).length})`}</option>
									{roles.map((r) => (
										<option key={r.id} value={r.id}>
											{`${plural[r.id]} (${countOf(r.id)})`}
										</option>
									))}
								</FilterSelect>
							</div>
							{shown.length > 1 && (
								<button type="button" onClick={() => saveFolds(new Set(allFolded ? [] : shown.map((g) => g.id)))} className={`${quietButton} ml-auto max-md:hidden`}>
									{allFolded ? 'Unfold all' : 'Fold all'}
								</button>
							)}
							<p role="status" className="sr-only">
								{narrowed && `${people} ${people === 1 ? 'person' : 'people'} shown`}
							</p>
						</div>
					)}

					{shown.map((group) => (
						<Group
							// A search opens folded teams at once rather than one by one, and closes them the same way
							key={`${group.id}:${narrowed}`}
							group={group}
							total={groups.find((g) => g.id === group.id)?.people.length ?? group.people.length}
							foldable={superAdmin}
							open={!superAdmin || !folds.has(group.id)}
							onToggle={() => saveFolds(folds.has(group.id) ? new Set([...folds].filter((id) => id !== group.id)) : new Set(folds).add(group.id))}
							onAdd={() => setDialog({ kind: 'add', teamId: group.id })}
							onEditTeam={() => setDialog({ kind: 'team', team: group.team })}
							{...actions}
						/>
					))}

					{shown.length === 0 && superAdmin && (
						<EmptyState
							compact
							icon={query.trim() ? searchEmpty : users}
							title={query.trim() ? `No one matches “${query.trim()}”` : filter === 'invited' ? 'No invites waiting' : `No ${plural[filter as Role].toLowerCase()} yet`}
							description={
								query.trim()
									? filter === 'everyone'
										? 'Search by name, email or team.'
										: `Only ${filter === 'invited' ? 'people still to sign in' : plural[filter as Role].toLowerCase()} are showing. Search everyone instead?`
									: filter === 'invited'
										? 'Everyone you’ve added has signed in.'
										: 'Add someone, or change someone’s role from the ⋮ menu beside them.'
							}
							actions={
								<>
									{query.trim() && (
										<button type="button" onClick={() => search('')} className={buttonClass('secondary')}>
											Clear search
										</button>
									)}
									{filter !== 'everyone' && (
										<button type="button" onClick={() => choose('everyone')} className={buttonClass('secondary')}>
											{query.trim() ? 'Search everyone' : 'Show everyone'}
										</button>
									)}
								</>
							}
						/>
					)}

					{shown.length > 0 && !narrowed && <RoleGuide roles={rolesFor(me)} />}
				</div>
			)}

			{dialog?.kind === 'add' && <AddOrganiserDialog teamId={dialog.teamId} onClose={close} />}
			{dialog?.kind === 'edit' && <EditOrganiserDialog organiser={dialog.organiser} onClose={close} />}
			{dialog?.kind === 'remove' && <RemoveOrganiserDialog organiser={dialog.organiser} onClose={close} />}
			{dialog?.kind === 'team' && (
				<ManageTeamDialog
					team={dialog.team}
					onClose={close}
					onDelete={() => dialog.team && setDialog({ kind: 'delete-team', team: dialog.team })}
					onAddMember={(teamId) => setDialog({ kind: 'add', teamId })}
				/>
			)}
			{dialog?.kind === 'delete-team' && <DeleteTeamDialog team={dialog.team} onClose={close} />}
		</>
	);
}

/** A text action that sits in a heading row or beside a fact, filling faintly on hover. */
const quietButton = 'shrink-0 rounded-md px-2.5 py-1.5 text-sm leading-normal font-bold whitespace-nowrap text-med-blue transition-colors hover:bg-light-blue/50';

interface RowActions {
	canManage: (o: Organiser) => boolean;
	/** Whether rows keep room for a ⋮ menu: someone on the page has one. */
	managesAnyone: boolean;
	onEdit: (o: Organiser) => void;
	onRemove: (o: Organiser) => void;
}

// A team, the super admins, or organisers still to set up their team: a heading row with its
// facts and actions, over its people. Not overflow-hidden once open, so row menus can open past
// its edge.
function Group({
	group,
	total,
	foldable,
	open,
	onToggle,
	onAdd,
	onEditTeam,
	...actions
}: { group: OrganiserGroup; total: number; foldable: boolean; open: boolean; onToggle: () => void; onAdd: () => void; onEditTeam: () => void } & RowActions) {
	const { team, people } = group;
	const id = useId();
	const still = useMediaQuery('(prefers-reduced-motion: reduce)');
	const [settled, setSettled] = useState(open);
	// Narrowed: how many of them are showing
	const count = `${people.length < total ? `${people.length} of ` : ''}${total} ${total === 1 ? 'person' : 'people'}`;
	// The city is enough here; Edit team has the country
	const about = team ? [team.city || findCountry(team.country)?.name, count].filter(Boolean).join(' · ') : group.id === 'no-team' ? `${count} invited to start a team` : count;

	const heading = (
		<>
			<span className="min-w-0 font-display text-xl leading-tight break-words">{group.name}</span>
			<span className="text-sm leading-normal text-med-blue">{about}</span>
		</>
	);
	const headingText = 'flex min-w-0 flex-col items-start gap-x-3 gap-y-0.5 @2xl:flex-row @2xl:items-baseline';

	// One team on the page: its link shows whole below the heading, and Add organiser adds to it
	const teamActions: MenuItem[] =
		team && foldable
			? [
					{
						label: 'Copy team link',
						icon: copyLink,
						onSelect: () =>
							navigator.clipboard.writeText(teamUrl(team)).then(
								() => showToast(`${team.name}’s link copied`),
								() => showProblem('Couldn’t copy the link. It’s in Edit team too.'),
							),
					},
					{ label: 'Edit team', icon: sliders, onSelect: onEditTeam },
					{ label: 'Add member', icon: users, onSelect: onAdd },
				]
			: [];

	return (
		<section aria-labelledby={`${id}-heading`} className="@container rounded-xl border border-line bg-white">
			<div className="flex min-h-14 items-center gap-2 pr-3 @2xl:pr-2.5">
				<h2 id={`${id}-heading`} className="min-w-0 flex-1">
					{foldable ? (
						<button
							type="button"
							aria-expanded={open}
							aria-controls={`${id}-people`}
							onClick={onToggle}
							className="group/fold flex w-full items-center gap-3 rounded-xl py-3 pl-4 text-left focus-visible:-outline-offset-2 @2xl:pl-5"
						>
							<span className="flex size-6 shrink-0 items-center justify-center rounded-md transition-colors group-hover/fold:bg-light-blue/60">
								<img
									src={chevron}
									alt=""
									width={18}
									height={18}
									className={`transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${open ? '' : '-rotate-90'}`}
								/>
							</span>
							<span className={headingText}>{heading}</span>
						</button>
					) : (
						<span className={`${headingText} px-4 pt-4 pb-1 @2xl:px-5`}>{heading}</span>
					)}
				</h2>
				{teamActions.length > 0 && (
					<>
						<div className="hidden shrink-0 items-center @2xl:flex">
							{teamActions.map((a) => (
								<button key={a.label} type="button" onClick={a.onSelect} aria-label={`${a.label}: ${group.name}`} className={quietButton}>
									{a.label}
								</button>
							))}
						</div>
						<div className="shrink-0 @2xl:hidden">
							<MoreMenu label={`Options for ${group.name}`} items={teamActions} />
						</div>
					</>
				)}
			</div>
			{team && !foldable && (
				<div className="px-4 pb-4 @2xl:px-5">
					<TeamLink team={team} />
				</div>
			)}
			<div
				id={`${id}-people`}
				data-expander
				data-open={open || undefined}
				inert={!open}
				onTransitionEnd={(e) => {
					if (e.target === e.currentTarget && e.propertyName === 'grid-template-rows') setSettled(open);
				}}
			>
				<div className={open && (settled || still) ? '' : 'overflow-hidden'}>
					{people.length ? (
						<ul>
							{people.map((o) => (
								<Person key={o.id} organiser={o} {...actions} />
							))}
						</ul>
					) : (
						<p className="border-t border-line px-4 py-4 text-sm leading-normal text-pretty text-med-blue @2xl:px-5">
							No one is in {group.name} yet. Add an admin or organiser to create its events, or a team member to check people in at them.
						</p>
					)}
				</div>
			</div>
		</section>
	);
}

// One person on one line: initials, name, email or invite, role, menu. In a narrow panel the
// email or invite goes under the name.
function Person({ organiser: o, canManage, managesAnyone, onEdit, onRemove }: { organiser: Organiser } & RowActions) {
	const self = useSession()?.email === o.email;
	const manage = canManage(o);
	// Someone who hasn't signed in goes by their address. In the narrowest panels it gets the whole
	// first line and their role a line below, as an address broken in three is hard to read
	const byEmail = !o.name;
	return (
		<li
			className={`grid items-center gap-x-3 border-t border-line py-2.5 pl-4 @2xl:h-12 @2xl:grid-rows-1 @2xl:py-0 @2xl:pl-5 ${
				managesAnyone
					? 'grid-cols-[2.25rem_minmax(0,1fr)_auto_2.5rem] pr-1.5 @2xl:grid-cols-[2rem_minmax(0,14rem)_minmax(0,1fr)_7rem_2.5rem] @2xl:pr-2'
					: 'grid-cols-[2.25rem_minmax(0,1fr)_auto] pr-4 @2xl:grid-cols-[2rem_minmax(0,14rem)_minmax(0,1fr)_7rem] @2xl:pr-5'
			}`}
		>
			<span aria-hidden="true" className="row-span-3 flex size-9 items-center justify-center rounded-full bg-light-blue font-display text-sm @2xl:row-span-1 @2xl:size-8 @2xl:text-xs">
				{initialsOf(o)}
			</span>
			{/* On a phone a long address wraps rather than losing its end: it's all there is to go by */}
			<p className={`min-w-0 font-display text-base leading-tight wrap-anywhere @2xl:truncate ${byEmail ? 'col-span-2 @md:col-span-1' : ''}`} title={o.name ?? o.email}>
				{o.name ?? o.email}
			</p>
			<div className="col-span-2 col-start-2 row-start-2 flex min-w-0 items-center gap-1 @2xl:col-span-1 @2xl:col-start-3 @2xl:row-start-1">
				{o.invited ? (
					<Invite organiser={o} manage={manage} />
				) : (
					<p className="truncate text-sm leading-normal text-med-blue" title={o.email}>
						{o.email}
					</p>
				)}
			</div>
			<p className={byEmail ? 'col-start-2 row-start-3 pt-0.5 @md:col-start-3 @md:row-start-1 @md:pt-0 @2xl:col-start-4' : 'col-start-3 row-start-1 @2xl:col-start-4'}>
				<RoleBadge role={o.role} />
			</p>
			{manage && (
				<div className="col-start-4 row-span-3 row-start-1 @2xl:col-start-5 @2xl:row-span-1">
					<MoreMenu
						label={`Options for ${o.name ?? o.email}`}
						items={[
							{ label: self ? 'Edit your details' : 'Edit details', icon: shield, onSelect: () => onEdit(o) },
							{ label: self ? 'Remove yourself' : 'Remove organiser', icon: trash, separated: true, onSelect: () => onRemove(o) },
						]}
					/>
				</div>
			)}
		</li>
	);
}

// When their latest invite went out, and sending it again. The date moves by itself once the
// API has sent it.
function Invite({ organiser: o, manage }: { organiser: Organiser; manage: boolean }) {
	const [sending, setSending] = useState(false);
	async function resend() {
		if (sending) return;
		setSending(true);
		const error = await resendInvite(o.id);
		setSending(false);
		if (!error) return showToast(`Invite sent to ${o.email}`);
		showProblem(
			error === 'rate-limited'
				? `${o.email} has just been sent a few invites. Wait ten minutes, then try again.`
				: error === 'already-joined'
					? `${o.email} has already signed in, so there’s no invite to send.`
					: `Couldn’t send the invite to ${o.email}. Try again.`,
		);
	}
	return (
		<>
			<span className="shrink-0 rounded-full border border-med-blue px-2 py-px text-xs leading-normal font-bold whitespace-nowrap text-med-blue">{invitedLabel(o.invitedAt)}</span>
			{manage && (
				<button type="button" onClick={resend} aria-disabled={sending || undefined} aria-label={`Resend the invite to ${o.email}`} className={`${quietButton} px-2! py-1! aria-disabled:opacity-60`}>
					{sending ? 'Sending…' : 'Resend'}
				</button>
			)}
			{/* Their name is the address, unless someone has typed one */}
			{o.name && <span className="min-w-0 truncate text-sm leading-normal text-med-blue">{o.email}</span>}
		</>
	);
}

function MoreMenu({ label, items }: { label: string; items: MenuItem[] }) {
	return (
		<Menu label={label} buttonClassName="flex size-10 items-center justify-center rounded-md transition-colors hover:bg-light-blue/60" items={items}>
			<img src={more} alt="" width={18} height={18} />
		</Menu>
	);
}

// What each role can do, quietly under the list
function RoleGuide({ roles: shown }: { roles: typeof roles }) {
	return (
		<section aria-labelledby="role-guide" className="@container pt-3">
			<h2 id="role-guide" className="sr-only">
				What each role can do
			</h2>
			<dl className="grid gap-x-6 gap-y-4 leading-normal @md:grid-cols-2 @4xl:auto-cols-fr @4xl:grid-flow-col @4xl:grid-cols-none">
				{shown.map((r) => (
					<div key={r.id} className="flex min-w-0 flex-col items-start gap-1">
						<dt className="text-sm font-bold">{r.label}</dt>
						<dd className="text-sm text-pretty text-med-blue">{r.description}.</dd>
					</div>
				))}
			</dl>
		</section>
	);
}

// Figma "Organisers" role pill
function RoleBadge({ role }: { role: Role }) {
	return (
		<span className={`inline-block rounded-full px-2.5 py-1 text-xs leading-normal font-bold whitespace-nowrap ${role === 'super-admin' ? 'bg-dark-blue text-white' : 'bg-light-blue text-dark-blue'}`}>
			{roleLabel(role)}
		</span>
	);
}
