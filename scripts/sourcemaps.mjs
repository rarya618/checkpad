// Sends a site's source maps to Sentry, so its errors show the original file and line instead of
// minified code: node scripts/sourcemaps.mjs dashboard | web
//
// Deploys run it between the build and the upload to Hosting (firebase.json). It uses the Sentry
// CLI (cli.sentry.dev), signed in with `sentry auth login`. If that fails, the deploy carries on
// with a warning. The maps are deleted from dist/ either way, so the source is never published.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = process.argv[2];
if (!['dashboard', 'web'].includes(site)) {
	console.error('Which site? node scripts/sourcemaps.mjs dashboard | web');
	process.exit(1);
}

const dist = fileURLToPath(new URL(`../apps/${site}/dist/`, import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

// The installed CLI, which is signed in. npx puts node_modules/.bin first, where @sentry/node's
// dependencies leave an older copy that isn't
const PATH = process.env.PATH.split(delimiter).filter((dir) => !dir.includes('node_modules')).join(delimiter);

// Matches each file to its map with an ID added to both, so the deployed files carry it too
const { status, error } = spawnSync('sentry', ['sourcemap', 'upload', dist, '--release', `checkpad@${version}`], {
	env: { ...process.env, PATH, SENTRY_ORG: 'russal-arya', SENTRY_PROJECT: `checkpad-${site}` },
	stdio: 'inherit',
	timeout: 120_000,
});
if (status !== 0) console.warn(`⚠ Source maps for ${site} didn't reach Sentry (${error?.message ?? `exit code ${status}`}). Its errors will show minified code.`);

const maps = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.map'));
for (const map of maps) rmSync(`${dist}${map}`);
console.log(`Deleted ${maps.length} source maps from apps/${site}/dist.`);
