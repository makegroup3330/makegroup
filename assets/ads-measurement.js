// Shared by the live website pages. Preview and local checks never send data.
(() => {
  if (!['makegroup.co.kr', 'www.makegroup.co.kr'].includes(window.location.hostname)
      || window.location.pathname.startsWith('/preview/')
      || window.__makegroupMeasurementReady) return;
  window.__makegroupMeasurementReady = true;

  // Count a tap on a telephone link as a diagnostic secondary conversion.
  // Leave the link's native behavior untouched so the dialer opens immediately.
  document.addEventListener('click', event => {
    const target = event.target;
    const link = target && typeof target.closest === 'function'
      ? target.closest('a[href^="tel:"]')
      : target && target.parentElement &&
        typeof target.parentElement.closest === 'function'
        ? target.parentElement.closest('a[href^="tel:"]')
        : null;
    if (!link || typeof window.gtag !== 'function') return;
    window.gtag('event', 'conversion', {
      send_to: 'AW-828540777/m97rCIeh5sIdEOmOiosD',
      value: 1.0,
      currency: 'KRW'
    });
  });

  // Keep campaign landings and conversion pages on the original immediate path.
  // On plain mobile home visits, queue only external script insertion.
  const stagger = ['/', '/index.html'].includes(location.pathname) &&
    !location.search && window.AbortController && window.matchMedia?.('(max-width: 700px)').matches;
  const pending = [];
  function schedulePixel(script, insert, priority) {
    if (!stagger || document.hidden) return insert();
    pending.push({ script, insert, priority });
  }

  // On mobile, wait for the Google loader, then allow only one new
  // network/parse task per idle slot. Slow or blocked tags cannot stall the queue.
  function drainPixels() {
    if (!pending.length) return;
    pending.sort((a, b) => a.priority - b.priority);
    let active = false;
    let done = false;
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const deadline = setTimeout(flush, 4250);
    function finish() {
      done = true;
      clearTimeout(deadline);
      listeners.abort();
    }
    function flush() {
      finish();
      for (const { insert } of pending.splice(0)) insert();
    }
    function next() {
      if (done) return;
      const { script, insert } = pending.shift();
      if (!pending.length) finish();
      else {
        let advanced = false;
        const advance = () => {
          if (advanced || done) return;
          advanced = true;
          clearTimeout(timer);
          setTimeout(idle, 120);
        };
        const timer = setTimeout(advance, 1000);
        script.addEventListener('load', advance, options);
        script.addEventListener('error', advance, options);
      }
      insert();
    }
    function idle() {
      if (done) return;
      if (window.requestIdleCallback) window.requestIdleCallback(next, { timeout: 350 });
      else setTimeout(next, 50);
    }
    function begin() {
      if (active || done) return;
      active = true;
      idle();
    }
    function googleSettled(event) {
      if (event.target?.src?.startsWith('https://www.googletagmanager.com/gtag/js')) begin();
    }
    document.addEventListener('load', googleSettled, options);
    document.addEventListener('error', googleSettled, options);
    setTimeout(begin, 1800);

    // Don't burst-load every pixel on a swipe, menu toggle or slide change.
    for (const type of ['pointerdown', 'click']) {
      document.addEventListener(type, event => {
        if (event.target?.closest?.('a[href]:not([href^="#"])')) flush();
      }, options);
    }
    window.addEventListener('pagehide', flush, options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    }, options);
  }

  // Never send form fields or a receipt identifier to Kakao.
  // Load independently of the other providers and resolve even if blocked.
  if (window.location.pathname !== '/payment.html' &&
      window.location.pathname !== '/404.html') {
    window.makegroupKakaoReady = new Promise(resolve => {
      const script = document.createElement('script');
      script.async = true;
      script.charset = 'UTF-8';
      script.referrerPolicy = 'strict-origin';
      script.src = 'https://t1.kakaocdn.net/kas/static/kp.js';
      script.onerror = () => resolve(null);
      script.onload = () => {
        try {
          // On the receipt page, wait for the return handler to clear the hash.
          if (window.location.pathname === '/inquiry-complete.html' && window.location.hash) {
            resolve(null);
            return;
          }
          const tracker = window.kakaoPixel('5788272058965576987');
          tracker.pageView();
          resolve(tracker);
        } catch (_) { resolve(null); }
      };
      // A very fast cache hit must not run before the deferred receipt handler.
      const start = () => {
        try { document.head.appendChild(script); } catch (_) { resolve(null); }
      };
      if (window.location.pathname === '/inquiry-complete.html' &&
          ['loading', 'interactive'].includes(document.readyState)) {
        document.addEventListener('DOMContentLoaded', start, { once: true });
      } else {
        schedulePixel(script, start, 2);
      }
    }).catch(() => null);
  }

  // Meta Pixel for MAKE GROUP website traffic. Keep this limited to PageView;
  // inquiry completion is emitted only by the verified return flow below.
  !function(f,b,e,v,n,t) {
    if (f.fbq) return;
    n = f.fbq = function() {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    t = b.createElement(e);
    t.async = true;
    t.src = v;
    schedulePixel(t, () => document.head.appendChild(t), 3);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('init', '1135579362790246');
  window.fbq('track', 'PageView');

  // Naver Search Ads shared key issued for https://www.makegroup.co.kr.
  // Load one WCS trans script on every live page and send the page view.
  window.makegroupNaverReady = new Promise(resolve => {
    const naverTag = document.createElement('script');
    naverTag.async = true;
    naverTag.src = 'https://wcs.naver.net/wcslog.js';
    naverTag.onload = () => {
      try {
        if (!window.wcs || typeof window.wcs.inflow !== 'function' ||
            typeof window.wcs_do !== 'function') { resolve(false); return; }
        if (!window.wcs_add) window.wcs_add = {};
        window.wcs_add.wa = 's_471a99d887f0';
        window.wcs.inflow('makegroup.co.kr');
        window.wcs_do();
        resolve(true);
      } catch (_) {
        resolve(false);
      }
    };
    naverTag.onerror = () => resolve(false);
    schedulePixel(naverTag, () => document.head.appendChild(naverTag), 1);
  });
  drainPixels();
})();
