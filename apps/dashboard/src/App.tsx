import { lazy, Suspense, useState, type ComponentType, type ReactNode } from 'react';
import calendar from './assets/calendar.svg';
import chart from './assets/chart.svg';
import checkCircle from './assets/check-circle.svg';
import list from './assets/list.svg';
import shield from './assets/shield.svg';
import sliders from './assets/sliders.svg';
import users from './assets/users.svg';
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router';
import Loading, { LoadingSteps } from './components/Loading';
import MobileNav, { type MobileNavConfig } from './components/MobileNav';
import Sidebar, { type SidebarItem, type SidebarProps } from './components/Sidebar';
import Toaster from './components/Toaster';
import { useSession } from './lib/auth';
import { useEvent, useEventsFor, useRenamedSlug } from './lib/events';
import { useWaitlist } from './lib/waitlist';
import { waitingCount } from './lib/getReady';
import { useRequests } from './lib/requests';
import { useRosterLoading } from './lib/roster';
import { needsTeam, useCanEditEvents, useCurrentOrganiser, useMe } from './lib/organisers';
import { useTeams } from './lib/teams';
import { useIsDesktop } from './lib/useMediaQuery';
import AttendeesPage from './pages/AttendeesPage';
import CheckInPage from './pages/CheckInPage';
import EventsPage from './pages/EventsPage';
import { CheckEmailPage, NoAccessPage, SignInLinkPage, SignInPage } from './pages/SignInPages';

/**
 * A page loaded only when it's first opened, so the pages used on the night (events, attendees,
 * check in, signing in) don't wait for the rest. Shows the spinner while its file loads.
 */
function lazyPage(load: () => Promise<{ default: ComponentType }>) {
	// One fetch, shared by preload and lazy. Once it's in, the page renders straight away:
	// lazy() would still wait a tick for it, long enough for a page transition to show the spinner.
	let fetching: Promise<{ default: ComponentType }> | null = null;
	let loaded: ComponentType | null = null;
	const fetchPage = () =>
		(fetching ??= load().then(
			(m) => ((loaded = m.default), m),
			(e) => {
				fetching = null;
				throw e;
			},
		));
	const Page = lazy(fetchPage);
	function LazyPage() {
		// Settled when the page mounts, so it never swaps from one to the other (and remounts)
		const [Loaded] = useState(() => loaded);
		if (Loaded) return <Loaded />;
		return (
			<Suspense fallback={<Loading />}>
				<Page />
			</Suspense>
		);
	}
	/** Fetches the page's file ahead of a click: a menu item pointed at, focused or pressed. */
	LazyPage.preload = () => void fetchPage().catch(() => {});
	return LazyPage;
}

const AnalyticsPage = lazyPage(() => import('./pages/AnalyticsPage'));
const ApprovalsPage = lazyPage(() => import('./pages/ApprovalsPage'));
const EventAnalyticsPage = lazyPage(() => import('./pages/EventAnalyticsPage'));
const EventSettingsRoute = lazyPage(() => import('./pages/EventSettingsPage'));
const NewEventPage = lazyPage(() => import('./pages/NewEventPage'));
const OnboardingPage = lazyPage(() => import('./pages/OnboardingPage'));
const OrganisersPage = lazyPage(() => import('./pages/OrganisersPage'));
const QuestionsPage = lazyPage(() => import('./pages/QuestionsPage'));
const PrizeDrawPage = lazyPage(() => import('./pages/PrizeDrawPage'));
const VenueDisplayPage = lazyPage(() => import('./pages/VenueDisplayPage'));
const WaitlistPage = lazyPage(() => import('./pages/WaitlistPage'));
const WaitlistAnalyticsPage = lazyPage(() => import('./pages/WaitlistAnalyticsPage'));
const ProfilePage = lazyPage(() => import('./pages/ProfilePage'));

// Moving between the main pages is a view transition too: the page fades out and the next in
// while the sidebar stays put (index.css)
const mainItems: SidebarItem[] = [
	{ to: '/events', label: 'Events', icon: calendar, transition: true },
	{ to: '/organisers', label: 'Organisers', icon: users, transition: true, preload: OrganisersPage.preload },
	{ to: '/analytics', label: 'Analytics', icon: chart, transition: true, preload: AnalyticsPage.preload },
];
const waitlistItem: SidebarItem = { to: '/waitlist', label: 'Waitlist', icon: list, transition: true, preload: WaitlistPage.preload };

