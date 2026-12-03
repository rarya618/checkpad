// The inbox an email reaches, for finding one person under two emails: someone who typed a
// slightly different one at the door (lib/duplicates.ts, functions/scripts/merge-duplicate-people.ts).
// No imports, so the scripts can load it.

/** Misspelt domains people type, and where they meant. */
export const TYPOS: Record<string, string> = {
	'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gnail.com': 'gmail.com',
	'gmaill.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.comm': 'gmail.com', 'hmail.com': 'gmail.com',
	'googlemail.com': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
	'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'yahoo.con': 'yahoo.com', 'icloud.con': 'icloud.com',
};

/** The inbox an email reaches: +tags dropped, typos fixed, and Gmail's dots ignored. */
export function inbox(email: string) {
	let [user, domain = ''] = email.trim().toLowerCase().split('@');
	domain = TYPOS[domain] ?? domain;
	user = user.split('+')[0];
	if (domain === 'gmail.com') user = user.replace(/\./g, '');
	return `${user}@${domain}`;
}

/** Whether an email's domain is one of the known misspellings. */
export const hasTypo = (email: string) => (email.split('@')[1] ?? '') in TYPOS;
