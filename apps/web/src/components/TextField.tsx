import { useId, type ComponentProps } from 'react';

interface Props extends ComponentProps<'input'> {
	label: string;
	/** A line under the field saying what to enter. An error takes its place. */
	hint?: string;
	error?: string | null;
}

export default function TextField({ label, hint, error, ...inputProps }: Props) {
	const id = useId();
	const noteId = `${id}-note`;
	const note = error || hint;
	return (
		<div className="flex w-full flex-col gap-2">
			<label htmlFor={id} className="text-base text-dark-blue">
				{label}
			</label>
			<input
				id={id}
				aria-invalid={error ? true : undefined}
				aria-describedby={note ? noteId : undefined}
				// White on the page's own ground, as the sign-in screens' fields are: a faint navy ring,
				// 2px med-blue with focus, 2px error red when there's a mistake. The placeholder is
				// regular weight, not semibold like typed text, so it isn't taken for something already
				// filled in, and navy at 65%, 4.5:1 on white.
				className="w-full rounded-xl bg-white px-4 py-3 text-xl font-semibold text-dark-blue caret-med-blue outline-hidden inset-ring inset-ring-dark-blue/20 placeholder:font-normal placeholder:tracking-normal placeholder:text-dark-blue/65 focus-visible:inset-ring-2 focus-visible:inset-ring-med-blue aria-invalid:inset-ring-2 aria-invalid:inset-ring-error"
				{...inputProps}
			/>
			{note && (
				// Keyed so a new error fades in rather than replacing the hint in place. An error is an
				// alert, so a screen reader says it as it appears while focus stays in the field
				<p
					key={error ? 'error' : 'hint'}
					id={noteId}
					role={error ? 'alert' : undefined}
					data-message={error ? '' : undefined}
					className={`text-base ${error ? 'text-error' : 'text-med-blue'}`}
				>
					{note}
				</p>
			)}
		</div>
	);
}
