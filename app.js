"use strict";
// ---------- Settings ----------
const COLORS = { Americas:"#c2410c", Europe:"#86bdb3", Africa:"#ecbc4b", Asia:"#3f7199", Oceania:"#c9bfd3" };
const INK = "#1f2328", MUTED = "#5f6670", LINE = "#e3e6ea";
const HEIGHT = 0.8;               // height of the building for 1,000 dollars per person
const YEARS_PER_SECOND = 4;       // speed of "Play"
const YEARS = DATA.years, FIRST = YEARS[0], LAST = YEARS[YEARS.length - 1];
const $ = id => document.getElementById(id);

const state = { year: LAST, playing: false, view: "3d", one: null, two: null, hidden: new Set() };
const MAX_INCOME = Math.max(...DATA.countries.flatMap(c => c.income));
const byId = Object.fromEntries(DATA.countries.map(c => [c.id, c]));

// ---------- Numbers ----------
// Value between two years, so that the city changes smoothly. null = no data.
function value(list, year) {
  const i = Math.min(Math.floor(year) - FIRST, list.length - 1), part = year - FIRST - i;
  const a = list[i], b = list[i + 1];
  if (a == null) return null;
  return part > 0 && b != null ? a + (b - a) * part : a;
}
const people = (c, y) => value(c.people, y) / 1000;       // million people
const income = (c, y) => value(c.income, y);              // dollars per person
const chosen = c => c.id === state.one || c.id === state.two;
const faded = c => state.one && !chosen(c);
const shown = c => !state.hidden.has(c.region) && income(c, state.year) != null;
const number = (v, d = 0) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const textPeople = m => m >= 1000 ? number(m / 1000, 2) + " billion" : number(m, m < 10 ? 1 : 0) + " million";
const textDollar = v => "$" + number(v);
const textGdp = b => b >= 1000 ? "$" + number(b / 1000, 1) + " trillion" : "$" + number(b, b < 10 ? 1 : 0) + " billion";
const gdp = (c, y) => people(c, y) * income(c, y) / 1000; // billion dollars