// The page inside the layout is its own layer in a view transition, so one page can fade out
// and the next in while the sidebar and tab bar stay put (index.css)
const pageLayer = { viewTransitionName: 'page' };

// The window never scrolls: the sidebar is locked in place and only the content
// column scrolls, edge to edge, without overscroll bounce. Phones get a top bar and a
// tab bar along the bottom instead (MobileNav), and the page scrolls normally.
function DashboardLayout({ mobile, ...sidebar }: SidebarProps & { mobile: MobileNavConfig }) {
	const { back } = sidebar;
	const desktop = useIsDesktop();
	if (!desktop) {
		return (
			<div className="min-h-dvh">
				<MobileNav {...mobile} back={back} />
				{/* Clear of the tab bar, which the toasts sit above too */}
				<main style={pageLayer} className="pb-24">
					<Outlet />
				</main>
				<div className="fixed inset-x-0 bottom-20">
					<Toaster />
				</div>
			</div>
		);
	}
	return (
		<div className="flex h-dvh overflow-hidden">
			<Sidebar {...sidebar} />
			<div className="relative min-w-0 flex-1">
				{/* No top padding here: page headers carry it so they can stick flush to the top */}
				<main style={pageLayer} className="h-full overflow-y-auto overscroll-none pr-6 pb-6">
					<Outlet />
				</main>
				<Toaster />
			</div>
		</div>
	);
}

// Inside an event the sidebar switches to that event's menu (Figma "Event view").
function EventLayout() {
	const { slug } = useParams();
	const { pathname } = useLocation();
	// Reactive: a deleted event leaves its pages, and one saved under a new link takes the page with it
	const event = useEvent(slug);
	const moved = useRenamedSlug(event ? undefined : slug);
	// Every page here lists or counts the attendees: load them first, so none shows an empty list
	const roster = useRosterLoading(slug ?? '');
	const canEdit = useCanEditEvents();
	const requests = useRequests(event, canEdit);
	if (!event) {
		if (moved === undefined) return <Loading />;
		return <Navigate to={moved ? pathname.replace(`/events/${slug}`, `/events/${moved}`) : '/events'} replace />;
	}
	if (!roster) return <Loading />;
	const base = `/events/${slug}`;
	// Moving between an event's pages is a view transition: its details stay put and the page
	// under them changes (index.css)
	const attendees = { to: base, label: 'Attendees', end: true, icon: users, transition: true };
	const checkIn = { to: `${base}/check-in`, label: 'Check in', icon: checkCircle, transition: true };
	const analytics = { to: `${base}/analytics`, label: 'Analytics', icon: chart, transition: true, preload: EventAnalyticsPage.preload };
	const settings = { to: `${base}/settings`, label: 'Settings', icon: sliders, transition: true, preload: EventSettingsRoute.preload };
	// Who's waiting to get in, with their records: organisers only, like the data behind it
	// (firestore.rules). Its badge counts who still needs a decision, until the event ends and it's too late
	const waiting = new Date(event.endsAt) > new Date() ? waitingCount(requests ?? []) : 0;
	const approvals = { to: `${base}/approvals`, label: 'Approvals', icon: shield, badge: waiting, transition: true, preload: ApprovalsPage.preload };
	const items = [attendees, checkIn, ...(canEdit ? [approvals] : []), analytics, ...(canEdit ? [settings] : [])];
	// The phones' tab bar has room for four: Approvals goes in its menu there
	const tabs = items.filter((i) => i !== approvals);
	// The projector screens, which open in a new tab
	const screens = [
		{ href: `${base}/display`, label: 'Venue display' },
		{ href: `${base}/prize-draw`, label: 'Prize draw' },
	];
	return (
		<DashboardLayout
			items={items}
			event={event}
			back={{ to: '/events', label: 'All events' }}
			screens={screens}
			// Phones get the same pages in the tab bar (Figma "Staff check in (mobile) – menu" left out Analytics)
			mobile={{
				event,
				title: event.name,
				items: tabs,
				extras: [...(canEdit ? [{ to: approvals.to, label: approvals.label, badge: approvals.badge }] : []), ...screens.map((x) => ({ ...x, label: `Open ${x.label.toLowerCase()}` }))],
			}}
		/>
	);
}

