import { describe, expect, it, vi } from 'vitest';
import { formToInput, type EventForm } from './eventForm';

vi.mock('./events', () => ({ isSlugTaken: () => false }));

const form: EventForm = {
	name: 'October Meetup',
	slug: 'october-meetup',
	description: '',
	ticketUrl: '',
	date: '2030-10-10',
	start: '18:00',
	endDate: '2030-10-10',
	end: '21:00',
	timeZone: 'Australia/Sydney',
	ownerTeam: 'sydney',
	otherTeams: [],
	allowWalkIns: true,
	walkInTicketTitle: 'General admission',
	walkInVenue: '',
	selfWalkIns: true,
	selfCheckInOpen: false,
	autoOpen: '',
	autoClose: '',
};

describe('formToInput', () => {
	it('keeps both walk-in switches as set', () => {
		expect(formToInput(form, form.slug)).toMatchObject({ allowWalkIns: true, selfWalkIns: true });
		expect(formToInput({ ...form, selfWalkIns: false }, form.slug)).toMatchObject({ allowWalkIns: true, selfWalkIns: false });
	});

	// firestore.rules refuses the two together
	it('stops attendees adding themselves when there are no walk-ins', () =>
		expect(formToInput({ ...form, allowWalkIns: false }, form.slug)).toMatchObject({ allowWalkIns: false, selfWalkIns: false }));
});
