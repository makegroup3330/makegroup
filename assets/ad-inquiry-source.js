// Remember only known campaign names. No visitor IDs, query text or form data.
(() => {
  const { location } = window;
  if (!['makegroup.co.kr', 'www.makegroup.co.kr'].includes(location.hostname) ||
      location.pathname.startsWith('/preview/') || location.pathname === '/inquiry-complete.html' ||
      window.makegroupSourceReady) return;
  window.makegroupSourceReady = true;

  const key = 'makegroup.inquiry.campaign.v2';
  const ttl = 2 * 60 * 60 * 1000;
  const sources = new Map([
    ['facebook', 'facebook'], ['fb', 'facebook'], ['instagram', 'instagram'],
    ['ig', 'instagram'], ['meta', 'meta'], ['google', 'google'], ['naver', 'naver'],
    ['kakao', 'kakao'], ['daum', 'kakao']
  ]);
  const campaigns = new Map([
    ['factory_visualization', ['project49_aerial']],
    ['makegroup_traffic', ['hero_city_project28']],
    ['makegroup_quote', ['presale_landscape', 'company_services']],
    ['makegroup_quote_search', ['inquiry']]
  ]);
  const classify = search => {
    const p = new URLSearchParams(search);
    const names = ['utm_source','utm_medium','utm_campaign','utm_content'];
    if (names.some(n => p.getAll(n).length > 1)) return null;
    const [origin,medium,campaign,content] = names.map(n => p.get(n));
    // The opaque click identifier stays in the browser URL and is never copied.
    const google = ['gclid','wbraid','gbraid'].some(n => !!p.get(n));
    if (!origin && !medium && !campaign && !content && google)
      return 'utm_source=google&utm_medium=cpc';
    const src = sources.get(origin);
    if (!src || (google && src !== 'google')) return null;
    const social = ['facebook','instagram','meta'].includes(src);
    if (medium !== (social ? 'paid_social' : 'cpc')) return null;
    const data = new URLSearchParams({utm_source: src, utm_medium: medium});
    if (campaign || content) {
      if (!campaigns.get(campaign)?.includes(content) ||
          social === (campaign === 'makegroup_quote_search')) return null;
      data.set('utm_campaign', campaign);
      data.set('utm_content', content);
    }
    return data.toString();
  };

  const incoming = new URLSearchParams(location.search);
  const tagged = [...incoming.keys()].some(n => n.startsWith('utm_') ||
    ['fbclid','gclid','gbraid','wbraid','n_media','k_click_id'].includes(n));
  const current = classify(location.search);
  const remember = () => {
    try {
      if (current) window.sessionStorage.setItem(key, JSON.stringify({ tags:current, at:Date.now() }));
      else if (tagged) window.sessionStorage.removeItem(key);
    } catch (_) { /* Direct landing still works when storage is unavailable. */ }
  };
  remember();
  const stored = () => {
    try {
      const v = JSON.parse(window.sessionStorage.getItem(key));
      const age = Date.now() - v?.at;
      if (typeof v?.tags === 'string' && Number.isFinite(v.at) && age >= 0 && age < ttl &&
          classify(v.tags) === v.tags) return v.tags;
    } catch (_) {}
    return null;
  };

  // Preserve the explicitly tagged inquiry route on project pages.
  if (current && location.pathname !== '/contact.html') {
    for (const link of document.querySelectorAll('a[href="contact.html#inquiry"]')) {
      link.href = 'contact.html?' + current + '#inquiry';
    }
  }
  const form = document.querySelector('#inquiry-form');
  if (!form || location.pathname !== '/contact.html') return;
  const arrived = Date.now();
  const sync = () => {
    const age = Date.now() - arrived;
    const value = stored() || (age >= 0 && age < ttl && current);
    let field = form.querySelector('input[name="advertising_source"]');
    if (!value) { field?.remove(); return; }
    if (!field) {
      field = document.createElement('input');
      field.type = 'hidden';
      field.name = 'advertising_source';
      form.append(field);
    }
    field.value = value;
  };
  sync();
  window.addEventListener('pageshow', sync);
  form.addEventListener('submit', sync);
})();
