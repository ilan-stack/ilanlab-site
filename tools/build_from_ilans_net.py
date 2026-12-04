#!/usr/bin/env python3
"""Build ilanlab.dev as a shortened ilans.net: same CSS/JS/fonts, fewer sections."""
import re, shutil, sys
from pathlib import Path

SRC = Path.home() / "ilans.net"
OUT = Path.home() / "ilanlab-site" / "site"
src = (SRC / "index.html").read_text()

def article(key):
    m = re.search(r'<article class="case[^"]*" data-focus="%s">.*?</article>' % re.escape(key), src, re.S)
    if not m: sys.exit("missing case " + key)
    return m.group(0)

mini_starts = [m.start() for m in re.finditer(r'<div class="mini reveal', src)]
grid_end = src.index('</div>\n    </div>\n</section>', mini_starts[-1])
def mini(key):
    for i, s in enumerate(mini_starts):
        head = src[s:s + 200]
        if 'data-focus="%s"' % key in head:
            e = mini_starts[i + 1] if i + 1 < len(mini_starts) else grid_end
            return src[s:e].rstrip()
    sys.exit("missing mini " + key)

def timeline(key, keep_impact=True):
    m = re.search(r'<div class="timeline-item" data-focus="%s">.*?\n            </div>' % key, src, re.S)
    if not m: sys.exit("missing timeline " + key)
    t = m.group(0)
    if not keep_impact:
        t = re.sub(r'\s*<p class="timeline-impact">.*?</p>', '', t, flags=re.S)
    return t

# featured cases, alternating flip
CASES = ["lens", "ai-studio", "tapersafe", "tvbox"]
cases = []
for i, k in enumerate(CASES):
    a = article(k)
    a = re.sub(r'class="case( flip)?', 'class="case' + (' flip' if i % 2 else ''), a, count=1)
    cases.append(a)
MINIS = ["ae-hub", "carscan", "inkforge"]
minis = []
for i, k in enumerate(MINIS):
    m = mini(k)
    m = re.sub(r'style="--i:\d+"', 'style="--i:%d"' % i, m, count=1)
    minis.append(m)

def grab(pattern):
    m = re.search(pattern, src, re.S)
    if not m: sys.exit("missing " + pattern[:40])
    return m.group(0)

hero_h1 = grab(r'<h1>I design AI systems.*?</h1>')
stats = grab(r'<div class="stats-grid reveal">.*?\n            </div>')
about_bio = grab(r'<div class="about-photo-grid reveal">.*?\n            </div>')
wa_svg = grab(r'<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="vertical-align:-2px;margin-inline-end:6px">.*?</svg>')
tg_svg = grab(r'<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.944.*?</svg>')
nav_theme = grab(r'<button class="theme-toggle".*?</button>')
head_theme = grab(r"<script>\(function\(\)\{try\{var t=localStorage.getItem\('theme'\).*?</script>")

timelines = "\n".join(
    [timeline(k) for k in ["sett", "rabin", "playbatch", "bites", "justad"]] +
    [timeline(k, False) for k in ["eyeblaster", "gorni"]])

