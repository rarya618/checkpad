import { describe, expect, test, vi } from 'vitest';
import { canAddOrganisers, canManageOrganiser, groupOrganisers, invitedLabel, narrowGroups, rolesFor, type Organiser } from './organisers';
import type { Team } from './teams';

vi.mock('./firebase', () => ({}));
vi.mock('./auth', () => ({}));
vi.mock('./live', () => ({ liveStore: () => ({}) }));
vi.mock('./teams', () => ({}));

const person = (id: string, role: Organiser['role'], teamId: string | null) => ({ id, role, teamId });

describe('who manages whom', () => {
	const boss = person('boss', 'super-admin', null);
	const ada = person('ada', 'team-admin', 'sydney');
	const priya = person('priya', 'organiser', 'sydney');

	test('super admins manage anyone and give any role', () => {
		expect(canManageOrganiser(boss, person('lou', 'team-admin', 'sydney'))).toBe(true);
		expect(canManageOrganiser(boss, boss)).toBe(true);
		expect(rolesFor(boss).map((r) => r.id)).toContain('super-admin');
	});

	test('admins manage their own team’s organisers and team members, up to admin', () => {
		expect(canAddOrganisers(ada)).toBe(true);
		expect(canManageOrganiser(ada, priya)).toBe(true);
		expect(canManageOrganiser(ada, person('tom', 'team-member', 'sydney'))).toBe(true);
		expect(rolesFor(ada).map((r) => r.id)).toEqual(['team-admin', 'organiser', 'team-member']);
	});

	test('admins don’t manage other admins, themselves, super admins or other teams', () => {
		expect(canManageOrganiser(ada, person('lou', 'team-admin', 'sydney'))).toBe(false);
		expect(canManageOrganiser(ada, ada)).toBe(false);
		expect(canManageOrganiser(ada, boss)).toBe(false);
		expect(canManageOrganiser(ada, person('mel', 'organiser', 'melbourne'))).toBe(false);
	});

	test('organisers and team members manage nobody', () => {
		expect(canAddOrganisers(priya)).toBe(false);
		expect(canManageOrganiser(priya, person('tom', 'team-member', 'sydney'))).toBe(false);
	});
});

describe('the Organisers page’s groups', () => {
	const someone = (name: string, role: Organiser['role'], teamId: string | null, invited = false): Organiser => ({
		id: `${name}@example.com`,
		email: `${name}@example.com`,
		name: invited ? null : name,
		role,
		teamId,
		invited,
		invitedAt: null,
		removeDeclinedOnImport: false,
		addWaitlistOnImport: false,
	});
	const team = (id: string, name: string): Team => ({ id, name, slug: id, walkInTicketPrefix: 'CPWALKIN' });
	const teams = [team('melbourne', 'GDG Melbourne'), team('sydney', 'GDG Sydney')];
	const everyone = [
		someone('ada', 'team-member', 'sydney'),
		someone('boss', 'super-admin', null),
		someone('nina', 'organiser', null, true),
		someone('priya', 'team-admin', 'sydney'),
		someone('sam', 'organiser', 'sydney', true),
	];
	const groups = groupOrganisers(everyone, teams);
	const shape = (list: typeof groups) => list.map((g) => [g.id, g.people.map((o) => o.id.split('@')[0])]);

	test('every team, then people with no team yet, then super admins, by role inside each', () => {
		expect(shape(groups)).toEqual([
			['melbourne', []],
			['sydney', ['priya', 'sam', 'ada']],
			['no-team', ['nina']],
			['super-admins', ['boss']],
		]);
	});

	test('nothing to narrow by keeps empty teams', () => {
		expect(narrowGroups(groups, 'everyone', ' ')).toEqual(groups);
	});

	test('a search finds people by name or email, and a team by its name', () => {
		expect(shape(narrowGroups(groups, 'everyone', 'PRIYA'))).toEqual([['sydney', ['priya']]]);
		expect(shape(narrowGroups(groups, 'everyone', 'sam@'))).toEqual([['sydney', ['sam']]]);
		expect(shape(narrowGroups(groups, 'everyone', 'sydney'))).toEqual([['sydney', ['priya', 'sam', 'ada']]]);
		expect(shape(narrowGroups(groups, 'everyone', 'melb'))).toEqual([['melbourne', []]]);
		expect(narrowGroups(groups, 'everyone', 'nobody')).toEqual([]);
	});

	test('a filter leaves only its people, and works with a search', () => {
		expect(shape(narrowGroups(groups, 'invited', ''))).toEqual([['sydney', ['sam']], ['no-team', ['nina']]]);
		expect(shape(narrowGroups(groups, 'team-admin', ''))).toEqual([['sydney', ['priya']]]);
		expect(shape(narrowGroups(groups, 'invited', 'sydney'))).toEqual([['sydney', ['sam']]]);
	});
});

describe('when an invite went out', () => {
	const now = new Date(2026, 11, 23, 9);

	test('today, a day this year, and one from another year', () => {
		expect(invitedLabel(new Date(2026, 11, 23, 1), now)).toBe('Invited today');
		expect(invitedLabel(new Date(2026, 11, 18), now)).toBe('Invited 18 Dec');
		expect(invitedLabel(new Date(2025, 11, 18), now)).toBe('Invited 18 Dec 2025');
		expect(invitedLabel(null, now)).toBe('Invited');
	});
});
