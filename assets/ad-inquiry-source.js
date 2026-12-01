(() => {
  const projectPath = '/project-49.html';
  const inquiryPath = '/contact.html';
  const storageKey = 'makegroup.factory-visualization.source.v1';
  const sourceLifetimeMs = 2 * 60 * 60 * 1000;
  if (![projectPath, inquiryPath].includes(window.location.pathname)) return;

  const expectedTags = {
    utm_medium: 'paid_social',
    utm_campaign: 'factory_visualization',
    utm_content: 'project49_aerial'
  };
  const supportedSources = new Map([
    ['fb', 'facebook'], ['facebook', 'facebook'],
    ['ig', 'instagram'], ['instagram', 'instagram'],
    ['meta', 'meta']
  ]);

  function sourceFromSearch() {
    const query = new URLSearchParams(window.location.search);
    const sources = query.getAll('utm_source');
    if (sources.length !== 1 ||
        !Object.entries(expectedTags).every(([key, value]) => {
          const values = query.getAll(key);
          return values.length === 1 && values[0] === value;
        })) return null;
    return supportedSources.get(sources[0]) || null;
  }

  function remember(source) {
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify({ source, at: Date.now() }));
    } catch (_) {}
  }

  function rememberedSource() {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(storageKey));
      if (!saved || !Number.isFinite(saved.at)) return null;
      const age = Date.now() - saved.at;
      if (age < 0 || age > sourceLifetimeMs) return null;
      return supportedSources.get(saved.source) || null;
    } catch (_) {
      return null;
    }
  }

  const source = sourceFromSearch();
  if (window.location.pathname === projectPath) {
    if (!source) return;
    remember(source);
    for (const link of document.querySelectorAll('a[href="contact.html#inquiry"]')) {
      const target = new URL(link.href);
      target.searchParams.set('utm_source', source);
      for (const [key, value] of Object.entries(expectedTags)) {
        target.searchParams.set(key, value);
      }
      link.href = target.href;
    }
    return;
  }

  const form = document.querySelector('#inquiry-form');
  if (!form) return;

  // Attach only known ad tags to the existing inquiry submission.
  // The conversion pixel and form validation remain independent.
  function prepareSourceField() {
    const recordedSource = source || rememberedSource();
    let field = form.querySelector('input[name="advertising_source"]');
    if (!recordedSource) {
      field?.remove();
      return;
    }
    if (!field) {
      field = document.createElement('input');
      field.type = 'hidden';
      field.name = 'advertising_source';
      form.append(field);
    }
    field.value = new URLSearchParams({
      utm_source: recordedSource,
      ...expectedTags
    }).toString();
  }

  prepareSourceField();
  window.addEventListener('pageshow', prepareSourceField);
})();
