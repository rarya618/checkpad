import type { Flag } from '../lib/history';

// What stands out about someone's record, as small pills: red for worth a second look (an
// organiser's flag, missed places), navy on light blue in their favour, outlined to know.
const tones: Record<Flag['tone'], string> = {
	warn: 'bg-error/10 text-error',
	good: 'bg-light-blue text-dark-blue',
	info: 'border border-med-blue/40 text-med-blue',
};

export default function PersonFlags({ flags, max = flags.length }: { flags: Flag[]; max?: number }) {
	if (!flags.length) return null;
	const shown = flags.slice(0, max);
	const more = flags.length - shown.length;
	return (
		<span className="flex flex-wrap items-center gap-1.5">
			{shown.map((f) => (
				<span key={f.id} title={f.detail} className={`rounded-full px-2 py-0.5 text-xs leading-normal font-semibold whitespace-nowrap ${tones[f.tone]}`}>
					{f.label}
				</span>
			))}
			{more > 0 && (
				<span title={flags.slice(max).map((f) => f.label).join(', ')} className="text-xs font-semibold text-med-blue">
					+{more}
				</span>
			)}
		</span>
	);
}
