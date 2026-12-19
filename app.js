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
  addEventListener("hashchange", route);
  route();
})();
