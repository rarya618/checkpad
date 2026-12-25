import { buttonClass } from '@checkpad/shared/button';
import { useMemo, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BarChart, CheckedInRow } from '../components/Charts';
import { Block, BlockRow, FigureTabs, Lead, Note, type FigureTab } from '../components/FigureTabs';
import PageHeader from '../components/PageHeader';
import { maxOf, niceTicks, percent, thinLabels } from '../lib/analytics';
import { useMe } from '../lib/organisers';
import { usePageArrival, useTransitionLink } from '../lib/pageTransition';
import { useWaitlist } from '../lib/waitlist';
import { answerTallies, recentSignups, signupsOverTime, waitlistProgress, type Tally } from '../lib/waitlistAnalytics';
import type { WaitlistStatus } from '../lib/waitlistStatus';

const RECENT_DAYS = 30;
const unitNames = { day: 'day', week: 'week, from Monday', month: 'month' };
// Each person is in one status, so these two count fewer people than the tabs of the same name
const statusNames: Partial<Record<WaitlistStatus, string>> = { Answered: 'Answered, not decided yet', Invited: 'Invited, not signed in yet' };
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The waitlist added up (not in Figma), laid out like an event's Analytics: who signed up, what
// they answered and who got in. Super admins only, like the list itself (App.tsx, firestore.rules).
export default function WaitlistAnalyticsPage() {
	usePageArrival();
	const { people, error } = useWaitlist(useMe());
	const back = useTransitionLink('/waitlist');
	return (
		<>
			<PageHeader
				title="Waitlist analytics"
				actions={
					<Link to="/waitlist" onClick={back} className={buttonClass('secondary')}>
						Back to waitlist
					</Link>
				}
			/>
			<div className="flex flex-col gap-5 px-6 pt-3.5 pb-7">
				{error ? (
					<div role="alert" className="flex flex-col items-start gap-3 rounded-2xl bg-white px-6 py-5 text-sm leading-normal">
						<p>Couldn’t load the waitlist. Check the connection and reload. The rest of the dashboard still works.</p>
						<button type="button" onClick={() => location.reload()} className={buttonClass('secondary', 'sm')}>
							Reload
						</button>
					</div>
				) : !people ? null : people.length ? (
					<Results people={people} />
				) : (
					<Note>Nobody’s on the waitlist yet. This fills in from the first signup.</Note>
				)}
			</div>
		</>
	);
}

