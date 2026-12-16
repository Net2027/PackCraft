// PackCraft site generator — کامل و خودکار
// همه‌ی صفحات آرشیو + صفحه‌ی اختصاصی هر مود/پک/شیدر/ویدیو + sitemap.xml + llms.txt را از packs-data.json می‌سازد.
// هر بار که دیتا تغییر کند (پنل ادمین/اپراتور → ربات → commit)، GitHub Actions این اسکریپت را اجرا می‌کند
// تا اعداد، صفحات جدید و جایگاه‌های تبلیغات همیشه به‌روز بمانند.
// Idempotent است و هیچ timestamp ثابتی در خروجی نمی‌گذارد (تا حلقه‌ی Actions بی‌نهایت نشود).
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://packcraft.ir';
const API_BASE = 'https://web-production-b6b4a.up.railway.app';
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs-data.json'), 'utf8'));

// ---------- helpers ----------
function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function cleanName(s) {
  return String(s ?? '').replace(/§./g, ' ').replace(/\s+/g, ' ').replace(/^[!\s]+|[!\s]+$/g, '').trim();
}
const faDigits = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
function testedBadge(item) {
  return item && item.tested
    ? '<span class="tested-badge tested"><i class="ph-fill ph-check-circle"></i> تست شده</span>'
    : '<span class="tested-badge untested"><i class="ph-bold ph-minus-circle"></i> تست نشده</span>';
}
function editions(it) {
  const compat = it.compatibility || '';
  return [
    (it.java || /جاوا|java/i.test(compat)) && 'java',
    (it.bedrock || /بدراک|bedrock/i.test(compat)) && 'bedrock',
  ].filter(Boolean);
}

function badges(cat, it) {
  const edition = it.compatibility || editions(it).map(id => id === 'java' ? 'جاوا' : 'بدراک').join(' و ');
  return [
    cat.id !== 'films' ? testedBadge(it) : '',
    edition ? `<span class="mod-compat-badge">${escapeHtml(edition)}</span>` : '',
  ].join('');
}

function artwork(cat, it, priority = false) {
  const image = it.icon ? `<img src="${escapeHtml(it.icon)}" alt="" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">` : '';
  return `<div class="cover" data-category="${cat.id}">${image}</div>`;
}

function saveButton() {
  return '<button class="save" type="button" aria-label="ذخیره" aria-pressed="false" hidden><span class="bookmark" aria-hidden="true"></span></button>';
}

