// One toast at a time, shown by <Toaster> at the bottom of the content column.
// Figma "Toast": a short confirmation that stays for about 5 seconds. A problem (a save that
// failed, something to fix) uses showProblem: an alert icon rather than the tick, for 8 seconds,
// since it's longer and asks for something.
import { useSyncExternalStore } from 'react';

export interface Toast {
	id: number;
	message: string;
	/** Figma "Toast" Action=Yes: a button such as Undo. */
	action?: { label: string; onClick: () => void };
	/** Something went wrong or needs fixing, rather than a confirmation. */
	problem?: boolean;
}

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 1;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function set(toast: Toast | null) {
	current = toast;
	listeners.forEach((listener) => listener());
}

export function showToast(message: string, action?: Toast['action']) {
	show({ id: nextId++, message, action }, 5000);
}

/** A toast that says what went wrong, such as "Couldn’t save that. Try again." */
export function showProblem(message: string) {
	show({ id: nextId++, message, problem: true }, 8000);
}

function show(toast: Toast, duration: number) {
	clearTimeout(timer);
	set(toast);
	timer = setTimeout(() => set(null), duration);
}

export function dismissToast() {
	clearTimeout(timer);
	set(null);
}

export function useToast() {
	return useSyncExternalStore(subscribe, () => current);
}
