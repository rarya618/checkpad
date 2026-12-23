import type { ReactNode } from 'react';
import Select from './Select';

/** Figma "Filter": a light-blue dropdown in a page header, filled like a secondary button, opening the dashboard's own list (Select). */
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
			buttonClassName={`w-full rounded-lg bg-light-blue ${small ? 'h-9' : 'h-10.5'} pr-7.5 pl-3.5 text-base leading-normal font-semibold transition-colors outline-none hover:bg-light-blue-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-med-blue aria-expanded:outline-none`}
			chevron={{ size: 13.5, right: 'right-[10.5px]' }}
			fitOptions
		>
			{children}
		</Select>
	);
}