function slugify(name, idx, taken) {
  let s = cleanName(name)
    .replace(/[§!@#$%^&*()+=\[\]{};:'"\\|,.<>\/?~`؟،«»]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 70)
    .replace(/-+$/g, '');
  if (!s) s = 'item-' + (idx + 1);
  let base = s, i = 2;
  while (taken.has(s)) s = base + '-' + (i++);
  taken.add(s);
  return s;
}
const enc = encodeURIComponent;

// ---------- categories ----------
const CATS = [
  {
    id: 'mods', dir: 'mods', label: 'مودها', labelSingular: 'مود', eyebrow: 'GAME MODS',
    list: data.mods, dlIcon: 'ph-download-simple',
    titleFn: n => `دانلود مود ماینکرفت | ${faDigits(n)} مود جاوا و بدراک | پک کرفت`,
    descFn: n => `دانلود مود ماینکرفت برای جاوا و بدراک — ${faDigits(n)} مود با توضیح فارسی، سازگاری و لینک مستقیم. همراه با راهنمای نصب مود.`,
    h1: 'دانلود مود ماینکرفت',
    leadFn: n => `قابلیت‌های بیشتر، ماجراجویی‌های تازه‌تر؛ ${faDigits(n)} مود برای نسخه‌های جاوا و بدراک با توضیح فارسی و لینک دانلود مستقیم.`,
    itemTitleFn: n => `دانلود مود ${n} ماینکرفت | پک کرفت`,
    itemH1Fn: n => `دانلود مود ${n} ماینکرفت`,
    itemDescFn: (n, d) => `${d || `مود ${n} برای ماینکرفت`} — دانلود مستقیم مود ${n} با توضیح فارسی، وضعیت تست و سازگاری از پک کرفت، مرجع تخصصی ماینکرفت.`.slice(0, 300),
  },
  {
    id: 'packs', dir: 'resource-packs', label: 'ریسورس پک‌ها', labelSingular: 'ریسورس پک', eyebrow: 'RESOURCE PACKS',
    list: data.packs,
    titleFn: n => `دانلود ریسورس پک ماینکرفت | ${faDigits(n)} پک | پک کرفت`,
    descFn: n => `دانلود ریسورس پک و تکسچر پک ماینکرفت برای نسخه‌های جاوا و بدراک — ${faDigits(n)} پک با توضیح فارسی و لینک مستقیم، رایگان از پک کرفت.`,
    h1: 'دانلود ریسورس پک ماینکرفت',
    leadFn: n => `بافت تازه‌ای به دنیایت بده؛ ${faDigits(n)} ریسورس پک برای جاوا و بدراک، با توضیح فارسی و لینک دانلود مستقیم.`,
    itemTitleFn: n => `دانلود ریسورس پک ${n} ماینکرفت | پک کرفت`,
    itemH1Fn: n => `دانلود ریسورس پک ${n} ماینکرفت`,
    itemDescFn: (n, d) => `${d || `ریسورس پک ${n} برای ماینکرفت`} — دانلود مستقیم ریسورس پک ${n} برای نسخه‌های جاوا و بدراک با توضیح فارسی از پک کرفت.`.slice(0, 300),
  },
  {
    id: 'shaders', dir: 'shaders', label: 'شیدرها', labelSingular: 'شیدر', eyebrow: 'SHADERS',
    list: data.shaders, dlIcon: 'ph-download-simple',
    titleFn: n => `دانلود شیدر ماینکرفت | ${faDigits(n)} شیدر | پک کرفت`,
    descFn: n => `دانلود شیدر ماینکرفت برای جاوا و بدراک — ${faDigits(n)} شیدر با توضیح فارسی و لینک مستقیم؛ نور و رنگ تازه برای دنیای بلوکی تو.`,
    h1: 'دانلود شیدر ماینکرفت',
    leadFn: n => `نور و رنگ تازه برای دنیای بلوکی تو؛ ${faDigits(n)} شیدر با توضیح فارسی و لینک دانلود مستقیم.`,
    itemTitleFn: n => `دانلود شیدر ${n} ماینکرفت | پک کرفت`,
    itemH1Fn: n => `دانلود شیدر ${n} ماینکرفت`,
    itemDescFn: (n, d) => `${d || `شیدر ${n} برای ماینکرفت`} — دانلود مستقیم شیدر ${n} با توضیح فارسی و وضعیت تست از پک کرفت.`.slice(0, 300),
  },
  {
    id: 'films', dir: 'videos', label: 'ویدیوها', labelSingular: 'ویدیو', eyebrow: 'WATCH & PLAY',
    list: data.films, dlIcon: 'ph-play-circle',
    titleFn: () => 'ویدیوهای ماینکرفت | آموزش و معرفی مودها | پک کرفت',
    descFn: () => 'تماشای ویدیوهای ماینکرفت پک کرفت: آموزش نصب مود و شیدر، تست و معرفی مودهای ماینکرفت به فارسی در آپارات.',
    h1: 'ویدیوهای ماینکرفت',
    leadFn: () => 'آموزش، الهام و ماجراجویی؛ تست و معرفی مودها و پک‌های ماینکرفت به فارسی.',
    itemTitleFn: n => `${n} | ویدیو ماینکرفت | پک کرفت`,
    itemH1Fn: n => `${n}`,
    itemDescFn: (n, d) => `${d || `ویدیو ${n}`} — تماشای ویدیو ماینکرفت «${n}» در پک کرفت؛ آموزش و معرفی به فارسی.`.slice(0, 300),
  },
];

// پیش‌محاسبه slug برای همه آیتم‌ها
for (const cat of CATS) {
  const taken = new Set();
  cat.items = cat.list.map((it, i) => ({ ...it, _name: cleanName(it.name), _slug: slugify(it.name, i, taken) }));
}

// ---------- shared shell ----------
const THEME_INIT = `<script>(function(){try{var s=localStorage.getItem('packcraft_theme');document.documentElement.setAttribute('data-theme',s==='light'?'light':'dark');}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();</script>`;

const YEKTANET_HEAD = `    <!-- تبلیغات -->
    <script>
        (function () {
            function runYektanet() {
                !function(e,t,n){e.yektanetAnalyticsObject=n,e[n]=e[n]||function(){e[n].q.push(arguments)},e[n].q=e[n].q||[];var a=t.getElementsByTagName("head")[0],r=new Date,c="https://cdn.yektanet.com/superscript/OfKrnJbZ/native-no-data-47945/yn_pub.js?v="+r.getFullYear().toString()+"0"+r.getMonth()+"0"+r.getDate()+"0"+r.getHours(),s=t.createElement("link");s.rel="preload",s.as="script",s.href=c,a.appendChild(s);var l=t.createElement("script");l.async=!0,l.src=c,a.appendChild(l)}(window,document,"yektanet");
            }

            function scheduleYektanet() {
                if ('requestIdleCallback' in window) {
                    requestIdleCallback(runYektanet, { timeout: 2000 });
                } else {
                    setTimeout(runYektanet, 1000);
                }
            }

            if (document.readyState === 'complete') {
                scheduleYektanet();
            } else {
                window.addEventListener('load', scheduleYektanet);
            }
        })();
    </script>`;

const PAGE_JS = `<script>
(function(){
    var t=document.getElementById('theme-toggle');
    if(t)t.addEventListener('click',function(){var d=document.documentElement;var n=d.getAttribute('data-theme')==='light'?'dark':'light';d.setAttribute('data-theme',n);try{localStorage.setItem('packcraft_theme',n);}catch(e){}});
    var h=document.getElementById('site-header'),b=document.getElementById('nav-toggle');
    function setMenu(o){if(h)h.classList.toggle('nav-open',o);if(b){b.setAttribute('aria-expanded',o?'true':'false');var i=b.querySelector('i');if(i)i.className=o?'ph-bold ph-x':'ph-bold ph-list';}}
    window.addEventListener('resize',function(){if(window.innerWidth>1040)setMenu(false);});
    if(b)b.addEventListener('click',function(){setMenu(!h.classList.contains('nav-open'));});
    document.addEventListener('click',function(e){if(h&&h.classList.contains('nav-open')&&!h.contains(e.target))setMenu(false);});
    document.addEventListener('keydown',function(e){if(e.key==='Escape')setMenu(false);});
    var AB='${API_BASE}';
    document.addEventListener('click',function(e){var a=e.target.closest('[data-dl]');if(!a)return;try{fetch(AB+'/api/download-hit/'+a.getAttribute('data-dl')+'/'+encodeURIComponent(a.getAttribute('data-name')),{keepalive:true}).catch(function(){});}catch(x){}});
})();
</script>`;

function navHtml(active) {
  const items = [
    ['/', 'ph-house', 'خانه', active === 'home'],
    ['/resource-packs/', 'ph-package', 'ریسورس‌پک‌ها', active === 'resource-packs'],
    ['/mods/', 'ph-puzzle-piece', 'مودها', active === 'mods'],
    ['/shaders/', 'ph-sparkle', 'شیدرها', active === 'shaders'],
    ['/videos/', 'ph-video-camera', 'ویدیوها', active === 'videos'],
    ['/#guide', 'ph-book-open-text', 'راهنما', false],
    ['/#about', 'ph-users-three', 'درباره ما', false],
    ['/#contact', 'ph-envelope-simple-open', 'تماس', false],
  ];
  return `<header id="site-header">
            <a href="/" class="logo-section" aria-label="پک کرفت — صفحه اصلی">
                <span class="logo-badge">
                    <img src="/assets/brand.webp" alt="پک کرفت">
                </span>
                <span class="brand-text">
                    <span class="brand-name">Pack<b>Craft</b></span>
                </span>
            </a>
            <div class="nav-wrapper" id="nav-wrapper">
                <nav aria-label="ناوبری اصلی">
                    <ul>${items.map(([href, icon, label, act]) => `
                        <li><a href="${href}" class="nav-link${act ? ' active' : ''}"${act ? ' aria-current="page"' : ''}><i class="ph ${icon}" aria-hidden="true"></i><span>${label}</span></a></li>`).join('')}
                    </ul>
                </nav>
            </div>
            <div class="header-actions">
                <button type="button" class="saved-open" aria-label="ذخیره‌شده‌ها" title="ذخیره‌شده‌ها" aria-haspopup="dialog" hidden>
                    <span class="bookmark" aria-hidden="true"></span><span>ذخیره‌شده‌ها</span>
                </button>
                <button id="theme-toggle" class="theme-toggle" type="button" aria-label="تغییر حالت روشن و تاریک" title="حالت روشن / تاریک">
                    <i class="ph-fill ph-sun theme-icon-dark"></i>
                    <i class="ph-fill ph-moon theme-icon-light"></i>
                </button>
                <button id="nav-toggle" class="nav-toggle" type="button" aria-label="باز و بسته کردن منو" aria-expanded="false" aria-controls="nav-wrapper">
                    <i class="ph-bold ph-list"></i>
                </button>
            </div>
        </header>`;
}

const FOOTER_HTML = `<footer>
        <div class="footer-inner">
            <div class="footer-brand">
                <img src="/assets/brand.webp" alt="" loading="lazy">
                <div class="footer-brand-text">
                    <strong>پک کرفت</strong>
                    <span aria-hidden="true">دنیای تو، به سبک تو</span>
                </div>
            </div>
            <nav class="footer-links-quick" aria-label="پیوندهای مفید">
                <a href="/#guide">راهنمای نصب</a>
                <a href="/#about">درباره ما</a>
                <a href="/#contact">تماس با ما</a>
                <a href="https://packcraft.zapier.app/" target="_blank" rel="noopener">پشتیبانی</a>
            </nav>
            <div class="footer-rights">
                تمامی حقوق برای <strong>پک کرفت</strong> محفوظ است - ۱۴۰۵
            </div>
        </div>
    </footer>`;

function pageShell(cfg) {
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl" data-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(cfg.title)}</title>
    <meta name="description" content="${escapeHtml(cfg.description)}">
    <link rel="canonical" href="${cfg.url}">
    <meta name="theme-color" content="#080d17">
    <meta name="theme-color" media="(prefers-color-scheme: light)" content="#f0f5fb">
    <meta property="og:site_name" content="پک کرفت | PackCraft">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="fa_IR">
    <meta property="og:url" content="${cfg.url}">
    <meta property="og:title" content="${escapeHtml(cfg.title)}">
    <meta property="og:description" content="${escapeHtml(cfg.description)}">
    <meta property="og:image" content="${escapeHtml(cfg.image || SITE + '/world.png')}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(cfg.title)}">
    <meta name="twitter:description" content="${escapeHtml(cfg.description)}">
    <meta name="twitter:image" content="${escapeHtml(cfg.image || SITE + '/world.png')}">
    <link rel="icon" type="image/webp" href="/assets/brand.webp">
    <link rel="preload" href="/fonts/vazirmatn-var.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="/style.css?v=valley1">
    <script type="application/ld+json">
    ${cfg.ld.replace(/</g, '\\u003c')}
    </script>
    ${THEME_INIT}
    ${YEKTANET_HEAD}
</head>
<body>
    <a href="#main-content" class="skip-link">رفتن به محتوای اصلی</a>

    <div class="header-shell" id="header-shell">
    ${navHtml(cfg.active)}
    </div>
    <main id="main-content" tabindex="-1">
        ${cfg.content}
        <div class="ad-inline"><div class="yn-bnr" id="ynpos-21391"></div></div>
    </main>
    <div class="ad-strip ad-strip--bottom">
        <div class="yn-bnr" id="ynpos-20084"></div>
    </div>
    ${FOOTER_HTML}
    ${PAGE_JS}
    <script src="/site-client.js?v=valley1" defer></script>
</body>
</html>
`;
}

function writePage(relPath, cfg) {
  const outPath = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, pageShell(cfg));
}

// ---------- 1) hub pages ----------
const cardHref = (cat, it) => `/${cat.dir}/${enc(it._slug)}/`;

function hubCard(cat, it) {
  const href = cardHref(cat, it);
  return `<article class="tile" data-editions="${editions(it).join(' ')}" data-tested="${!!it.tested}" data-featured="${!!it.featured}">
      <a href="${href}" class="tile-link">
        ${artwork(cat, it)}
        <div class="tile-copy">
          <h3 class="entry-name"><bdi>${escapeHtml(it._name)}</bdi></h3>
          <div class="item-badges">${badges(cat, it)}</div>
          ${it.description && it.description !== it.name ? `<p class="pack-item-desc">${escapeHtml(it.description)}</p>` : ''}
          <span class="item-more">${cat.id === 'films' ? 'تماشای ویدیو' : 'مشاهده و دانلود'} <i class="ph ph-arrow-left"></i></span>
        </div>
      </a>
      ${saveButton()}
      ${it.featured ? '<span class="pick"><i class="ph ph-medal"></i> منتخب</span>' : ''}
    </article>`;
}

// The home page and the generated pages share one source of truth for slugs,
// including names containing formatting codes and duplicate titles.
function buildHome() {
  const file = path.join(ROOT, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const index = CATS.flatMap(cat => cat.items.map(it => ({
    title: it._name, category: cat.labelSingular, href: cardHref(cat, it),
    description: it.description || '', edition: it.compatibility || '',
  })));
  const topics = CATS.map(cat => `
    <a class="topic" data-category="${cat.id}" href="/${cat.dir}/">
      <div><h2>${cat.id === 'packs' ? 'ریسورس‌پک‌ها' : cat.label}</h2>
      <span>${faDigits(cat.items.length)} ${cat.id === 'packs' ? 'پک' : cat.labelSingular} <i class="ph ph-arrow-left"></i></span></div>
      <img src="/assets/${cat.id}.svg" width="88" height="88" alt="">
    </a>`).join('');
  const mods = CATS.find(cat => cat.id === 'mods');
  const picks = mods.items.filter(it => it.featured).slice(0, 12);
  const section = `<!-- catalog:start -->
  <nav class="topics" aria-label="دسته‌بندی‌ها">${topics}
  </nav>
  ${picks.length ? `<section aria-labelledby="featured-title">
    <div class="section-heading">
      <h2 id="featured-title"><i class="ph ph-sparkle"></i>مودهای منتخب</h2>
      <div class="rail-actions">
        <a href="/mods/">همهٔ مودها <i class="ph ph-arrow-left"></i></a>
        <button type="button" aria-label="قبلی" data-step="1" hidden><i class="ph ph-arrow-right"></i></button>
        <button type="button" aria-label="بعدی" data-step="-1" hidden><i class="ph ph-arrow-left"></i></button>
      </div>
    </div>
    <div class="rail">${picks.map(it => hubCard(mods, it)).join('\n')}</div>
  </section>` : ''}
  <script type="application/json" id="catalog-index">${JSON.stringify(index).replace(/</g, '\\u003c')}</script>
  <!-- catalog:end -->`;
  const region = /<!-- catalog:start -->[\s\S]*?<!-- catalog:end -->/;
  if (!region.test(html)) throw new Error('Missing catalog markers in index.html');
  fs.writeFileSync(file, html.replace(region, () => section));
}
buildHome();

function itemListLd(name, cat, items) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    'name': name,
    'numberOfItems': items.length,
    'itemListElement': items.map((it, i) => {
      const el = { '@type': 'ListItem', 'position': i + 1, 'name': it._name, 'url': SITE + cardHref(cat, it) };
      if (it.description) el.description = String(it.description).slice(0, 300);
      return el;
    }),
  }, null, 2);
}

for (const cat of CATS) {
  const url = `${SITE}/${cat.dir}/`;
  const content = `<section class="archive" data-category="${cat.id}">
    <div class="catalog-heading">
      <div><div class="page-eyebrow">${cat.eyebrow}</div>
        <h1>${cat.h1}</h1><p>${escapeHtml(cat.leadFn(cat.items.length))}</p>
      </div>
      <img src="/assets/${cat.id}.svg" width="112" height="112" alt="">
    </div>
    <form class="catalog-toolbar" role="search" hidden>
      <label class="site-search-box"><i class="ph ph-magnifying-glass"></i>
        <input type="search" name="q" placeholder="جستجو در ${cat.label}…" aria-label="جستجو در ${cat.label}" autocomplete="off">
      </label>
      ${cat.id === 'films' ? '' : `<select name="edition" aria-label="نسخه بازی">
        <option value="">همه نسخه‌ها</option><option value="java">جاوا</option><option value="bedrock">بدراک</option>
      </select>
      <label class="filter"><input type="checkbox" name="tested">تست شده</label>`}
      ${cat.items.some(it => it.featured) ? '<label class="filter"><input type="checkbox" name="featured">منتخب</label>' : ''}
      <select name="order" aria-label="ترتیب نمایش">
        <option value="">ترتیب پیش‌فرض</option><option value="name">الفبایی</option>
      </select>
      <output aria-live="polite"></output>
    </form>
    <div class="packs-grid">${cat.items.map(it => hubCard(cat, it)).join('\n')}</div>
    <div class="no-results-panel" hidden>
      <h2>نتیجه‌ای پیدا نشد</h2>
      <button type="button" class="clear-filters">پاک کردن فیلترها</button>
    </div>
  </section>`;
  writePage(path.join(cat.dir, 'index.html'), {
    active: cat.dir,
    title: cat.titleFn(cat.items.length),
    description: cat.descFn(cat.items.length),
    url,
    content,
    ld: itemListLd(cat.h1, cat, cat.items),
  });
  console.log(`hub  /${cat.dir}/  (${cat.items.length} items)`);
}

// ---------- 2) item pages ----------
function crumbHtml(cat, name) {
  return `<div class="page-crumb" aria-label="مسیر">
        <a href="/">خانه</a>
        <span class="crumb-sep" aria-hidden="true">‹</span>
        <a href="/${cat.dir}/">${escapeHtml(cat.label)}</a>
        <span class="crumb-sep" aria-hidden="true">‹</span>
        <span class="crumb-here" aria-current="page">${escapeHtml(name)}</span>
    </div>`;
}

function downloadButtons(cat, it) {
  if (cat.id === 'packs') {
    const btn = (href, icon, label, small) => href
      ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener" class="pack-download-btn available" data-dl="packs" data-name="${escapeHtml(it.name)}"><i class="ph-fill ${icon}"></i> ${label}<small>${small}</small></a>`
      : `<div class="pack-download-btn disabled"><i class="ph-fill ${icon}"></i> ${label}<small>در دسترس نیست</small></div>`;
    return `<div class="pack-download-buttons">
                ${btn(it.java, 'ph-cube', 'دانلود جاوا', 'MINECRAFT JAVA EDITION')}
                ${btn(it.bedrock, 'ph-cube-transparent', 'دانلود بدراک', 'MINECRAFT BEDROCK')}
            </div>`;
  }
  if (cat.id === 'films') {
    return it.link
      ? `<a href="${escapeHtml(it.link)}" target="_blank" rel="noopener" class="mod-download-btn available"><i class="ph-fill ph-play-circle"></i> مشاهده فیلم در آپارات</a>`
      : `<div class="mod-download-btn disabled"><i class="ph-fill ph-play-circle"></i> در دسترس نیست</div>`;
  }
  const dlCat = cat.id; // mods | shaders
  return it.file
    ? `<a href="${escapeHtml(it.file)}" target="_blank" rel="noopener" class="mod-download-btn available" data-dl="${dlCat}" data-name="${escapeHtml(it.name)}"><i class="ph-fill ${cat.dlIcon}"></i> دانلود مستقیم</a>`
    : `<div class="mod-download-btn disabled"><i class="ph-fill ${cat.dlIcon}"></i> در دسترس نیست</div>`;
}

function relatedCards(cat, currentIdx) {
  const others = cat.items.filter((_, i) => i !== currentIdx).slice(0, 8);
  if (others.length === 0) return '';
  return `<div class="section-heading"><h2>سایر ${cat.label}</h2><a href="/${cat.dir}/">مشاهده همه <i class="ph ph-arrow-left"></i></a></div>
        <div class="packs-grid">${others.map(it => hubCard(cat, it)).join('\n')}</div>`;
}

function breadcrumbLd(cat, name, url) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      { '@type': 'ListItem', 'position': 1, 'name': 'خانه', 'item': SITE + '/' },
      { '@type': 'ListItem', 'position': 2, 'name': cat.label, 'item': `${SITE}/${cat.dir}/` },
      { '@type': 'ListItem', 'position': 3, 'name': name, 'item': url },
    ],
  }, null, 2);
}

