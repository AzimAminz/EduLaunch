#!/usr/bin/env node
// Local development only: empties every EduLaunch table and deletes every account, keeping the schema and migrations.
// Nothing is deleted without --yes and a backup made today (pg_dump -Fc of the whole database).
//   node tools/scripts/reset-data.mjs --backup <file>          shows what would be deleted
//   node tools/scripts/reset-data.mjs --backup <file> --yes    deletes it
import { execFileSync, execSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const args = process.argv.slice(2);
const backup = args[args.indexOf('--backup') + 1];
const yes = args.includes('--yes');
const stop = (why) => {
  console.error(`Stopped, nothing was deleted: ${why}`);
  process.exit(1);
};
const LOCAL = /^(127\.0\.0\.1|localhost)$/;

if (!args.includes('--backup') || !backup) stop('name a backup with --backup <file>');
const file = statSync(backup, { throwIfNoEntry: false });
if (!file?.size) stop(`no backup at ${backup}`);
if (Date.now() - file.mtimeMs > 24 * 60 * 60_000) stop('the backup is more than a day old');

const project = readFileSync(join(root, 'supabase/config.toml'), 'utf8').match(/project_id = "(.+)"/)[1];
const container = `supabase_db_${project}`;
const SERVICES = ['catalogue', 'content', 'engagement', 'profile', 'recommendation'];
// Each service empties its own tables with its own login, so no wider right is needed.
const urls = Object.fromEntries(
  SERVICES.map((name) => {
    const line = readFileSync(join(root, `services/${name}/.env`), 'utf8').match(/^DATABASE_URL=["']?([^"'\s]+)/m);
    const url = new URL(line?.[1] ?? stop(`services/${name}/.env has no DATABASE_URL`));
    if (!LOCAL.test(url.hostname)) stop(`${name} is connected to ${url.hostname}, not to this computer`);
    return [name, `postgresql://${url.username}:${url.password}@127.0.0.1:5432${url.pathname}`];
  }),
);
const sql = (name, query) => execFileSync('docker', ['exec', container, 'psql', urls[name], '-v', 'ON_ERROR_STOP=1', '-At', '-F', ' ', '-c', query], { encoding: 'utf8' }).trim();
const tablesOf = (name) => sql(name, `select table_name from information_schema.tables where table_schema='${name}' and table_type='BASE TABLE' and table_name <> '__migrations' order by 1`).split('\n');
const counts = (name) => tablesOf(name).map((t) => [`${name}.${t}`, Number(sql(name, `select count(*) from ${name}."${t}"`))]);

const status = JSON.parse(execSync('pnpm exec supabase status -o json', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
if (!LOCAL.test(new URL(status.API_URL).hostname)) stop(`Supabase is at ${status.API_URL}`);
const key = status.SERVICE_ROLE_KEY ?? status.SECRET_KEY;
const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const api = async (path, init = {}) => {
  const res = await fetch(`${status.API_URL}${path}`, { headers, ...init });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json().catch(() => null);
};
const users = async () => (await api('/auth/v1/admin/users?per_page=1000')).users;
const list = (prefix) => api('/storage/v1/object/list/avatars', { method: 'POST', body: JSON.stringify({ prefix, limit: 1000 }) });

const before = SERVICES.flatMap(counts);
const accounts = await users();
for (const [table, n] of before) if (n) console.log(`${table.padEnd(40)} ${n}`);
console.log(`${'accounts (auth)'.padEnd(40)} ${accounts.length}`);
if (!yes) {
  console.log('\nNothing was deleted. Add --yes to delete all of the above.');
  process.exit(0);
}

for (const name of SERVICES) sql(name, `truncate ${tablesOf(name).map((t) => `${name}."${t}"`).join(', ')}`);
for (const folder of await list('')) {
  const files = (await list(folder.name)).map((f) => `${folder.name}/${f.name}`);
  if (files.length) await api('/storage/v1/object/avatars', { method: 'DELETE', body: JSON.stringify({ prefixes: files }) });
}
for (const u of accounts) await api(`/auth/v1/admin/users/${u.id}`, { method: 'DELETE' });

const left = SERVICES.flatMap(counts).filter(([, n]) => n > 0);
const accountsLeft = (await users()).length;
if (left.length || accountsLeft) {
  console.error('Not empty:', left, `accounts ${accountsLeft}`);
  process.exit(1);
}
console.log(`\nDeleted: ${before.reduce((n, [, c]) => n + c, 0)} rows in ${before.length} tables and ${accounts.length} accounts. Every table is empty.`);
