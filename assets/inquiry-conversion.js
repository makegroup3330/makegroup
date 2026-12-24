(() => {
  const key = 'makegroup.inquiry.pending.v1';
  const location = window.location;
  const live = ['makegroup.co.kr', 'www.makegroup.co.kr'].includes(location.hostname);
  if (!live || location.pathname !== '/inquiry-complete.html') return;

  const showComplete = () => {
    document.querySelector('#receipt-title').textContent = '문의 전송을 완료했습니다.';
    document.querySelector('#receipt-message').textContent = '보내주신 프로젝트 내용을 확인한 뒤 회신드리겠습니다.';
  };
  // A receipt can be valid even when the browser blocks history changes.
  const attempt = fn => {
    try { fn(); } catch (_) { /* Keep failures local to this integration. */ }
  };
  // Read and scrub the opaque return value before loading any advertising tag.
  // In-flight forms from the previous release still return a fragment.
  const ids = new URLSearchParams(location.search).getAll('receipt');
  const token = ids.length === 0 ? location.hash.slice(1)
    : ids.length === 1 && !location.hash ? ids[0] : null;
  const whenReady = fn => {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else fn();
  };
  if (ids.length) attempt(() => window.history.replaceState(
    window.history.state, '', location.pathname
  ));
  if (!token) {
    attempt(() => {
      if (window.history.state?.makegroupInquiryComplete) whenReady(showComplete);
    });
    return;
  }
  let pending;
  try {
    pending = JSON.parse(window.sessionStorage.getItem(key));
    if (!pending || typeof pending.id !== 'string' ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(pending.id) ||
        token !== pending.id ||
        pending.source !== '/contact.html' ||
        !Number.isFinite(pending.at) || Date.now() < pending.at ||
        Date.now() - pending.at > 2 * 60 * 60 * 1000) return;
    // Consume before queueing: reload, Back/Forward and duplicate script loads
    // must not send the same inquiry again. No form contents are stored or sent.
    window.sessionStorage.removeItem(key);
  } catch (_) {
    // No verified return, no conversion.
    return;
  }
  attempt(() => window.history.replaceState(
    { ...window.history.state, makegroupInquiryComplete: true }, '', location.pathname
  ));
  // The inline Google config signals readiness before deferred scripts. Only a
  // verified receipt reaches this listener. Keep the DOM-ready fallback for
  // cached pages and blocked tags; both paths share the one-shot guard.
  let queued = false;
  const queueGoogle = () => {
    if (queued) return;
    attempt(() => {
      const gtag = typeof window.gtag === 'function' ? window.gtag.bind(window)
        : function () { (window.dataLayer = window.dataLayer || []).push(arguments); };
      gtag('event', 'conversion', {
        send_to: 'AW-828540777/WuxBCMHz360ZEOmOiosD',
        transaction_id: pending.id
      });
      queued = true;
    });
  };
  window.addEventListener('makegroup:google-ready', queueGoogle, { once: true });
  whenReady(() => {
    attempt(showComplete);
    queueGoogle();
    attempt(() => {
      if (typeof window.fbq === 'function') window.fbq('track', 'Lead');
    });
    Promise.resolve().then(() => window.makegroupKakaoReady).then(tracker => {
      if (tracker && typeof tracker.participation === 'function') {
        return tracker.participation('Consulting');
      }
    }).catch(() => { /* A blocked pixel must not interrupt this receipt. */ });
    Promise.resolve().then(() => window.makegroupNaverReady).then(ready => {
      if (ready && typeof window.wcs?.trans === 'function') {
        return window.wcs.trans({ type: 'lead' });
      }
    }).catch(() => { /* A blocked Naver tag must not interrupt this receipt. */ });
  });
})();