for (const cat of CATS) {
  // پاکسازی صفحات آیتم‌هایی که دیگر در دیتا نیستند
  const catDir = path.join(ROOT, cat.dir);
  if (fs.existsSync(catDir)) {
    for (const e of fs.readdirSync(catDir, { withFileTypes: true })) {
      if (e.isDirectory()) fs.rmSync(path.join(catDir, e.name), { recursive: true, force: true });
    }
  }
  cat.items.forEach((it, idx) => {
    const name = it._name;
    const url = `${SITE}/${cat.dir}/${enc(it._slug)}/`;
    const img = it.icon || null;
    const ldParts = [breadcrumbLd(cat, name, url)];
    if (cat.id !== 'films') {
      ldParts.push(JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        'name': name,
        'description': cat.itemDescFn(name, it.description || ''),
        'url': url,
        ...(img ? { 'image': img } : {}),
        'applicationCategory': 'GameApplication',
        'operatingSystem': cat.id === 'packs' ? 'Minecraft Java, Minecraft Bedrock' : 'Minecraft Java, Minecraft Bedrock',
      }));
    }
    const content = `${crumbHtml(cat, name)}
        <article class="detail-card" data-category="${cat.id}">
            ${artwork(cat, it, true)}
            <div class="detail-body">
              <div class="detail-tools">
                <a href="/${cat.dir}/" class="page-eyebrow">${cat.label}</a>
                ${saveButton()}
              </div>
              <h1>${escapeHtml(cat.itemH1Fn(name))}</h1>
              <div class="item-badges">${badges(cat, it)}${it.featured ? '<span class="featured-badge"><i class="ph ph-medal"></i> انتخاب سردبیر</span>' : ''}</div>
              ${it.description && it.description !== name ? `<p class="pack-item-desc" dir="auto">${escapeHtml(it.description)}</p>` : ''}
              ${downloadButtons(cat, it)}
              <div class="detail-links">
                ${cat.id === 'films' ? '' : '<a href="/#guide"><i class="ph ph-book-open-text"></i> راهنمای نصب</a>'}
                <button type="button" data-share hidden><i class="ph ph-copy"></i> کپی لینک</button>
              </div>
            </div>
        </article>
        ${relatedCards(cat, idx)}`;
    writePage(path.join(cat.dir, it._slug, 'index.html'), {
      active: cat.dir,
      title: cat.itemTitleFn(name),
      description: cat.itemDescFn(name, it.description || ''),
      url,
      image: img ? img : undefined,
      content,
      ld: '[' + ldParts.join(',') + ']',
    });
  });
  console.log(`items  /${cat.dir}/<slug>/  (${cat.items.length} pages)`);
}