// ---------- 3D city ----------
let city = null;
function buildCity() {
  const T = THREE, canvas = $("city");
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene();
  scene.background = new T.Color("#ffffff");
  scene.add(new T.HemisphereLight("#ffffff", "#c9ced6", 2.3));
  const sun = new T.DirectionalLight("#ffffff", 1.6);
  sun.position.set(-60, 110, 90);
  scene.add(sun);
  const camera = new T.PerspectiveCamera(20, 1, 10, 4000);
  const controls = new T.OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = 1.45;

  // Every country gets a lot that is big enough for its largest population
  const GAP = 2.2, blocks = {};
  for (const region of Object.keys(COLORS)) {
    const lots = DATA.countries.filter(c => c.region === region)
      .map(c => {
        const size = Math.sqrt(Math.max(...c.people) / 1000), last = c.income.filter(v => v != null).pop();
        return { c, size, order: last * Math.sqrt(size) };
      }).sort((a, b) => a.order - b.order);
    const width = Math.sqrt(lots.reduce((s, l) => s + (l.size + GAP) ** 2, 0)) * (region === "Asia" ? 1.45 : 1.25);
    let x = 0, z = 0, row = 0, max = 0;
    for (const lot of lots) {                       // small and low buildings in front, large and tall ones behind
      if (x > 0 && x + lot.size > width) { x = 0; z += row + GAP; row = 0; }
      lot.x = x + lot.size / 2; lot.z = -z - lot.size / 2;
      x += lot.size + GAP; row = Math.max(row, lot.size); max = Math.max(max, x - GAP);
    }
    blocks[region] = { lots, width: max, depth: z + row };
  }
  // Rich districts behind, Africa and Asia in front
  const PAD = 4, STREET = 9, rows = [["Africa", "Asia"], ["Europe", "Americas", "Oceania"]];
  const widths = rows.map(r => r.reduce((s, n) => s + blocks[n].width + 2 * PAD + STREET, -STREET));
  const total = Math.max(...widths), items = [];
  let front = 0;
  const box = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), edges = new T.EdgesGeometry(box);
  const edgeLook = new T.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55 });
  rows.forEach((names, r) => {
    const extra = names.length > 1 ? (total - widths[r]) / (names.length - 1) : 0;
    let left = 0, depth = Math.max(...names.map(n => blocks[n].depth));
    for (const name of names) {
      const b = blocks[name], w = b.width + 2 * PAD, d = b.depth + 2 * PAD;
      const ground = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ color: "#f1f3f5" }));
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(left + w / 2, -0.05, front - d / 2);
      scene.add(ground, groundText(name, left, front));
      for (const lot of b.lots) {
        const mesh = new T.Mesh(box, new T.MeshLambertMaterial({ color: COLORS[name], transparent: true }));
        const empty = new T.Mesh(new T.PlaneGeometry(lot.size, lot.size), new T.MeshBasicMaterial({ color: "#dfe3e8" }));
        mesh.add(new T.LineSegments(edges, edgeLook));
        mesh.position.set(left + PAD + lot.x, 0, front - PAD + lot.z);
        empty.rotation.x = -Math.PI / 2;
        empty.position.copy(mesh.position);
        mesh.userData = empty.userData = { country: lot.c };
        scene.add(mesh, empty);
        items.push({ c: lot.c, mesh, empty, color: new T.Color(COLORS[name]) });
      }
      left += w + STREET + extra;
    }
    front -= depth + 2 * PAD + STREET + 5;
  });
  const back = front + STREET + 5;

  function groundText(text, x, z) {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = 512; c.height = 96;
    g.font = "bold 72px Arial, 'Liberation Sans', sans-serif"; g.fillStyle = INK; g.textBaseline = "middle";
    g.fillText(text, 4, 50);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    const m = new T.Mesh(new T.PlaneGeometry(42, 7.9), new T.MeshBasicMaterial({ map, transparent: true }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x + 21, 0, z + 4.6);
    return m;
  }

  // Ruler for the height
  const rulerX = -5, marks = [0, 25, 50, 75, 100], points = [rulerX, 0, back, rulerX, 100 * HEIGHT, back];
  marks.forEach(k => points.push(rulerX - 2, k * HEIGHT, back, rulerX, k * HEIGHT, back));
  const line = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(points, 3));
  scene.add(new T.LineSegments(line, new T.LineBasicMaterial({ color: "#8a929c" })));

  const target = new T.Vector3(total / 2 - 2, 17, back / 2 - 2);
  // Start view: move the camera until the whole city fits into the window
  const corners = [[rulerX - 2, 0, back], [rulerX - 2, 100 * HEIGHT, back], [total, 0, 8], [-2, 0, 10], [total, 0, back]];
  for (const i of items) corners.push([i.mesh.position.x, Math.max(...i.c.income) / 1000 * HEIGHT, i.mesh.position.z]);
  function home() {
    const way = new T.Vector3(-75, 250, 430).normalize(), p = new T.Vector3(), mid = target.clone();
    const top = 1 - 2 * 50 / H, low = -1 + 2 * 8 / H;
    const left = -1 + 2 * 66 / W, right = 1 - 2 * 10 / W;         // space for the numbers of the ruler
    let d = 200;
    for (let n = 0; n < 60; n++) {
      camera.position.copy(mid).addScaledVector(way, d); camera.lookAt(mid); camera.updateMatrixWorld();
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const c of corners) { p.set(...c).project(camera); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const half = Math.tan(camera.fov * Math.PI / 360) * d, up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const side = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      mid.addScaledVector(up, ((y0 + y1) / 2 - (top + low) / 2) * half * 0.7).addScaledVector(side, ((x0 + x1) / 2 - (left + right) / 2) * half * camera.aspect * 0.7);
      d *= 1 + 0.7 * (Math.max((x1 - x0) / (right - left), (y1 - y0) / (top - low)) - 1);
    }
    controls.target.copy(mid);
    controls.minDistance = 60; controls.maxDistance = d * 2.2;
  }

  // Labels: the most important countries first, never on top of each other
  const layer = $("labels"), tags = new Map();
  function tag(key, text, cls) {
    let t = tags.get(key);
    if (!t) {
      t = document.createElement("span"); t.textContent = text; if (cls) t.className = cls;
      layer.append(t); t.w = t.offsetWidth; t.h = t.offsetHeight; tags.set(key, t);
    }
    return t;
  }
  const v = new T.Vector3(), ray = new T.Raycaster(), mouse = new T.Vector2();
  function place(t, x, y, z, W, H, used, side) {
    v.set(x, y, z).project(camera);
    const px = (v.x + 1) / 2 * W, py = (1 - v.y) / 2 * H;
    const l = side ? px - t.w - 5 : px - t.w / 2, u = side ? py - t.h / 2 : py - t.h - 2;
    const free = v.z < 1 && l > 2 && l + t.w < W - 2 && u > 0 && u + t.h < H &&
      !used.some(q => l < q[2] + 4 && l + t.w > q[0] - 4 && u < q[3] && u + t.h > q[1]);
    t.style.display = free ? "" : "none";
    if (free) { t.style.transform = `translate(${l}px,${u}px)`; used.push([l, u, l + t.w, u + t.h]); }
  }
  function drawLabels(W, H) {
    const used = [];
    marks.forEach(k => place(tag("r" + k, k ? `$${k},000` : "$0", "ruler"), rulerX - 2, k * HEIGHT, back, W, H, used, true));
    const list = items.filter(i => shown(i.c)).map(i => {
      const inc = income(i.c, state.year), g = gdp(i.c, state.year);
      return { i, score: chosen(i.c) ? 1e9 : i.c.id === "CHE" ? 1e8 : Math.sqrt(g) + inc / 550 + people(i.c, state.year) / 9 };
    }).sort((a, b) => b.score - a.score).slice(0, W < 600 ? 8 : 18);
    const now = new Set(list.map(l => l.i.c.id));
    tags.forEach((t, key) => { if (byId[key] && !now.has(key)) t.style.display = "none"; });
    for (const { i } of list) {
      const t = tag(i.c.id, i.c.name), n = i.c.id === state.one ? 1 : i.c.id === state.two ? 2 : 0;
      if ((t.n || 0) !== n) {
        t.n = n; t.className = n ? "picked" : ""; t.innerHTML = badge(n) + i.c.name;
        t.style.display = ""; t.w = t.offsetWidth; t.h = t.offsetHeight;
      }
      place(t, i.mesh.position.x, i.mesh.scale.y, i.mesh.position.z, W, H, used, false);
    }
  }

  const white = new T.Color("#ffffff");
  function update() {
    for (const { c, mesh, empty, color } of items) {
      const on = shown(c), inc = income(c, state.year);
      mesh.visible = on;
      empty.visible = !state.hidden.has(c.region) && inc == null;
      if (!on) continue;
      const side = Math.sqrt(people(c, state.year));
      mesh.scale.set(side, Math.max(inc / 1000 * HEIGHT, 0.05), side);
      mesh.material.color.copy(color);
      const pale = !!faded(c), look = mesh.material;      // the others become pale and transparent
      if (pale) look.color.lerp(white, 0.35);
      look.opacity = pale ? (state.two ? 0.3 : 0.55) : 1; look.depthWrite = !pale;
      mesh.renderOrder = pale ? 1 : 0;
      mesh.children[0].visible = !pale;
    }
  }
  let W = 0, H = 0;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    const first = !W;
    W = w; H = h;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    if (first || !moved) home();
  }
  let moved = false;
  controls.addEventListener("start", () => { moved = true; $("hint").hidden = true; });
  function render() { resize(); controls.update(); renderer.render(scene, camera); drawLabels(W, H); }
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    mouse.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(mouse, camera);
    const found = ray.intersectObjects(items.flatMap(i => [i.mesh, i.empty]).filter(o => o.visible), false)[0];
    return found ? found.object.userData.country : null;
  }
  let down = null;
  canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; tip(null); });
  canvas.addEventListener("pointerup", e => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) clicked(hit(e));
    down = null;
  });
  canvas.addEventListener("pointermove", e => { if (!down && e.pointerType === "mouse") tip(hit(e), e); });
  canvas.addEventListener("pointerleave", () => tip(null));
  return { update, render };
}

