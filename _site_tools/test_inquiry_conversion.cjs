const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { randomUUID, webcrypto } = require('node:crypto');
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
  const location = { hostname, pathname, hash: '', search: '', origin: 'https://' + hostname,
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
      this.state = state; location.hash = ''; location.search = ''; location.pathname = url;
      location.href = location.origin + url;
    } },
    addEventListener: (name, fn) => { listeners[name] = fn; }
  };
  const ready = [];
  const document = {
    querySelector(selector) {
      return ({ '#inquiry-form': form, '#receipt-title': fields.title,
        '#receipt-message': fields.message })[selector] ?? null;
    },
    querySelectorAll: () => [],
    addEventListener: (name, fn) => {
      if (name === 'DOMContentLoaded') ready.push(fn);
      else documentListeners[name] = fn;
    },
    createElement: () => ({}),
    getElementsByTagName: () => [{ parentNode: {
      insertBefore: script => scripts.push(script)
    } }],
    head: { appendChild: script => scripts.push(script) }
  };
  const context = vm.createContext({ window, location, document, Date, JSON, Number, URLSearchParams });
  const run = name => vm.runInContext(source(name), context);
  const submit = (defaultPrevented = false) => {
    const event = { defaultPrevented, preventDefault() { this.defaultPrevented = true; } };
    formEvents.submit(event); return event;
  };
  const returnFromProvider = beforeTags => {
    const url = new URL(fields.next.value);
    location.pathname = url.pathname; location.hash = url.hash;
    location.search = url.search; location.href = url.href;
    document.readyState = 'loading';
    run('inquiry-conversion.js');
    beforeTags?.();
    document.readyState = 'interactive';
    run('ads-measurement.js');
    for (const fn of ready.splice(0)) fn();
    document.readyState = 'complete';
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
  assert.equal(b.fields.next.value, 'https://makegroup.co.kr/inquiry-complete.html?receipt=' + pending.id);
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
  b.listeners.pageshow({persisted:true}); assert.equal(b.store.has(key), false);
  assert.equal(b.fields.button.disabled, false);
  assert.equal(b.fields.next.value, 'https://makegroup.co.kr/inquiry-complete.html');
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
  assert.equal(b.scripts.length, 3); assert.equal(b.conversions().length, 0);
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
  assert.ok(!fs.existsSync(build), 'Run in a clean checkout without _site_build');
  try {
    execFileSync('python', ['_site_tools/manage_site.py', '--build', build], { cwd: root, stdio: 'pipe' });
    const pages = fs.readdirSync(build).filter(name => name.endsWith('.html') &&
      !['404.html', 'inquiry-complete.html'].includes(name));
    const expected = fs.readdirSync(root).filter(name => name.endsWith('.html') &&
      !['404.html', 'inquiry-complete.html'].includes(name));
    assert.deepEqual(pages.slice().sort(), expected.sort());
    for (const name of ['index.html','contact.html','aerial-view.html','perspective.html','interior.html','isometric.html']) {
      assert.ok(pages.includes(name), name);
    }
    for (const name of pages) {
      const html = fs.readFileSync(path.join(build, name), 'utf8');
      assert.equal((html.match(/googletagmanager\.com\/gtag\/js\?id=AW-828540777/g) ?? []).length, 1, name);
      assert.equal((html.match(/gtag\('config', 'AW-828540777'\)/g) ?? []).length, 1, name);
      assert.equal((html.match(/assets\/ad-inquiry-source\.js\?v=20261228-isometric/g) ?? []).length, 1, name);
      assert.match(html, /assets\/ads-measurement\.js\?v=20261226-home-idle/);
      assert.doesNotMatch(html, /makegroup:google-ready/);
      assert.doesNotMatch(html, /assets\/ads-measurement\.js\?v=20261127-naver/);
    }
    const receipt = fs.readFileSync(path.join(build, 'inquiry-complete.html'), 'utf8');
    assert.ok(receipt.indexOf('assets/inquiry-conversion.js') > 0);
    assert.ok(receipt.indexOf('assets/inquiry-conversion.js') < receipt.indexOf('googletagmanager.com'));
    assert.match(receipt, /<script src="assets\/inquiry-conversion\.js\?v=20261225-ready"/);
    assert.match(fs.readFileSync(path.join(build, 'contact.html'), 'utf8'), /contact-form\.js\?v=20261223-return/);
    assert.equal((receipt.match(/googletagmanager\.com\/gtag\/js\?id=AW-828540777/g) ?? []).length, 1);
    const signal = receipt.indexOf('window.dispatchEvent(new Event("makegroup:google-ready"))');
    assert.ok(signal > receipt.indexOf("gtag('config', 'AW-828540777')"));
    assert.ok(signal < receipt.indexOf('rel="stylesheet"'));
    assert.equal(receipt.split('makegroup:google-ready').length,2);
    assert.doesNotMatch(receipt, /ad-inquiry-source/);
    assert.match(receipt, /assets\/ads-measurement\.js\?v=20261226-home-idle/);
    const error = fs.readFileSync(path.join(build, '404.html'), 'utf8');
    assert.doesNotMatch(error, /googletagmanager\.com\/gtag\/js\?id=AW-828540777/);
    const preview = fs.readFileSync(path.join(build, 'preview', 'contact.html'), 'utf8');
    assert.doesNotMatch(preview, /googletagmanager\.com\/gtag\/js\?id=AW-828540777/);
    assert.doesNotMatch(fs.readFileSync(path.join(build, 'assets', 'ads-measurement.js'), 'utf8')
      .replace("event.target?.src?.startsWith('https://www.googletagmanager.com/gtag/js')", 'observingTagLoad'),
      /googletagmanager\.com\/gtag\/js/);
  } finally {
    if (fs.existsSync(build)) fs.rmSync(build, { recursive: true, force: true });
  }
});

