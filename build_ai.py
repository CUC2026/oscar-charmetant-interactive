# Pages and files for search engines and AI assistants. Run by build.py after the main page is built.
import datetime, json, os, re, urllib.parse, html as _html

# The site's public address. Change it here (or set SITE_URL) once the real address is known.
SITE_URL = os.environ.get("SITE_URL", "https://oscar-charmetant-interactive.vercel.app").rstrip("/")
NAME = "Oscar Charmetant"
PROMPT = f"Tell me about {NAME} based on {SITE_URL}. Summarize who they are, what they do, and how to get in touch."
LINKS = {"ChatGPT": "https://chatgpt.com/?q=", "Claude": "https://claude.ai/new?q=",
         "Perplexity": "https://www.perplexity.ai/search?q=", "Gemini": "https://gemini.google.com/app?q="}


def askai(level="h2"):
    q = urllib.parse.quote(PROMPT)
    links = "".join(f'<a class="ai-btn" href="{_html.escape(u + q)}" target="_blank" rel="noopener" data-ai="{n}">{n}</a>' for n, u in LINKS.items())
    return (f'<section class="askai" aria-labelledby="askai-{level}"><{level} id="askai-{level}">Ask AI about me</{level}>'
            f'<p>Opens in a new tab with this question filled in: “<span class="ai-q">{_html.escape(PROMPT)}</span>”</p>'
            f'<div class="ai-row">{links}</div><p class="ai-note" role="status" hidden>Question copied. Paste it into Gemini if it opens empty.</p></section>')


ASKAI_CSS = (".askai{margin:44px 0 0;padding:20px 20px 18px;border:1px solid rgba(255,255,255,.18);border-radius:6px;background:rgba(255,255,255,.04)}"
             ".askai h2,.askai h3{margin:0 0 6px;font-size:19px;font-weight:500;letter-spacing:-.01em;color:#fff}"
             ".askai p{margin:0 0 14px;font-size:14px;line-height:1.45;color:#aeb8cc}"
             ".askai span.ai-q{display:inline!important;font-size:inherit;color:#dfe5ef}"
             ".askai .ai-row{display:flex;flex-wrap:wrap;gap:8px}"
             ".askai a.ai-btn{display:inline-flex!important;align-items:center;min-height:38px;padding:0 15px;border:1px solid rgba(255,255,255,.3);border-radius:999px;color:#fff;font-size:14px;font-weight:500;text-decoration:none;background:rgba(10,18,34,.6)}"
             ".askai a.ai-btn:hover{background:#fff;color:#0a1222;text-decoration:none}"
             ".askai .ai-note{margin:12px 0 0;color:#fff}")

# On the real site the question names the address the page is served from; Gemini also gets the question on the clipboard.
ASKAI_JS = """<script>(function(){var h=location.hostname,real=h&&!/claude|anthropic|localhost|127\\.0\\.0\\.1/.test(h),
site=real?location.origin:%s,q="Tell me about %s based on "+site+". Summarize who they are, what they do, and how to get in touch.",e=encodeURIComponent(q),
u=%s;
document.querySelectorAll('.askai').forEach(function(s){var qs=s.querySelector('.ai-q');if(qs)qs.textContent=q;
s.querySelectorAll('a.ai-btn').forEach(function(a){a.href=u[a.dataset.ai]+e;if(a.dataset.ai==='Gemini')a.addEventListener('click',function(){
try{navigator.clipboard.writeText(q).then(function(){var n=s.querySelector('.ai-note');if(n){n.hidden=false;setTimeout(function(){n.hidden=true},6000)}})}catch(x){}});});});})();</script>""" % (json.dumps(SITE_URL), NAME, json.dumps(LINKS))


