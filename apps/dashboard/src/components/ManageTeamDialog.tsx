import { buttonClass } from '@checkpad/shared/button';
import { teamTimeZone } from '@checkpad/shared/countries';
import { useId, useState } from 'react';
import x from '../assets/x.svg';
import { WEB_HOST } from '../lib/config';
import { cleanSlug, slugify } from '../lib/eventForm';
import { saveTeam, useTeams, type Team } from '../lib/teams';
import { showProblem, showToast } from '../lib/toast';
import Dialog from './Dialog';
import { TextField } from './Field';
import { useShowProblems } from '../lib/showProblems';
import TeamLink from './TeamLink';
import TeamPlaceFields from './TeamPlaceFields';

// Edit team and New team (Figma "Organisers – manage team", at 75% scale): a team's name, link and
// place. Its people are managed on the Organisers page itself; a new team's toast offers to add
// the first. Delete team (not designed) opens its own dialog.
export default function ManageTeamDialog({ team, onClose, onDelete, onAddMember }: { team: Team | null; onClose: () => void; onDelete: () => void; onAddMember: (teamId: string) => void }) {
	const form = useId();
	const teams = useTeams() ?? [];
	const [name, setName] = useState(team?.name ?? '');
	const [slug, setSlug] = useState(team?.slug ?? '');
	const [slugEdited, setSlugEdited] = useState(team !== null);
	// A team with a country but no time zone shows the one its events start in
	const [place, setPlace] = useState({ country: team?.country ?? '', city: team?.city ?? '', timeZone: team?.country ? teamTimeZone(team) : '' });
	const cleanName = name.trim();
	const cleanSlugValue = slug.replace(/-+$/, '');
	const nameTaken = teams.some((t) => t.id !== team?.id && t.name.toLowerCase() === cleanName.toLowerCase());
	const slugTaken = teams.some((t) => t.id !== team?.id && t.slug === cleanSlugValue);
	const valid = cleanName !== '' && cleanSlugValue !== '' && !nameTaken && !slugTaken;
	// Save is never disabled: pressed early, it says what's missing
	const { attempted, ref, show } = useShowProblems();
	const nameError = nameTaken ? 'Another team has this name.' : attempted && !cleanName ? 'Give the team a name.' : null;
	const slugError = slugTaken ? 'Another team uses this link.' : attempted && cleanName && !cleanSlugValue ? 'Give the team a link name.' : null;

	return (
		<Dialog
			title={team ? 'Edit team' : 'New team'}
			description={team ? 'Changes apply straight away.' : 'Create the team, then add the people who run it.'}
			onClose={onClose}
			className="w-[480px]"
			closeButton={
				<button type="button" aria-label="Close" onClick={onClose} className="shrink-0 rounded p-0.5 hover:bg-light-blue/60">
					<img src={x} alt="" width={18} height={18} />
				</button>
			}
			footer={
				// Phones: no room for all three on a line, so Delete team gets its own below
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
					<button type="submit" form={form} className={`${buttonClass('primary')} whitespace-nowrap`}>
						{team ? 'Save team' : 'Create team'}
					</button>
				</div>
			}
		>
			<form
				id={form}
				ref={ref}
				noValidate
				className="flex flex-col gap-5"
				onSubmit={(e) => {
					e.preventDefault();
					if (!valid) return show();
					saveTeam(team, { name: cleanName, slug: cleanSlugValue, ...place, city: place.city.trim() }).then(
						(id) => showToast(team ? `${cleanName} saved` : `${cleanName} created`, team ? undefined : { label: 'Add member', onClick: () => onAddMember(id) }),
						() => showProblem(`Couldn’t save ${cleanName}. Try again.`),
					);
					onClose();
				}}
			>
				<div className="flex flex-col gap-3">
					<div className="flex gap-3 max-sm:flex-col">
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
				{team && (
					<div className="@container">
						<TeamLink team={team} />
					</div>
				)}
				<TeamPlaceFields value={place} onChange={setPlace} />
			</form>
		</Dialog>
	);
}
