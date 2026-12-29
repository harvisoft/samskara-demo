// Everything here is an addition: without this script the menu is open, the slides scroll and all content is visible.
document.documentElement.classList.add('js');

/** The arrows in the menu open the pages below a page. Pointing at it works without a script */
function submenus() {
    const wide = matchMedia('(min-width: 992px)');
    document.querySelectorAll('.has-sub').forEach((item) => {
        const button = item.querySelector('.sub-toggle');
        const toggle = (open) => {
            item.classList.toggle('open', open);
            button.setAttribute('aria-expanded', String(open));
        };
        button.addEventListener('click', () => toggle(!item.classList.contains('open')));
        item.addEventListener('mouseleave', () => item.classList.remove('dismissed'));
        document.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape' || event.defaultPrevented || !wide.matches) {
                return;
            }
            if (item.contains(document.activeElement) && item.classList.contains('open')) {
                button.focus();
            }
            toggle(false);
            // Also when it is only open because the pointer is there
            item.classList.toggle('dismissed', item.matches(':hover'));
        });
        // On wide screens it covers the page: leaving it closes it
        item.addEventListener('focusout', (event) => wide.matches && event.relatedTarget && !item.contains(event.relatedTarget) && toggle(false));
        document.addEventListener('click', ({ target }) => wide.matches && !item.contains(target) && toggle(false));
    });
}

/** The menu button on small screens */
function menu() {
    const button = document.querySelector('#mainMenu-trigger button');
    const list = document.getElementById('mainMenu');
    if (!button || !list) {
        return;
    }
    const toggle = (open) => {
        document.body.classList.toggle('mainMenu-open', open);
        list.classList.toggle('menu-animate', open);
        button.classList.toggle('toggle-active', open);
        button.setAttribute('aria-expanded', String(open));
        if (open) {
            document.body.classList.remove('search-open');
        }
    };
    submenus();
    button.addEventListener('click', () => toggle(button.getAttribute('aria-expanded') !== 'true'));
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
            toggle(false);
            button.focus();
        }
    });
}

/** The small pictures in the header choose the large one, which opens through the logo */
function scenes() {
    const box = document.querySelector('.scene-buttons');
    if (!box) {
        return;
    }
    const pictures = [...document.querySelectorAll('.scene')];
    const buttons = [...box.querySelectorAll('button')];
    buttons.forEach((button, index) => button.addEventListener('click', async () => {
        if (button.getAttribute('aria-pressed') === 'true') {
            return;
        }
        buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
        const image = pictures[index].querySelector('img');
        image.loading = 'eager';
        await image.decode().catch(() => {});
        // Another one was chosen while this one was loading
        if (button.getAttribute('aria-pressed') !== 'true') {
            return;
        }
        pictures.forEach((picture, number) => {
            // The old picture stays below until the new one covers it
            picture.classList.toggle('leaving', number !== index && picture.classList.contains('active'));
            picture.classList.toggle('active', number === index);
        });
    }));
    box.hidden = false;
}

/** Posts of Instagram: the frame is created by a click, for this one post only */
function instagram() {
    const frames = new Map();
    document.querySelectorAll('.instagram-post').forEach((post) => {
        const button = post.querySelector('button');
        const id = post.querySelector('a').href.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(?:p|reel)\/([\w-]+)/)?.[1];
        button.hidden = id === undefined;
        button.addEventListener('click', () => {
            const frame = document.createElement('iframe');
            frame.src = `https://www.instagram.com/p/${id}/embed/`;
            frame.title = post.dataset.title;
            frame.allow = 'fullscreen; encrypted-media; picture-in-picture';
            frame.referrerPolicy = 'strict-origin-when-cross-origin';
            post.classList.add('is-open');
            post.append(frame);
            frames.set(frame.contentWindow, frame);
            frame.focus();
        });
    });
    // Instagram tells how high its post is
    window.addEventListener('message', ({ origin, source, data }) => {
        const frame = frames.get(source);
        if (origin !== 'https://www.instagram.com' || !frame) {
            return;
        }
        try {
            const { type, details } = JSON.parse(data);
            if (type === 'MEASURE' && details.height > 200 && details.height < 2000) {
                frame.style.height = `${details.height}px`;
            }
        } catch {
            // Another message of Instagram
        }
    });
}

