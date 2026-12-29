// Only for the static demo: answers the API of the member app from recorded data. Changes last until the page is loaded again.
(() => {
  const root = document.currentScript.dataset.root;
  const original = window.fetch.bind(window);
  const loaded = original(`${root}/demo/api.json`).then((answer) => answer.json());
  // Starts on the login page. The login lasts until the tab is closed
  let loggedIn = sessionStorage.getItem('demo-login') === '1';
  if (!loggedIn && /^(#\/?)?$/.test(location.hash)) history.replaceState(history.state, '', '#/login');
  let number = 900000;

  const bar = document.createElement('p');
  bar.className = 'demo-bar demo-app';
  bar.setAttribute('role', 'note');
  const hint = document.createElement('span');
  const explain = () => (hint.textContent = loggedIn ? 'Demo with invented people. Nothing is saved. ' : 'Demo: log in with any made-up email and password. Nothing is sent. ');
  explain();
  bar.append(hint);
  bar.append(Object.assign(document.createElement('a'), { href: `${root}/`, textContent: 'To the website' }));
  document.body.prepend(bar);
  const toast = (text) => {
    document.querySelector('.demo-toast')?.remove();
    const box = Object.assign(document.createElement('p'), { className: 'demo-toast', textContent: text });
    box.setAttribute('role', 'status');
    document.body.append(box);
    setTimeout(() => box.remove(), 4000);
  };
  // No worker: the demo always comes from the network
  if ('serviceWorker' in navigator) navigator.serviceWorker.register = () => Promise.reject(new Error('demo'));

  const answer = (status, data) => (status === 204 ? new Response(null, { status }) : Response.json(data, { status }));
  const failure = (status, code) => answer(status, { error: { code, message: '' } });
  const items = (db, path) => db[path]?.items ?? [];
  /** The same entry is in several lists */
  const each = (value, subject, change) => {
    if (Array.isArray(value)) value.forEach((entry) => each(entry, subject, change));
    else if (value !== null && typeof value === 'object') {
      if (value.subject === subject && 'reactions' in value) change(value);
      Object.values(value).forEach((entry) => each(entry, subject, change));
    }
  };
  const first = (db, subject) => {
    let found = null;
    each(db, subject, (entry) => (found ??= entry));
    return found;
  };
  const issues = (db) => [...items(db, '/magazines'), ...(db['/magazines']?.open ?? [])];

  function read(db, path, query) {
    const key = path + (query.toString() ? `?${query}` : '');
    if (key in db) return answer(200, db[key]);
    const list = (entries, more = {}) => {
      const limit = Number(query.get('limit')) || entries.length;
      return answer(200, { ...more, items: entries.slice(0, limit), next: null });
    };
    const filter = (entries) =>
      entries.filter(
        (entry) =>
          (!query.has('group') || (entry.group?.id ?? 0) === Number(query.get('group'))) &&
          (!query.has('kind') || query.get('kind').split(',').includes(entry.kind)) &&
          (!query.has('category') || entry.category?.id === Number(query.get('category'))),
      );
    if (path === '/feed') return list(filter(items(db, '/feed')));
    if (path === '/contents') return list(filter(items(db, query.has('mine') ? '/contents?mine=1' : '/contents')));
    if (path === '/events') {
      if (query.has('mine')) return list(items(db, '/events?mine=1'));
      if (query.has('past')) return list(items(db, '/events?past=1'));
      if (!query.has('from')) return list(filter(items(db, '/events')));
      const all = new Map([...items(db, '/events'), ...items(db, '/events?past=1')].map((entry) => [entry.subject, entry]));
      const day = (entry) => (entry.event?.begin ?? entry.date).slice(0, 10);
      return list([...all.values()].filter((entry) => day(entry) >= query.get('from') && day(entry) <= (query.get('to') ?? '9')).sort((a, b) => day(a).localeCompare(day(b))));
    }
    if (path === '/bookmarks') {
      return list(items(db, '/bookmarks').filter((entry) => !query.has('kind') || (query.get('kind') === 'magazine' ? entry.magazine : query.get('kind').split(',').includes(entry.item?.kind))));
    }
    if (path === '/magazines') {
      const { items: all, ...rest } = db['/magazines'];
      return list(all.filter(({ publishedAt }) => (!query.has('year') || publishedAt.slice(0, 4) === query.get('year')) && (!query.has('month') || Number(publishedAt.slice(5, 7)) === Number(query.get('month')))), rest);
    }
    if (path in db && !path.startsWith('/groups/')) return answer(200, db[path]);
    if (/^\/groups\/\d+\/|^\/comments|^\/series$/.test(path)) return list([]);
    return failure(404, 'not_found');
  }

  function write(db, method, path, body) {
    const me = db['/me'];
    const person = { id: me.id, name: me.name, photo: null, icon: me.icon };
    if (path === '/session') {
      loggedIn = method !== 'DELETE';
      sessionStorage.setItem('demo-login', loggedIn ? '1' : '0');
      explain();
      return loggedIn ? answer(200, me) : answer(204);
    }
    if (path === '/members/search' || path === '/mentions/search') {
      const words = (body.q ?? '').toLowerCase();
      return answer(200, { items: items(db, '/members/search').filter((entry) => JSON.stringify([entry.name, entry.city, entry.talents]).toLowerCase().includes(words)), next: null });
    }
    if (path === '/bookmarks') {
      each(db, body.subject, (entry) => (entry.bookmarked = body.value));
      const issue = issues(db).find(({ id }) => `magazine-${id}` === body.subject) ?? null;
      if (issue) [issue, db[`/magazines/${issue.id}`]].forEach((entry) => entry && (entry.bookmarked = body.value));
      const rest = items(db, '/bookmarks').filter(({ subject }) => subject !== body.subject);
      db['/bookmarks'].items = body.value ? [{ subject: body.subject, date: new Date().toISOString(), item: issue ? null : first(db, body.subject), magazine: issue }, ...rest] : rest;
      return answer(200, { bookmarked: body.value });
    }
    if (path === '/reactions') {
      let state = null;
      each(db, body.subject, (entry) => {
        if (state === null) {
          const reactions = { ...entry.reactions };
          if (entry.myReaction) reactions[entry.myReaction]--;
          if (body.type) reactions[body.type]++;
          state = { reactions, myReaction: body.type ?? null };
        }
        Object.assign(entry, state);
      });
      return state ? answer(200, state) : failure(404, 'not_found');
    }
    if (path === '/comments' && method === 'POST') {
      const id = ++number;
      const comment = { id, subject: `comment-${id}`, author: person, body: body.body, quote: body.quote ?? '', date: new Date().toISOString(), edited: false, hidden: false, reactions: { like: 0, love: 0, insightful: 0, applause: 0 }, myReaction: null, can: { edit: false, delete: true, manage: false, comment: true, react: true, report: false }, replies: [] };
      const list = (db[`/comments?subject=${body.subject}`] ??= { items: [], next: null });
      const parent = body.parent ? list.items.find((entry) => entry.id === body.parent) : null;
      (parent?.replies ?? list.items).push(comment);
      each(db, body.subject, (entry) => 'comments' in entry && entry.comments++);
      return answer(201, comment);
    }
    if (/^\/comments\/\d+$/.test(path) && method === 'DELETE') {
      const id = Number(path.split('/')[2]);
      const without = (list) => list.filter((entry) => entry.id !== id).map((entry) => ({ ...entry, replies: without(entry.replies) }));
      Object.keys(db).filter((key) => key.startsWith('/comments?')).forEach((key) => (db[key].items = without(db[key].items)));
      return answer(204);
    }
    if (path === '/contents' && method === 'POST' && body.kind === 'post') {
      const group = me.memberships.map((entry) => entry.group).find((entry) => entry?.id === body.group) ?? null;
      const id = ++number;
      const post = { ...structuredClone(first(db, `content-${items(db, '/feed').find(({ kind }) => kind === 'post').id}`)), subject: `content-${id}`, id, kind: 'post', group, author: person, title: body.title ?? '', excerpt: body.body, body: body.body, date: new Date().toISOString(), pinned: false, images: [], link: null, comments: 0, reactions: { like: 0, love: 0, insightful: 0, applause: 0 }, myReaction: null, bookmarked: false, audience: body.audience ?? 'group' };
      items(db, '/feed').unshift(post);
      items(db, '/contents').unshift(post);
      db[`/contents/${id}`] = post;
      return answer(201, post);
    }
    if (path === '/access-requests') return answer(202, {});
    if (path.startsWith('/access-requests/')) {
      Object.keys(db).filter((key) => key.endsWith('/access-requests')).forEach((key) => (db[key].items = db[key].items.filter(({ id }) => id !== Number(path.split('/')[2]))));
      return answer(204);
    }
    if (path === '/notifications/read') {
      items(db, '/notifications').forEach((entry) => (!body.ids || body.ids.includes(entry.id)) && (entry.read = true));
      me.unread = items(db, '/notifications').filter(({ read: seen }) => !seen).length;
      return answer(200, { unread: me.unread });
    }
    const votes = path.match(/^\/contents\/(\d+)\/votes?$/);
    if (votes) {
      each(db, `content-${votes[1]}`, (entry) => {
        if (!entry.poll) return;
        const { poll } = entry;
        const chosen = body.options ?? [];
        poll.options.forEach((option) => (option.votes = Math.max(0, (option.votes ?? 0) - Number(poll.myVotes.includes(option.id)) + Number(chosen.includes(option.id)))));
        poll.voted += Number(chosen.length > 0) - Number(poll.myVotes.length > 0);
        poll.myVotes = chosen;
      });
      return answer(200, first(db, `content-${votes[1]}`));
    }
    const event = path.match(/^\/events\/(\d+)\/registration$/);
    if (event) {
      each(db, `event-${event[1]}`, (entry) => {
        if (!entry.event) return;
        const before = entry.event.mine?.status === 'going' ? entry.event.mine.adults + entry.event.mine.children : 0;
        entry.event.mine = method === 'DELETE' ? null : { status: body.status, adults: body.adults ?? 1, children: body.children ?? 0, answers: body.answers };
        entry.event.going += (entry.event.mine?.status === 'going' ? entry.event.mine.adults + entry.event.mine.children : 0) - before;
      });
      return method === 'DELETE' ? answer(204) : answer(200, first(db, `event-${event[1]}`)?.event);
    }
    if (path === '/me' && method === 'PATCH') return answer(200, Object.assign(me, body));
    toast('Only a demo: this is not saved.');
    return failure(403, 'demo');
  }

  window.fetch = async (address, options = {}) => {
    const url = new URL(address instanceof Request ? address.url : address, location.href);
    if (!url.pathname.startsWith('/api/v1/')) return original(address, options);
    const db = await loaded;
    const path = url.pathname.slice('/api/v1'.length);
    const method = (options.method ?? 'GET').toUpperCase();
    if (!loggedIn && path !== '/session' && path !== '/config') return failure(401, 'not_logged_in');
    // A copy: the app must not change the recorded data, and the other way round
    return method === 'GET' ? read(db, path, url.searchParams) : write(db, method, path, options.body ? JSON.parse(options.body) : {});
  };
})();
