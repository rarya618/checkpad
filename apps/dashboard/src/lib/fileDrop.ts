import { useEffect, useState, type DragEvent } from 'react';

/** Drag and drop onto one element: dropping a file there hands it over. */
export function useDrop(onDrop?: (file: File) => void) {
	const [over, setOver] = useState(false);
	if (!onDrop) return { over: false, handlers: {} };
	return {
		over,
		handlers: {
			onDragOver: (e: DragEvent) => {
				if (![...e.dataTransfer.types].includes('Files')) return;
				e.preventDefault();
				e.dataTransfer.dropEffect = 'copy';
				setOver(true);
			},
			onDragLeave: (e: DragEvent) => {
				if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
			},
			onDrop: (e: DragEvent) => {
				e.preventDefault();
				setOver(false);
				const dropped = e.dataTransfer.files[0];
				if (dropped) onDrop(dropped);
			},
		},
	};
}

/** A file dropped beside the drop targets would otherwise open in the tab, leaving the dashboard. */
export function useStrayDropGuard() {
	useEffect(() => {
		const stop = (e: globalThis.DragEvent) => e.dataTransfer?.types.includes('Files') && e.preventDefault();
		window.addEventListener('dragover', stop);
		window.addEventListener('drop', stop);
		return () => {
			window.removeEventListener('dragover', stop);
			window.removeEventListener('drop', stop);
		};
	}, []);
}