SUBJ = "Hello%20from%20ilanlab.dev"
html = f'''<!DOCTYPE html>
<html lang="en" class="no-js">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#0b0b0d" id="themeColorMeta">
    {head_theme}
    <title>Ilan Lenzner | Creative Technologist &amp; Design Engineer</title>
    <meta name="description" content="Ilan Lenzner - Creative Technologist &amp; Design Engineer in Tel Aviv. I design and ship AI tools that creative teams use every day.">
    <meta name="author" content="Ilan Lenzner">
    <meta property="og:title" content="Ilan Lenzner | Creative Technologist &amp; Design Engineer">
    <meta property="og:description" content="I design and ship AI tools that creative teams use every day. I think in systems, design in Figma, and ship in code.">
    <meta property="og:image" content="https://ilans.net/images/og-card.png">
    <meta property="og:url" content="https://ilanlab.dev/">
    <meta property="og:type" content="website">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="canonical" href="https://ilanlab.dev/">
    <link rel="icon" type="image/png" sizes="48x48" href="favicon-48.png?v=5">
    <link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png?v=5">
    <link rel="apple-touch-icon" href="apple-touch-icon.png?v=5">
    <script type="application/ld+json">{{"@context":"https://schema.org","@type":"Person","name":"Ilan Lenzner","url":"https://ilanlab.dev/","jobTitle":"Creative Technologist & Design Engineer","sameAs":["https://ilans.net/","https://github.com/ilan-stack","https://www.linkedin.com/in/ilan-lenzner-395ba64/"]}}</script>
    <link rel="preload" href="/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/fonts/instrument-serif-400-italic.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/fonts/jetbrains-mono-var.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="/fonts/fonts.css?v=1">
    <link rel="stylesheet" href="style.css?v=1">
    <style>
    .hero-now .lab-num{{font-family:var(--font-mono,'JetBrains Mono',monospace);font-variant-numeric:tabular-nums}}
    .hero-now[hidden]{{display:none}}
    </style>
</head>
<body>

<a class="skip" href="#work">Skip to work</a>

<canvas id="dotfield" aria-hidden="true"></canvas>
<div class="scroll-progress" id="scrollProgress" aria-hidden="true"></div>

<nav id="nav">
    <div class="container">
        <a href="#" class="nav-logo">ILAN LENZNER<span>.</span></a>
        <div class="nav-right">
            <div class="nav-links" id="navLinks">
                <a href="#work">Work</a>
                <a href="#about">About</a>
                <a href="#experience">Experience</a>
                <a href="https://ilans.net/" target="_blank" rel="noopener">Full portfolio</a>
            </div>
            <a href="mailto:ilan@ilans.net?subject={SUBJ}" class="nav-cta">Contact</a>
            {nav_theme}
            <button class="nav-burger" id="navBurger" aria-label="Menu" aria-expanded="false" aria-controls="navLinks"><span></span><span></span><span></span></button>
        </div>
    </div>
</nav>

<header class="hero">
    <div class="hero-bg"></div>
    <div class="container">
        <div class="hero-content">
            <p class="hero-label">Creative Technologist <span class="dot">·</span> Design Engineer <span class="dot">·</span> <span class="loc">Tel Aviv</span></p>
            {hero_h1}
            <p class="hero-desc">Designer by training, engineer by habit. I build the AI tools creative teams use every day - <strong>100+ people</strong> open them each morning - and the systems underneath them, from autonomous ad pipelines down to the small server this page runs on.</p>
            <div class="hero-links">
                <a href="mailto:ilan@ilans.net?subject={SUBJ}" class="btn btn-primary">Email me</a>
                <a href="https://ilans.net/" class="btn btn-outline" target="_blank" rel="noopener">Full portfolio</a>
                <a href="https://ilans.net/cv/" class="btn btn-outline" target="_blank" rel="noopener">CV</a>
                <span class="hero-minor">or find me on <a href="https://github.com/ilan-stack" target="_blank" rel="noopener">GitHub</a> / <a href="https://www.linkedin.com/in/ilan-lenzner-395ba64/" target="_blank" rel="noopener">LinkedIn</a></span>
            </div>
            <p class="hero-proof">100+ creatives use my tools daily <span class="dot">·</span> 45+ AI production tools shipped <span class="dot">·</span> Live on the App Store</p>
            <p class="hero-now" id="labNow" hidden><span class="now-tag">Live</span>served from a mini PC on my desk, right now at <span class="lab-num" id="labCpu">-</span> CPU and <span class="lab-num" id="labTemp">-</span></p>
        </div>
    </div>
    <a href="#work" class="scroll-hint">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
        <span>Selected work</span>
    </a>
</header>

<main>

<section id="work">
    <div class="container">
        <div class="reveal">
            <p class="section-label"><span class="idx">01</span> Selected work</p>
            <h2 class="section-title">Things I've built.</h2>
        </div>

        {chr(10).join("        " + c for c in cases)}

        <div class="reveal more-head">
            <p class="section-label"><span class="idx">02</span> More projects</p>
        </div>
        <div class="mini-grid stagger">
{chr(10).join("            " + m for m in minis)}
        </div>
        <p class="more-all reveal"><a href="https://ilans.net/#work" target="_blank" rel="noopener" class="link-pill">All projects on ilans.net →</a></p>
    </div>
</section>

<section id="about">
    <div class="container">
        <div class="reveal">
            <p class="section-label"><span class="idx">03</span> About</p>
            <h2 class="section-title">Design meets <em>AI engineering</em>.</h2>
        </div>
        <div class="about-content">
            {about_bio}
            {stats}
        </div>
    </div>
</section>

<section id="experience">
    <div class="container">
        <div class="reveal">
            <p class="section-label"><span class="idx">04</span> Experience</p>
            <h2 class="section-title">Where I've worked.</h2>
        </div>
        <div class="timeline reveal">
{timelines}
        </div>
    </div>
</section>

<section id="contact" class="contact-section">
    <div class="container">
        <div class="reveal">
            <p class="section-label"><span class="idx">05</span> Contact</p>
            <p class="contact-status"><span class="pulse" aria-hidden="true"></span>Taking on projects · Tel Aviv or remote</p>
            <h2 class="contact-title">Let's build something that <em>ships</em>.</h2>
            <p class="cta-tagline">I bridge design, engineering and AI into tools people actually use. A two-line email is enough: tell me what you're building.</p>
            <div class="contact-links">
                <a href="mailto:ilan@ilans.net?subject={SUBJ}" class="btn btn-primary">ilan@ilans.net</a>
                <a href="https://wa.me/972552930661?text=Hi%2C%20I%20came%20from%20ilanlab.dev" class="btn btn-outline" target="_blank" rel="noopener" title="My AI assistant answers right away and passes your message to me">{wa_svg}WhatsApp my AI assistant</a>
                <a href="https://www.linkedin.com/in/ilan-lenzner-395ba64/" class="btn btn-outline" target="_blank" rel="noopener">LinkedIn</a>
                <a href="https://github.com/ilan-stack" class="btn btn-outline" target="_blank" rel="noopener">GitHub</a>
            </div>
            <a href="https://t.me/ilanzner" target="_blank" rel="noopener" class="cta-availability">
                {tg_svg}
                @ilanzner · fastest way to reach me
            </a>
        </div>
    </div>
</section>

</main>

<footer>
    <div class="container">
        <p>© 2026 Ilan Lenzner · Tel Aviv <span class="footer-clock" id="tlvClock" aria-hidden="true"></span> · <a href="https://ilans.net/">ilans.net</a> · <a href="https://github.com/ilan-stack/ilanlab-site" target="_blank" rel="noopener">Source</a></p>
        <p class="footer-sign">Served from a small server on my <em>desk</em>.</p>
    </div>
</footer>

<div class="email-modal" id="emailModal" role="dialog" aria-modal="true" aria-label="Contact options" hidden>
    <div class="email-modal-backdrop" data-close></div>
    <div class="email-modal-card">
        <button class="email-modal-close" aria-label="Close" data-close>&times;</button>
        <p class="email-modal-label">Email me at</p>
        <p class="email-modal-address">ilan@ilans.net</p>
        <div class="email-modal-actions">
            <button class="btn btn-primary" id="copyEmailBtn">Copy address</button>
            <a class="btn btn-outline" href="https://mail.google.com/mail/?view=cm&amp;fs=1&amp;to=ilan@ilans.net&amp;su={SUBJ}" target="_blank" rel="noopener" id="gmailBtn">Open in Gmail</a>
            <a class="btn btn-outline" href="mailto:ilan@ilans.net?subject={SUBJ}" id="mailAppBtn">Mail app</a>
        </div>
        <a class="email-modal-tg" href="https://t.me/ilanzner" target="_blank" rel="noopener">or DM @ilanzner on Telegram →</a>
    </div>
</div>

<script src="main.js?v=1" defer></script>
<script>
/* Live line in the hero: numbers from this box's own monitor (/api/pulse). Hidden if it can't answer. */
(function () {{
    var line = document.getElementById('labNow');
    function load() {{
        fetch('/api/pulse', {{ cache: 'no-store' }}).then(function (r) {{ return r.ok ? r.json() : null; }}).then(function (d) {{
            if (!d || d.cpu_pct == null) return;
            document.getElementById('labCpu').textContent = Math.round(d.cpu_pct) + '%';
            document.getElementById('labTemp').textContent = d.cpu_temp_c != null ? Math.round(d.cpu_temp_c) + '°C' : 'cool';
            line.hidden = false;
        }}).catch(function () {{}});
    }}
    load();
    setInterval(function () {{ if (!document.hidden) load(); }}, 10000);
}})();
</script>
</body>
</html>
'''