/** Buttons and position for the slides in the header banner. They never move on their own. */
function stage() {
    const track = document.querySelector('.stage-track');
    const controls = document.querySelector('.stage-controls');
    const slides = [...document.querySelectorAll('.slide')];
    if (!track || !controls || slides.length < 2) {
        return;
    }
    const position = controls.querySelector('.stage-position');
    const buttons = [...controls.querySelectorAll('button')];
    const left = (slide) => slide.getBoundingClientRect().left - slides[0].getBoundingClientRect().left;
    const last = () => track.scrollWidth - track.clientWidth;
    const current = () => {
        // At the end several slides are visible: the last one counts
        if (track.scrollLeft >= last() - 2) {
            return slides.length - 1;
        }
        const distances = slides.map((slide) => Math.abs(left(slide) - track.scrollLeft));
        return distances.indexOf(Math.min(...distances));
    };
    const update = () => {
        const text = `${current() + 1} / ${slides.length}`;
        if (position.textContent !== text) {
            position.textContent = text;
        }
        // Not "disabled": the button would lose the focus
        buttons[0].setAttribute('aria-disabled', String(track.scrollLeft <= 2));
        buttons[1].setAttribute('aria-disabled', String(track.scrollLeft >= last() - 2));
    };
    let waiting = 0;
    const later = () => {
        clearTimeout(waiting);
        waiting = setTimeout(update, 80);
    };
    const step = (direction) => {
        const width = left(slides[1]);
        track.scrollTo({ left: (Math.round(track.scrollLeft / width) + direction) * width });
    };
    buttons.forEach((button) => button.addEventListener('click', () => step(Number(button.dataset.step))));
    track.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later, { passive: true });
    controls.hidden = false;
    update();
}

/** "in 5 days" next to the date of an event */
function countdowns() {
    const words = new Intl.RelativeTimeFormat(document.documentElement.lang || 'en', { numeric: 'auto' });
    const today = new Date().setHours(0, 0, 0, 0);
    document.querySelectorAll('[data-date]').forEach((element) => {
        const days = Math.round((new Date(`${element.dataset.date}T00:00`).getTime() - today) / 86400000);
        if (days >= 0) {
            element.textContent = days > 60 ? words.format(Math.round(days / 30), 'month') : words.format(days, 'day');
        }
    });
}

/**
 * Content below the first screen slides in when it is reached. It is only animated, never hidden by a style: nothing
 * stays invisible when a script fails, on paper or for search engines.
 */
function reveal() {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }
    const elements = document.querySelectorAll('.page-content :is(h2, .post-item, .event-list > li, .ce-bodytext, .ce-gallery figure, .more, .card, .form-element, .gallery-photos img, .other-clubs a), .photos a, .around a, .call-to-action, #footer .widget');
    const observer = new IntersectionObserver((entries) => {
        entries.filter((entry) => entry.isIntersecting).forEach((entry, index) => {
            observer.unobserve(entry.target);
            entry.target.animate(
                [{ opacity: 0, transform: 'translateY(2rem)' }, { opacity: 1, transform: 'none' }],
                { duration: 650, delay: Math.min(index, 5) * 80, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' },
            );
        });
    });
    elements.forEach((element) => {
        if (element.getBoundingClientRect().top > window.innerHeight) {
            observer.observe(element);
        }
    });
}

const CONSENT = 'samskara-consent';
// Raise it when a new purpose is added: everybody is asked again
const CONSENT_VERSION = 1;
const CONSENT_DAYS = 365;

