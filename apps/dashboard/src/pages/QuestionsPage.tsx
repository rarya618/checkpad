import { buttonClass } from '@checkpad/shared/button';
import { cleanTicketUrl } from '@checkpad/shared/events';
import { CHECKPAD_USES, DESCRIPTION_LIMIT, EVENT_FREQUENCIES, EVENT_SIZES, REGISTRATION_PLATFORMS, type ScreeningAnswers } from '@checkpad/shared/screening';
import { Spinner } from '@checkpad/shared/spinner';
import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DateField, today } from '../components/DatePicker';
import { SelectField, TextAreaField, TextField } from '../components/Field';
import Loading from '../components/Loading';
import { WEB_URL } from '../lib/config';
import { openQuestions, sendAnswers, type QuestionsState } from '../lib/questions';
import { useShowProblems } from '../lib/showProblems';
import { AuthLayout } from './SignInPages';

// Not in Figma. The questions a super admin sends someone on the waitlist before deciding whether
// to invite them (WaitlistPage). Opened from the email with no sign-in, since they have no access
// yet; laid out like the sign-in pages. The link never shows whose it is.
export default function QuestionsPage() {
	const token = useSearchParams()[0].get('t') ?? '';
	const [state, setState] = useState<QuestionsState | 'loading' | 'sent'>('loading');
	const [tries, setTries] = useState(0);
	useEffect(() => {
		let current = true;
		openQuestions(token).then((next) => current && setState(next));
		return () => {
			current = false;
		};
	}, [token, tries]);

	if (state === 'loading') return <Loading />;
	if (state === 'open') return <Questions token={token} onDone={setState} />;
	if (state === 'sent') return <AuthLayout title="Thanks, that’s everything" description="We read every answer. If Checkpad suits your group, we’ll email you an invite.">{home}</AuthLayout>;
	if (state === 'answered') {
		return <AuthLayout title="You’ve already answered" description="We have your answers. If Checkpad suits your group, we’ll email you an invite.">{home}</AuthLayout>;
	}
	if (state === 'closed') {
		return <AuthLayout title="This link doesn’t work" description="Open it again from the email, in case part of it was cut off. If you’ve been taken off the waitlist, you can join again on our site.">{home}</AuthLayout>;
	}
	return (
		<AuthLayout title="Couldn’t load the questions" description="Check your connection and try again.">
			<button
				type="button"
				onClick={() => {
					setState('loading');
					setTries(tries + 1);
				}}
				className={`self-start ${buttonClass('primary', 'tall')}`}
			>
				Try again
			</button>
		</AuthLayout>
	);
}

const home = (
	<a href={WEB_URL} className={`self-start ${buttonClass('secondary', 'tall')}`}>
		Go to checkpad.app
	</a>
);

type Uses = ScreeningAnswers['uses'];

