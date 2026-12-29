/*
 * Pages of a magazine that turn. Used by the website (magazine.js) and by the member app (Source/Pwa), so it knows nothing about
 * either: no library, no inline styles in markup, no HTML from strings (Content Security Policy and Trusted Types).
 *
 * Every section is flowed into columns as large as a page. A page of the book is a window on one column of a copy of the
 * section, so the browser itself breaks the text, in every script. Only the pages that can be seen exist.
 */
const GAP = 40;
/** Of a page, see flipbook.css */
const BORDER = 1;
const WIDE = 760;
const DURATION = 700;

const make = (name, className) => Object.assign(document.createElement(name), { className });

/**
 * @param {HTMLElement} container gets the book; whatever is in it is removed
 * @param {{sections: {id: string, element: Element}[], labels: {book: string, previous: string, next: string, page: string}, start?: string, onChange?: (id: string) => void}} options
 *        The first section is the cover. Elements are copied. In them, [data-flip-to="id"] leads to a section and
 *        [data-flip-page="id"] gets its page number. "page" is a text like "Page %1 of %2"
 */
export function flipbook(container, { sections, labels, start, onChange }) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const sources = sections.map(({ id, element }) => ({ id, element: element.cloneNode(true) }));
    for (const { element } of sources) {
        element.removeAttribute('hidden');
        // An id may only be there once in the document, and the original is still there
        [element, ...element.querySelectorAll('[id]')].forEach((node) => node.removeAttribute('id'));
        element.querySelectorAll('img').forEach((image) => image.removeAttribute('loading'));
    }

    const book = make('div', 'flipbook');
    book.setAttribute('role', 'group');
    book.setAttribute('aria-roledescription', labels.book);
    book.setAttribute('aria-label', labels.book);
    book.tabIndex = 0;
    const stage = make('div', 'flip-stage');
    const bar = make('div', 'flip-bar');
    const back = make('button', 'flip-button flip-previous');
    const forth = make('button', 'flip-button flip-next');
    back.type = forth.type = 'button';
    back.setAttribute('aria-label', labels.previous);
    forth.setAttribute('aria-label', labels.next);
    const position = make('p', 'flip-position');
    position.setAttribute('aria-live', 'polite');
    bar.append(back, position, forth);
    book.append(stage, bar);
    container.replaceChildren(book);

    /** @type {{section: number, column: number}[]} */
    let pages = [];
    let size = { width: 0, height: 0, inner: 0, tall: 0, double: false };
    // Number of the page; with two pages next to each other the left one, which is odd (the cover, 0, is on the right)
    let current = 0;
    let turning = null;
    let destroyed = false;

    /** Every page is a new copy whose pictures come later: with a fixed size they do not move the text to another page then */
    const reserve = (image, source) => {
        // The avatar of the author has its own size
        if (source.closest('aside')) {
            return;
        }
        const width = Number(source.getAttribute('width')) || source.naturalWidth;
        const height = Number(source.getAttribute('height')) || source.naturalHeight;
        if (width > 0 && height > 0) {
            image.style.width = `${Math.floor(Math.min(width, size.inner, (size.tall * 0.55 * width) / height))}px`;
            image.style.aspectRatio = `${width} / ${height}`;
        }
    };

    const flow = (section) => {
        const box = make('div', 'flip-flow');
        box.append(sources[section].element.cloneNode(true));
        if (section > 0) {
            const originals = sources[section].element.querySelectorAll('img');
            box.querySelectorAll('img').forEach((image, index) => reserve(image, originals[index]));
        }
        box.style.width = `${size.inner}px`;
        box.style.height = `${size.tall}px`;
        box.style.columnWidth = `${size.inner}px`;
        box.style.columnGap = `${GAP}px`;
        box.style.setProperty('--flip-tall', `${size.tall}px`);
        return box;
    };

    const measure = () => {
        const width = stage.clientWidth;
        const double = width >= WIDE;
        const page = Math.floor(double ? width / 2 : width);
        const height = Math.floor(Math.max(380, Math.min(page * 1.42, innerHeight * 0.8)));
        const padding = Math.round(Math.min(48, page * 0.08));
        size = { width: page, height, inner: page - 2 * padding - 2 * BORDER, tall: height - 2 * padding - 2 * BORDER - 24, double };
        stage.style.height = `${height}px`;
        stage.style.setProperty('--flip-padding', `${padding}px`);
        book.classList.toggle('flip-double', double);

        const probe = make('div', 'flip-probe');
        probe.setAttribute('aria-hidden', 'true');
        stage.append(probe);
        const count = () => {
            pages = [];
            sources.forEach((_, section) => {
                const box = flow(section);
                probe.replaceChildren(box);
                const columns = section === 0 ? 1 : Math.max(1, Math.round((box.scrollWidth + GAP) / (size.inner + GAP)));
                for (let column = 0; column < columns; column++) {
                    pages.push({ section, column });
                }
            });
        };
        count();
        const numbered = sources.flatMap(({ element }) => [...element.querySelectorAll('[data-flip-page]')]);
        numbered.forEach((node) => {
            node.textContent = String(first(node.getAttribute('data-flip-page')) + 1);
        });
        // The numbers can make a line longer
        if (numbered.length > 0) {
            count();
        }
        probe.remove();
    };

    const first = (id) => {
        const section = sources.findIndex((source) => source.id === id);
        return Math.max(0, pages.findIndex((page) => page.section === section));
    };

    /** What is not on this page must not be read out or reached with the keyboard */
    const hideOthers = (view, box) => {
        const frame = view.getBoundingClientRect();
        box.querySelectorAll('a, button, summary, p, li, img, figure, blockquote, h1, h2, h3, h4, time').forEach((node) => {
            const rects = [...node.getClientRects()];
            const seen = rects.length === 0 || rects.some((rect) => rect.right > frame.left + 1 && rect.left < frame.right - 1);
            node.style.visibility = seen ? '' : 'hidden';
        });
    };

    /** @param {number} number of the page; outside of the magazine an empty side */
    const page = (number, side) => {
        const sheet = make('div', `flip-page flip-${side}`);
        sheet.style.width = `${size.width}px`;
        const found = pages[number];
        if (!found) {
            sheet.classList.add('flip-empty');
            return { sheet, ready: () => {} };
        }
        sheet.classList.toggle('flip-cover', found.section === 0);
        const view = make('div', 'flip-view');
        const box = flow(found.section);
        const offset = found.column * (size.inner + GAP);
        // Not a scroll position: a link with the focus could move it
        box.style.transform = `translateX(${-offset}px)`;
        view.append(box);
        sheet.append(view);
        if (found.section > 0) {
            const folio = make('span', 'flip-folio');
            folio.setAttribute('aria-hidden', 'true');
            folio.textContent = String(number + 1);
            sheet.append(folio);
        }
        return { sheet, ready: () => hideOthers(view, box) };
    };

    /** The pages that lie open at a position */
    const open = (number) => (size.double ? [[number, 'left'], [number + 1, 'right']] : [[number, 'single']]);

    const show = (number) => {
        const sheets = open(number).map(([which, side]) => page(which, side));
        stage.replaceChildren(...sheets.map(({ sheet }) => sheet));
        sheets.forEach(({ ready }) => ready());
    };

    const last = () => {
        const end = pages.length - 1;
        return size.double ? (end % 2 === 1 ? end : end - 1) : end;
    };
    /** In a double page the left one is always odd: -1 (empty) and 0, 1 and 2, 3 and 4 */
    const normalized = (number) => {
        const wanted = size.double && number % 2 === 0 ? number - 1 : number;
        return Math.max(size.double ? -1 : 0, Math.min(last(), wanted));
    };

    const update = () => {
        const visible = Math.max(0, current);
        const numbers = size.double && current > 0 && current + 1 < pages.length ? `${current + 1}–${current + 2}` : String(visible + 1);
        position.textContent = labels.page.replace('%1', numbers).replace('%2', String(pages.length));
        // Not "disabled": the button would lose the focus
        back.setAttribute('aria-disabled', String(current <= normalized(0)));
        forth.setAttribute('aria-disabled', String(current >= last()));
        onChange?.(sources[pages[visible]?.section ?? 0].id);
    };

    const finish = () => {
        const running = turning;
        turning = null;
        running?.cancel();
        if (!destroyed) {
            show(current);
        }
    };

    const turn = (number) => {
        const target = normalized(number);
        if (target === current) {
            return;
        }
        if (turning) {
            finish();
        }
        const before = current;
        current = target;
        update();
        if (reduced.matches || typeof stage.animate !== 'function') {
            show(current);
            return;
        }
        const forward = target > before;
        // Below: what is still or already there. On top: the leaf with its two sides
        const below = size.double
            ? [page(forward ? before : target, 'left'), page(forward ? target + 1 : before + 1, 'right')]
            : [page(forward ? target : before, 'single')];
        const leaf = make('div', 'flip-leaf');
        leaf.style.width = `${size.width}px`;
        const front = page(size.double ? (forward ? before + 1 : target + 1) : forward ? before : target, size.double ? 'right' : 'single');
        const reverse = size.double ? page(forward ? target : before, 'left') : { sheet: make('div', 'flip-page flip-empty flip-paper'), ready: () => {} };
        front.sheet.classList.add('flip-front');
        reverse.sheet.classList.add('flip-back');
        const shade = make('div', 'flip-shade');
        leaf.append(front.sheet, reverse.sheet, shade);
        stage.replaceChildren(...below.map(({ sheet }) => sheet), leaf);
        const timing = { duration: DURATION, easing: 'cubic-bezier(.45, .05, .35, 1)', fill: 'forwards' };
        const angles = ['rotateY(0deg)', 'rotateY(-180deg)'];
        const animation = leaf.animate({ transform: forward ? angles : angles.reverse() }, timing);
        shade.animate({ opacity: [0, 0.35, 0] }, timing);
        turning = animation;
        animation.finished.then(() => turning === animation && finish(), () => {});
    };

    const step = () => (size.double ? 2 : 1);
    const next = () => turn(current + step());
    const previous = () => turn(current - step());
    const goTo = (id) => sources.some((source) => source.id === id) && turn(first(id));

    /** Again for another size; stays at the same place of the same section */
    const layout = (wanted) => {
        if (destroyed || stage.clientWidth === 0) {
            return;
        }
        const before = pages[Math.max(0, current)];
        const columns = pages.filter((entry) => entry.section === before?.section).length;
        turning?.cancel();
        turning = null;
        measure();
        if (wanted !== undefined) {
            current = normalized(first(wanted));
        } else if (before) {
            const now = pages.filter((entry) => entry.section === before.section).length;
            current = normalized(first(sources[before.section].id) + Math.min(now - 1, Math.round((before.column / columns) * now)));
        } else {
            current = normalized(0);
        }
        show(current);
        update();
    };

    back.addEventListener('click', previous);
    forth.addEventListener('click', next);
    book.addEventListener('keydown', (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) {
            return;
        }
        const action = { ArrowRight: next, PageDown: next, ArrowLeft: previous, PageUp: previous, Home: () => turn(0), End: () => turn(last()) }[event.key];
        if (action) {
            event.preventDefault();
            action();
        }
    });
    stage.addEventListener('click', (event) => {
        const link = event.target instanceof Element ? event.target.closest('[data-flip-to]') : null;
        if (link) {
            event.preventDefault();
            goTo(link.getAttribute('data-flip-to'));
            book.focus({ preventScroll: true });
        }
    });
    // An open content warning needs more pages
    stage.addEventListener('toggle', (event) => {
        const details = event.target;
        const sheet = details instanceof Element ? details.closest('.flip-flow') : null;
        const found = pages[Math.max(0, current)] && sheet ? [current, current + 1].map((number) => pages[number]).filter(Boolean) : [];
        for (const { section } of found) {
            const index = [...sheet.querySelectorAll('details')].indexOf(details);
            const source = sources[section].element.querySelectorAll('details')[index];
            if (source && source.textContent === details.textContent && source.open !== details.open) {
                source.open = details.open;
                layout();
                return;
            }
        }
    }, true);
    let down = null;
    stage.addEventListener('pointerdown', (event) => {
        down = event.isPrimary && event.pointerType !== 'mouse' ? { x: event.clientX, y: event.clientY } : null;
    });
    stage.addEventListener('pointerup', (event) => {
        const moved = down && { x: event.clientX - down.x, y: event.clientY - down.y };
        down = null;
        if (moved && Math.abs(moved.x) > 45 && Math.abs(moved.x) > 1.5 * Math.abs(moved.y)) {
            (moved.x < 0 ? next : previous)();
        }
    });
    stage.addEventListener('pointercancel', () => (down = null));

    let width = 0;
    let timer = 0;
    const observer = new ResizeObserver(() => {
        // The height changes with the bar of the browser on phones: that is no reason to move the text
        if (stage.clientWidth !== width) {
            const isFirst = width === 0;
            width = stage.clientWidth;
            clearTimeout(timer);
            timer = setTimeout(() => layout(isFirst ? start : undefined), isFirst ? 0 : 150);
        }
    });
    observer.observe(stage);
    // Text is wider or narrower with its real font
    document.fonts?.addEventListener('loadingdone', changed);
    function changed() {
        clearTimeout(timer);
        timer = setTimeout(() => layout(pages.length === 0 ? start : undefined), 50);
    }

    // Pictures whose size is only known now
    const unknown = sources.slice(1).flatMap(({ element }) => [...element.querySelectorAll('img')]).filter((image) => !image.closest('aside') && !(image.getAttribute('width') && image.getAttribute('height')) && !image.complete);
    unknown.forEach((image) => image.addEventListener('load', changed));

    return {
        next,
        previous,
        goTo,
        destroy() {
            destroyed = true;
            clearTimeout(timer);
            observer.disconnect();
            unknown.forEach((image) => image.removeEventListener('load', changed));
            document.fonts?.removeEventListener('loadingdone', changed);
            turning?.cancel();
            container.replaceChildren();
        },
    };
}
