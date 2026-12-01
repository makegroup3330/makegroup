// Shared by the live website pages. Preview and local checks never send data.
(() => {
  if (!['makegroup.co.kr', 'www.makegroup.co.kr'].includes(window.location.hostname)
      || window.location.pathname.startsWith('/preview/')
      || window.__makegroupMeasurementReady) return;
  window.__makegroupMeasurementReady = true;

  // Count a tap on a telephone link as a diagnostic secondary conversion.
  // The callback opens the dialer after the event is sent; the timeout keeps
  // the phone link usable if Google's tag is blocked or unavailable.
  document.addEventListener('click', event => {
    const target = event.target;
    const link = target && typeof target.closest === 'function'
      ? target.closest('a[href^="tel:"]')
      : target && target.parentElement &&
        typeof target.parentElement.closest === 'function'
        ? target.parentElement.closest('a[href^="tel:"]')
        : null;
    if (!link || typeof window.gtag !== 'function') return;
    event.preventDefault();
    const url = link.href;
    let continued = false;
    const continueToDialer = () => {
      if (continued) return;
      continued = true;
      window.location.href = url;
    };
    const fallback = window.setTimeout(continueToDialer, 1500);
    window.gtag('event', 'conversion', {
      send_to: 'AW-828540777/m97rCIeh5sIdEOmOiosD',
      value: 1.0,
      currency: 'KRW',
      event_callback: () => {
        window.clearTimeout(fallback);
        continueToDialer();
      },
      event_timeout: 1200
    });
  });

  // Meta Pixel for MAKE GROUP website traffic. Keep this limited to PageView;
  // inquiry completion is emitted only by the verified return flow below.
  !function(f,b,e,v,n,t,s) {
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
    s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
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
    document.head.appendChild(naverTag);
  });
})();