function Results({ people }: { people: NonNullable<ReturnType<typeof useWaitlist>['people']> }) {
	// The tab lives in the URL, as on Analytics, so a reload or Back keeps it
	const [params, setParams] = useSearchParams();
	const { signups, recent, progress, tallies } = useMemo(
		() => ({ signups: signupsOverTime(people), recent: recentSignups(people, RECENT_DAYS), progress: waitlistProgress(people), tallies: answerTallies(people) }),
		[people],
	);
	const { asked, answered, invited, signedIn, decisions } = progress;

	const tabs: FigureTab[] = [
		{ id: 'signups', label: 'Signed up', value: String(people.length), note: `${recent} in the last ${RECENT_DAYS} days` },
		// A share of nobody is no result, not 0%
		{ id: 'answers', label: 'Answered', value: asked ? `${percent(answered, asked)}%` : '–', note: asked ? `${answered} of ${asked} sent questions` : 'No questions sent yet' },
		{ id: 'invited', label: 'Invited', value: String(invited), note: `${signedIn} signed in` },
	];
	const chosen = tabs.find((t) => t.id === params.get('show'))?.id ?? 'signups';
	const showLabel = thinLabels(signups.bins.length);
	const busiest = maxOf(signups.bins.map((b) => b.count));

	const panels: Record<string, () => ReactNode> = {
		signups: () => (
			<>
				<Lead>
					<strong>{count(people.length, 'person is', 'people are')}</strong> on the waitlist, {recent === people.length ? 'all' : recent} from the last {RECENT_DAYS} days.
				</Lead>
				<BlockRow>
					<Block title="Signups over time" caption={`New people each ${unitNames[signups.unit]}. Anyone removed from the waitlist isn’t counted here.`}>
						<BarChart
							label={`Signups by ${signups.unit}`}
							heading={{ day: 'Day', week: 'Week', month: 'Month' }[signups.unit]}
							series={[{ name: 'Signups', className: 'bg-dark-blue' }]}
							ticks={niceTicks(busiest)}
							bars={signups.bins.map((b, i) => ({
								label: showLabel(i) ? b.label : '',
								values: [b.count],
								title: b.title,
								lines: [count(b.count, 'signup', 'signups')],
							}))}
						/>
					</Block>
					<Block title="Where they’re up to" caption="Everyone on the waitlist, by status">
						<Tallies list={progress.byStatus.map((s) => ({ name: statusNames[s.status] ?? s.status, count: s.count }))} of={people.length} />
					</Block>
				</BlockRow>
			</>
		),

		answers: () =>
			answered ? (
				<>
					<Lead>
						<strong>
							{answered} of the {asked}
						</strong>{' '}
						{asked === 1 ? 'person' : 'people'} sent questions {answered === 1 ? 'has' : 'have'} answered.
						{decisions.undecided > 0 && ` ${count(decisions.undecided, 'is', 'are')} waiting for your decision.`}
					</Lead>
					<BlockRow even>
						<Block title="What they’d use Checkpad for" caption="They could choose more than one">
							<Tallies list={tallies.uses} of={answered} />
						</Block>
						<Block title="Where people register" caption="The platform they mostly use">
							<Tallies list={tallies.platforms} of={answered} />
						</Block>
						<Block title="Usual event size" caption="How many people usually come">
							<Tallies list={tallies.sizes} of={answered} />
						</Block>
						<Block title="How often they run events">
							<Tallies list={tallies.frequencies} of={answered} />
						</Block>
					</BlockRow>
				</>
			) : (
				<Note>{asked ? `No answers yet from the ${count(asked, 'person', 'people')} sent questions.` : 'Send someone questions from the waitlist, and what they answer is added up here.'}</Note>
			),

		invited: () => (
			<>
				<Lead>
					<strong>
						{invited} of the {people.length}
					</strong>{' '}
					{people.length === 1 ? 'person' : 'people'} on the waitlist {invited === 1 ? 'has' : 'have'} been invited
					{invited > 0 && `, and ${signedIn} ${signedIn === 1 ? 'has' : 'have'} signed in`}.
					{invited > decisions.invited && ` ${invited - decisions.invited} of those invited ${invited - decisions.invited === 1 ? 'hasn’t' : 'haven’t'} answered the questions.`}
				</Lead>
				<BlockRow even>
					<Block title="Decisions" caption="Everyone who answered the questions">
						{answered ? (
							<Tallies
								list={[
									{ name: 'Invited', count: decisions.invited },
									{ name: 'Declined', count: decisions.declined },
									{ name: 'Not decided yet', count: decisions.undecided },
								]}
								of={answered}
							/>
						) : (
							<Note>Nobody has answered yet.</Note>
						)}
					</Block>
					<Block title="Signed in" caption="Everyone invited, by whether they’ve used the dashboard">
						{invited ? (
							<Tallies
								list={[
									{ name: 'Signed in', count: signedIn },
									{ name: 'Not yet', count: invited - signedIn },
								]}
								of={invited}
							/>
						) : (
							<Note>Nobody has been invited yet.</Note>
						)}
					</Block>
				</BlockRow>
			</>
		),
	};

	return (
		<>
			<h2 className="sr-only">Results</h2>
			<FigureTabs label="Results" tabs={tabs} chosen={chosen} onChoose={(id) => setParams(id === 'signups' ? {} : { show: id }, { replace: true })}>
				{panels[chosen]()}
			</FigureTabs>
		</>
	);
}

function Tallies({ list, of }: { list: Tally[]; of: number }) {
	return list.map((t) => <CheckedInRow key={t.name} wrap name={t.name} checkedIn={t.count} total={of} />);
}
