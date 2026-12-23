// One issue of the magazine: turn its pages, or read it as a normal page. Without this script it is a normal page.
document.querySelectorAll('[data-magazine]').forEach(async (magazine) => {
    const views = magazine.querySelector('.magazine-views');
    const target = magazine.querySelector('.magazine-book');
    const web = magazine.querySelector('.magazine-web');
    let flipbook;
    try {
        // The address has the version of the file, so an old one never stays in the cache
        ({ flipbook } = await import(magazine.dataset.flipbook));
    } catch {
        return;
    }
    const sections = [...web.querySelectorAll('[data-flip-section]')].map((element) => ({ id: element.dataset.flipSection, element }));
    const labels = { book: magazine.dataset.labelBook, previous: magazine.dataset.labelPrevious, next: magazine.dataset.labelNext, page: magazine.dataset.labelPage };
    let book = null;
    let place = location.hash.slice(1);

    const show = (view) => {
        const isBook = view === 'book';
        views.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
        web.hidden = isBook;
        target.hidden = !isBook;
        if (isBook) {
            book ??= flipbook(target, { sections, labels, start: place || undefined, onChange: (id) => (place = id) });
        } else {
            book?.destroy();
            book = null;
        }
    };
    views.addEventListener('click', ({ target: clicked }) => {
        const view = clicked.closest('button')?.dataset.view;
        if (!view || view === (book ? 'book' : 'web')) {
            return;
        }
        show(view);
        // The same text again in the other view
        if (view === 'web' && place.startsWith('article-')) {
            document.getElementById(place)?.scrollIntoView();
        }
    });
    window.addEventListener('hashchange', () => book?.goTo(location.hash.slice(1)));
    views.hidden = false;
    // Whoever wants less motion, or follows a link to one text, starts with the normal page
    show(matchMedia('(prefers-reduced-motion: reduce)').matches || document.getElementById(place) ? 'web' : 'book');
});
