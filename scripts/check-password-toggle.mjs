import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fails++; };

const comp = read('components/dashboard/PasswordInput.js');
ok(comp.includes("visible ? 'text' : 'password'"), 'toggle switches input type text/password');
ok(comp.includes('aria-label') && comp.includes('Show') && comp.includes('Hide'), 'aria-label Show/Hide');
ok(comp.includes('aria-pressed={visible}'), 'aria-pressed reflects state');
ok(comp.includes('type="button"'), 'eye is type=button, never submits form');
ok(!/console\./.test(comp), 'password never logged in component');

const login = read('app/dashboard/login/page.js');
ok(login.includes('<PasswordInput') && login.includes('autoComplete="current-password"'), 'login page (CEO + employee + main) has eye');
const team = read('app/dashboard/ceo/team/page.js');
ok((team.match(/<PasswordInput/g) || []).length === 2, 'create employee password + repeat both have eye');

// No raw password input left anywhere in app/components
function walk(dir) {
  return readdirSync(join(root, dir)).flatMap((f) => {
    const p = join(dir, f);
    return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });
}
const raw = [...walk('app'), ...walk('components')]
  .filter((p) => /\.(js|tsx)$/.test(p))
  .filter((p) => read(p).includes('type="password"'));
ok(raw.length === 0, 'no raw type=password inputs remain' + (raw.length ? ': ' + raw.join(',') : ''));

const css = read('app/dashboard/dashboard.css');
ok(css.includes('.password-toggle') && css.includes('data-theme="light"'), 'eye styles dark + light');

process.exit(fails ? 1 : 0);
