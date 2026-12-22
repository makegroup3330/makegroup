(() => {
  const form = document.querySelector('#inquiry-form');
  if (!form) return;
  const button = form.querySelector('[type="submit"]');
  const status = form.querySelector('#form-status');
  const next = form.querySelector('[name="_next"]');
  const key = 'makegroup.inquiry.pending.v1';
  const live = ['makegroup.co.kr', 'www.makegroup.co.kr'].includes(window.location.hostname)
    && window.location.pathname === '/contact.html';
  const receipt = window.location.origin + '/inquiry-complete.html';
  const receiptId = () => {
    if (typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    // Some in-app browsers support Web Crypto but not randomUUID.
    const bytes = window.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return Array.from(bytes, (byte, i) =>
      ([4, 6, 8, 10].includes(i) ? '-' : '') + byte.toString(16).padStart(2, '0')
    ).join('');
  };
  let pending = false;
  const restore = event => {
    // The first pageshow may arrive after a fast submit while images load.
    // Only a real return to the cached form should cancel an in-flight POST.
    if (pending && !event.persisted) return;
    pending = false;
    if (live && next) next.value = receipt;
    button.disabled = false;
    form.removeAttribute('aria-busy');
    status.textContent = '';
    try { window.sessionStorage.removeItem(key); } catch (_) {}
  };
  // Native POST keeps FormSubmit's spam verification enabled and works without JS.
  form.addEventListener('submit', event => {
    if (event.defaultPrevented || !form.checkValidity()) return;
    if (pending) { event.preventDefault(); return; }
    if (live && next) next.value = receipt;
    try {
      window.sessionStorage.removeItem(key);
      if (live && next && !form.querySelector('[name="_honey"]').value) {
        const id = receiptId();
        window.sessionStorage.setItem(key, JSON.stringify({
          id, at: Date.now(), source: window.location.pathname
        }));
        // FormSubmit documents query parameters for _next. Fragments can
        // disappear at a redirect. Use only this random, single-use ID.
        next.value = receipt + '?receipt=' + id;
      }
    } catch (_) {
      // FormSubmit must still work if browser storage is unavailable.
      if (live && next) next.value = receipt;
    }
    pending = true;
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = '보안 확인 페이지로 이동합니다. 확인을 완료해 주세요.';
  });
  // A failed navigation or Back must allow the visitor to retry their saved entry.
  window.addEventListener('pageshow', restore);
})();

// Editing or browsing examples never submits the form or triggers an ad event.
(() => {
  // Same-page links should dismiss the mobile menu without intercepting the hash.
  const menu = document.querySelector('.quote-page .menu-toggle');
  if (menu) {
    const navigation = document.querySelector('#navigation');
    navigation?.addEventListener('click', event => {
      const target = event.target.closest('a[href="#studio"],a[href="#inquiry"]');
      if (target && menu.getAttribute('aria-expanded') === 'true') menu.click();
    });
  }
  const sampleBox = document.querySelector('.quote-samples');
  const note = document.querySelector('#inquiry-message');
  if (sampleBox && note) {
    const samples = Array.from(sampleBox.querySelectorAll('[data-example]'));
    const updateExamples = () => {
      const current = samples.find(button => note.value === button.dataset.example);
      for (const button of samples) {
        button.disabled = !!note.value.trim() && !current;
        button.setAttribute('aria-pressed', String(button === current));
      }
    };
    for (const button of samples) {
      button.addEventListener('click', () => {
        if (note.value.trim() && !samples.some(b => b.dataset.example === note.value)) return;
        note.value = note.value === button.dataset.example ? '' : button.dataset.example;
        note.setCustomValidity('');
        updateExamples();
      });
    }
    note.addEventListener('input', () => {
      note.setCustomValidity(note.value && !note.value.trim() ? '문의 내용을 입력해 주세요.' : '');
      updateExamples();
    });
    window.addEventListener('pageshow', updateExamples);
    sampleBox.hidden = false;
    updateExamples();
  }
  const controls = document.querySelector('.quote-arrows');
  const slides = Array.from(document.querySelectorAll('.quote-slides figure'));
  if (!controls || slides.length < 2) return;
  let i = 0;
  controls.querySelectorAll('button').forEach((button, direction) => {
    button.addEventListener('click', () => {
      slides[i].hidden = true;
      i = (i + (direction ? 1 : -1) + slides.length) % slides.length;
      slides[i].hidden = false;
    });
  });
  controls.hidden = false;
})();