// ---------- 3) sitemap ----------
const urls = [{ loc: `${SITE}/`, pr: '1.0', freq: 'daily' }];
for (const cat of CATS) {
  urls.push({ loc: `${SITE}/${cat.dir}/`, pr: '0.9', freq: 'weekly' });
  for (const it of cat.items) {
    urls.push({ loc: `${SITE}/${cat.dir}/${enc(it._slug)}/`, pr: cat.id === 'films' ? '0.5' : '0.7', freq: 'weekly' });
  }
}
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u.loc}</loc><changefreq>${u.freq}</changefreq><priority>${u.pr}</priority></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);
console.log('sitemap.xml with', urls.length, 'URLs');

// ---------- 4) llms.txt ----------
const sections = CATS.map(c => `- [آرشیو ${c.label}](https://packcraft.ir/${c.dir}/): ${faDigits(c.items.length)} ${c.label} با صفحه اختصاصی برای هر آیتم`).join('\n');
const llms = `# PackCraft (پک کرفت)

> مرجع تخصصی فارسی دانلود ریسورس پک، مود، شیدر و محتوای ویدیویی بازی Minecraft برای نسخه‌های Java و Bedrock. وضعیت تست هر فایل در صفحهٔ آن نمایش داده می‌شود.

سایت: ${SITE}/
زبان: فارسی (fa)
برند: PackCraft / پک کرفت

## بخش‌ها

- [صفحه اصلی](${SITE}/): معرفی سایت و دسترسی به همه آرشیوها
${sections}
هر مود، پک و شیدر یک صفحه اختصاصی دارد: ${SITE}/mods/<نام-مود>/

## داده ماشین‌خوان

فهرست کامل و به‌روز همه آیتم‌ها (نام، توضیح فارسی، سازگاری، آیکون) در قالب JSON:
${SITE}/packs-data.json

آمار فعلی: ${faDigits(data.packs.length)} ریسورس پک، ${faDigits(data.mods.length)} مود، ${faDigits(data.shaders.length)} شیدر، ${faDigits(data.films.length)} ویدیو

## راه‌های ارتباطی

- ایمیل و کانال‌های رسمی: آپارات، تلگرام، ایتا، سروش، روبیکا — فهرست کامل در صفحه اصلی سایت.

## نحوه استناد

برای ارجاع به یک مود یا پک خاص، از صفحه اختصاصی همان آیتم استفاده کنید (هر آیتم URL مستقل دارد).
`;
fs.writeFileSync(path.join(ROOT, 'llms.txt'), llms);
console.log('llms.txt updated');

console.log('DONE — همه صفحات ساخته شدند');