# absolutise links that only exist on ilans.net
def fix_rel(m):
    attr, url = m.group(1), m.group(2)
    if re.match(r'(https?:|mailto:|#|/fonts/|images/|videos/|favicon|apple-touch|style\.css|main\.js|/api/)', url):
        return m.group(0)
    return '%s="https://ilans.net/%s"' % (attr, url)
html = re.sub(r'(href)="([^"]+)"', fix_rel, html)

# copy assets the page references
OUT.mkdir(parents=True, exist_ok=True)
refs = set(re.findall(r'(?:src|srcset|data-src|href)="([^"#?]+)', html))
refs |= {"images/rhino-dots.webp", "videos/dnc4.mp4", "videos/ilans-talk.mp4", "videos/bg_video.mp4", "videos/portrait-anim.mp4"}
missing = []
for r in sorted(refs):
    if r.startswith(("http", "mailto", "/api")): continue
    p = SRC / r.lstrip("/")
    if p.is_file():
        dst = OUT / r.lstrip("/")
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dst)
    else:
        missing.append(r)
shutil.copytree(SRC / "fonts", OUT / "fonts", dirs_exist_ok=True)
shutil.copy2(SRC / "style.css", OUT / "style.css")

# main.js, retargeted at this page's sections
js = (SRC / "main.js").read_text()
js, n1 = re.subn(r"var ITEMS = \[.*?\n    \];", """var ITEMS = [
        { l: 'Work',                 k: 'Section', go: function() { jump('#work'); } },
        { l: 'About',                k: 'Section', go: function() { jump('#about'); } },
        { l: 'Experience',           k: 'Section', go: function() { jump('#experience'); } },
        { l: 'Contact',              k: 'Section', go: function() { jump('#contact'); } },
        { l: 'Lens',                 k: 'Project', go: function() { focusCard('lens'); } },
        { l: 'AI Studio',            k: 'Project', go: function() { focusCard('ai-studio'); } },
        { l: 'Downshift',            k: 'Project', go: function() { focusCard('tapersafe'); } },
        { l: 'The TV That Talks Back', k: 'Project', go: function() { focusCard('tvbox'); } },
        { l: 'After Effects Hub',    k: 'Project', go: function() { focusCard('ae-hub'); } },
        { l: 'CarScan AI',           k: 'Project', go: function() { focusCard('carscan'); } },
        { l: 'InkForge',             k: 'Project', go: function() { focusCard('inkforge'); } },
        { l: 'Toggle light / dark',  k: 'Action',  go: function() { var b = document.getElementById('themeToggle'); if (b) b.click(); } },
        { l: 'Email me',             k: 'Action',  go: function() { var a = document.querySelector('.nav-cta'); if (a) a.click(); } },
        { l: 'Full portfolio',       k: 'Action',  go: function() { window.open('https://ilans.net/', '_blank', 'noopener'); } },
        { l: 'GitHub',               k: 'Action',  go: function() { window.open('https://github.com/ilan-stack', '_blank', 'noopener'); } },
        { l: 'LinkedIn',             k: 'Action',  go: function() { window.open('https://www.linkedin.com/in/ilan-lenzner-395ba64/', '_blank', 'noopener'); } }
    ];""", js, count=1, flags=re.S)
js, n2 = re.subn(r"var SECTIONS = \[.*?\];", """var SECTIONS = [
        ['work', '01', 'Work'],
        ['about', '03', 'About'],
        ['experience', '04', 'Experience'],
        ['contact', '05', 'Contact']
    ];""", js, count=1, flags=re.S)
if n1 != 1 or n2 != 1: sys.exit("main.js patch failed %d %d" % (n1, n2))
(OUT / "main.js").write_text(js)
(OUT / "index.html").write_text(html)
print("ok", len(html), "bytes; missing:", missing)