// The main menu, with the waitlist for super admins, whose badge counts who has answered the
// questions and needs a decision. The main menu on phones isn't designed;
// it reuses the sidebar's items.
function MainLayout() {
	const me = useMe();
	const answered = useWaitlist(me).people?.filter((p) => p.status === 'Answered').length;
	const items = me.role === 'super-admin' ? [...mainItems, { ...waitlistItem, badge: answered }] : mainItems;
	return <DashboardLayout items={items} mobile={{ title: 'More', items, extras: [] }} />;
}

/** Super admins only: anyone else who opens the page (from a bookmark, say) goes to Events. */
function ForSuperAdmins({ children }: { children: ReactNode }) {
	return useMe().role === 'super-admin' ? children : <Navigate to="/events" replace />;
}

// Creating and editing events is for organisers and super admins: a team member who opens one
// of these pages (from a bookmark, say) goes back to where they can work.
function ForEditors({ children, back }: { children: ReactNode; back: string }) {
	return useCanEditEvents() ? children : <Navigate to={back} relative="path" replace />;
}

// Every dashboard page and display needs a signed-in organiser (docs/migration-plan.md).
// Waits for the teams and events too, so pages can show them straight away. An organiser
// invited to start a new team sets it up first, whatever page they opened; once it's saved,
// that page shows.
function RequireOrganiser() {
	const session = useSession();
	const me = useCurrentOrganiser();
	const teams = useTeams(Boolean(me));
	const events = useEventsFor(me);
	const { pathname, search } = useLocation();
	if (session === null) return <Navigate to={`/sign-in?${new URLSearchParams({ next: pathname + search })}`} replace />;
	if (me === null) return <Navigate to="/no-access" replace />;
	const loading = (
		<LoadingSteps
			steps={[
				{ label: 'Signing you in', done: Boolean(session) },
				{ label: 'Checking your access', done: Boolean(me) },
				{ label: 'Loading teams', done: Boolean(teams) },
				{ label: 'Loading events', done: Boolean(events) },
			]}
		/>
	);
	if (!me || !teams) return loading;
	if (needsTeam(me)) return <OnboardingPage />;
	if (!events) return loading;
	return <Outlet />;
}

export default function App() {
	return (
		<Routes>
			<Route path="sign-in" element={<SignInPage />} />
			<Route path="sign-in/check-email" element={<CheckEmailPage />} />
			<Route path="sign-in/link" element={<SignInLinkPage />} />
			<Route path="no-access" element={<NoAccessPage />} />
			{/* Emailed to people on the waitlist, who have no access yet */}
			<Route path="questions" element={<QuestionsPage />} />
			<Route element={<RequireOrganiser />}>
				<Route element={<MainLayout />}>
					<Route index element={<Navigate to="/events" replace />} />
					<Route path="events" element={<EventsPage />} />
					<Route
						path="events/new"
						element={
							<ForEditors back="/events">
								<NewEventPage />
							</ForEditors>
						}
					/>
					<Route path="organisers" element={<OrganisersPage />} />
					<Route path="analytics" element={<AnalyticsPage />} />
					<Route path="profile" element={<ProfilePage />} />
					<Route
						path="waitlist"
						element={
							<ForSuperAdmins>
								<WaitlistPage />
							</ForSuperAdmins>
						}
					/>
					<Route
						path="waitlist/analytics"
						element={
							<ForSuperAdmins>
								<WaitlistAnalyticsPage />
							</ForSuperAdmins>
						}
					/>
				</Route>
				{/* Full screen, no sidebar: shown on the venue's projector */}
				<Route path="events/:slug/display" element={<VenueDisplayPage />} />
				<Route path="events/:slug/prize-draw" element={<PrizeDrawPage />} />
				<Route path="events/:slug" element={<EventLayout />}>
					<Route index element={<AttendeesPage />} />
					<Route path="check-in" element={<CheckInPage />} />
					<Route path="analytics" element={<EventAnalyticsPage />} />
					<Route
						path="approvals"
						element={
							<ForEditors back="..">
								<ApprovalsPage />
							</ForEditors>
						}
					/>
					<Route
						path="settings"
						element={
							<ForEditors back="..">
								<EventSettingsRoute />
							</ForEditors>
						}
					/>
				</Route>
			</Route>
			<Route path="*" element={<Navigate to="/events" replace />} />
		</Routes>
	);
}
