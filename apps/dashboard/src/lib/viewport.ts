/** The height the phone tab bar (MobileNav) covers at the bottom of the window; 0 from tablet width, where there isn't one. */
export function tabBarHeight() {
	return document.querySelector<HTMLElement>('[data-tabbar]')?.offsetHeight ?? 0;
}
