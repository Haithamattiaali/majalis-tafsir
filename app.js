(() => {
  const $ = s => document.querySelector(s);
  const LAYERS = [["analysis", "التحليل المرئي"], ["majlis", "المجلس"], ["dialogue", "بيني وبين القرآن"], ["kids", "للطفل"], ["governance", "الحوكمة"]];
  const VOICED = ["analysis", "majlis", "dialogue"];
  const TAGS = {quran: "قرآن", sunnah: "سنة وسلف", lugha: "لغة", tadabbur: "تدبّر", ilm: "علم"};
  const AR = n => String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const rich = s => esc(s).replace(/﴿([^﴾]*)﴾/g, '<span class="q">﴿$1﴾</span>');
  const paras = s => String(s ?? "").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${rich(p)}</p>`).join("");
  const cache = {};
  const get = async f => cache[f] ??= fetch("data/" + f, {cache: "no-cache"}).then(r => r.ok ? r.json() : null).catch(() => null);
  const store = {get: (k, d) => { try { return JSON.parse(localStorage.getItem("mt:" + k)) ?? d } catch { return d } },
                 set: (k, v) => { try { localStorage.setItem("mt:" + k, JSON.stringify(v)) } catch {} }};

  // settings
  let fs = store.get("fs", 1.12);
  const applyFs = () => document.documentElement.style.setProperty("--fs", fs + "rem");
  applyFs();
  const th = store.get("theme", null);
  if (th) document.documentElement.dataset.theme = th;
  document.querySelectorAll("[data-font]").forEach(b => b.onclick = () => {
    fs = Math.min(1.6, Math.max(.9, +(fs + .06 * b.dataset.font).toFixed(2))); applyFs(); store.set("fs", fs) });
  $("#theme").onclick = () => {
    const dark = document.documentElement.dataset.theme === "dark" ||
      (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "light" : "dark"; store.set("theme", dark ? "light" : "dark") };
  let voice = store.get("voice", "fusha");
  document.querySelectorAll("[data-voice]").forEach(b => b.onclick = () => { voice = b.dataset.voice; store.set("voice", voice); route() });
  const sheet = open => { $("#sheet").hidden = $("#scrim").hidden = !open };
  $("#menu").onclick = () => sheet(true);
  $("#scrim").onclick = () => sheet(false);
  $("#toc").onclick = e => { if (e.target.closest("a")) sheet(false) };
  addEventListener("scroll", () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    $("#prog").style.width = (h > 0 ? scrollY / h * 100 : 0) + "%";
    const r = location.hash; if (r.split("/").length > 2) store.set("pos:" + r, scrollY);
  }, {passive: true});

  // index (الفهرس): سورة ← مجالس ← مواضيع، وبحث ذكي يرجّع أقرب ٥ مواضيع
  const norm = t => String(t || "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").toLowerCase();
  const EG = {ازاي: "كيف", ليه: "لماذا", ايه: "ما", عايز: "اريد", عاوز: "اريد", مش: "لا", ينفع: "يجوز", امتي: "متي", فين: "اين", مين: "من", كام: "كم",
    جوزي: "زوجي", مراتي: "زوجتي", ولاد: "اولاد", العيال: "الاولاد", فلوس: "مال", مخنوق: "ضيق", زهقان: "ضيق", متعصب: "غضب", زعلان: "حزن", ربنا: "الله", يصرف: "ينفق"};
  const PRE = ["وال", "بال", "فال", "كال", "لل", "ال", "و", "ف", "ب", "ل"], SUF = ["هما", "كم", "هم", "هن", "نا", "ات", "ون", "ين", "ان", "ها", "ه", "ي"];
  const stem = w => { w = EG[w] || w; for (const p of PRE) if (w.startsWith(p) && w.length - p.length >= 3) { w = w.slice(p.length); break }
    for (const x of SUF) if (w.endsWith(x) && w.length - x.length >= 3) { w = w.slice(0, -x.length); break }
    if (w.length >= 4 && "يتنا".includes(w[0])) w = w.slice(1); return w };
  const STOP = new Set("في من على عن الي الى ما لا كيف لماذا متي اين كم هل يا ان او ثم مع هو هي انا انت كل بعد قبل عند ده دي اللي".split(" "));
  const toks = t => norm(t).split(/[^\u0621-\u064Aa-z0-9]+/).map(w => EG[w] || w).filter(w => w && !STOP.has(w)).map(stem).filter(w => w.length > 1);
  const tri = w => { const g = new Set(), x = " " + w + " "; for (let i = 0; i < x.length - 2; i++) g.add(x.slice(i, i + 3)); return g };
  const sim = (a, b) => { const A = tri(a), B = tri(b); let n = 0; for (const g of A) if (B.has(g)) n++; return 2 * n / (A.size + B.size) };
  const hl = (t, q) => { t = String(t ?? ""); if (!q) return esc(t);
    const map = []; let n = "";  // position in the normalised text -> position in the original
    for (let k = 0; k < t.length; k++) { const c = norm(t[k]); for (const ch of c) { n += ch; map.push(k) } }
    const i = n.indexOf(q); if (i < 0) return esc(t);
    const a = map[i], b = (map[i + q.length - 1] ?? t.length - 1) + 1;
    return esc(t.slice(0, a)) + "<mark>" + esc(t.slice(a, b)) + "</mark>" + esc(t.slice(b)) };
  let IX = [], DOCS = [], DF = {};
  const FIELDS = [["t", 3], ["w", 2.5], ["q", 2], ["s", 1.5], ["m", 1], ["n", 1]];
  async function buildIndex() {
    IX = (await get("index.json")) || [];
    DOCS = []; DF = {};
    for (const e of IX) (e.topics || []).forEach((tp, i) => {
      const T = typeof tp === "string" ? {t: tp} : tp;
      const f = {t: toks(T.t), w: toks((T.w || []).join(" ")), q: toks((T.q || []).join(" ")), s: toks(T.s), m: toks(e.title), n: toks("سورة " + e.surah_name)};
      const all = new Set(Object.values(f).flat()); all.forEach(w => DF[w] = (DF[w] || 0) + 1);
      DOCS.push({e, i, T, f, all: [...all], len: Object.values(f).flat().length});
    });
    drawIndex($("#ixq").value);
  }
  function lexical(q) {
    const qt = [...new Set(toks(q))]; if (!qt.length) return [];
    const N = DOCS.length || 1, avg = DOCS.reduce((a, d) => a + d.len, 0) / N;
    return DOCS.map(d => {
      let sc = 0, why = null;
      for (const w of qt) {
        let best = 0;
        for (const [k, wt] of FIELDS) for (const x of d.f[k]) {
          const m = x === w ? 1 : (x.length > 3 && w.length > 3 && (x.startsWith(w) || w.startsWith(x))) ? .8 : sim(x, w) >= .6 ? .55 : 0;
          if (m * wt > best) best = m * wt;
        }
        if (best) { const idf = Math.log(1 + (N - (DF[w] || 1) + .5) / ((DF[w] || 1) + .5)); sc += best * (idf + .3) * 2.2 / (best + 1.2 * (.25 + .75 * d.len / avg)) }
      }
      if (sc) { const nq = qt.map(norm); why = (d.T.q || []).find(a => toks(a).some(x => nq.includes(x))) || d.T.s }
      return {d, sc, why};
    }).filter(r => r.sc > 0);
  }
  function search(q) {
    let R = lexical(q); const mx = Math.max(...R.map(r => r.sc), 0) || 1;
    R.forEach(r => r.score = r.sc / mx);
    if (SEM.ready && SEM.q === q && SEM.scores) {
      const by = new Map(R.map(r => [r.d, r]));
      DOCS.forEach((d, k) => { const s = SEM.scores[k]; if (typeof s !== "number") return; const r = by.get(d) || {d, sc: 0, score: 0, why: d.T.s};
        r.sem = s; r.score = .55 * Math.max(0, (s - .25) / .6) + .45 * r.score; if (!by.has(d) && s > .5) { by.set(d, r); R.push(r) } });
    }
    return R.sort((a, b) => b.score - a.score).slice(0, 5).filter(r => r.score > .3);
  }
  // ✨ نموذج المعنى العربي، يتحمّل مرة واحدة ويتحفظ في المتصفح
  const SEM = {on: store.get("sem", false), ready: false, busy: false, vecs: null, q: "", scores: null, ex: null};
  const hash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36) };
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s };
  const cardText = d => [d.T.t, d.T.s, ...(d.T.q || []), ...(d.T.w || [])].filter(Boolean).join(" · ");
  async function semLoad() {
    if (SEM.ready || SEM.busy) return; if (!DOCS.length) { setTimeout(semLoad, 800); return } SEM.busy = true; semUI("⏳ بيحمّل نموذج المعنى… (مرة واحدة بس)");
    try {
      const T = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
      SEM.ex = await T.pipeline("feature-extraction", "adelpro/atm-v2-web", {dtype: "q8", device: "wasm",
        progress_callback: p => { if (p.status === "progress" && p.file?.endsWith(".onnx")) semUI(`⏳ نموذج المعنى ${AR(Math.round(p.progress))}٪ (مرة واحدة بس)`) }});
      const sig = DOCS.map(d => d.e.id + ":" + d.i).join("|"), pre = await get("vectors.json");
      const ck = "semv:" + hash(sig + DOCS.map(cardText).join("|"));
      let V = pre?.sig === sig && pre.v?.length === DOCS.length ? pre.v : store.get(ck, null);
      if (V && V.length !== DOCS.length) V = null;
      if (!V) { semUI("⏳ بيجهّز المواضيع…"); V = [];
        for (const d of DOCS) V.push((await semVec(cardText(d))).map(x => +x.toFixed(4)));
        store.set(ck, V) }
      if (!SEM.on) { SEM.busy = false; semUI("✨ بحث بالمعنى (يحمّل مرة واحدة)"); return }
      SEM.vecs = V; SEM.ready = true; semUI("✨ البحث بالمعنى شغّال"); drawIndex($("#ixq").value);
    } catch (err) { SEM.on = false; store.set("sem", false); semUI("نموذج المعنى ما اشتغلش، البحث الفوري شغّال") }
    SEM.busy = false;
  }
  const semVec = async t => { const o = await SEM.ex(t, {pooling: "mean", normalize: true}); const v = Array.from(o.data).slice(0, 256);
    const n = Math.hypot(...v) || 1; return v.map(x => x / n) };
  async function semQuery(q) {
    if (!SEM.ready || !q.trim()) return;
    const v = await semVec(q);
    if ($("#ixq").value.trim() !== q) return;
    SEM.q = q; SEM.scores = SEM.vecs.map(x => dot(x, v)); drawIndex(q, undefined, true);
  }
  const semUI = t => { const b = $("#ixsem"); if (b) { b.textContent = t; b.classList.toggle("on", SEM.on) } };
  function drawIndex(raw, cur, fromSem) {
    cur ??= decodeURIComponent(location.hash.split("/")[1] || "");
    const q = raw.trim();
    if (q) {
      const R = search(q), nq = norm(q);
      $("#ix").innerHTML = R.length ? `<div class="ix-top">أقرب ${AR(R.length)} نتايج${SEM.ready ? " · ✨ بالمعنى" : ""}</div>` + R.map((r, k) => {
        const e = r.d.e, ay = e.from === e.to ? AR(e.from) : AR(e.from) + "–" + AR(e.to);
        return `<a class="hit" href="#/${esc(e.id)}/majlis/s${r.d.i + 1}"><span class="rk">${AR(k + 1)}</span><b>${hl(r.d.T.t, nq)}</b>` +
          `<small>سورة ${esc(e.surah_name)} · ${ay} · ${esc(e.title)}</small>${r.why ? `<em>${hl(r.why, nq)}</em>` : ""}</a>` }).join("")
        : `<p class="none">مفيش نتيجة قريبة لـ «${esc(q)}»${SEM.on ? "" : "<br>جرّب ✨ البحث بالمعنى"}</p>`;
      if (!fromSem && SEM.ready) { clearTimeout(SEM.t); SEM.t = setTimeout(() => semQuery(q), 250) }
      return;
    }
    const groups = {};
    for (const e of IX) (groups[e.surah] ??= {name: e.surah_name, list: []}).list.push(e);
    let h = "";
    for (const g of Object.keys(groups).sort((a, b) => a - b).map(k => groups[k])) {
      const items = g.list.map(e => {
        const ay = e.from === e.to ? AR(e.from) : AR(e.from) + "–" + AR(e.to);
        return `<details class="mj${e.id === cur ? " cur" : ""}"${e.id === cur ? " open" : ""}><summary><a href="#/${esc(e.id)}/majlis">${esc(e.title)}</a><span>${ay}</span></summary>` +
          `<ul>${(e.topics || []).map((x, i) => `<li><a href="#/${esc(e.id)}/majlis/s${i + 1}">${esc(typeof x === "string" ? x : x.t)}</a></li>`).join("")}</ul></details>`;
      }).join("");
      const open = g.list.some(e => e.id === cur);
      h += `<details class="sura"${open ? " open" : ""}><summary>سورة ${esc(g.name)}<small>${AR(g.list.length)} مجلس</small></summary>${items}</details>`;
    }
    $("#ix").innerHTML = h;
  }
  $("#ixq").oninput = e => drawIndex(e.target.value);
  $("#ixsem").onclick = () => { SEM.on = !SEM.on; store.set("sem", SEM.on); if (SEM.on) semLoad(); else { SEM.ready = false; semUI("✨ بحث بالمعنى (يحمّل مرة واحدة)"); drawIndex($("#ixq").value) } };
  if (SEM.on) setTimeout(semLoad, 1500);
  $("#ix").onclick = e => { if (e.target.closest("a") && innerWidth < 1100) sheet(false) };

  // renderers: a layer may hold "html" (migrated from the old reader) or structured fields
  const R = {
    analysis(L) {
      let h = `<div class="legend">${Object.entries(TAGS).map(([k, v]) => `<span class="tag t-${k}">${v}</span>`).join("")}</div>`;
      if (L.map) h += `<h2 id="map">الصورة الكاملة</h2>${paras(L.map)}`;
      for (const v of L.verses || []) {
        h += `<h2 id="v${v.ayah}">${esc(v.title || "")}</h2>`;
        if (v.text) h += `<p class="ayah">﴿${esc(v.text)}﴾</p>`;
        h += `<ul class="tagged">${(v.points || []).map(p =>
          `<li><span class="tag t-${esc(p.tag)}">${TAGS[p.tag] || esc(p.tag)}</span><span class="${p.tag === "tadabbur" ? "istinbat" : ""}">${rich(p.text)}</span></li>`).join("")}</ul>`;
      }
      return h;
    },
    majlis(L) {
      return (L.core ? `<div class="core">${paras(L.core)}</div>` : "") +
        (L.sections || []).map((s, i) => `<h2 id="s${i + 1}">${esc(s.title)}</h2>${paras(s.text)}`).join("");
    },
    dialogue(L) {
      return (L.sections || []).map((s, i) => `<h2 id="s${i + 1}">${esc(s.title)}</h2>` + (s.turns || []).map(t =>
        `<figure class="voice ${t.speaker === "quran" ? "quran" : "reader"}">${t.speaker === "quran" ? rich(t.text) : paras(t.text)}${t.caption ? `<figcaption>${esc(t.caption)}</figcaption>` : ""}</figure>`).join("")).join("");
    },
    kids(L, id) {
      return `<div class="kids">${(L.panels || []).map((p, i) => (p.full ? `<div class="kfull"><span>الآية كاملة</span><p class="ayah">${rich(p.full)}</p></div>` : "") + `<section class="panel" id="k${i + 1}">` +
        (p.image ? `<img src="data/${esc(id)}/${esc(p.image)}" alt="" loading="lazy">` : "") +
        (p.title ? `<h2>${esc(p.title)}</h2>` : "") +
        `<p class="ayah kpart">${rich(p.verse)}</p>` +
        (p.word ? `<span class="word">📖 ${esc(p.word)}</span>` : "") + String(p.text || "").split("\n").filter(l => l.trim()).map(l => `<p class="kline">${rich(l)}</p>`).join("") +
        (p.question ? `<p class="ask">💭 ${rich(p.question)}</p>` : "") +
        (p.action ? `<p class="do">🌱 ${rich(p.action)}</p>` : "") + `</section>`).join("")}</div>`;
    },
    governance(L) {
      const rows = (L.verification || []).map(v => `<tr><td>${rich(v.claim || v.text)}</td><td>${esc(v.source || "")}</td><td>${esc(v.grade || "")}</td><td class="${v.status === "verified" ? "ok" : "warn"}">${v.status === "verified" ? (v.url ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">✓ تحقّق</a>` : "✓") : "يحتاج مراجعة"}</td></tr>`).join("");
      return `<h2 id="g1">سجل التحقق</h2>${rows ? `<table><tr><th>الشاهد</th><th>المصدر</th><th>الدرجة</th><th>الحالة</th></tr>${rows}</table>` : "<p>لا أحاديث في هذا المجلس.</p>"}` +
        `<h2 id="g2">فهرس الشواهد</h2><ol>${(L.shawahid || []).map(s => `<li>${rich(s)}</li>`).join("")}</ol>` +
        `<h2 id="g3">مهام المراجِع</h2><ol>${(L.reviewer_tasks || []).map(s => `<li>${rich(s)}</li>`).join("")}</ol>`;
    }
  };

  async function home() {
    const [idx, prog] = await Promise.all([get("index.json"), get("progress.json")]);
    $("#ttl").textContent = "مجالس التفسير"; $("#sub").textContent = "على منهج أهل السنة والجماعة";
    $("#dock").hidden = true; $("#voice").hidden = true; $("#toc").innerHTML = "";
    const last = store.get("last", null);
    let h = `<section class="hero glass"><h1>مجالس التفسير</h1><p>كأنك في مجلس، والقرآن يحدّثك</p>`;
    if (last) h += `<a class="next" href="${esc(last.hash)}">↩︎ تابع من حيث وقفت: <b>${esc(last.title)}</b></a>`;
    if (prog?.next) h += `<a class="next" href="#/">المجلس القادم: <b>${esc(prog.next_name || "")} ${AR(prog.next.ayah)}</b></a>`;
    h += `</section>`;
    const groups = {};
    for (const e of idx || []) (groups[e.surah_name || e.surah] ??= []).push(e);
    for (const [g, list] of Object.entries(groups)) {
      h += `<div class="grp">سورة ${esc(g)}</div>`;
      h += list.map(e => `<a class="card glass" href="#/${esc(e.id)}/majlis"><b>${esc(e.title)}</b><small>${e.from === e.to ? "آية " + AR(e.from) : "الآيات " + AR(e.from) + "–" + AR(e.to)}</small></a>`).join("");
    }
    if (!idx?.length) h += `<p class="grp">المكتبة فارغة بعد.</p>`;
    $("#app").innerHTML = h; scrollTo(0, 0);
  }

  async function read(id, layer) {
    const [m, idx] = await Promise.all([get(id + ".json"), get("index.json")]);
    if (!m) return home();
    const masri = voice === "masri" && VOICED.includes(layer) && m.voices?.masri?.[layer];
    const L = (masri ? m.voices.masri[layer] : (m.layers || {})[layer]) || {};
    const name = (LAYERS.find(l => l[0] === layer)?.[1] || layer) + (masri ? " · مصري" : "");
    $("#voice").hidden = !VOICED.includes(layer);
    document.querySelectorAll("[data-voice]").forEach(b => b.classList.toggle("on", b.dataset.voice === (masri ? "masri" : "fusha")));
    $("#ttl").textContent = m.title || ""; $("#sub").textContent = `سورة ${m.surah_name || ""} · ${name}`;
    const body = L.html ?? (R[layer] ? R[layer](L, id) : "");
    const i = (idx || []).findIndex(e => e.id === id);
    const prev = idx?.[i - 1], next = idx?.[i + 1];
    $("#app").innerHTML = `<div class="head"><div class="kicker">${esc(name)}</div><h1>${esc(m.title || "")}</h1><p>سورة ${esc(m.surah_name || "")} · ${m.from === m.to ? "آية " + AR(m.from) : "الآيات " + AR(m.from) + "–" + AR(m.to)}</p></div>` +
      `<article class="glass">${body}</article><div class="pager">` +
      (next ? `<a class="glass" href="#/${esc(next.id)}/${layer}">التالي: ${esc(next.title)}</a>` : "<span></span>") +
      (prev ? `<a class="glass" href="#/${esc(prev.id)}/${layer}">السابق: ${esc(prev.title)}</a>` : "<span></span>") + `</div>`;
    $("#dock").hidden = false;
    document.querySelectorAll("[data-layer-link]").forEach(a => {
      a.href = `#/${id}/${a.dataset.layerLink}`; a.classList.toggle("on", a.dataset.layerLink === layer) });
    $("#toc").innerHTML = [...document.querySelectorAll("article h2[id],article h3[id]")].map(h =>
      `<li class="${h.tagName === "H3" ? "l3" : ""}"><a href="#/${id}/${layer}/${h.id}">${h.textContent}</a></li>`).join("");
    store.set("last", {hash: `#/${id}/${layer}`, title: `${m.title} · ${name}`});
  }

  async function printAll() {
    const [, id] = location.hash.split("/");
    const m = id && await get(decodeURIComponent(id) + ".json");
    if (!m) return print();
    const mid = decodeURIComponent(id);
    const html = LAYERS.map(([k, name]) => {
      const masri = voice === "masri" && VOICED.includes(k) && m.voices?.masri?.[k];
      const L = (masri ? m.voices.masri[k] : (m.layers || {})[k]) || {};
      return `<section class="print-layer"><div class="head"><div class="kicker">${esc(name)}</div><h1>${esc(m.title || "")}</h1></div>${L.html ?? (R[k] ? R[k](L, mid) : "")}</section>`;
    }).join("");
    const keep = $("#app").innerHTML;
    $("#app").innerHTML = `<article class="glass">${html}</article>`;
    await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r })));
    print();
    $("#app").innerHTML = keep;
  }
  document.querySelectorAll("[data-print]").forEach(b => b.onclick = () => { sheet(false); b.dataset.print === "all" ? printAll() : print() });

  async function route() {
    const [, id, layer, anchor] = location.hash.split("/");
    if (!id) return home();
    await read(decodeURIComponent(id), layer || "majlis");
    if (anchor) document.getElementById(anchor)?.scrollIntoView({behavior: "smooth"});
    else scrollTo(0, store.get("pos:" + location.hash, 0));
  }
  addEventListener("hashchange", () => { route(); drawIndex($("#ixq").value) });
  route(); buildIndex();
})();
