import { useEffect } from 'react';

/**
 * Keeps the screen on while the page is open, for displays left running on a projector or TV,
 * where a laptop would otherwise dim and sleep partway through the night. The browser drops the
 * lock whenever the tab is hidden, so it's asked for again when the tab comes back. Browsers
 * without the Wake Lock API, or that refuse it (low battery), just carry on as before.
 */
export function useWakeLock() {
	useEffect(() => {
		if (!('wakeLock' in navigator)) return;
		let lock: WakeLockSentinel | null = null;
		let active = true;

		async function request() {
			if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
			try {
				const next = await navigator.wakeLock.request('screen');
				if (active) lock = next;
				else void next.release();
			} catch {
				// Refused: the screen sleeps as it normally would
			}
		}

		void request();
		document.addEventListener('visibilitychange', request);
		return () => {
			active = false;
			document.removeEventListener('visibilitychange', request);
			void lock?.release();
		};
	}, []);
}
