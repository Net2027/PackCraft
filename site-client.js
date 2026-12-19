// Shared, progressively enhanced controls for the public site.
(() => {
    'use strict';

    const one = selector => document.querySelector(selector);
    const all = selector => Array.from(document.querySelectorAll(selector));
    const normalize = text => text.normalize('NFKC').toLowerCase()
        .replace(/ي/g, 'ی').replace(/ك/g, 'ک')
        .replace(/[۰-۹]/g, n => '۰۱۲۳۴۵۶۷۸۹'.indexOf(n))
        .replace(/[\s\u200c\u200d_-]+/g, ' ').trim();


    // Seasonal visual layer (Yalda 1405). The live contest is separately controlled by D1.
    function setupYalda() {
        const start = Date.parse('2026-12-19T00:00:00+03:30');
        const end = Date.parse('2026-12-22T10:00:00+03:30');
        const root = document.documentElement;
        let display = null, promotion = null, heroLink = null, strip = null, timer = null;
        let landscapeWasHidden = null;

        function sprite(name) {
            const icon = document.createElement('span');
            icon.className = 'pc-y-sprite pc-y-' + name;
            icon.setAttribute('aria-hidden', 'true');
            return icon;
        }
        function loadTheme() {
            if (one('#pc-y-enhanced-style')) return;
            const link = document.createElement('link');
            link.id = 'pc-y-enhanced-style';
            link.rel = 'stylesheet';
            link.href = '/yalda-theme.css?v=yalda1405-2';
            document.head.append(link);
        }
        function createPromotion(home) {
            const banner = document.createElement('section');
            banner.id = 'pc-yalda-treasure';
            banner.className = 'pc-y-promo';
            banner.dir = 'rtl';
            banner.setAttribute('aria-labelledby','pc-y-promo-title');
            banner.innerHTML = '<div class="pc-y-promo-copy"><p class="pc-y-promo-kicker"><span aria-hidden="true"></span> جشنواره یلدایی پک‌کرفت · ۲۹ و ۳۰ آذر</p><h2 id="pc-y-promo-title">شکار گنج <em>یلدایی</em></h2><p class="pc-y-promo-intro">سه گنج در دنیای پک‌کرفت، سه فرصت برای پیروزی. آماده‌ای؟</p><div class="pc-y-promo-prizes"><div><small>نقره‌ای</small><strong>۱۵۰ <span>هزار تومان</span></strong></div><div><small>طلایی</small><strong>۲۰۰ <span>هزار تومان</span></strong></div><div><small>افسانه‌ای</small><strong>۳۰۰ <span>هزار تومان</span></strong></div></div><div class="pc-y-promo-actions"><a class="pc-y-promo-action" href="/mods/">کاوش در مودها <span aria-hidden="true">←</span></a><span>شرکت رایگان · گنج افسانه‌ای ممکن است بزرگ‌تر شود</span></div></div><div class="pc-y-promo-visual" aria-hidden="true"><span class="pc-y-moon"></span><span class="pc-y-orbit"></span><span class="pc-y-key"><i></i><b></b><u></u></span><span class="pc-y-star pc-y-star-a">✦</span><span class="pc-y-star pc-y-star-b">✦</span><div class="pc-y-promo-fruit"></div></div>';
            const fruit = banner.querySelector('.pc-y-promo-fruit');
            fruit.append(sprite('watermelon'),sprite('pomegranate'));
            const topics = home.querySelector('.topics');
            const hero = home.querySelector('.hero-scene');
            if (topics) topics.after(banner); else if (hero) hero.after(banner); else home.prepend(banner);
            return banner;
        }
        function enable() {
            if (root.hasAttribute('data-pc-yalda')) return;
            loadTheme();
            root.setAttribute('data-pc-yalda', '');
            // Remove any obsolete fruit-rain nodes; never create moving decorative objects.
            all('.pc-y-rain').forEach(element => element.remove());
            const landscape = one('.hero-scene .landscape');
            if (landscape) {
                display = document.createElement('div');
                display.className = 'pc-y-display pc-y-scene';
                const art = document.createElement('div');
                art.className = 'pc-y-still-life';
                art.setAttribute('aria-hidden', 'true');
                for (const name of ['watermelon', 'pomegranate', 'candle']) art.append(sprite(name));
                const greeting = document.createElement('p');
                greeting.className = 'pc-y-greeting';
                greeting.textContent = 'یلداتون مبارک!';
                display.append(art, greeting);
                landscapeWasHidden = landscape.getAttribute('aria-hidden');
                landscape.removeAttribute('aria-hidden');
                landscape.append(display);
            }
            const home = one('#home.tab-section');
            if (home) {
                promotion = createPromotion(home);
                const heroContent = home.querySelector('.hero-content');
                if (heroContent) {
                    heroLink = document.createElement('a');
                    heroLink.className = 'pc-y-hero-cta';
                    heroLink.href = '#pc-yalda-treasure';
                    heroLink.innerHTML = '<span class="pc-y-hero-mark" aria-hidden="true">✦</span><strong>شکار گنج یلدایی</strong><span class="pc-y-hero-detail">۲۹ و ۳۰ آذر</span><span aria-hidden="true">←</span>';
                    heroContent.prepend(heroLink);
                }
                if (location.hash === '#pc-yalda-treasure') requestAnimationFrame(() => promotion?.scrollIntoView({block:'start'}));
            } else {
                const main = one('main');
                if (main) {
                    strip = document.createElement('aside');
                    strip.className = 'pc-y-strip';
                    strip.dir = 'rtl';
                    strip.setAttribute('aria-label','جشنواره شکار گنج یلدایی');
                    strip.innerHTML = '<span class="pc-y-strip-mark" aria-hidden="true">✦</span><div><strong>شکار گنج یلدایی پک‌کرفت</strong><span>۲۹ و ۳۰ آذر · سه گنج ارزشمند · شرکت رایگان</span></div><a href="/#pc-yalda-treasure">اطلاعات مسابقه <span aria-hidden="true">←</span></a>';
                    main.prepend(strip);
                }
            }
        }
        function disable() {
            root.removeAttribute('data-pc-yalda');
            if (display) {
                const landscape = display.parentElement;
                if (landscape) {
                    if (landscapeWasHidden === null) landscape.removeAttribute('aria-hidden');
                    else landscape.setAttribute('aria-hidden', landscapeWasHidden);
                }
                display.remove(); display = null;
            }
            for (const element of [promotion, heroLink, strip]) element?.remove();
            promotion = heroLink = strip = null;
        }
        function sync() {
            clearTimeout(timer);
            const now = Date.now();
            if (now >= start && now < end) {
                enable();
                timer = setTimeout(sync, Math.min(end - now, 60000));
            } else {
                disable();
                if (now < start) timer = setTimeout(sync, Math.min(start - now, 60000));
            }
        }
        sync();
        window.addEventListener('pageshow', sync);
        document.addEventListener('visibilitychange', sync);
    }

    setupYalda();

    function fallback(image) {
        if (image.matches('.cover img, .card-graphic img')) image.hidden = true;
    }
    document.addEventListener('error', event => {
        if (event.target instanceof HTMLImageElement) fallback(event.target);
    }, true);
    // Keep square icons intact, and fill the frame with wide screenshots.
    all('.cover img, .card-graphic img').forEach(image => {
        function fit() {
            if (!image.naturalWidth) fallback(image);
            else if (image.naturalWidth / image.naturalHeight < 1.25) image.classList.add('square');
        }
        if (image.complete) fit();
        else image.addEventListener('load', fit, {once: true});
    });

    function setupSearch(input) {
        const entries = JSON.parse(one('#catalog-index').textContent).map(item => ({
            ...item,
            name: normalize(item.title),
            text: normalize([item.title, item.description, item.category, item.edition].join(' ')),
        }));
        const panel = one('#hero-search-results');
        let selected = -1;

        function close() {
            panel.hidden = true;
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
            selected = -1;
        }

        function render() {
            const q = normalize(input.value);
            close();
            if (!q) return;
            // Prefer titles to incidental mentions in descriptions.
            const matches = entries.filter(item => item.text.includes(q))
                .sort((a, b) => Number(b.name.includes(q)) - Number(a.name.includes(q)));
            panel.replaceChildren();
            for (const item of matches.slice(0, 20)) {
                const row = document.createElement('a');
                row.id = 'result-' + panel.childElementCount;
                row.href = item.href;
                row.setAttribute('role', 'option');
                row.setAttribute('aria-selected', 'false');
                row.tabIndex = -1;
                const name = document.createElement('bdi');
                const category = document.createElement('small');
                name.textContent = item.title;
                category.textContent = item.category;
                row.append(name, category);
                panel.append(row);
            }
            if (!matches.length) {
                const empty = document.createElement('p');
                empty.textContent = 'چیزی پیدا نشد. یک نام کوتاه‌تر امتحان کن.';
                panel.append(empty);
            }
            panel.hidden = false;
            panel.scrollTop = 0;
            input.setAttribute('aria-expanded', 'true');
        }

        function submit() {
            if (panel.hidden) render();
            const option = panel.querySelectorAll('a')[Math.max(0, selected)];
            if (option && !panel.hidden) option.click();
            else input.focus();
        }

        input.addEventListener('input', render);
        input.addEventListener('focus', render);
        input.addEventListener('click', () => { if (panel.hidden) render(); });
        input.addEventListener('keydown', event => {
            if (event.isComposing) return;
            if (event.key === 'Enter') { event.preventDefault(); submit(); }
            if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); close(); }
            if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            if (panel.hidden) render();
            const options = panel.querySelectorAll('a');
            if (!options.length || panel.hidden) return;
            const delta = event.key === 'ArrowDown' ? 1 : -1;
            options[selected]?.setAttribute('aria-selected', 'false');
            selected = selected < 0 && delta < 0 ? options.length - 1 : (selected + delta + options.length) % options.length;
            options[selected].setAttribute('aria-selected', 'true');
            input.setAttribute('aria-activedescendant', options[selected].id);
            options[selected].scrollIntoView({block: 'nearest', behavior: 'instant'});
        });
        one('.search-go').addEventListener('click', submit);
        all('.quick button').forEach(button => button.addEventListener('click', () => {
            input.value = button.textContent;
            input.focus();
            render();
        }));
        function dismiss(event) {
            if (!event.target.closest('.hero-search, .quick')) close();
        }
        document.addEventListener('click', dismiss);
        document.addEventListener('focusin', dismiss);
    }

    function setupArchive(form) {
        const grid = one('.packs-grid');
        const fields = form.elements;
        const tiles = Array.from(grid.children).map(node => ({
            node, title: node.querySelector('h3').textContent,
            text: normalize([...node.querySelectorAll('h3, .pack-item-desc, .mod-compat-badge')].map(el => el.textContent).join(' ')),
        }));
        const sorted = [...tiles].sort((a,b) => a.title.localeCompare(b.title, 'fa', {numeric: true}));
        let order;
        function refresh() {
            if (order !== fields.order.value) {
                order = fields.order.value;
                if (tiles.length) grid.replaceChildren(...(order ? sorted : tiles).map(item => item.node));
            }
            const q = normalize(fields.q.value);
            const edition = fields.edition?.value;
            let count = 0;
            for (const {node, text} of tiles) {
                const data = node.dataset;
                node.hidden = Boolean(!text.includes(q)
                    || (edition && !data.editions.split(' ').includes(edition))
                    || (fields.tested?.checked && data.tested !== 'true')
                    || (fields.featured?.checked && data.featured !== 'true'));
                if (!node.hidden) count++;
            }
            form.querySelector('output').textContent = count.toLocaleString('fa-IR') + ' نتیجه';
            one('.no-results-panel').hidden = count > 0;
        }
        form.addEventListener('input', refresh);
        form.addEventListener('submit', event => event.preventDefault());
        one('.clear-filters').addEventListener('click', () => {
            form.reset();
            refresh();
            fields.q.focus();
        });
        window.addEventListener('pageshow', refresh);
        form.hidden = false;
        refresh();
    }

    function setupRail(rail) {
        const buttons = all('[data-step]');
        function update() {
            const end = rail.scrollWidth - rail.clientWidth;
            for (const button of buttons) {
                button.hidden = end <= 1;
                button.disabled = button.dataset.step === '1' ? rail.scrollLeft >= -1 : -rail.scrollLeft >= end - 1;
            }
        }
        buttons.forEach(button => button.addEventListener('click', () => {
            const step = rail.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(rail).gap);
            rail.scrollBy({
                left: step * Number(button.dataset.step),
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            });
        }));
        rail.addEventListener('scroll', update, {passive: true});
        new ResizeObserver(update).observe(rail);
        update();
    }

    function setupSaved(open) {
        const key = 'packcraft.saved.v1';
        const dialog = document.createElement('dialog');
        dialog.className = 'saved-dialog';
        dialog.setAttribute('aria-labelledby', 'saved-title');
        dialog.innerHTML = `
            <div class="saved-head"><h2 id="saved-title">ذخیره‌شده‌ها</h2>
              <button type="button" aria-label="بستن" autofocus><i class="ph ph-x"></i></button>
            </div>
            <div class="saved-list"></div>
            <small>این فهرست فقط در همین مرورگر ذخیره می‌شود.</small>`;
        document.body.append(dialog);
        const list = dialog.querySelector('.saved-list');
        const hint = dialog.querySelector('small');
        const close = dialog.querySelector('button');
        const buttons = all('.save').map(button => {
            const tile = button.closest('.tile');
            const path = tile ? tile.querySelector('a').pathname : location.pathname.replace(/index\.html$/, '');
            const title = (tile?.querySelector('h3') || one('h1')).textContent;
            return {button, path, title};
        });
        function read() {
            try {
                const entries = JSON.parse(localStorage.getItem(key) || '[]');
                return new Map(entries.filter(([path, title]) => typeof title === 'string' &&
                    /^\/(mods|videos|shaders|resource-packs)\/[^/]+\/$/.test(path)));
            } catch { return new Map(); }
        }
        let saved = read();
        function render() {
            for (const {button, path, title} of buttons) {
                const label = saved.has(path) ? 'حذف از ذخیره‌شده‌ها' : 'ذخیره';
                button.title = label;
                button.setAttribute('aria-label', label + ' ' + title);
                button.setAttribute('aria-pressed', String(saved.has(path)));
            }
            list.replaceChildren();
            if (!saved.size) {
                const message = document.createElement('p');
                message.textContent = 'هنوز چیزی ذخیره نکردی. برای افزودن، نشانک روی کارت را بزن.';
                list.append(message);
            }
            for (const [path, title] of [...saved].reverse()) {
                const row = document.createElement('div');
                row.className = 'saved-row';
                const link = document.createElement('a');
                link.href = path;
                link.textContent = title;
                const remove = document.createElement('button');
                remove.setAttribute('aria-label', 'حذف ' + title);
                remove.innerHTML = '<i class="ph ph-x"></i>';
                remove.addEventListener('click', () => {
                    toggle(path, title);
                    (list.querySelector('button') || close).focus();
                });
                row.append(link, remove);
                list.append(row);
            }
        }
        function toggle(path, title) {
            if (saved.has(path)) saved.delete(path);
            else saved.set(path, title);
            try { localStorage.setItem(key, JSON.stringify([...saved])); }
            catch { hint.textContent = 'ذخیره‌سازی مرورگر در دسترس نیست. تغییرات فقط تا بستن صفحه می‌ماند.'; }
            render();
        }
        for (const {button, path, title} of buttons) {
            button.hidden = false;
            button.addEventListener('click', () => toggle(path, title));
        }
        close.addEventListener('click', () => dialog.close());
        open.addEventListener('click', () => dialog.showModal());
        dialog.addEventListener('click', event => {
            if (event.target !== dialog) return;
            const box = dialog.getBoundingClientRect();
            if (event.clientX < box.left || event.clientX > box.right ||
                event.clientY < box.top || event.clientY > box.bottom) dialog.close();
        });
        open.hidden = false;
        function sync() { saved = read(); render(); }
        window.addEventListener('storage', event => { if (!event.key || event.key === key) sync(); });
        window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
        render();
    }

    const search = one('#hero-search');
    const form = one('.catalog-toolbar');
    if (search) setupSearch(search);
    if (form) setupArchive(form);
    if (one('.rail')) setupRail(one('.rail'));
    if (one('.saved-open')) setupSaved(one('.saved-open'));
    document.addEventListener('keydown', event => {
        if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || one('dialog[open]')) return;
        if (event.target.closest('input, select, textarea, [contenteditable]')) return;
        const target = one('.active-tab input[type=search], .active-tab #contact-search, .catalog-toolbar input[type=search]');
        if (target) { event.preventDefault(); target.focus(); }
    });
    const share = one('[data-share]');
    if (share && navigator.clipboard) {
        share.hidden = false;
        const label = share.lastChild;
        let timer;
        share.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(location.origin + location.pathname);
                label.textContent = ' لینک کپی شد';
            } catch { label.textContent = ' کپی انجام نشد'; }
            clearTimeout(timer);
            timer = setTimeout(() => { label.textContent = ' کپی لینک'; }, 2500);
        });
    }
})();

// Yalda treasure hunt: load only on the homepage or a modern individual mod page.
// Both public identifiers are in treasure-hunt.js; secrets and treasure locations stay in D1.
(() => {
    const path = location.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '');
    if (!document.querySelector('#home.tab-section') && !/^\/mods\/[^/]+$/.test(path)) return;
    if (location.origin !== 'https://packcraft.ir') return;
    // Keep the winner's receipt available after the Yalda festival ends.
    if (Date.now() >= Date.parse('2026-12-22T10:00:00+03:30')) {
        try { if (!JSON.parse(localStorage.getItem('packcraft_treasure_receipts_v1') || '[]').length) return; }
        catch { return; }
    }
    const script = document.createElement('script');
    script.src = '/treasure-hunt.js?v=yalda1405-2';
    script.defer = true;
    document.head.append(script);
})();