function Questions({ token, onDone }: { token: string; onDone: (state: QuestionsState | 'sent') => void }) {
	const usesId = useId();
	const [name, setName] = useState('');
	const [group, setGroup] = useState('');
	const [groupUrl, setGroupUrl] = useState('');
	const [description, setDescription] = useState('');
	const [size, setSize] = useState('');
	const [frequency, setFrequency] = useState('');
	const [platform, setPlatform] = useState('');
	const [platformOther, setPlatformOther] = useState('');
	const [nextEvent, setNextEvent] = useState('');
	const [uses, setUses] = useState<Uses>([]);
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState(false);
	const { attempted, ref, show } = useShowProblems();

	const url = groupUrl.trim() ? cleanTicketUrl(groupUrl) : '';
	const past = nextEvent !== '' && nextEvent < today();
	const problems = {
		name: name.trim() ? null : 'Enter your name.',
		group: group.trim() ? null : 'Enter your group’s name.',
		groupUrl: url === null ? 'Enter a full web address, like meetup.com/your-group.' : null,
		size: size ? null : 'Choose how many people usually come.',
		frequency: frequency ? null : 'Choose how often you run events.',
		platform: platform ? null : 'Choose where people register.',
		platformOther: platform === 'other' && !platformOther.trim() ? 'Enter where people register.' : null,
		nextEvent: past ? 'Choose today or later, or clear the date.' : null,
		uses: uses.length ? null : 'Tick at least one.',
	};
	const valid = Object.values(problems).every((p) => p === null);
	const shown = (problem: string | null) => (attempted ? problem : null);

	return (
		<AuthLayout title="Tell us about your events" description="Nine questions about you, your group and how you’d use Checkpad. We read every answer before we invite anyone.">
			<form
				ref={ref}
				noValidate
				className="flex flex-col gap-6"
				onSubmit={async (e) => {
					e.preventDefault();
					if (busy) return;
					if (!valid) return show();
					setFailed(false);
					setBusy(true);
					const problem = await sendAnswers(token, {
						name: name.trim(),
						group: group.trim(),
						...(url && { groupUrl: url }),
						...(description.trim() && { description: description.trim() }),
						size: size as ScreeningAnswers['size'],
						frequency: frequency as ScreeningAnswers['frequency'],
						platform: platform as ScreeningAnswers['platform'],
						...(platform === 'other' && { platformOther: platformOther.trim() }),
						...(nextEvent && { nextEvent }),
						uses,
					});
					setBusy(false);
					// What they typed stays here if it didn't send
					if (problem === 'failed') return setFailed(true);
					onDone(problem ?? 'sent');
					window.scrollTo(0, 0);
				}}
			>
				<TextField label="What’s your name?" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} error={shown(problems.name)} />
				<TextField label="What’s your group called?" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="Tech Meetup" autoComplete="organization" maxLength={100} error={shown(problems.group)} />
				<TextField
					label="Where can we read about it? (optional)"
					type="url"
					inputMode="url"
					value={groupUrl}
					onChange={(e) => setGroupUrl(e.target.value)}
					placeholder="meetup.com/tech-meetup"
					autoCapitalize="off"
					spellCheck={false}
					maxLength={500}
					hint="Its website, or its page on Meetup, Luma or anywhere else."
					error={shown(problems.groupUrl)}
				/>
				<TextAreaField
					label="What are your events like? (optional)"
					value={description}
					onChange={(e) => setDescription(e.target.value)}
					maxLength={DESCRIPTION_LIMIT}
					hint="What happens at them, and who they’re for."
				/>
				<SelectField label="How many people usually come?" value={size} onChange={(e) => setSize(e.target.value)} error={shown(problems.size)} required>
					{options(EVENT_SIZES, size)}
				</SelectField>
				<SelectField label="How often do you run events?" value={frequency} onChange={(e) => setFrequency(e.target.value)} error={shown(problems.frequency)} required>
					{options(EVENT_FREQUENCIES, frequency)}
				</SelectField>
				<SelectField label="Where do people register, mostly?" value={platform} onChange={(e) => setPlatform(e.target.value)} error={shown(problems.platform)} required>
					{options(REGISTRATION_PLATFORMS, platform)}
				</SelectField>
				{platform === 'other' && (
					<TextField label="Which one?" value={platformOther} onChange={(e) => setPlatformOther(e.target.value)} placeholder="A Google Form, say" maxLength={100} error={shown(problems.platformOther)} />
				)}
				<DateField label="When’s your next event? (optional)" value={nextEvent} onChange={setNextEvent} hint="Leave it blank if there’s no date yet." error={problems.nextEvent} />
				<fieldset className="min-w-0">
					<legend className="pb-1.5 text-sm leading-normal">What would you use Checkpad for?</legend>
					{CHECKPAD_USES.map((use, i) => (
						<label key={use.id} className="flex cursor-pointer items-start gap-3 py-1.5 max-md:min-h-11 max-md:items-center">
							<input
								type="checkbox"
								checked={uses.includes(use.id)}
								onChange={(e) => setUses(e.target.checked ? [...uses, use.id] : uses.filter((u) => u !== use.id))}
								aria-invalid={i === 0 && shown(problems.uses) ? true : undefined}
								aria-describedby={shown(problems.uses) ? usesId : undefined}
								className="mt-1 size-4 shrink-0 accent-dark-blue max-md:mt-0"
							/>
							<span className="min-w-0 text-base leading-normal">{use.label}</span>
						</label>
					))}
					{shown(problems.uses) && (
						<p id={usesId} className="pt-1 text-sm leading-normal text-error">
							{problems.uses}
						</p>
					)}
				</fieldset>
				{failed && (
					<p role="alert" className="text-base leading-normal text-error">
						Couldn’t send your answers. Check your connection and try again.
					</p>
				)}
				<button type="submit" aria-busy={busy} className={`relative self-start ${buttonClass('primary', 'tall')}`}>
					<span className={busy ? 'invisible' : undefined}>Send answers</span>
					{busy && (
						<span className="absolute inset-0 flex items-center justify-center">
							<Spinner className="text-off-white" />
							<span role="status" className="sr-only">
								Sending your answers
							</span>
						</span>
					)}
				</button>
			</form>
			<p className="text-sm leading-normal text-med-blue">
				Only the people who run Checkpad see your answers.{' '}
				<a href={`${WEB_URL.replace(/\/$/, '')}/privacy`} target="_blank" rel="noreferrer" className="font-semibold underline">
					Privacy
				</a>
			</p>
		</AuthLayout>
	);
}

/** A question's choices, with "Choose one" until there's an answer. */
function options(choices: readonly { id: string; label: string }[], value: string) {
	return [
		...(value ? [] : [<option key="" value="">Choose one</option>]),
		...choices.map((c) => (
			<option key={c.id} value={c.id}>
				{c.label}
			</option>
		)),
	];
}
