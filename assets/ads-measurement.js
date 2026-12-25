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
    !location.search && window.matchMedia?.('(max-width: 700px)').matches;
  const pending = new Set();
  let urgent = false;
  if (stagger) {
    const flush = () => {
      urgent = true;
      for (const run of pending) run();
    };
    for (const type of ['pointerdown', 'keydown', 'click', 'pagehide']) {
      window.addEventListener(type, flush, { once: true, capture: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flush();
    });
  }
  function schedulePixel(insert, delay) {
    if (!stagger || urgent || document.hidden) return insert();
    const run = () => {
      if (!pending.delete(run)) return;
      clearTimeout(deadline);
      insert();
    };
    pending.add(run);
    const deadline = setTimeout(run, delay + 3000);
    const afterHero = () => {
      if (!pending.has(run)) return;
      setTimeout(() => {
        if (!pending.has(run)) return;
        if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 600 });
        else run();
      }, delay);
    };
    const hero = document.querySelector('.hero-art');
    if (!hero || hero.complete) afterHero();
    else {
      hero.addEventListener('load', afterHero, { once: true });
      hero.addEventListener('error', afterHero, { once: true });
    }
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
        schedulePixel(start, 750);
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
    schedulePixel(() => document.head.appendChild(t), 1250);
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
    schedulePixel(() => document.head.appendChild(naverTag), 300);
  });
})();