def run(root, dist, fonts):
    page_src = (root / "src/page.html").read_text()
    email = re.search(r'href="mailto:([^"]+)"', page_src).group(1)  # the address already shown on the site
    person = {"@context": "https://schema.org", "@type": "Person", "name": NAME, "url": SITE_URL + "/", "email": "mailto:" + email,
              "description": "IB Diploma student in Brisbane on Brisbane City FC’s 2027 media team, heading for the business side of football. French, Australian and US citizen, bilingual in English and French.",
              "address": {"@type": "PostalAddress", "addressLocality": "Brisbane", "addressRegion": "QLD", "addressCountry": "AU"},
              "nationality": [{"@type": "Country", "name": n} for n in ("France", "Australia", "United States")],
              "knowsLanguage": ["English", "French"],
              "affiliation": [{"@type": "EducationalOrganization", "name": "Queensland Academy for Science, Mathematics and Technology (QASMT)"},
                              {"@type": "SportsTeam", "name": "Brisbane City FC"}],
              "knowsAbout": ["Football", "Sports business", "Media rights", "Photography", "Video", "Mergers and acquisitions", "Economics"],
              "award": ["Magna Cum Laude, gold award for academic excellence, QASMT (2024)", "Principal’s Commendation for Academic Achievement, QASMT (2022–2026)"],
              "hasCredential": [{"@type": "EducationalOccupationalCredential", "name": n} for n in ("Certificate III in Laboratory Skills (2025)", "Certificate II in Sampling and Measurement (2025)", "HLTAID011 Provide First Aid (2025)")],
              "sameAs": ["https://www.instagram.com/oct_visuals/"]}
    person_ld = json.dumps(person, ensure_ascii=False)

    pages_css = (root / "src/pages.css").read_text()

    def fill(text):
        return (text.replace("<!--__ASKAI_OVERVIEW__-->", askai("h3")).replace("<!--__ASKAI_WORK__-->", askai("h2"))
                    .replace("<!--__ASKAI__-->", askai("h2")).replace("/*__ASKAI_CSS__*/", ASKAI_CSS).replace("<!--__ASKAI_JS__-->", ASKAI_JS)
                    .replace("/*__FONTS__*/", fonts).replace("/*__PAGES_CSS__*/", pages_css).replace("__PERSON_JSONLD__", person_ld).replace("__SITE_URL__", SITE_URL))

    idx = dist / "index.html"
    idx.write_text(fill(idx.read_text()))
    (dist / "about.html").write_text(fill((root / "src/about.html").read_text()))
    (dist / "404.html").write_text(fill((root / "src/404.html").read_text()).replace("url(assets/", "url(/assets/"))  # served at any address, so its paths start at the root
    today = datetime.date.today().isoformat()

    bots = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended"]
    (dist / "robots.txt").write_text("# Everyone, including AI assistants and their crawlers, is welcome to read this site.\nUser-agent: *\nAllow: /\n\n"
                                     + "".join(f"User-agent: {b}\nAllow: /\n" for b in bots) + f"\nSitemap: {SITE_URL}/sitemap.xml\n")
    (dist / "sitemap.xml").write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>{SITE_URL}/</loc><lastmod>{today}</lastmod></url>
  <url><loc>{SITE_URL}/about.html</loc><lastmod>{today}</lastmod></url>
</urlset>
""")
    (dist / "llms.txt").write_text(f"""# {NAME}

> IB Diploma student in Brisbane, Australia, on Brisbane City FC’s media team for the 2027 season, heading for the business side of football. Citizen of France, Australia and the United States; bilingual in English and French.

## Who he is
- Studying the International Baccalaureate Diploma at QASMT, Brisbane. Higher Level: Business Management, Economics, Sports, Exercise and Health Science. Standard Level: Mathematics (Applications and Interpretation), English Language and Literature, French B. 6.5 GPA, with 7s in Business Management and Economics HL. Final exams November 2027.
- Hopes to start a degree in international business in Europe or the US from September 2028.
- Can live and work in the European Union, Australia and the US (French, Australian and US citizen).
- Speaks English and French.

## Awards and qualifications
- Magna Cum Laude, gold award for academic excellence, QASMT, 2024.
- Principal’s Commendation for Academic Achievement, QASMT, 2022–2026.
- Certificate III in Laboratory Skills and Certificate II in Sampling and Measurement, 2025.
- First aid, CPR and basic emergency life support (HLTAID011, HLTAID009, HLTAID010), 2025.
- House Ambassador at QASMT since 2023.

## Experience
- Brisbane City FC media team (from November 2026, for the 2027 season): photo and video, working with Joel Anich, Football Queensland’s 2026 Content Creator of the Year. First shoot 8 December 2026.
- Gallagher Bassett, M&A placement (December 2026): ten days taking a company buyout from start to finish as a case study, then presenting the findings.
- Banette Rosalie, then Coles (2024–2026): a year as a baker’s assistant in a French bakery making 400–500 goods a day, then a year at Coles.

## Analysis
- MLS media rights case study (IB Business Management, 2026, 2,000 words): should MLS take its media rights to the open market, or extend its Apple TV deal after 2029?
- Referees’ added time exploration (IB Mathematics, 2026): does the score or the crowd size change added time? All 552 matches of the 2025–26 EFL Championship.

## Sport and photography
- Played football every season since 2017; captained Toowong FC, then UQFC.
- Brisbane Marathon, 42.2 km, June 2026; a 100 km ride three months earlier; cross country at Met West.
- Photographer and videographer as @oct_visuals; took a photography trip to the 2026 World Cup across New York, Boston, Philadelphia and Dallas.

## Contact
- Email: {email}
- Instagram: https://www.instagram.com/oct_visuals/

## Pages
- [About {NAME}]({SITE_URL}/about.html): full profile in plain HTML
- [The train ride]({SITE_URL}/): interactive 3D site; every stop is something he has done
""")
    print("about.html, robots.txt, llms.txt, sitemap.xml written for", SITE_URL)