// ---------- Flat chart: width = people, height = GDP per person, area = GDP ----------
function drawFlat() {
  const svg = $("flat"), W = svg.clientWidth, H = svg.clientHeight;
  if (!W) return;
  const m = { l: 78, r: 16, t: 34, b: 62 }, w = W - m.l - m.r, h = H - m.t - m.b;
  const list = DATA.countries.filter(shown).map(c => ({ c, p: people(c, state.year), i: income(c, state.year) }))
    .sort((a, b) => b.i - a.i);
  const all = list.reduce((s, d) => s + d.p, 0) || 1, TOP = MAX_INCOME * 1.06;
  const X = p => m.l + p / all * w, Y = i => m.t + h - i / TOP * h;
  let out = `<text x="${m.l - 66}" y="${Y(TOP) + 4}" fill="${MUTED}" font-size="13">GDP per person</text>`, at = 0, names = "";
  const used = [], labels = [];
  for (let k = 0; k <= TOP; k += 25000)
    out += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(k)}" y2="${Y(k)}" stroke="${LINE}"/><text x="${m.l - 8}" y="${Y(k) + 4}" text-anchor="end" fill="${MUTED}" font-size="12.5">$${number(k)}</text>`;
  for (const d of list) {
    const x = X(at), bw = d.p / all * w, y = Y(d.i), picked = chosen(d.c);
    d.x1 = x; d.x2 = x + bw; d.y = y;
    out += `<rect data-id="${d.c.id}" x="${x}" y="${y}" width="${Math.max(bw, 0.4)}" height="${Math.max(m.t + h - y, 1)}" fill="${COLORS[d.c.region]}" ${bw > 2 ? 'stroke="#fff" stroke-width=".6"' : ""} ${faded(d.c) ? 'opacity=".4"' : ""}/>`;
    labels.push({ d, x: x + bw / 2, y, g: picked ? 1e12 : d.p * d.i });
    at += d.p;
  }
  // Names: the largest economies first, never on top of each other
  for (const { d, x, y } of labels.sort((p, q) => q.g - p.g).slice(0, 14)) {
    const tw = d.c.name.length * 7.4 + 4;
    const blocked = (l, base) => l < m.l || l + tw > W - m.r ||
      list.some(o => o !== d && o.x2 > l && o.x1 < l + tw && o.y < base + 1) ||
      used.some(u => l < u[2] && l + tw > u[0] && base - 14 < u[3] && base > u[1]);
    let l = Math.min(Math.max(x - tw / 2, m.l), W - m.r - tw), base = y - 6;          // above the bar
    if (blocked(l, base) && (d.x2 - d.x1 > 25 || chosen(d.c)) && !blocked(d.x2 + 5, y + 11)) { l = d.x2 + 5; base = y + 11; }  // or next to it
    else if (blocked(l, base) && !chosen(d.c)) continue;
    used.push([l, base - 14, l + tw, base]);
    names += `<text x="${l + tw / 2}" y="${base}" text-anchor="middle" font-size="13" font-weight="bold" fill="${INK}" stroke="#fff" stroke-width="3" paint-order="stroke">${d.c.name}</text>`;
  }
  const step = all > 4000 ? 1000 : all > 1500 ? 500 : all > 400 ? 100 : 20;
  for (let p = 0; p <= all; p += step)
    out += `<text x="${X(p)}" y="${m.t + h + 18}" text-anchor="middle" fill="${MUTED}" font-size="12.5">${all > 1500 ? number(p / 1000, step < 1000 ? 1 : 0) : p}</text>`;
  out += `<text x="${m.l}" y="${m.t + h + 38}" fill="${MUTED}" font-size="13">People, in ${all > 1500 ? "billions" : "millions"}. Countries from high to low GDP per person. Area = GDP</text>`;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = out + names;
}
$("flat").addEventListener("click", e => clicked(byId[e.target.dataset.id]));
$("flat").addEventListener("pointermove", e => tip(e.target.dataset.id ? byId[e.target.dataset.id] : null, e));
$("flat").addEventListener("pointerleave", () => tip(null));

