// Only for the static demo: notice, search without a server
(() => {
  const root = document.currentScript.dataset.root;
  const bar = document.createElement('p');
  bar.className = 'demo-bar';
  bar.setAttribute('role', 'note');
  bar.append('Demo of the new website. Photos of people are replaced, contact details are examples. ');
  bar.append(Object.assign(document.createElement('a'), { href: `${root}/app/`, textContent: 'Open the member app' }));
  document.body.prepend(bar);

  // Nothing that somebody types leaves the browser
  document.addEventListener(
    'submit',
    (event) => {
      if (event.target.method !== 'post') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      document.querySelector('.demo-toast')?.remove();
      const box = Object.assign(document.createElement('p'), { className: 'demo-toast', textContent: 'Only a demo: the form is not sent.' });
      box.setAttribute('role', 'status');
      document.body.append(box);
      setTimeout(() => box.remove(), 5000);
    },
    true,
  );

  let index = null;
  const find = async (words) => {
    index ??= fetch(`${root}/demo/search.json`).then((answer) => answer.json());
    const parts = words.toLowerCase().split(/\s+/).filter(Boolean);
    const found = (await index).filter(({ title, text }) => parts.every((part) => `${title} ${text}`.toLowerCase().includes(part)));
    const inTitle = ({ title }) => parts.some((part) => title.toLowerCase().includes(part));
    return [...found.filter(inTitle), ...found.filter((page) => !inTitle(page))];
  };
  const original = window.fetch.bind(window);
  window.fetch = async (address, options) => {
    const url = new URL(address instanceof Request ? address.url : address, location.href);
    if (url.searchParams.get('type') !== '1798') return original(address, options);
    const pages = await find(url.searchParams.get('tx_indexedsearch_pi2[search][sword]') ?? '');
    return Response.json({ count: pages.length, items: pages.slice(0, 6).map(({ title, url: page, type }) => ({ title, url: root + page, type, info: '' })) });
  };

  const results = document.getElementById('demo-results');
  if (results) {
    const words = new URLSearchParams(location.search).get('tx_indexedsearch_pi2[search][sword]') ?? '';
    document.querySelectorAll('#search-words').forEach((input) => (input.value = words));
    if (words.trim() !== '') {
      void find(words).then((pages) => {
        const count = Object.assign(document.createElement('p'), { textContent: pages.length ? `${pages.length} results for “${words}”` : `Nothing found for “${words}”.` });
        const list = document.createElement('ul');
        pages.forEach(({ title, url, type }) => {
          const entry = document.createElement('li');
          entry.append(Object.assign(document.createElement('a'), { href: root + url, textContent: title }), ` · ${type}`);
          list.append(entry);
        });
        results.replaceChildren(count, list);
      });
    }
  }
})();