/** Lists beside a text or the search results: closed on small screens */
function folds() {
    const wide = matchMedia('(min-width: 992px)');
    const fold = () => document.querySelectorAll('details.folds').forEach((details) => { details.open = wide.matches; });
    fold();
    wide.addEventListener('change', fold);
}

/** Examples write themselves into the empty search field, once and in less than five seconds. Then the normal text is back */
function typing(input) {
    const text = input.placeholder;
    // Screen readers get the text that does not change
    input.setAttribute('aria-description', text);
    let waiting = 0;
    const stop = () => {
        clearTimeout(waiting);
        input.placeholder = text;
    };
    const start = () => {
        stop();
        if (input.value || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }
        const steps = input.dataset.examples.split('|').flatMap((example) => {
            const letters = [...example];
            const parts = letters.map((_, index) => letters.slice(0, index + 1).join(''));
            return [
                ...parts.map((part, index) => [part, index === parts.length - 1 ? 750 : 50]),
                ...parts.slice(0, -1).reverse().map((part) => [part, 18]),
            ];
        });
        const next = () => {
            const step = steps.shift();
            if (!step) {
                stop();
                return;
            }
            input.placeholder = `${step[0]}|`;
            waiting = setTimeout(next, step[1]);
        };
        // The bar slides in first
        waiting = setTimeout(next, 300);
    };
    input.addEventListener('input', stop);
    return { start, stop };
}

/** The search icon opens a bar in the header. On the search page it leads to the form there. */
function searchBar() {
    const icon = document.getElementById('search-open');
    const bar = document.getElementById('search-bar');
    if (!icon || !bar) {
        return;
    }
    const input = bar.querySelector('input[type=search]');
    const examples = typing(input);
    const isOpen = () => document.body.classList.contains('search-open');
    const toggle = (open) => {
        document.body.classList.toggle('search-open', open);
        icon.setAttribute('aria-expanded', String(open));
        if (open) {
            input.focus();
            input.select();
            examples.start();
        } else {
            examples.stop();
        }
    };
    const onPage = document.getElementById('search-words');
    icon.setAttribute('role', 'button');
    if (!onPage) {
        icon.setAttribute('aria-controls', 'search-bar');
        icon.setAttribute('aria-expanded', 'false');
    }
    const act = (event) => {
        // A new tab or window stays possible
        if (event.metaKey || event.ctrlKey || event.shiftKey) {
            return;
        }
        event.preventDefault();
        if (onPage) {
            onPage.focus();
            onPage.select();
        } else {
            toggle(!isOpen());
        }
    };
    icon.addEventListener('click', act);
    icon.addEventListener('keydown', (event) => event.key === ' ' && act(event));
    document.querySelector('.search-backdrop').addEventListener('click', () => toggle(false));
    document.addEventListener('keydown', (event) => {
        // The first Escape closes the suggestions
        if (event.key === 'Escape' && isOpen() && !event.defaultPrevented) {
            toggle(false);
            icon.focus();
        }
    });
    // Leaving the bar with the keyboard closes it
    bar.addEventListener('focusout', (event) => {
        if (event.relatedTarget && !bar.contains(event.relatedTarget) && event.relatedTarget !== icon) {
            toggle(false);
        }
    });
}

