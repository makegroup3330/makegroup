const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = name => fs.readFileSync(path.join(root, 'assets', name), 'utf8');
const key = 'makegroup.inquiry.pending.v1';
const destination = 'AW-828540777/WuxBCMHz360ZEOmOiosD';

function browser({ hostname = 'makegroup.co.kr', pathname = '/contact.html', denied = false } = {}) {
  const store = new Map();
  const listeners = {};
  const documentListeners = {};
  const formEvents = {};
  const fields = {
    button: { disabled: false }, status: { textContent: '' },
    next: { value: 'https://makegroup.co.kr/inquiry-complete.html' },
    honey: { value: '' }, title: { textContent: '문의 접수 안내' }, message: { textContent: '' }
  };
  const attributes = new Map();
  let valid = true;
  const form = {
    querySelector(selector) {
      return fields[({ '[type="submit"]': 'button', '#form-status': 'status',
        '[name="_next"]': 'next', '[name="_honey"]': 'honey' })[selector]];
    },
    checkValidity: () => valid,
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: name => attributes.delete(name),
    addEventListener: (name, fn) => { formEvents[name] = fn; }
  };
  const location = { hostname, pathname, hash: '', origin: 'https://' + hostname,
    href: 'https://' + hostname + pathname };
  const storage = {
    getItem(name) { if (denied) throw new Error('blocked'); return store.get(name) ?? null; },
    setItem(name, value) { if (denied) throw new Error('blocked'); store.set(name, value); },
    removeItem(name) { if (denied) throw new Error('blocked'); store.delete(name); }
  };
  const scripts = [];
  const window = {
    location, sessionStorage: storage, crypto: { randomUUID }, dataLayer: [],
    gtag(...args) { this.dataLayer.push(args); },
    setTimeout: () => 1, clearTimeout: () => {},
    history: { state: null, replaceState(state, _, url) {
      this.state = state; location.hash = ''; location.pathname = url;
    } },
    addEventListener: (name, fn) => { listeners[name] = fn; }
  };
  const document = {
    querySelector(selector) {
      return ({ '#inquiry-form': form, '#receipt-title': fields.title,
        '#receipt-message': fields.message })[selector] ?? null;
    },
    querySelectorAll: () => [],
    addEventListener: (name, fn) => { documentListeners[name] = fn; },
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: {
      insertBefore: script => scripts.push(script)
    } }],
    head: { appendChild: script => scripts.push(script) }
  };
  const context = vm.createContext({ window, document, Date, JSON, Number });
  const run = name => vm.runInContext(source(name), context);
  const submit = (defaultPrevented = false) => {
    const event = { defaultPrevented, preventDefault() { this.defaultPrevented = true; } };
    formEvents.submit(event); return event;
  };
  const returnFromProvider = () => {
    const url = new URL(fields.next.value);
    location.pathname = url.pathname; location.hash = url.hash;
    run('ads-measurement.js'); run('inquiry-conversion.js');
  };
  const conversions = () => Array.from(window.dataLayer ?? [])
    .map(args => Array.from(args)).filter(args => args[0] === 'event');
  const clickLink = href => {
    const link = { href, closest(selector) {
      return selector === 'a[href^="tel:"]' && href.startsWith('tel:') ? this : null;
    } };
    const event = { target: link, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; } };
    documentListeners.click?.(event);
    return event;
  };
  return { window, fields, scripts, store, listeners, attributes, run, submit,
    returnFromProvider, conversions, clickLink, setValid: value => { valid = value; } };
}

test('a submitted inquiry only converts after returning with its matching receipt', () => {
  const b = browser(); b.run('contact-form.js'); b.listeners.pageshow();
  b.submit();
  assert.equal(b.conversions().length, 0);
  const pending = JSON.parse(b.store.get(key));
  assert.equal(b.fields.button.disabled, true);
  assert.equal(b.attributes.get('aria-busy'), 'true');
  assert.equal(b.fields.next.value, 'https://makegroup.co.kr/inquiry-complete.html#' + pending.id);
  b.returnFromProvider();
  assert.equal(b.store.has(key), false);
  assert.equal(b.fields.title.textContent, '문의 전송을 완료했습니다.');
  assert.equal(b.conversions().length, 1);
  const event = b.conversions()[0];
  assert.equal(event[1], 'conversion');
  assert.equal(event[2].send_to, destination);
  assert.equal(event[2].transaction_id, pending.id);
  assert.deepEqual(Object.keys(event[2]).sort(), ['send_to', 'transaction_id']);
  assert.equal(b.window.location.hash, '');
  b.run('inquiry-conversion.js');
  assert.equal(b.conversions().length, 1, 'receipt reload must not count again');
});

