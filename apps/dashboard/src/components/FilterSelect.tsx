import type { ReactNode } from 'react';
import Select from './Select';

/** Figma "Filter": a bordered dropdown in a page header, opening the dashboard's own list (Select). */
export default function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
	return (
		<Select
			aria-label={label}
			value={value}
			onChange={onChange}
			buttonClassName="w-full rounded-lg border border-med-blue bg-white py-2.5 pr-9 pl-3.5 text-sm leading-normal font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-med-blue"
			chevron={{ size: 13.5, right: 'right-[10.5px]' }}
			align="end"
		>
			{children}
		</Select>
	);
}