/** Suggestions below a search form: the first results while typing */
function suggestions(form) {
    const input = form.querySelector('input[type=search]');
    const list = form.querySelector('.suggestions');
    const status = form.querySelector('[role=status]');
    let waiting = 0;
    let request = null;
    let chosen = -1;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-expanded', 'false');

    const element = (name, className, text = '') => Object.assign(document.createElement(name), { className, textContent: text });
    const choose = (index) => {
        const options = [...list.children];
        chosen = index;
        options.forEach((option, number) => option.setAttribute('aria-selected', String(number === index)));
        if (options[index]) {
            input.setAttribute('aria-activedescendant', options[index].id);
            options[index].scrollIntoView({ block: 'nearest' });
        } else {
            input.removeAttribute('aria-activedescendant');
        }
    };
    const close = () => {
        clearTimeout(waiting);
        request?.abort();
        list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        form.classList.remove('is-loading');
        choose(-1);
    };
    /** The words one typed are bold in the title */
    const title = (text, words) => {
        const box = element('span', 'suggestion-title');
        const pattern = words.trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
        text.split(new RegExp(`(${pattern})`, 'giu')).forEach((part, index) => box.append(index % 2 ? element('strong', '', part) : part));
        box.lang = /\p{Script=Malayalam}/u.test(text) ? 'ml' : 'en';
        return box;
    };
    const option = (url, className) => {
        const link = element('a', className);
        link.href = url;
        link.id = `${list.id}-${list.children.length}`;
        link.tabIndex = -1;
        link.setAttribute('role', 'option');
        link.setAttribute('aria-selected', 'false');
        list.append(link);
        return link;
    };
    const show = ({ count, items }, words) => {
        list.replaceChildren();
        choose(-1);
        items.forEach((item) => {
            const text = element('span', 'suggestion-text');
            text.append(title(item.title, words), element('span', 'suggestion-info', item.info));
            option(item.url, 'suggestion').append(element('span', 'type-badge', item.type), ' ', text);
        });
        if (count > items.length) {
            const all = new URL(form.action);
            new FormData(form).forEach((value, key) => all.searchParams.append(key, value));
            option(all.href, 'suggestion-all').textContent = form.dataset.all.replace('%d', count);
        }
        status.textContent = items.length ? form.dataset.count.replace('%d', items.length) : form.dataset.none;
        // The message is for everybody, but it is not an option to choose
        form.classList.toggle('finds-nothing', items.length === 0);
        list.hidden = items.length === 0;
        input.setAttribute('aria-expanded', String(!list.hidden));
    };
    const load = async () => {
        const words = input.value.trim();
        request?.abort();
        const current = request = new AbortController();
        const url = new URL(form.dataset.suggestions, location.href);
        url.searchParams.set('tx_indexedsearch_pi2[action]', 'search');
        url.searchParams.set('tx_indexedsearch_pi2[search][sword]', words);
        form.classList.add('is-loading');
        try {
            const response = await fetch(url, { signal: current.signal });
            if (!response.ok) {
                throw new Error(String(response.status));
            }
            const found = await response.json();
            if (current === request && document.activeElement === input) {
                show(found, words);
            }
        } catch {
            // Aborted, or without a connection: the form still works without suggestions
        } finally {
            if (current === request) {
                form.classList.remove('is-loading');
            }
        }
    };
    input.addEventListener('input', () => {
        close();
        form.classList.remove('finds-nothing');
        if (input.value.trim().length >= 2) {
            waiting = setTimeout(load, 220);
        }
    });
    input.addEventListener('keydown', (event) => {
        const last = list.children.length - 1;
        if (list.hidden) {
            return;
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            // One step before the first suggestion is the input itself
            const next = chosen + (event.key === 'ArrowDown' ? 1 : -1);
            choose(next > last ? -1 : next < -1 ? last : next);
        } else if (event.key === 'Enter' && chosen >= 0) {
            event.preventDefault();
            list.children[chosen].click();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            close();
        }
    });
    form.addEventListener('focusout', (event) => !form.contains(event.relatedTarget) && close());
    // Without this the input loses the focus, and the list is gone before the click
    list.addEventListener('mousedown', (event) => event.preventDefault());
}