for (const failure of ['meta', 'naver-ready', 'naver-lead', 'receipt-url']) {
  test('verified Google inquiry is independent of ' + failure + ' failure', async () => {
    const b = browser();
    b.run('contact-form.js'); b.submit();
    const id = JSON.parse(b.store.get(key)).id;
    b.run('ads-measurement.js');
    const fail = () => { throw new Error('simulated failure'); };
    if (failure === 'meta') b.window.fbq = fail;
    if (failure === 'naver-ready') Object.defineProperty(b.window, 'makegroupNaverReady', { get: fail });
    if (failure === 'naver-lead') {
      b.window.makegroupNaverReady = Promise.resolve(true);
      b.window.wcs = { trans: fail };
    }
    if (failure === 'receipt-url') b.window.history.replaceState = fail;
    b.returnFromProvider();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(b.conversions().length, 1);
    assert.equal(b.conversions()[0][2].transaction_id, id);
    assert.equal(b.conversions()[0][2].send_to, destination);
    b.run('inquiry-conversion.js');
    assert.equal(b.conversions().length, 1);
  });
}

test('Google failure does not prevent Meta and Naver lead delivery', async () => {
  const b = browser();
  b.run('contact-form.js'); b.submit(); b.run('ads-measurement.js');
  const leads = [];
  b.window.gtag = () => { throw new Error('simulated Google failure'); };
  b.window.fbq = (verb, event) => leads.push(verb + ':' + event);
  b.window.makegroupNaverReady = Promise.resolve(true);
  b.window.wcs = {trans: event => leads.push(event.type)};
  b.returnFromProvider();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(leads, ['track:Lead', 'lead']);
});

test('invalid fields and another handler cancellation never mark a pending inquiry', () => {
  const b = browser(); b.run('contact-form.js'); b.setValid(false); b.submit();
  assert.equal(b.store.has(key), false); assert.equal(b.fields.button.disabled, false);
  b.setValid(true); b.submit(true); assert.equal(b.store.has(key), false);
});

test('duplicate clicks and focus cannot create another native POST attempt', () => {
  const b = browser(); b.run('contact-form.js'); b.submit();
  const id = b.store.get(key);
  assert.equal(b.listeners.focus, undefined);
  assert.equal(b.submit().defaultPrevented, true);
  assert.equal(b.store.get(key), id);
});

test('Back to form clears the old attempt and permits a new inquiry', () => {
  const b = browser(); b.run('contact-form.js'); b.submit(); const old = b.store.get(key);
  b.listeners.pageshow(); assert.equal(b.store.has(key), false);
  assert.equal(b.fields.button.disabled, false);
  b.submit(); assert.notEqual(b.store.get(key), old);
});

test('honeypot submissions are never eligible for a conversion', () => {
  const b = browser(); b.run('contact-form.js'); b.fields.honey.value = 'bot'; b.submit();
  assert.equal(b.store.has(key), false);
});

test('storage failures preserve the native submission without counting a lead', () => {
  const b = browser({ denied: true }); b.run('contact-form.js'); b.listeners.pageshow();
  assert.equal(b.submit().defaultPrevented, false);
  b.returnFromProvider(); assert.equal(b.conversions().length, 0);
});

test('direct receipt visits never convert', () => {
  const b = browser({ pathname: '/inquiry-complete.html' });
  b.run('ads-measurement.js'); b.run('inquiry-conversion.js');
  assert.equal(b.conversions().length, 0);
  assert.equal(b.fields.title.textContent, '문의 접수 안내');
});

for (const invalid of ['expired', 'future', 'mismatched', 'malformed', 'preview', 'bad JSON']) {
  test('rejects unverified receipt: ' + invalid, () => {
    const b = browser(); b.run('contact-form.js'); b.submit();
    const pending = JSON.parse(b.store.get(key));
    if (invalid === 'expired') pending.at -= 2 * 60 * 60 * 1000 + 5000;
    if (invalid === 'future') pending.at += 60000;
    if (invalid === 'mismatched') pending.id = randomUUID();
    if (invalid === 'malformed') pending.id = 'not-a-receipt';
    if (invalid === 'preview') pending.source = '/preview/contact.html';
    b.store.set(key, invalid === 'bad JSON' ? 'not JSON' : JSON.stringify(pending));
    b.returnFromProvider(); assert.equal(b.conversions().length, 0);
  });
}

test('shared measurement script does not duplicate Google tag or page-load conversions', () => {
  const b = browser(); b.run('ads-measurement.js');
  assert.equal(b.scripts.filter(script => script.src?.includes('googletagmanager.com')).length, 0);
  assert.ok(b.scripts.some(script => script.src === 'https://connect.facebook.net/en_US/fbevents.js'));
  assert.ok(b.scripts.some(script => script.src === 'https://wcs.naver.net/wcslog.js'));
  assert.equal(b.conversions().length, 0);
  // A second page-script execution in a separate lexical scope exercises its guard.
  vm.runInNewContext('{\n' + source('ads-measurement.js') + '\n}', { window: b.window,
    document: { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {},
      createElement: () => ({}), head: { appendChild: script => b.scripts.push(script) } }, Date });
  assert.equal(b.scripts.length, 2); assert.equal(b.conversions().length, 0);
});