// ---------- Small box next to the mouse ----------
function tip(c, e) {
  const t = $("tip");
  t.hidden = !c;
  $("city").style.cursor = c ? "pointer" : "";
  if (!c) return;
  const inc = income(c, state.year);
  t.innerHTML = `<b>${c.name}</b>` + (inc == null ? `No GDP data for ${Math.floor(state.year)}` :
    `${textPeople(people(c, state.year))} people<br>${textDollar(inc)} per person<br>${textGdp(gdp(c, state.year))} GDP`);
  const r = $("stage").getBoundingClientRect();
  let x = e.clientX - r.left + 16, y = e.clientY - r.top + 16;
  if (x + t.offsetWidth > r.width) x -= t.offsetWidth + 32;
  if (y + t.offsetHeight > r.height) y -= t.offsetHeight + 32;
  t.style.transform = `translate(${x}px,${y}px)`;
}

// ---------- Panel on the right ----------
const badge = n => n ? `<i class="n${n}">${n}</i>` : "";
let panelHtml = "";
function drawPanel() {
  const y = Math.floor(state.year), a = byId[state.one], b = byId[state.two];
  const html = a ? countryPanel(a, b, y) : worldPanel(y);
  if (html !== panelHtml) $("panel").innerHTML = panelHtml = html;
  const thing = state.view === "3d" ? "building" : "bar";
  $("step").textContent = !a ? `Click a ${thing} to choose the first country`
    : !b ? `Now click a second ${thing} to compare with ${a.name}` : `Click any other ${thing} to start a new pair`;
  $("one").value = state.one || ""; $("two").value = state.two || "";
  $("two").disabled = !a; $("clear").hidden = !a;
}
function worldPanel(y) {
  const sums = {};
  let P = 0, G = 0;
  for (const c of DATA.countries.filter(shown)) {
    const p = people(c, y), g = gdp(c, y), s = sums[c.region] ||= { p: 0, g: 0 };
    s.p += p; s.g += g; P += p; G += g;
  }
  const names = Object.keys(COLORS).filter(r => sums[r]).sort((a, b) => sums[b].g - sums[a].g);
  if (!names.length) return "<h2>No continent selected</h2><p>Click a continent below the slider.</p>";
  let out = `<h2>Who has the people, who has the GDP? (${y})</h2><svg viewBox="0 0 270 ${names.length * 56 + 8}" font-size="12.5">`;
  names.forEach((r, k) => {
    const p = sums[r].p / P, g = sums[r].g / G, t = k * 56 + 14, L = 175;
    out += `<text x="0" y="${t}" font-weight="bold" font-size="13.5" fill="${INK}">${r}</text>
      <rect x="0" y="${t + 5}" width="${Math.max(p * L, 1)}" height="11" fill="#b4bdc6"/><text x="${p * L + 5}" y="${t + 15}" fill="${MUTED}">${number(p * 100)}% of people</text>
      <rect x="0" y="${t + 21}" width="${Math.max(g * L, 1)}" height="11" fill="${COLORS[r]}"/><text x="${g * L + 5}" y="${t + 31}" fill="${INK}">${number(g * 100)}% of GDP</text>`;
  });
  return out + `</svg><p class="small">Shares of the countries shown now.</p>`;
}
function countryPanel(a, b, y) {
  const both = b ? [a, b] : [a], none = "no data", inc = both.map(c => income(c, y));
  const row = (name, f) => `<tr><td>${name}</td>${both.map((c, k) => `<td>${f(c, inc[k])}</td>`).join("")}</tr>`;
  let out = `<h2>${b ? a.name + " and " + b.name : a.name}, ${y}</h2><table>`;
  if (b) out += `<tr><th></th><th>${badge(1)}</th><th>${badge(2)}</th></tr>`;
  out += row("People", c => textPeople(people(c, y))) + row("GDP per person", (c, i) => i == null ? none : textDollar(i)) +
    row("GDP", (c, i) => i == null ? none : textGdp(gdp(c, y))) + "</table>";
  if (b && inc[0] != null && inc[1] != null) {
    const k = inc[0] >= inc[1] ? 0 : 1, times = inc[k] / inc[1 - k];
    out += times < 1.05 ? `<p>GDP per person was almost <b>the same</b> in both countries.</p>`
      : `<p>GDP per person: ${both[k].name} was <b>${number(times, 1)} times</b> as high as ${both[1 - k].name}.</p>`;
  }
  const max = Math.max(...both.flatMap(c => c.income)) * 1.05, X = i => 4 + i / (YEARS.length - 1) * 236, Y = v => 122 - v / max * 108;
  const path = l => l.map((v, i) => v == null ? "" : (i === 0 || l[i - 1] == null ? "M" : "L") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("");
  out += `<svg viewBox="0 0 270 142" font-size="12"><text x="0" y="6" fill="${MUTED}">GDP per person, ${FIRST} to ${LAST}</text>
    <line x1="4" x2="240" y1="122" y2="122" stroke="#c5cad1"/><line x1="${X(y - FIRST)}" x2="${X(y - FIRST)}" y1="14" y2="122" stroke="#c5cad1" stroke-dasharray="3 3"/>`;
  both.forEach((c, k) => {
    const color = k ? "#c2410c" : INK;
    out += `<path d="${path(c.income)}" fill="none" stroke="${color}" stroke-width="2.5"/>`;
    if (inc[k] != null) out += `<circle cx="${X(y - FIRST)}" cy="${Y(inc[k])}" r="4" fill="${color}"/>`;
  });
  out += `<text x="4" y="138" fill="${MUTED}">${FIRST}</text><text x="240" y="138" text-anchor="end" fill="${MUTED}">${LAST}</text></svg>`;
  if (b) out += `<p class="small">Dark line: ${a.name}. Orange line: ${b.name}.</p>`;
  if (both.some(c => c.id === "IRL")) out += `<p class="small">Ireland's GDP is very high because many foreign companies book their profits there.</p>`;
  return out;
}

// ---------- Controls ----------
let dirty = true;
function choose(one, two) {
  if (!one) { one = two; two = null; }
  if (one === two) two = null;
  state.one = one || null; state.two = two || null;
  for (const id of [state.one, state.two]) if (id) state.hidden.delete(byId[id].region);
  drawChips(); dirty = true;
}
// First click: country 1. Second click: country 2. Next click: a new pair. Click a chosen country again: remove it.
function clicked(c) {
  if (!c) return;
  if (c.id === state.one) choose(state.two, null);
  else if (c.id === state.two) choose(state.one, null);
  else if (state.one && !state.two) choose(state.one, c.id);
  else choose(c.id, null);
}
function setYear(y) { state.year = y; dirty = true; }
function setPlaying(on) {
  if (on && state.year >= LAST) state.year = FIRST;
  if (!on) state.year = Math.round(state.year);
  state.playing = on; $("play").textContent = on ? "Pause" : "Play"; dirty = true;
}
function setView(v) {
  state.view = v; dirty = true; tip(null);
  $("view3d").setAttribute("aria-pressed", v === "3d"); $("view2d").setAttribute("aria-pressed", v === "2d");
  $("size").textContent = v === "3d" ? "Ground area" : "Width";
  $("volume").textContent = v === "3d" ? "Volume" : "Area";
  $("city").hidden = $("labels").hidden = v !== "3d"; $("flat").toggleAttribute("hidden", v !== "2d");
  if (v === "2d") $("hint").hidden = true;
}
for (const id of ["one", "two"]) for (const c of DATA.countries) $(id).add(new Option(c.name, c.id));
$("one").onchange = e => choose(e.target.value, state.two);
$("two").onchange = e => choose(state.one, e.target.value);
$("clear").onclick = () => choose(null, null);
$("year").min = FIRST; $("year").max = LAST;
$("year").oninput = e => { setPlaying(false); setYear(+e.target.value); };
$("play").onclick = () => setPlaying(!state.playing);
$("view3d").onclick = () => setView("3d");
$("view2d").onclick = () => setView("2d");
function drawChips() {
  $("chips").innerHTML = Object.keys(COLORS).map(r =>
    `<button data-r="${r}" aria-pressed="${!state.hidden.has(r)}"><i style="background:${COLORS[r]}"></i>${r}</button>`).join("");
}
$("chips").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  const r = b.dataset.r;
  state.hidden.has(r) ? state.hidden.delete(r) : state.hidden.add(r);
  if (state.hidden.has(r)) choose(...[state.one, state.two].map(id => id && byId[id].region === r ? null : id));
  drawChips(); dirty = true;
  $("chips").querySelector(`[data-r=${r}]`).focus();
};

// ---------- Start ----------
drawChips();
try { city = buildCity(); } catch (err) { console.warn("3D is not available:", err); $("view3d").disabled = true; setView("2d"); }
new ResizeObserver(() => { dirty = true; }).observe($("stage"));
let before = performance.now();
function frame(now) {
  const dt = Math.min((now - before) / 1000, 0.1); before = now;
  if (state.playing) { state.year = Math.min(state.year + dt * YEARS_PER_SECOND, LAST); dirty = true; if (state.year >= LAST) setPlaying(false); }
  if (dirty) {
    dirty = false;
    const y = Math.floor(state.year);
    $("year").value = y; $("yearText").textContent = y;
    const n = DATA.countries.filter(c => income(c, y) != null).length;
    $("count").textContent = `${n} of ${DATA.countries.length} countries have data for ${y}${state.view === "3d" && n < DATA.countries.length ? "; the others are empty grey squares" : ""}.`;
    drawPanel();
    if (state.view === "2d") drawFlat(); else if (city) city.update();
  }
  if (state.view === "3d" && city) city.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
