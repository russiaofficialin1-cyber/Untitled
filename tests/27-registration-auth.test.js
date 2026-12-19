'use strict';
/**
 * Registration cleanup, country/state/postal-code rules, login navigation,
 * guest browsing, return-to-action, official-logo removal/status and motion
 * integration. Browser interactions (eye toggle, dynamic state loading) are
 * also verified in the browser audit; these tests pin the server behaviour,
 * markup contracts and client scripts so regressions are caught in CI.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const h = require('./helpers');
const db = h.db;

const PASSWORD = 'Qa-Register-2026';
const EMAIL = `qa-reg-${h.UNIQUE}@example.com`;
const HATH_EMAIL = `qa-hathras-${h.UNIQUE}@example.com`;
const PATNA_EMAIL = `qa-patna-${h.UNIQUE}@example.com`;
const CANADA_EMAIL = `qa-canada-${h.UNIQUE}@example.com`;
const geo = require('../src/lib/geo');

function registerForm(overrides) {
  return {
    password: PASSWORD,
    confirm_password: PASSWORD,
    ...overrides,
  };
}

test('registration page has independent eye buttons and removed confusing fields', async () => {
  const c = h.newClient();
  const res = await c.get('/register');
  assert.equal(res.status, 200);
  const html = res.text;

  assert.match(html, /id="reg-password"[^>]*type="password"|type="password"[^>]*id="reg-password"/);
  assert.match(html, /id="reg-confirm-password"/);
  const toggles = [...html.matchAll(/data-toggle-password="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(toggles, ['reg-password', 'reg-confirm-password'], 'two independent eye buttons exist');

  assert.match(html, /id="full-name-preview"/, 'full name is shown as a preview, not a redundant input');
  assert.doesNotMatch(html, /name="full_name"/, 'no Full Name input');
  assert.match(html, /id="reg-phone-code"/, 'country calling code field exists');
  assert.match(html, /id="country-search"/, 'country search box exists');
  assert.match(html, /id="state-search"/, 'state search box exists');
  // Every search input sits inside its own dropdown panel; none is external.
  assert.match(html, /class="kfy-combo" data-combo="country"[\s\S]*?id="country-search"[\s\S]*?id="reg-country"/, 'country search is inside the country dropdown');
  assert.match(html, /class="kfy-combo" data-combo="calling-code"[\s\S]*?id="calling-code-search"[\s\S]*?id="reg-phone-code"/, 'calling-code search is inside the calling-code dropdown');
  assert.match(html, /class="kfy-combo" id="state-combo"[\s\S]*?id="state-search"[\s\S]*?id="reg-state-select"/, 'state search is inside the state dropdown');
  assert.equal((html.match(/name="country"/g) || []).length, 1, 'only one Country field is submitted');
  assert.equal((html.match(/type="search"/g) || []).length, 3, 'only the three in-dropdown search inputs exist');
  assert.doesNotMatch(html, /name="category"|Customer category/i, 'customer category is absent from registration');
  assert.doesNotMatch(html, /PIN \/ Postal code/i, 'combined PIN / Postal code label is not used');

  assert.match(html, /id="reg-pincode-label">PIN Code</, 'India default shows PIN Code label');
  assert.match(html, /name="account_type" value="personal"/);
  assert.match(html, /name="account_type" value="business"/);
  assert.match(html, /id="business-fields"[^>]*hidden/, 'company field is hidden for personal customers');
  assert.match(html, /id="reg-company"[^>]*disabled/, 'company field is disabled for personal customers');
  assert.match(html, /data-value="India"[^>]*data-code="IN"[^>]*aria-selected="true"/, 'India is the default country');
  assert.match(html, /data-value="\+91"/, 'the Indian calling code is available');
  assert.match(html, /data-value="Uttar Pradesh"/, 'Indian states are rendered for the default country');
  assert.match(html, /data-value="Ladakh"/, 'union territories are included');
  assert.match(html, /At least 8 characters, with letters and numbers/, 'password rules stay visible');

  const authUi = fs.readFileSync('public/js/auth-return.js', 'utf8');
  assert.match(authUi, /data-toggle-password/, 'shared eye toggle script exists');
  assert.match(authUi, /input\.type = show \? 'text' : 'password'/, 'eye toggles input type');
  assert.match(authUi, /only the input type changes/i, 'eye toggle does not clear the password value');
  assert.doesNotMatch(authUi.slice(authUi.indexOf('data-toggle-password'), authUi.indexOf('Save / restore')), /input\.value\s*=/, 'password value is never reassigned');

  const regJs = fs.readFileSync('public/js/register.js', 'utf8');
  assert.match(regJs, /function loadStatesForCountry/, 'country change loads states');
  assert.match(regJs, /stateSelect\.value = '';[\s\S]*stateManual\.value = '';/, 'changing country clears the old state');
  assert.match(regJs, /businessWrap\.hidden = !business/, 'business option reveals the company field');
  assert.match(regJs, /pinLabel\.textContent = r\.label/, 'postal label follows the selected country');
  assert.match(regJs, /countryCombo\.opts\.onSelect[\s\S]*?codeCombo\.select\(dialOption, true\)/, 'selecting a country updates the calling code');
  assert.match(regJs, /codeCombo\.opts\.onSelect[\s\S]*?countryCombo\.select\(countryOption, true\)/, 'selecting a calling code updates the country');
  assert.match(regJs, /search\.focus\(\)/, 'opening a dropdown focuses its search box');
});

test('India registration builds Full Name from first/last, saves address and completes OTP + login', async () => {
  const c = h.newClient();
  const res = await c.post('/register', {
    form: registerForm({
      first_name: 'Kabir', last_name: 'Singh', email: EMAIL, phone: '9812345678',
      username: `kabir_${h.UNIQUE}`.slice(0, 30).toLowerCase(),
      account_type: 'business', company_name: 'Kabir Traders',
      address_line1: '12 Market Road', address_line2: 'Near Clock Tower',
      city: 'Aligarh', state: 'Uttar Pradesh', country: 'India', pincode: '202001',
    }),
  });
  assert.equal(res.status, 302);
  assert.match(h.locationOf(res), /^\/verify-email/);

  const user = await db.one('SELECT id, uid, username, status FROM users WHERE email = ?', [EMAIL]);
  assert.ok(user);
  assert.match(user.uid, /^U\d{5}M$/);
  assert.equal(user.status, 'pending');
  assert.ok(user.username.startsWith('kabir_'));

  const profile = await db.one('SELECT * FROM user_profiles WHERE user_id = ?', [user.id]);
  assert.equal(profile.full_name, 'Kabir Singh', 'full name generated from first and last name');
  assert.equal(profile.first_name, 'Kabir');
  assert.equal(profile.last_name, 'Singh');
  assert.equal(profile.company_name, 'Kabir Traders');
  assert.equal(profile.country, 'India');
  assert.equal(profile.state, 'Uttar Pradesh');
  assert.equal(profile.city, 'Aligarh');
  assert.equal(profile.pincode, '202001');

  const address = await db.one('SELECT * FROM user_addresses WHERE user_id = ?', [user.id]);
  assert.ok(address);
  assert.equal(address.address_line1, '12 Market Road');
  assert.equal(address.address_line2, 'Near Clock Tower');
  assert.equal(address.country, 'India');
  assert.equal(address.state, 'Uttar Pradesh');
  assert.equal(address.city, 'Aligarh');
  assert.equal(address.pincode, '202001');

  const code = await h.latestOtp(EMAIL);
  assert.ok(code);
  const verify = await c.post('/verify-email', { form: { email: EMAIL, code } });
  assert.equal(verify.status, 302);
  assert.equal(h.locationOf(verify), '/dashboard');
  const active = await db.one('SELECT status FROM users WHERE id = ?', [user.id]);
  assert.equal(active.status, 'active');

  const out = await c.post('/logout', {});
  assert.equal(h.locationOf(out), '/');

  const login = await c.post('/login', { form: { email: EMAIL, password: PASSWORD } });
  assert.equal(login.status, 302);
  assert.equal(h.locationOf(login), '/dashboard');
  const dash = await c.get('/dashboard');
  assert.equal(dash.status, 200);
  assert.match(dash.text, new RegExp(user.uid));
});

test('different Indian cities keep their own PIN codes; personal company is not saved; foreign postal codes work', async () => {
  const hc = h.newClient();
  const hres = await hc.post('/register', {
    form: registerForm({
      first_name: 'Priya', last_name: 'Sharma', email: HATH_EMAIL, phone: '9812345679',
      account_type: 'personal', country: 'India', state: 'Uttar Pradesh',
      city: 'Hathras', pincode: '204101', address_line1: '5 Sadabad Gate',
    }),
  });
  assert.equal(hres.status, 302, 'Hathras registration accepted');
  const hUser = await db.one('SELECT id FROM users WHERE email = ?', [HATH_EMAIL]);
  const hProfile = await db.one('SELECT * FROM user_profiles WHERE user_id = ?', [hUser.id]);
  assert.equal(hProfile.city, 'Hathras');
  assert.equal(hProfile.pincode, '204101');
  assert.equal(hProfile.full_name, 'Priya Sharma');
  assert.equal(hProfile.company_name, null, 'personal account does not store a company');

  const pc = h.newClient();
  const pres = await pc.post('/register', {
    form: registerForm({
      first_name: 'Ravi', last_name: 'Kumar', email: PATNA_EMAIL, phone: '9812345680',
      account_type: 'personal', company_name: 'Must Not Be Saved',
      country: 'India', state: 'Bihar', city: 'Patna', pincode: '800001',
    }),
  });
  assert.equal(pres.status, 302, 'Patna registration accepted');
  const pUser = await db.one('SELECT id FROM users WHERE email = ?', [PATNA_EMAIL]);
  const pProfile = await db.one('SELECT * FROM user_profiles WHERE user_id = ?', [pUser.id]);
  assert.equal(pProfile.city, 'Patna');
  assert.equal(pProfile.pincode, '800001');
  assert.equal(pProfile.state, 'Bihar');
  assert.equal(pProfile.full_name, 'Ravi Kumar');
  assert.equal(pProfile.company_name, null, 'company_name from a personal post is ignored');

  const cc = h.newClient();
  const cres = await cc.post('/register', {
    form: registerForm({
      first_name: 'Emily', last_name: 'Clark', email: CANADA_EMAIL, phone: '4162345678',
      country: 'Canada', state: 'Ontario', city: 'Ottawa', pincode: 'K1A 0B1',
      address_line1: '1 Bank Street', address_line2: 'Suite 2',
    }),
  });
  assert.equal(cres.status, 302, 'Canadian postal code with a space and letter is accepted');
  const cUser = await db.one('SELECT id FROM users WHERE email = ?', [CANADA_EMAIL]);
  const cProfile = await db.one('SELECT * FROM user_profiles WHERE user_id = ?', [cUser.id]);
  assert.equal(cProfile.full_name, 'Emily Clark');
  assert.equal(cProfile.country, 'Canada');
  assert.equal(cProfile.state, 'Ontario');
  assert.equal(cProfile.city, 'Ottawa');
  assert.equal(cProfile.pincode, 'K1A 0B1');
  const cAddr = await db.one('SELECT * FROM user_addresses WHERE user_id = ?', [cUser.id]);
  assert.equal(cAddr.pincode, 'K1A 0B1', 'saved address stores the full international postal code');
  assert.equal(cAddr.country, 'Canada');

  // Country-specific postal validation (unit check avoids consuming the
  // shared OTP rate-limit budget used by the four real registrations above).
  assert.equal(geo.validatePostalCode('IN', '202001').ok, true, 'Aligarh PIN accepted');
  assert.equal(geo.validatePostalCode('IN', '204101').ok, true, 'Hathras PIN accepted');
  assert.equal(geo.validatePostalCode('IN', '800001').ok, true, 'Patna PIN accepted');
  assert.equal(geo.validatePostalCode('IN', '12345').ok, false, 'Indian PIN requires 6 digits');
  assert.equal(geo.validatePostalCode('IN', '012345').ok, false, 'Indian PIN cannot start with zero');
  assert.equal(geo.validatePostalCode('CA', 'K1A 0B1').ok, true, 'Canadian postal code accepted');
  assert.equal(geo.validatePostalCode('US', '10001').ok, true, 'US ZIP accepted');
  assert.equal(geo.validatePostalCode('US', '10001-1234').ok, true, 'US ZIP+4 accepted');
  assert.equal(geo.validatePostalCode('US', 'K1A 0B1').ok, false, 'Canadian format is not accepted as a US ZIP');
});

test('country lookup returns real state/province datasets and a manual fallback', async () => {
  const c = h.newClient();
  const india = await c.get('/api/geo/states?country=IN', { json: true });
  assert.equal(india.status, 200);
  assert.equal(india.body.country.name, 'India');
  assert.equal(india.body.states.length, 36, 'all Indian states and union territories');
  for (const name of ['Uttar Pradesh', 'Delhi', 'Bihar', 'Ladakh', 'Andaman and Nicobar Islands', 'Puducherry']) {
    assert.ok(india.body.states.includes(name), `${name} present`);
  }
  assert.equal(india.body.manual, false);
  assert.equal(india.body.postal.label, 'PIN Code');
  assert.equal(india.body.postal.pattern, '[1-9][0-9]{5}');

  const us = await c.get('/api/geo/states?country=US', { json: true });
  assert.equal(us.status, 200);
  assert.ok(us.body.states.length >= 50);
  assert.ok(us.body.states.includes('California'));
  assert.ok(us.body.states.includes('Texas'));
  assert.ok(!us.body.states.includes('Uttar Pradesh'), 'Indian states never leak into another country');
  assert.equal(us.body.postal.label, 'Postal Code');
  assert.notEqual(us.body.postal.pattern, india.body.postal.pattern);

  const canada = await c.get('/api/geo/states?country=CA', { json: true });
  assert.equal(canada.status, 200);
  assert.ok(canada.body.states.includes('Ontario'));
  assert.ok(canada.body.states.includes('Quebec'));

  const vatican = await c.get('/api/geo/states?country=VA', { json: true });
  assert.equal(vatican.status, 200);
  assert.equal(vatican.body.states.length, 0);
  assert.equal(vatican.body.manual, true, 'countries without a state dataset allow manual entry');

  const unknown = await c.get('/api/geo/states?country=ZZ', { json: true });
  assert.equal(unknown.status, 404);
});

test('guest browsing is open, protected actions explain login/register and login returns to the intended page', async () => {
  const guest = h.newClient();
  const product = await db.one('SELECT slug FROM products WHERE is_available = 1 AND deleted_at IS NULL ORDER BY id LIMIT 1');
  const publicPages = ['/', '/products', `/products/${product.slug}`, '/studio', '/industries', '/about', '/private-label-solutions', '/customised-bottled-water', '/contact'];
  for (const p of publicPages) {
    const res = await guest.get(p);
    assert.equal(res.status, 200, `${p} is browsable without login`);
  }

  const productPage = await guest.get(`/products/${product.slug}`);
  assert.match(productPage.text, /Login to order/, 'guest sees login action for ordering');
  assert.match(productPage.text, /Register to order/, 'guest sees register action for ordering');
  assert.match(productPage.text, new RegExp(`next=${encodeURIComponent(`/products/${product.slug}`)}`), 'product and slug are preserved in next');

  const dash = await guest.get('/dashboard');
  assert.equal(dash.status, 302);
  assert.equal(h.locationOf(dash), '/login');
  const loginPage = await guest.get('/login');
  assert.equal(loginPage.status, 200);
  assert.match(loginPage.text, /Registration or login is required/);
  assert.match(loginPage.text, /href="\/register\?next=%2Fdashboard"/, 'both login and register are offered');
  assert.match(loginPage.text, /name="next" value="\/dashboard"/);

  const login = await guest.post('/login', { form: { email: EMAIL, password: PASSWORD } });
  assert.equal(login.status, 302);
  assert.equal(h.locationOf(login), '/dashboard', 'login returns to the originally requested page');
  const dashOk = await guest.get('/dashboard');
  assert.equal(dashOk.status, 200);

  // Explicit next link, e.g. quotation request or selected design.
  const c2 = h.newClient();
  const nextPage = await c2.get('/login?next=%2Fquotation');
  assert.equal(nextPage.status, 200);
  assert.match(nextPage.text, /name="next" value="\/quotation"/);
  assert.match(nextPage.text, /href="\/register\?next=%2Fquotation"/);
  const login2 = await c2.post('/login', { form: { email: EMAIL, password: PASSWORD, next: '/quotation' } });
  assert.equal(login2.status, 302);
  assert.equal(h.locationOf(login2), '/quotation', 'successful login restores the original intended action');

  // API guest receives a JSON prompt with both URLs, never an HTML redirect.
  const api = await h.newClient().request('POST', '/api/quotation/request', { json: true, body: {} });
  assert.equal(api.status, 401);
  assert.equal(api.body.requiresAuth, true);
  assert.match(api.body.loginUrl, /^\/login\?next=/);
  assert.match(api.body.registerUrl, /^\/register\?next=/);

  // Form progress is kept in the browser around auth.
  const authUi = await guest.get('/js/auth-return.js?v=24');
  assert.equal(authUi.status, 200);
  assert.match(authUi.text, /sessionStorage\.setItem/);
  assert.match(authUi.text, /KFYAuthReturn/);
});

test('header shows Register and Login for guests and hides both for logged-in customers', async () => {
  const guest = h.newClient();
  const home = await guest.get('/');
  assert.equal(home.status, 200);
  const guestHeader = (home.text.match(/<header class="site-header"[\s\S]*?<\/header>/) || [''])[0];
  assert.ok(guestHeader);
  assert.match(guestHeader, /href="\/login">Login</);
  assert.match(guestHeader, /href="\/register">Register</);
  assert.doesNotMatch(guestHeader, /Sign In/i, 'confusing Sign In navigation label is removed');

  const customer = h.newClient();
  const login = await customer.post('/login', { form: { email: EMAIL, password: PASSWORD } });
  assert.equal(h.locationOf(login), '/dashboard');
  const dash = await customer.get('/dashboard');
  assert.equal(dash.status, 200);
  const userHeader = (dash.text.match(/<header class="site-header"[\s\S]*?<\/header>/) || [''])[0];
  assert.ok(userHeader);
  assert.match(userHeader, /href="\/dashboard">My Dashboard</);
  assert.doesNotMatch(userHeader, /href="\/login"/, 'Login button hidden for logged-in customers');
  assert.doesNotMatch(userHeader, /href="\/register"/, 'Register button hidden for logged-in customers');
  assert.doesNotMatch(userHeader, />Login<|>Register</);
});

test('old logo files and temporary SVG logos are removed; text wordmark is used while the official file is missing', async () => {
  const removed = [
    'public/img/logo.svg', 'public/img/brand/logo-dark.svg', 'public/img/brand/logo-white.svg',
    'public/img/brand/logo-primary.svg', 'public/img/brand/logo-gold-lockup.svg',
    'public/img/brand/emblem.svg', 'public/img/brand/emblem-solid.svg',
    'public/img/brand/emblem-solid-white.svg', 'public/img/brand/falcon-flight.svg',
    'public/img/favicon.svg', 'public/img/brand/social-card.svg',
  ];
  for (const file of removed) assert.ok(!fs.existsSync(file), `${file} must be removed`);
  // The owner's official logo was uploaded to GitHub and is now in the project.
  assert.ok(fs.existsSync('public/img/brand/official-logo.png'), 'official logo file is present at public/img/brand/official-logo.png');
  const logoBuf = fs.readFileSync('public/img/brand/official-logo.png');
  assert.equal(logoBuf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'site logo is a real PNG file');
  assert.equal(logoBuf.readUInt32BE(16), 1600, 'logo keeps its 1600 px width');
  assert.equal(logoBuf.readUInt32BE(20), 534, 'logo keeps its 534 px height');
  assert.equal(logoBuf[25], 6, 'logo PNG has an alpha channel (RGBA) for transparent background');
  // The supplied V2 file is a JPEG; the original upload is kept byte-for-byte.
  assert.ok(fs.existsSync('KRYOFALCON-OFFICIAL-LOGO-TRANSPARENT-V2.png.jpeg'), 'supplied V2 logo original is in the project');
  const supplied = fs.readFileSync('KRYOFALCON-OFFICIAL-LOGO-TRANSPARENT-V2.png.jpeg');
  assert.equal(supplied.subarray(0, 3).toString('hex'), 'ffd8ff', 'supplied V2 logo is stored exactly as received (JPEG)');
  assert.doesNotMatch(fs.readFileSync('views/partials/wordmark.ejs', 'utf8'), /background:\s*#000|brand-logo-frame\s*\{[^}]*background/, 'no dark box is painted behind the transparent logo');
  assert.doesNotMatch(fs.readFileSync('views/partials/wordmark.ejs', 'utf8'), /<strong>KRYOFALCON<\/strong>/, 'the text wordmark is not the primary logo markup');

  // Falcon emblem favicon cropped from the official logo, with RGBA transparency.
  assert.ok(fs.existsSync('public/favicon.ico'), 'public/favicon.ico is present');
  for (const [icon, size] of [['public/img/brand/favicon-32.png', 32], ['public/img/brand/favicon-16.png', 16], ['public/img/brand/apple-touch-icon.png', 180], ['public/img/brand/favicon-192.png', 192]]) {
    assert.ok(fs.existsSync(icon), `${icon} is present`);
    const buf = fs.readFileSync(icon);
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${icon} is a real PNG`);
    assert.equal(buf.readUInt32BE(16), size, `${icon} is ${size} px wide`);
    assert.equal(buf.readUInt32BE(20), size, `${icon} is square`);
    assert.equal(buf[25], 6, `${icon} has an alpha channel`);
  }

  const c = h.newClient();
  const pages = ['/', '/register', '/login', '/studio', '/admin/login'];
  for (const p of pages) {
    const res = await c.get(p);
    assert.equal(res.status, 200, `${p} renders`);
    assert.match(res.text, /brand-wordmark/, `${p} uses the brand wordmark`);
    assert.match(res.text, /\/img\/brand\/official-logo\.png/, `${p} loads the official logo image`);
    assert.match(res.text, /rel="icon" href="\/favicon\.ico"/, `${p} links the falcon favicon`);
    assert.match(res.text, /rel="apple-touch-icon" sizes="180x180" href="\/img\/brand\/apple-touch-icon\.png/, `${p} links the Apple touch icon`);
    assert.match(res.text, /brand-wordmark-tag">Drinking Water</, `${p} shows the Drinking Water tagline`);
    assert.doesNotMatch(res.text, /\/img\/logo\.svg|logo-(dark|white)\.svg|emblem-solid|falcon-flight\.svg|favicon\.svg/,
      `${p} does not show an old or temporary logo`);
  }

  const dashClient = h.newClient();
  await dashClient.post('/login', { form: { email: EMAIL, password: PASSWORD } });
  const dash = await dashClient.get('/dashboard');
  assert.match(dash.text, /brand-wordmark/);
  assert.match(dash.text, /\/img\/brand\/official-logo\.png/, 'dashboard uses the official logo image');
  assert.doesNotMatch(dash.text, /logo-white\.svg|\/img\/logo\.svg/);

  const admin = h.newClient();
  await h.adminLogin(admin);
  const adminHome = await admin.get('/admin');
  assert.equal(adminHome.status, 200);
  assert.match(adminHome.text, /brand-wordmark/, 'Admin sidebar uses the brand wordmark');
  assert.match(adminHome.text, /\/img\/brand\/official-logo\.png/, 'Admin sidebar uses the official logo image');
  assert.doesNotMatch(adminHome.text, /\/img\/logo\.svg|emblem-solid/);
});

test('premium motion is loaded on public, auth, Studio and dashboard pages and respects reduced motion', async () => {
  const c = h.newClient();
  const pages = ['/', '/register', '/login', '/studio'];
  for (const p of pages) {
    const res = await c.get(p);
    assert.equal(res.status, 200);
    assert.match(res.text, /\/js\/animations\.js\?v=27/, `${p} loads animations.js`);
  }

  const customer = h.newClient();
  await customer.post('/login', { form: { email: EMAIL, password: PASSWORD } });
  const dash = await customer.get('/dashboard');
  assert.match(dash.text, /\/js\/animations\.js\?v=27/, 'dashboard loads animations.js');

  const js = await c.get('/js/animations.js?v=27');
  assert.equal(js.status, 200);
  for (const token of ['.auth-card', '.studio-side', '.studio-main', '.dash-main', '.product-card', 'prefers-reduced-motion: reduce', 'reducedMotion']) {
    assert.ok(js.text.includes(token), `animations.js includes ${token}`);
  }
  const css = await c.get('/css/kfy.css?v=33');
  assert.equal(css.status, 200);
  assert.match(css.text, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css.text, /\.brand-wordmark/);
  assert.match(css.text, /\.password-toggle/);
  assert.match(css.text, /\.nav\.open \{ display: flex; animation: kfyMenuIn/);
});
