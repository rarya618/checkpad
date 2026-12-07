import { buttonClass } from '@checkpad/shared/button';
import { teamTimeZone } from '@checkpad/shared/countries';
import { useState } from 'react';
import xSmall from '../assets/x-small.svg';
import x from '../assets/x.svg';
import { looksLikeEmail } from '../lib/checkIn';
import { WEB_HOST } from '../lib/config';
import { cleanSlug, slugify } from '../lib/eventForm';
import { initialsOf, isOrganiser, roleLabel, saveTeamMembers, useMe, useOrganisers } from '../lib/organisers';
import { useTeams, type Team } from '../lib/teams';
import { showProblem, showToast } from '../lib/toast';
import Dialog from './Dialog';
import { TextField } from './Field';
import { useShowProblems } from '../lib/showProblems';
import TeamPlaceFields from './TeamPlaceFields';

// Figma "Organisers – manage team", at 75% scale. Also used for New team (not designed),
// starting empty. Nothing changes until Save team. Delete team (not designed) opens its own dialog.
export default function ManageTeamDialog({ team, onClose, onDelete }: { team: Team | null; onClose: () => void; onDelete: () => void }) {
	const teams = useTeams() ?? [];
	const organisers = useOrganisers(useMe()) ?? [];
	const [name, setName] = useState(team?.name ?? '');
	const [slug, setSlug] = useState(team?.slug ?? '');
	const [slugEdited, setSlugEdited] = useState(team !== null);
	// A team with a country but no time zone shows the one its events start in
	const [place, setPlace] = useState({ country: team?.country ?? '', city: team?.city ?? '', timeZone: team?.country ? teamTimeZone(team) : '' });
	const [removed, setRemoved] = useState<string[]>([]);
	const [invites, setInvites] = useState<string[]>([]);
	const [newEmail, setNewEmail] = useState('');

	const members = organisers.filter((o) => team && o.teamId === team.id && !removed.includes(o.id));
	const cleanName = name.trim();
	const cleanSlugValue = slug.replace(/-+$/, '');
	const nameTaken = teams.some((t) => t.id !== team?.id && t.name.toLowerCase() === cleanName.toLowerCase());
	const slugTaken = teams.some((t) => t.id !== team?.id && t.slug === cleanSlugValue);
	const valid = cleanName !== '' && cleanSlugValue !== '' && !nameTaken && !slugTaken;
	// Save and Add are never disabled: pressed early, they say what's missing
	const { attempted, ref, show } = useShowProblems();
	const nameError = nameTaken ? 'Another team has this name.' : attempted && !cleanName ? 'Give the team a name.' : null;
	const slugError = slugTaken ? 'Another team uses this link.' : attempted && cleanName && !cleanSlugValue ? 'Give the team a link name.' : null;
	const [adding, setAdding] = useState(false);
	const emailTaken = looksLikeEmail(newEmail) && (isOrganiser(organisers, newEmail) || invites.includes(newEmail.trim().toLowerCase()));

	const newEmailError = emailTaken ? 'Already an organiser.' : adding && !looksLikeEmail(newEmail) ? (newEmail.trim() ? 'That doesn’t look like an email.' : 'Enter their email first.') : null;

	function addMember() {
		if (!looksLikeEmail(newEmail) || emailTaken) return setAdding(true);
		setAdding(false);
		setInvites([...invites, newEmail.trim().toLowerCase()]);
		setNewEmail('');
	}

	return (
		<Dialog
			title={team ? 'Manage team' : 'New team'}
			description="Members can see and run this team’s events."
			onClose={onClose}
			className="w-[480px]"
			closeButton={
				<button type="button" aria-label="Close" onClick={onClose} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
					<img src={x} alt="" width={18} height={18} />
				</button>
			}
		>
			<form
				ref={ref}
				noValidate
				className="flex flex-col gap-5"
				onSubmit={(e) => {
					e.preventDefault();
					if (!valid) return show();
					saveTeamMembers(team, { name: cleanName, slug: cleanSlugValue, ...place, city: place.city.trim() }, removed, invites.map((email) => ({ email, role: 'team-member' }))).then(
						() => {
							if (invites.length) showToast(invites.length === 1 ? `Invite sent to ${invites[0]}` : `Invites sent to ${invites.length} people`);
						},
						() => showProblem(`Couldn’t save ${cleanName}. Try again.`),
					);
					onClose();
				}}
			>
				<div className="flex flex-col gap-3">
					<div className="flex gap-3">
						<TextField
							label="Team name"
							value={name}
							onChange={(e) => {
								setName(e.target.value);
								if (!slugEdited) setSlug(slugify(e.target.value));
							}}
							placeholder="e.g. Tech Meetup"
							error={nameError}
							className="min-w-0 flex-1"
							data-autofocus
						/>
						<TextField
							label="Link name"
							value={slug}
							onChange={(e) => {
								setSlugEdited(true);
								setSlug(cleanSlug(e.target.value));
							}}
							placeholder="e.g. tech-meetup"
							spellCheck={false}
							error={slugError}
							className="min-w-0 flex-1"
						/>
					</div>
					<p className="text-xs leading-normal text-med-blue">
						{team
							? `Changing the link name breaks printed signs that use ${WEB_HOST}/team/${team.slug}.`
							: `Printed signs will use ${WEB_HOST}/team/${cleanSlugValue || 'link-name'}.`}
					</p>
				</div>
				<TeamPlaceFields value={place} onChange={setPlace} />

				{(members.length > 0 || invites.length > 0) && (
					<div className="flex flex-col gap-1">
						<p className="text-sm leading-normal text-dark-blue">Members</p>
						<ul className="flex flex-col">
							{members.map((o) => (
								<Member
									key={o.id}
									initials={initialsOf(o)}
									name={o.name ?? o.email}
									detail={o.invited ? 'Invited' : o.email}
									invited={o.invited}
									role={roleLabel(o.role)}
									onRemove={() => setRemoved([...removed, o.id])}
								/>
							))}
							{invites.map((email) => (
								<Member
									key={email}
									initials={email.slice(0, 2).toUpperCase()}
									name={email}
									detail="Invited when you save"
									invited
									role={roleLabel('team-member')}
									onRemove={() => setInvites(invites.filter((i) => i !== email))}
								/>
							))}
						</ul>
					</div>
				)}

				<div className="flex items-end gap-3">
					<TextField
						label="Add member"
						type="email"
						value={newEmail}
						onChange={(e) => {
							setNewEmail(e.target.value);
							setAdding(false);
						}}
						onKeyDown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								addMember();
							}
						}}
						placeholder="Email address"
						autoComplete="off"
						error={newEmailError}
						className="min-w-0 flex-1"
					/>
					{/* As tall as the text box beside it (48px) */}
					<button type="button" onClick={addMember} className={`${buttonClass('secondary')} h-12 ${newEmailError ? 'mb-6' : ''}`}>
						Add
					</button>
				</div>

				{/* Phones: no room for all three on a line, so Delete team gets its own below */}
				<div className="flex flex-wrap justify-end gap-3">
					{team && (
						<button
							type="button"
							onClick={onDelete}
							className={`${buttonClass('secondary')} whitespace-nowrap max-md:order-last max-md:basis-full md:mr-auto`}
						>
							Delete team
						</button>
					)}
					<button type="button" onClick={onClose} className={`${buttonClass('secondary')} whitespace-nowrap`}>
						Cancel
					</button>
					<button type="submit" className={`${buttonClass('primary')} whitespace-nowrap`}>
						{team ? 'Save team' : 'Create team'}
					</button>
				</div>
			</form>
		</Dialog>
	);
}

function Member({ initials, name, detail, invited, role, onRemove }: { initials: string; name: string; detail: string; invited: boolean; role: string; onRemove: () => void }) {
	return (
		<li className="flex items-center gap-2.5 py-1">
			<span aria-hidden="true" className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-light-blue font-display text-xs">
				{initials}
			</span>
			<div className="flex min-w-0 flex-1 flex-col leading-normal">
				<p className="truncate text-sm font-bold text-dark-blue">{name}</p>
				<p className={`truncate text-xs ${invited ? 'text-med-blue' : 'text-dark-blue'}`}>{detail}</p>
			</div>
			<span className="shrink-0 rounded-full bg-light-blue px-2.5 py-1 text-xs leading-normal font-bold tracking-normal">{role}</span>
			<button type="button" aria-label={`Remove ${name} from the team`} onClick={onRemove} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
				<img src={xSmall} alt="" width={15} height={15} />
			</button>
		</li>
	);
}

