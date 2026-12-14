import { describe, expect, test, vi } from 'vitest';
import { canAddOrganisers, canManageOrganiser, rolesFor, type Organiser } from './organisers';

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