/** Pictures of a news open in a layer: swipe, buttons or arrow keys lead to the next one */
function photos() {
    const links = [...document.querySelectorAll('a.photo')];
    const labels = document.getElementById('photo-labels')?.dataset;
    if (links.length === 0 || !labels || !('HTMLDialogElement' in window)) {
        return;
    }
    const element = (name, className) => Object.assign(document.createElement(name), { className });
    const button = (name, path) => {
        const box = element('button', `lightbox-${name}`);
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        Object.entries({ viewBox: '0 0 24 24', width: 24, height: 24, 'aria-hidden': 'true' }).forEach(([key, value]) => icon.setAttribute(key, value));
        line.setAttribute('d', path);
        icon.append(line);
        box.type = 'button';
        box.setAttribute('aria-label', labels[name]);
        box.append(icon);
        return box;
    };
    const dialog = element('dialog', 'lightbox');
    const track = element('div', 'lightbox-track');
    const position = element('p', 'lightbox-position');
    const [close, previous, next] = [button('close', 'M5 5l14 14M19 5l-14 14'), button('previous', 'M15 4l-8 8l8 8'), button('next', 'M9 4l8 8l-8 8')];
    dialog.setAttribute('aria-label', labels.title);
    position.setAttribute('role', 'status');
    // Can be scrolled with the keyboard
    track.tabIndex = 0;
    track.setAttribute('role', 'group');
    track.setAttribute('aria-label', labels.title);
    dialog.append(close, track, ...(links.length > 1 ? [previous, next, position] : []));
    document.body.append(dialog);

    const last = links.length - 1;
    const current = () => Math.round(track.scrollLeft / track.clientWidth);
    const update = () => {
        const text = `${current() + 1} / ${links.length}`;
        if (position.textContent !== text) {
            position.textContent = text;
        }
        // Not "disabled": the button would lose the focus
        previous.setAttribute('aria-disabled', String(current() === 0));
        next.setAttribute('aria-disabled', String(current() === last));
    };
    const show = (index, behavior = 'auto') => track.scrollTo({ left: Math.min(Math.max(index, 0), last) * track.clientWidth, behavior });
    const open = (index) => {
        // The large pictures are loaded only now
        if (track.children.length === 0) {
            links.forEach((link) => {
                const box = element('div', '');
                const picture = element('img', '');
                picture.loading = 'lazy';
                picture.alt = link.querySelector('img').alt;
                picture.src = link.href;
                box.append(picture);
                track.append(box);
            });
        }
        dialog.showModal();
        show(index, 'instant');
        update();
    };
    links.forEach((link, index) => link.addEventListener('click', (event) => {
        // A new tab or window stays possible
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey) {
            event.preventDefault();
            open(index);
        }
    }));
    let waiting = 0;
    track.addEventListener('scroll', () => {
        clearTimeout(waiting);
        waiting = setTimeout(update, 80);
    }, { passive: true });
    previous.addEventListener('click', () => show(current() - 1));
    next.addEventListener('click', () => show(current() + 1));
    close.addEventListener('click', () => dialog.close());
    // Beside the picture
    track.addEventListener('click', ({ target }) => target.tagName !== 'IMG' && dialog.close());
    dialog.addEventListener('keydown', (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (step) {
            event.preventDefault();
            show(current() + step);
        }
    });
    // Back to the picture one looked at last
    dialog.addEventListener('close', () => links[Number.parseInt(position.textContent, 10) - 1]?.focus());
}

/** Buttons to share a news that need the script */
function share() {
    const box = document.querySelector('.share');
    if (!box) {
        return;
    }
    const { url, title } = box.dataset;
    const offer = (name, possible, act) => {
        const button = box.querySelector(`[data-share=${name}]`);
        button.closest('li').hidden = !possible;
        button.addEventListener('click', () => act(button));
    };
    offer('copy', navigator.clipboard !== undefined, async (button) => {
        await navigator.clipboard.writeText(url);
        const text = button.querySelector('span');
        const status = box.querySelector('[role=status]');
        const before = text.dataset.before ??= text.textContent;
        text.textContent = status.textContent = button.dataset.done;
        setTimeout(() => { text.textContent = before; status.textContent = ''; }, 2500);
    });
    // Closing the menu of the phone without a choice is not an error
    offer('more', navigator.share !== undefined, () => navigator.share({ title, url }).catch(() => {}));
}