test('telephone-link taps send a diagnostic event without delaying native dialer behavior', () => {
  const b = browser(); b.run('ads-measurement.js');
  const event = b.clickLink('tel:07041275640');
  assert.equal(event.defaultPrevented, false);
  assert.equal(b.conversions().length, 1);
  const conversion = b.conversions()[0];
  assert.equal(conversion[1], 'conversion');
  assert.equal(conversion[2].send_to, 'AW-828540777/m97rCIeh5sIdEOmOiosD');
  assert.equal(conversion[2].value, 1);
  assert.equal(conversion[2].currency, 'KRW');
  assert.deepEqual(Object.keys(conversion[2]).sort(), ['currency', 'send_to', 'value']);
  assert.equal(b.window.location.href, 'https://makegroup.co.kr/contact.html');
  b.clickLink('mailto:Makegroupcg@naver.com');
  assert.equal(b.conversions().length, 1, 'email clicks are not call-click conversions');
});

for (const options of [{ hostname: 'localhost' }, { pathname: '/preview/contact.html' }]) {
  test('local and preview traffic never loads Ads measurement: ' + JSON.stringify(options), () => {
    const b = browser(options); b.run('ads-measurement.js'); b.run('contact-form.js'); b.submit();
    assert.equal(b.scripts.length, 0); assert.equal(b.store.has(key), false);
  });
}

test('www receipt stays on the same origin as its form session', () => {
  const b = browser({ hostname: 'www.makegroup.co.kr' });
  b.run('contact-form.js'); b.submit();
  assert.match(b.fields.next.value, /^https:\/\/www\.makegroup\.co\.kr\//);
  b.returnFromProvider(); assert.equal(b.conversions().length, 1);
});

test('native form keeps its receiver, validation, honeypot and CAPTCHA', () => {
  const html = fs.readFileSync(path.join(root, 'contact.html'), 'utf8');
  assert.match(html, /action="https:\/\/formsubmit\.co\/Makegroupcg@naver\.com" method="POST"/);
  assert.match(html, /name="_next" value="https:\/\/makegroup\.co\.kr\/inquiry-complete\.html"/);
  assert.match(html, /name="_honey"/);
  assert.doesNotMatch(html, /name="_captcha"[^>]*value="false"/);
  assert.match(html, /name="email" required="" type="email"/);
  assert.match(html, /<textarea[^>]*name="message"[^>]*required/);
});

test('production build installs exactly one standard Google tag and excludes preview and error pages', () => {
  const { execFileSync } = require('node:child_process');
  const build = path.join(root, '_site_build');
  try {
    execFileSync('python', ['_site_tools/manage_site.py', '--build', build], { cwd: root, stdio: 'pipe' });
    const pages = fs.readdirSync(build).filter(name => name.endsWith('.html') &&
      !['404.html', 'inquiry-complete.html'].includes(name));
    assert.equal(pages.length, 43);
    for (const name of pages) {
      const html = fs.readFileSync(path.join(build, name), 'utf8');
      assert.equal((html.match(/googletagmanager\.com\/gtag\/js\?id=AW-828540777/g) ?? []).length, 1, name);
      assert.equal((html.match(/gtag\('config', 'AW-828540777'\)/g) ?? []).length, 1, name);
      assert.match(html, /assets\/ads-measurement\.js\?v=20261201-native-phone-v2/);
      assert.doesNotMatch(html, /assets\/ads-measurement\.js\?v=20261127-naver/);
    }
    const receipt = fs.readFileSync(path.join(build, 'inquiry-complete.html'), 'utf8');
    assert.equal((receipt.match(/googletagmanager\.com\/gtag\/js\?id=AW-828540777/g) ?? []).length, 1);
    assert.match(receipt, /assets\/ads-measurement\.js\?v=20261201-native-phone-v2/);
    const error = fs.readFileSync(path.join(build, '404.html'), 'utf8');
    assert.doesNotMatch(error, /googletagmanager\.com\/gtag\/js\?id=AW-828540777/);
    const preview = fs.readFileSync(path.join(build, 'preview', 'contact.html'), 'utf8');
    assert.doesNotMatch(preview, /googletagmanager\.com\/gtag\/js\?id=AW-828540777/);
    assert.doesNotMatch(fs.readFileSync(path.join(build, 'assets', 'ads-measurement.js'), 'utf8'),
      /googletagmanager\.com\/gtag\/js/);
  } finally {
    if (fs.existsSync(build)) fs.rmSync(build, { recursive: true, force: true });
  }
});

test('receipt initializes measurement before sending a completed inquiry event', () => {
  const html = fs.readFileSync(path.join(root, 'inquiry-complete.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex,nofollow"/);
  assert.ok(html.indexOf('assets/ads-measurement.js') < html.indexOf('assets/inquiry-conversion.js'));
});
