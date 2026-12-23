import type { ReactNode } from 'react';
import Select from './Select';

/** Figma "Filter": a bordered dropdown in a page header, opening the dashboard's own list (Select). */
export default function FilterSelect({
	label,
	value,
	onChange,
	small = false,
	children,
}: {
	label: string;
	value: string;
	onChange: (v: string) => void;
	/** 36px tall, beside Attendees' search box and buttons; else 42px, as on Analytics. */
	small?: boolean;
	children: ReactNode;
}) {
	return (
		<Select
			aria-label={label}
			value={value}
			onChange={onChange}
			buttonClassName={`w-full rounded-lg border border-med-blue bg-white ${small ? 'h-9 py-0' : 'py-2.5'} pr-9 pl-3.5 text-sm leading-normal font-semibold transition-colors outline-none hover:border-dark-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-med-blue aria-expanded:outline-none`}
			chevron={{ size: 13.5, right: 'right-[10.5px]' }}
			fitOptions
		>
			{children}
		</Select>
	);
}