/** List of contents of a long text: marks the section one is reading */
function contents() {
    const details = document.querySelector('.contents details');
    if (!details) {
        return;
    }
    const links = [...details.querySelectorAll('a')];
    const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
    const mark = () => {
        const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
        // The last section that has reached the upper third of the screen
        const current = atEnd ? links.length - 1 : sections.findLastIndex((section) => section?.getBoundingClientRect().top < innerHeight / 3);
        links.forEach((link, index) => (index === Math.max(current, 0) ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
    };
    let waiting = false;
    addEventListener('scroll', () => {
        if (!waiting) {
            waiting = true;
            requestAnimationFrame(() => { waiting = false; mark(); });
        }
    }, { passive: true });
    mark();
}

/** The saved answer of the cookie bar, or null: not asked yet, too old, or the storage is blocked */
function savedConsent() {
    try {
        const saved = JSON.parse(localStorage.getItem(CONSENT));
        if (saved?.version === CONSENT_VERSION && Date.now() - Date.parse(saved.date) < CONSENT_DAYS * 86400000) {
            return saved;
        }
        localStorage.removeItem(CONSENT);
    } catch {
        // Not readable: ask again
    }
    return null;
}

/** The cookie bar, and YouTube videos that wait for the consent */
function consent() {
    const bar = document.getElementById('consent');
    const settings = document.getElementById('consent-open');
    if (!bar || !settings) {
        return;
    }
    const show = (open) => {
        bar.hidden = !open;
        // Keeps the bar from covering what the keyboard focuses
        document.documentElement.classList.toggle('consent-asks', open);
    };
    const videos = [...document.querySelectorAll('.video')].map(video);
    const apply = (allowed) => videos.forEach((toggle) => toggle(allowed));

    bar.addEventListener('click', ({ target }) => {
        const choice = target.closest('[data-videos]')?.dataset.videos;
        if (choice === undefined) {
            return;
        }
        try {
            localStorage.setItem(CONSENT, JSON.stringify({ version: CONSENT_VERSION, date: new Date().toISOString(), videos: choice === '1' }));
        } catch {
            // Storage blocked: the answer counts for this page
        }
        const reopened = bar.dataset.reopened === '1';
        show(false);
        apply(choice === '1');
        if (reopened) {
            settings.focus();
        }
    });
    settings.hidden = false;
    settings.addEventListener('click', () => {
        bar.dataset.reopened = '1';
        // Shows the answer that is saved now
        const current = savedConsent();
        bar.querySelectorAll('[data-videos]').forEach((choice) => choice.setAttribute('aria-pressed', String(current !== null && current.videos === (choice.dataset.videos === '1'))));
        show(true);
        document.getElementById('consent-title').focus();
    });

    const saved = savedConsent();
    show(saved === null);
    apply(saved?.videos === true);
}

/** Returns a function that loads the video, or removes it and shows the notice again */
function video(box) {
    const notice = box.querySelector('.video-notice');
    const button = notice.querySelector('button');
    const id = notice.querySelector('a').href.match(/^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?![\w-])/)?.[1];
    const toggle = (allowed) => {
        const player = box.querySelector('iframe');
        notice.hidden = allowed && id !== undefined;
        if (!notice.hidden) {
            player?.remove();
        } else if (!player) {
            const frame = document.createElement('iframe');
            frame.src = `https://www.youtube-nocookie.com/embed/${id}`;
            frame.title = box.dataset.title;
            frame.allow = 'fullscreen; picture-in-picture';
            frame.loading = 'lazy';
            // YouTube refuses to play without the address of the website
            frame.referrerPolicy = 'strict-origin-when-cross-origin';
            box.append(frame);
        }
    };
    button.hidden = id === undefined;
    // Agrees to this one video only
    button.addEventListener('click', () => {
        toggle(true);
        box.querySelector('iframe').focus();
    });
    return toggle;
}

document.addEventListener('DOMContentLoaded', () => [menu, scenes, instagram, stage, countdowns, reveal, folds, contents, searchBar, photos, share, consent].forEach((start) => start()));
document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('.search-form').forEach(suggestions));
