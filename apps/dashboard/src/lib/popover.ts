/** The nearest ancestor that scrolls, or the page itself. */
function scrollParent(el: HTMLElement) {
	for (let node = el.parentElement; node; node = node.parentElement) {
		if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node !== document.body && node !== document.documentElement) return node;
	}
	return document.scrollingElement ?? document.documentElement;
}

/** The strip at the bottom of the window that the phone tab bar covers, with a little air; none from md up. */
export const tabBarHeight = () => (matchMedia('(min-width: 48rem)').matches ? 0 : 88);

/** How much page is left under a field that a popover could open into, scrolling to it if needed. */
export function pageRoomBelow(el: HTMLElement) {
	const page = scrollParent(el);
	const top = page.getBoundingClientRect().top - (page === document.scrollingElement ? 0 : page.scrollTop);
	return top + page.scrollHeight - el.getBoundingClientRect().bottom - tabBarHeight();
}