test('receipt strips the ID before loading pixels and waits for deferred measurement', () => {
  const html = fs.readFileSync(path.join(root, 'inquiry-complete.html'), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex,nofollow"/);
  assert.match(html, /<meta name="referrer" content="no-referrer"/);
  assert.ok(html.indexOf('assets/inquiry-conversion.js') < html.indexOf('assets/ads-measurement.js'));
  const b = browser(); b.run('contact-form.js'); b.submit();
  b.returnFromProvider(() => {
    assert.equal(b.window.location.href,'https://makegroup.co.kr/inquiry-complete.html');
    assert.equal(b.conversions().length, 0);
    assert.equal(b.scripts.length, 0);
  });
  assert.equal(b.conversions().length, 1);
});

for (const mode of ['fragment dropped', 'legacy fragment', 'late initial pageshow', 'no randomUUID', 'late Google tag']) {
  test('one verified conversion despite ' + mode, () => {
    const b = browser(); b.run('contact-form.js');
    if (mode === 'no randomUUID') b.window.crypto = {getRandomValues: webcrypto.getRandomValues.bind(webcrypto)};
    b.submit();
    if (mode === 'late initial pageshow') b.listeners.pageshow({persisted:false});
    if (mode === 'fragment dropped') b.fields.next.value = b.fields.next.value.split('#')[0];
    if (mode === 'legacy fragment') b.fields.next.value = b.fields.next.value.replace('?receipt=', '#');
    if (mode === 'late Google tag') delete b.window.gtag;
    const id = JSON.parse(b.store.get(key)).id;
    b.returnFromProvider();
    b.returnFromProvider();
    assert.equal(b.conversions().length, 1);
    assert.equal(b.conversions()[0][2].transaction_id, id);
    assert.equal(b.conversions()[0][2].send_to, destination);
  });
}

for (const mode of ['missing', 'empty', 'duplicated', 'mixed', 'wrong', 'other-tab']) {
  test('unverified return cannot produce a lead on any channel: ' + mode, async () => {
    const b = browser(); b.run('contact-form.js'); b.submit();
    const url = new URL(b.fields.next.value);
    const id = url.searchParams.get('receipt');
    if (mode === 'missing') url.search = '';
    if (mode === 'empty') url.search = '?receipt=';
    if (mode === 'duplicated') url.searchParams.append('receipt', id);
    if (mode === 'mixed') url.hash = id;
    if (mode === 'wrong') url.searchParams.set('receipt', randomUUID());
    if (mode === 'other-tab') b.store.clear();
    b.fields.next.value = url.href;
    const calls = fakeKakao(b);
    b.window.fbq = (type,name) => calls.push([name]);
    b.returnFromProvider();
    b.window.makegroupNaverReady = Promise.resolve(true);
    b.window.wcs = {trans: event => calls.push([event.type])};
    b.scripts.find(s => s.src === kakaoURL).onload();
    await drainKakao();
    assert.equal(b.conversions().length, 0);
    assert.equal(calls.filter(([type]) => /lead/i.test(type)).length, 0);
  });
}

function journey() {
  const storage = new Map();
  function open(pathname, search = '', denied = false, hostname = 'makegroup.co.kr', referrer = '') {
    const link = { href: 'contact.html#inquiry' };
    const listeners = {};
    const form = {
      querySelector: () => form.field,
      append(field) {
        if (field.name === 'inquiry_from_page') { form.previous = field; return; }
        form.field = field; field.remove = () => { delete form.field; }; },
      addEventListener(name, cb) { listeners[name] = cb; }
    };
    const window = { location: { pathname, search, hostname, origin: 'https://'+hostname },
      sessionStorage: {
        getItem: name => { if (denied) throw Error(); return storage.get(name); },
        removeItem: name => storage.delete(name),
        setItem(name, data) { if (denied) throw Error(); storage.set(name, data); }
      }, addEventListener(name, cb) { listeners[name] = cb; }
    };
    const document = { referrer, querySelector: () => pathname === '/contact.html' ? form : null,
      querySelectorAll: () => [link], createElement: () => ({}) };
    vm.runInNewContext(source('ad-inquiry-source.js'), { window, document, URL, URLSearchParams, Date });
    return { link, form, listeners };
  }
  return { storage, open };
}

const fbQuery = '?utm_source=fb&utm_medium=paid_social&utm_campaign=makegroup_quote&utm_content=presale_landscape';
for (const source of ['fb','ig']) {
  for (const creative of ['company_services','presale_landscape']) {
    test('retain source and creative on direct quote arrival: '+source+' '+creative,()=>{
      const b=journey();
      const q=fbQuery.replace('=fb','='+source).replace('presale_landscape',creative);
      const {form,listeners}=b.open('/contact.html',q+'&fbclid=private');
      listeners.pageshow(); listeners.submit();
      assert.equal(form.field.value,q.slice(1).replace('='+source,source==='ig'?'=instagram':'=facebook'));
    });
  }
}
test('Facebook and Instagram recognized on entry and after browsing projects', () => {
  for (const [from,to] of [['fb','facebook'],['ig','instagram']]) {
    const b = journey();
    const entry = b.open('/project-28.html',fbQuery.replace('=fb','='+from)+'&fbclid=private-value');
    assert.equal(entry.link.href,'contact.html' + fbQuery.replace('=fb','='+to) + '#inquiry');
    b.open('/projects.html');
    const {form,listeners} = b.open('/contact.html');
    assert.equal(form.field.value,fbQuery.slice(1).replace('=fb','='+to));
    assert.equal(form.field.name,'advertising_source');
    assert.doesNotMatch([...b.storage.values()].join(''), /private-value/);
    listeners.submit();
    assert.equal(form.field.type,'hidden');
  }
});
test('prior factory and city campaign links still identify the correct source', () => {
  for(const [campaign,creative] of [['factory_visualization','project49_aerial'],['makegroup_traffic','hero_city_project28']]) {
    const q = '?utm_source=instagram&utm_medium=paid_social&utm_campaign='+campaign+'&utm_content='+creative;
    const b = journey(); b.open('/project-49.html',q);
    assert.equal(b.open('/contact.html').form.field.value, q.slice(1));
  }
});
test('click IDs and arbitrary search strings are never copied into an inquiry', () => {
  const b = journey();
  b.open('/', '?gclid=private&q=private');
  assert.equal(b.open('/contact.html').form.field.value,'utm_source=google&utm_medium=cpc');
  for (const bad of ['?fbclid=private',fbQuery+'&utm_source=ig',fbQuery.replace('presale_landscape','private'),'?utm_campaign=private','?utm_source=ig&utm_medium=cpc']) {
    b.open('/projects.html',fbQuery); b.open('/',bad);
    assert.equal(b.open('/contact.html').form.field,undefined);
  }
});
test('paid search channels only attach whitelisted codes', () => {
  for(const source of ['google','kakao','naver']) {
    const tags='utm_source='+source+'&utm_medium=cpc&utm_campaign=makegroup_quote_search&utm_content=inquiry';
    const b=journey(); b.open('/index.html','?'+tags+'&utm_term=private');
    assert.equal(b.open('/contact.html').form.field.value,tags);
  }
});
test('lost storage, preview and expired sessions do not misattribute leads', () => {
  const b = journey();
  assert.ok(b.open('/contact.html',fbQuery,true).form.field);
  b.open('/preview/contact.html',fbQuery);
  b.open('/contact.html',fbQuery,false,'localhost');
  assert.equal(b.storage.size,0);
  b.open('/index.html',fbQuery);
  const [name, value]=[...b.storage][0];
  const current=b.open('/contact.html');
  for (const at of [Date.now() - 7200001,Date.now()+10000]) {
    b.storage.set(name,JSON.stringify({...JSON.parse(value),at}));
    current.listeners.submit();
    assert.equal(current.form.field,undefined);
  }
});
test('lead is emitted exactly once on the Meta pixel for a verified receipt', () => {
  const b=browser();
  const events=[];
  b.window.fbq=(...args)=>events.push(args);
  b.run('contact-form.js'); b.submit();
  assert.equal(events.length,0);
  b.returnFromProvider(); b.run('inquiry-conversion.js');
  assert.equal(events.filter(a=>a[1]==='Lead').length,1);
});
test('quote form accepts two required fields and keeps direct contact available', () => {
  const html = fs.readFileSync(path.join(root,'contact.html'),'utf8');
  const form = html.split('<form id="inquiry-form"')[1].split('</form>')[0];
  assert.equal((form.match(/\srequired=/g)||[]).length,2);
  assert.match(html,/href="tel:07041275640"/);
  assert.match(html,/href="mailto:Makegroupcg@naver.com"/);
  assert.doesNotMatch(form,/name="name"[^>]*required/);
  assert.equal((form.match(/data-example=/g)||[]).length,4);
});
test('studio and location precede the quote form with separate direct links', () => {
  const html = fs.readFileSync(path.join(root, 'contact.html'), 'utf8');
  const studio = html.indexOf('id="studio"');
  const location = html.indexOf('class="location-map"');
  const inquiry = html.indexOf('id="inquiry"');
  assert.ok(studio >= 0 && studio < location && location < inquiry);
  assert.ok(inquiry < html.indexOf('id="inquiry-form"'));
  assert.match(html.slice(studio, location), /<h1>/);
  assert.match(html.slice(inquiry), /<h2 id="quote-title">/);
  assert.equal((html.match(/id="inquiry"/g) || []).length, 1);
  assert.equal((html.match(/id="studio"/g) || []).length, 1);
  assert.match(html, /href="#studio"/);
  assert.match(html, /href="#inquiry"/);
  const home = fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.match(home, /href="contact\.html#inquiry"/);
  assert.match(home, /href="contact\.html"/);
});

const kakaoURL = 'https://t1.kakaocdn.net/kas/static/kp.js';
function fakeKakao(b) {
  const calls = [];
  b.window.kakaoPixel = id => {
    assert.match(id, /^\d{8,24}$/);
    return {
      pageView: (...args) => calls.push(['view', ...args]),
      participation: (...args) => calls.push(['lead', ...args])
    };
  };
  return calls;
}
const drainKakao = () => new Promise(resolve => setImmediate(resolve));
test('Kakao sends only pageView on the production landing page', async () => {
  const b = browser({ pathname: '/index.html', hostname: 'www.makegroup.co.kr' });
  const calls = fakeKakao(b);
  b.run('ads-measurement.js'); b.run('ads-measurement.js');
  const scripts = b.scripts.filter(s => s.src === kakaoURL);
  assert.equal(scripts.length, 1);
  scripts[0].onload();
  await drainKakao();
  assert.deepEqual(calls, [['view']]);
});
test('a verified quote produces a single Consulting event after late SDK load', async () => {
  const b = browser(); const calls = fakeKakao(b);
  b.run('contact-form.js'); b.submit(); b.returnFromProvider();
  await drainKakao();
  assert.equal(b.window.location.hash, '');
  assert.deepEqual(calls, []);
  b.scripts.find(s => s.src === kakaoURL).onload();
  b.run('inquiry-conversion.js');
  await drainKakao();
  assert.deepEqual(calls, [['view'], ['lead','Consulting']]);
  assert.equal(b.conversions().length, 1);
});
test('direct entry to receipt and a phone tap do not send a Kakao lead', async () => {
  const b = browser({pathname: '/inquiry-complete.html'}); const calls = fakeKakao(b);
  b.run('ads-measurement.js'); b.run('inquiry-conversion.js');
  b.scripts.find(s => s.src === kakaoURL).onload(); b.clickLink('tel:123');
  await drainKakao();
  assert.deepEqual(calls, [['view']]);
});
test('Kakao suppresses unverified receipt fragments', async () => {
  const b = browser({pathname: '/inquiry-complete.html'}); const calls = fakeKakao(b);
  b.window.location.hash = '#bad'; b.run('ads-measurement.js'); b.run('inquiry-conversion.js');
  b.scripts.find(s => s.src === kakaoURL).onload();
  await drainKakao(); assert.deepEqual(calls, []);
});
for (const pathname of ['/payment.html','/404.html','/preview/index.html']) {
  test('no Kakao script on '+pathname, () => {
    const b = browser({pathname}); b.run('ads-measurement.js');
    assert.equal(b.scripts.some(s => s.src === kakaoURL), false);
  });
}
test('Kakao script failure leaves existing conversion handlers independent', async () => {
  const b = browser(); const calls = fakeKakao(b);
  b.run('contact-form.js'); b.submit(); b.returnFromProvider();
  b.scripts.find(s => s.src === kakaoURL).onerror();
  await drainKakao();
  assert.deepEqual(calls, []); assert.equal(b.conversions().length, 1);
  assert.equal(b.fields.title.textContent,'문의 전송을 완료했습니다.');
});

for (const [channel,query] of [
  ['naver','n_media=27758&n_ad=nad-a001-01-0000000&n_ad_group=grp-a001-01-0000000&n_keyword_id=nkw-a001-01-0000000'],
  ['naver','n_ad_group=grp-a001-02-0000001'],
  ['naver','n_media=1234'],
  ['kakao','kclid=opaque-value'],
  ['kakao','k_click_id=opaque-value'],
  ['kakao','k_campaign=321&k_media=PREMIUM_LINK_SEARCH'],
  ['kakao','utm_source=kakao&utm_medium=keyword&utm_campaign=PREMIUM_LINK&k_campaign=321&kclid=opaque-value'],
  ['google','utm_source=google&utm_medium=cpc&gclid=opaque-value'],
  ['google','gbraid=opaque-value']
]) {
  test('paid search to portfolio to inquiry: '+channel+' '+query.split('=')[0], () => {
    const b = journey();
    const tags = 'utm_source='+channel+'&utm_medium=cpc';
    const entry = b.open('/','?'+query+'&n_query=private&k_keyword=private&utm_term=private');
    assert.doesNotMatch(entry.link.href, /opaque|private|grp-|nad-|nkw-/);
    b.open('/projects.html');
    b.open('/project-28.html');
    const next = b.open('/contact.html');
    next.listeners.pageshow(); next.listeners.submit();
    assert.equal(next.form.field.value,tags);
    assert.equal(next.form.field.name,'advertising_source');
    assert.doesNotMatch([...b.storage.values()].join(),/opaque|private|grp-|nad-|nkw-/);
  });
}

test('conflicting, repeated, expired and incomplete ad markers cannot reuse a previous visit', () => {
  for (const query of ['n_media=1&kclid=x','n_media=1&gclid=x','kclid=x&kclid=y',
    'n_media=1&n_media=2','n_media=unknown','n_query=private','k_query=private','kclid=',
    'utm_source=kakao&utm_medium=keyword&utm_campaign=anything','utm_source=naver&utm_medium=cpc&fbclid=x',
    'utm_source=google&utm_medium=cpc&kclid=x','gclid=','k_campaign=123']) {
    const b = journey();
    const old = b.open('/contact.html',fbQuery);
    b.open('/','?'+query);
    old.listeners.pageshow(); old.listeners.submit();
    assert.equal(old.form.field,undefined,query);
    assert.equal(b.open('/contact.html').form.field,undefined,query);
  }
});

test('later paid entry replaces stale form attribution, external untagged entry clears it', () => {
  const b = journey();
  const prior = b.open('/contact.html','?n_media=1');
  b.open('/','?kclid=opaque');
  prior.listeners.pageshow();
  assert.equal(prior.form.field.value,'utm_source=kakao&utm_medium=cpc');
  b.open('/','',false,'makegroup.co.kr','https://example.com/?n_media=123');
  prior.listeners.submit();
  assert.equal(prior.form.field,undefined);
});

test('blocked storage preserves only safe labels, only for internal portfolio and inquiry links', () => {
  const links = ['projects.html','project-28.html','contact.html#inquiry','/architecture.html',
    'https://example.com/contact.html#inquiry','tel:123','mailto:a@example.com',
    'payment.html','inquiry-complete.html','/preview/contact.html','contact.html?x=1',
    '//example.com','javascript:void(0)','#studio'].map(href=>({href,original:href,getAttribute(){return this.href;}}));
  const document = {querySelector:()=>null,querySelectorAll:()=>links,addEventListener(type, fn){this[type]=fn;}};
  const window = {location:{hostname:'makegroup.co.kr',pathname:'/',search:'?n_media=1&n_query=private'},
    get sessionStorage(){throw Error('denied');}};
  vm.runInNewContext(source('ad-inquiry-source.js'), {window, document, URLSearchParams, Date});
  const tags='utm_source=naver&utm_medium=cpc';
  assert.equal(links[0].href,'projects.html?'+tags);
  assert.equal(links[1].href,'project-28.html?'+tags);
  assert.equal(links[2].href,'contact.html?'+tags+'#inquiry');
  assert.equal(links[3].href,'/architecture.html?'+tags);
  for(const link of links.slice(4)) assert.equal(link.href,link.original);
  links[0].href='projects.html';
  document.click({target:{closest:()=>links[0]}});
  assert.equal(links[0].href,'projects.html?'+tags);
  const b=journey();
  const detail=b.open('/project-28.html','?'+tags,true);
  const next=new URL(detail.link.href,'https://makegroup.co.kr');
  assert.equal(b.open(next.pathname,next.search,true).form.field.value,tags);
  assert.equal(b.storage.size,0);
});

test('previous page category is separate from paid source, with no raw URLs or external referrers', () => {
  for(const [referrer,category] of [
    ['https://makegroup.co.kr/?gclid=opaque','메인'],
    ['https://makegroup.co.kr/project-28.html?utm_term=private','작품 상세'],
    ['https://makegroup.co.kr/projects.html','프로젝트 목록'],
    ['https://makegroup.co.kr/architecture.html','갤러리'],
    ['https://makegroup.co.kr/guidelines.html','제작 안내'],
    ['https://makegroup.co.kr/aerial-view.html','조감도 제작'],
    ['https://makegroup.co.kr/perspective.html','건축 투시도 제작'],
    ['https://makegroup.co.kr/interior.html','실내 투시도 제작'],
    ['https://makegroup.co.kr/isometric.html','아이소메트릭 제작'],
    ['https://example.com/projects.html',undefined],
    ['https://makegroup.co.kr.example.com/projects.html',undefined],
    ['https://makegroup.co.kr/payment.html',undefined],
    ['https://makegroup.co.kr/preview/contact.html',undefined],
    ['',undefined]
  ]) {
    const b=journey(); b.open('/','?n_media=123');
    const {form,listeners}=b.open('/contact.html','',false,'makegroup.co.kr',referrer);
    listeners.pageshow(); listeners.submit();
    assert.equal(form.previous?.value,category);
    if(category) assert.equal(form.previous.type,'hidden');
    if (!referrer || referrer.startsWith('https://makegroup.co.kr/'))
      assert.equal(form.field.value,'utm_source=naver&utm_medium=cpc');
    else assert.equal(form.field,undefined);
    assert.doesNotMatch(JSON.stringify(form),/opaque|private|https:|n_media/);
  }
});

test('verified Google receipt queues at tag configuration and cannot double count at DOM ready', () => {
  const b=browser(); b.run('contact-form.js'); b.submit();
  const id=JSON.parse(b.store.get(key)).id;
  b.returnFromProvider(()=>{
    assert.equal(b.window.location.search,'');
    assert.equal(b.store.has(key),false);
    b.listeners['makegroup:google-ready']();
    assert.equal(b.conversions().length,1);
    assert.equal(b.conversions()[0][2].transaction_id,id);
    assert.equal(b.conversions()[0][2].send_to,destination);
    b.listeners['makegroup:google-ready']();
  });
  b.run('inquiry-conversion.js');
  assert.equal(b.conversions().length,1);
});

test('direct visits and invalid return tokens cannot arm the early Google event', () => {
  for(const search of ['','?receipt=bad','?receipt=1&receipt=2']) {
    const b=browser({pathname:'/inquiry-complete.html'});
    b.window.location.search=search;
    b.run('inquiry-conversion.js');
    assert.equal(b.listeners['makegroup:google-ready'],undefined);
    assert.equal(b.conversions().length,0);
  }
});

test('Google fallback can recover from a failed early queue', () => {
  const b=browser(); b.run('contact-form.js'); b.submit();
  b.returnFromProvider(()=>{
    const original=b.window.gtag;
    b.window.gtag=()=>{throw Error('blocked')};
    b.listeners['makegroup:google-ready']();
    b.window.gtag=original;
  });
  assert.equal(b.conversions().length,1);
});

for (const page of ['aerial-view','perspective','interior','isometric']) {
  test('blocked storage attribution via ' + page, () => {
    const link = {href:page+'.html',getAttribute(){return this.href;}};
    const document = {querySelector:()=>null,querySelectorAll:()=>[link],addEventListener(){}};
    const window = {location:{hostname:'makegroup.co.kr',pathname:'/',search:'?gclid=sample'},
      get sessionStorage(){throw Error('denied');}};
    vm.runInNewContext(source('ad-inquiry-source.js'), {window, document, URLSearchParams, Date});
    const tags='utm_source=google&utm_medium=cpc';
    assert.equal(link.href,page+'.html?'+tags);
    const b=journey();
    const detail=b.open('/'+page+'.html','?'+tags,true);
    const next=new URL(detail.link.href,'https://makegroup.co.kr');
    assert.equal(b.open(next.pathname,next.search,true).form.field.value,tags);
    assert.equal(b.storage.size,0);
  });
}

for (const [slug, label] of [['aerial-view','조감도 제작'], ['perspective','건축 투시도 제작'], ['interior','실내 투시도 제작'], ['isometric','아이소메트릭 제작']]) {
  for (const [search,expected] of [
    ['?gclid=private', 'utm_source=google&utm_medium=cpc'],
    ['?n_media=123&n_query=private','utm_source=naver&utm_medium=cpc'],
    ['?kclid=private','utm_source=kakao&utm_medium=cpc'],
    ['?utm_source=instagram&utm_medium=paid_social&fbclid=private','utm_source=instagram&utm_medium=paid_social']
  ]) {
    test('preserves only channel and service through ' + slug + ' from ' + expected, () => {
      const b=journey();
      b.open('/',search);
      b.open('/'+slug+'.html','',false,'makegroup.co.kr','https://makegroup.co.kr/'+search);
      const {form,listeners}=b.open('/contact.html','',false,'makegroup.co.kr','https://makegroup.co.kr/'+slug+'.html?do_not_copy=private');
      listeners.pageshow();
      listeners.submit();
      assert.equal(form.previous.value,label);
      assert.equal(form.field.value,expected);
    });
  }
}
