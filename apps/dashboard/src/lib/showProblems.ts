import { useRef, useState } from 'react';

/**
 * A form's submit is never disabled (DESIGN.md, the Say-What's-Missing Rule). Pressed early, call
 * `show()`: `attempted` turns on, so fields that depend on it show their errors, and the first
 * field marked invalid is focused and scrolled to. With none marked, `otherwise` runs (a toast,
 * say, for a problem no field owns).
 */
export function useShowProblems<T extends HTMLElement = HTMLFormElement>() {
	const [attempted, setAttempted] = useState(false);
	const ref = useRef<T>(null);
	function show(otherwise?: () => void) {
		setAttempted(true);
		// After the render that marks the fields
		requestAnimationFrame(() => {
			const field = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
			if (!field) return otherwise?.();
			field.focus({ preventScroll: true });
			field.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
		});
	}
	return { attempted, ref, show };
}
