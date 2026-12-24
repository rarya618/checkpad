/** How many things on a page are waiting for someone, beside its menu item; nothing at none. */
export default function CountBadge({ count = 0, className = '' }: { count?: number; className?: string }) {
	if (count === 0) return null;
	return (
		<span className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-med-blue px-1.5 text-xs font-bold text-white tabular-nums ${className}`}>
			{count > 99 ? '99+' : count}
			<span className="sr-only"> waiting</span>
		</span>
	);
}
