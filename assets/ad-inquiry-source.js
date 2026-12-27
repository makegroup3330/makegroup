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
  // These are signals only. Keep the canonical source, not the identifier,
  // the matched keyword, the user's query, or the full landing page URL.
  const googleIds = ['gclid','wbraid','gbraid'];
  const naverIds = ['n_media','n_ad','n_ad_group','n_keyword_id','n_campaign'];
  const kakaoIds = ['kclid','k_click_id','k_campaign','k_adgroup','k_media','k_keyword_id'];
  const markers = [...googleIds, ...naverIds, ...kakaoIds, 'fbclid'];
  const classify = search => {
    const p = new URLSearchParams(search);
    const names = ['utm_source','utm_medium','utm_campaign','utm_content'];
    if ([...names, ...markers].some(n => p.getAll(n).length > 1)) return null;
    const [origin,medium,campaign,content] = names.map(n => p.get(n));
    const present = n => p.has(n);
    const nonempty = n => !!p.get(n)?.trim();
    const hasGoogle = googleIds.some(present);
    const hasNaver = naverIds.some(present);
    const hasKakao = kakaoIds.some(present);
    if ([hasGoogle, hasNaver, hasKakao, present('fbclid')].filter(Boolean).length > 1) return null;
    if (hasGoogle && !googleIds.some(nonempty)) return null;
    if (hasNaver && !(/^\d+$/.test(p.get('n_media')) ||
        /^nad-[\w-]+$/.test(p.get('n_ad')) || /^grp-[\w-]+$/.test(p.get('n_ad_group')) ||
        /^nkw-[\w-]+$/.test(p.get('n_keyword_id')))) return null;
    const premium = sources.get(origin) === 'kakao' && medium === 'keyword' &&
      campaign === 'PREMIUM_LINK' && !content;
    if (hasKakao && !premium && !nonempty('kclid') && !nonempty('k_click_id') &&
        !(/^PREMIUM_LINK_(SEARCH|CONTENT)$/.test(p.get('k_media')) &&
          /^\d+$/.test(p.get('k_campaign')))) return null;
    const auto = hasNaver ? 'naver' : hasKakao ? 'kakao' : hasGoogle ? 'google' : null;
    // A Facebook link click alone is not evidence of a paid ad.
    if (auto && !names.some(present)) return 'utm_source=' + auto + '&utm_medium=cpc';
    const src = sources.get(origin);
    if (!src || (auto && auto !== src)) return null;
    const social = ['facebook','instagram','meta'].includes(src);
    if (present('fbclid') && !social) return null;
    if (premium) return 'utm_source=kakao&utm_medium=cpc';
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
    markers.includes(n) || ['n_query','n_keyword','k_query','k_keyword'].includes(n));
  const current = classify(location.search);
  // An untagged arrival from a different site starts a fresh journey.
  let previousPath = null;
  let external = false;
  if (document.referrer) {
    try {
      const previous = new URL(document.referrer);
      external = previous.origin !== location.origin;
      if (!external) previousPath = previous.pathname;
    } catch (_) { /* A missing referrer never blocks the inquiry. */ }
  }
  const arrived = Date.now();
  const remember = () => {
    try {
      const storage = window.sessionStorage;
      if (current) storage.setItem(key, JSON.stringify({ tags:current, at:arrived }));
      else if (tagged || external) storage.removeItem(key);
      return true;
    } catch (_) { return false; }
  };
  const saved = remember();
  const stored = () => {
    try {
      const v = JSON.parse(window.sessionStorage.getItem(key));
      const age = Date.now() - v?.at;
      if (typeof v?.tags === 'string' && Number.isFinite(v.at) && age >= 0 && age < ttl &&
          classify(v.tags) === v.tags) return v.tags;
    } catch (_) {}
    return null;
  };

  // Preserve existing tagged inquiry links. Do not re-tag internal navigation
  // for native search clicks when the original source is available in storage.
  if (current && !saved) {
    // Storage denied: carry only the allowlisted values across site pages.
    // Recheck on click since the homepage slider can replace the link.
    const carry = link => {
      const href = link?.getAttribute?.('href') || link?.href;
      const match = /^(\/?(?:(?:index|projects|architecture|guidelines|aerial-view|perspective|interior|isometric|contact|project-\d+)\.html)|\/)(#(?:inquiry|studio|work|main))?$/.exec(href);
      if (match && Date.now() - arrived < ttl) link.href = match[1] + '?' + current + (match[2] || '');
    };
    for (const link of document.querySelectorAll('a[href]')) carry(link);
    document.addEventListener?.('click', e => carry(e.target?.closest?.('a[href]')), true);
  } else if (current && incoming.has('utm_source') && location.pathname !== '/contact.html') {
    for (const link of document.querySelectorAll('a[href="contact.html#inquiry"]')) {
      link.href = 'contact.html?' + current + '#inquiry';
    }
  }
  const form = document.querySelector('#inquiry-form');
  if (!form || location.pathname !== '/contact.html') return;

  // Only a coarse, same-site page category goes in the inquiry. Never copy
  // document.referrer or collect external browsing history.
  if (previousPath) {
    const pages = new Map([['/', '메인'], ['/index.html', '메인'], ['/projects.html', '프로젝트 목록'],
      ['/architecture.html', '갤러리'], ['/guidelines.html', '제작 안내'],
      ['/aerial-view.html', '조감도 제작'], ['/perspective.html', '건축 투시도 제작'],
      ['/interior.html', '실내 투시도 제작'], ['/isometric.html', '아이소메트릭 제작']]);
    const page = pages.get(previousPath) ||
      (/^\/project-\d+\.html$/.test(previousPath) ? '작품 상세' : null);
    if (page) {
      const field = document.createElement('input');
      field.type = 'hidden';
      field.name = 'inquiry_from_page';
      field.value = page;
      form.append(field);
    }
  }
  const sync = () => {
    const age = Date.now() - arrived;
    const value = saved ? stored() : (age >= 0 && age < ttl && current);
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
