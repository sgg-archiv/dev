(function () {
  "use strict";

  var GAMES = {
    sg1: { key: "sg1", name: "SG-1", url: "https://www.stargate-game.cz/tabulky/", data: null },
    sga: { key: "sga", name: "SGA", url: "https://www.stargate-game.cz/atlantis/tabulky/", data: null },
    arch: {
      key: "arch",
      name: "Staré tabulky",
      url: "https://web.archive.org/web/*/kronika-sg.wz.cz/*",
      data: null,
    },
    web: {
      key: "web",
      name: "SG-web",
      url: "https://web.archive.org/web/*/kronika-sg.wz.cz/tabulky*",
      data: null,
    },
  };
  var current = "sg1";
  function emptyData() {
    return { meta: {}, ages: [], records: [] };
  }
  var DATA = emptyData();
  // "loading" dokud data/archiv.json nedorazí, pak "ready", při chybě "error"
  var DATA_STATE = "loading";
  var DATA_ERROR = "";
  function loadingNotice() {
    return (
      '<div class="notice notice-loading"><h3>Načítání…</h3>' +
      "<p>Stahuji archiv, dejte si kávičku, za chvíli jsem hotová.</p>" +
      '<div class="loadbar"><i></i></div></div>'
    );
  }

  /* ---------- profily hráčů z archivu (data/profily.json) ---------- */
  // výchozí avatar: stejný obrázek, jaký servíruje hra; lokální kopie kvůli offline
  var DEFAULT_AV = "img/avatary/0.jpg";
  var DEFAULT_AV_URL = "https://www.stargate-game.cz/obrazky/0.jpg";
  var PROFILY = { profily: {} };
  function profilOf(nick) {
    return (PROFILY.profily && PROFILY.profily[nick]) || null;
  }

  /* ---------- aliance z tabulek hry (data/aliance.json) ---------- */
  // aliance není jméno, ale skupina dvou až pěti ras, které spolu v daném věku hrály
  var ALIANCE = { records: [] };
  function alianceOfAge(vek) {
    return (ALIANCE.records || []).filter(function (r) {
      return r.vek === vek;
    });
  }
  function alianceName(rasy) {
    return (rasy || []).join(", ");
  }

  /* ---------- role meta ---------- */
  var ROLES = {
    vudce: { label: "Vůdce", cls: "r-vudce" },
    zastupce: { label: "Zástupce", cls: "r-zastupce" },
    ministr: { label: "Ministr", cls: "r-ministr" },
    admin: { label: "Admin", cls: "r-admin" },
    veteran: { label: "Veterán", cls: "r-veteran" },
    moderator: { label: "Moderátor", cls: "r-moderator" },
    ucitel: { label: "Učitel", cls: "r-ucitel" },
    novacek: { label: "Nováček", cls: "r-novacek" },
    rs: { label: "Člen rady starších", cls: "r-rs" },
    obcan: { label: "Občan", cls: "r-obcan" },
    vyhnanec: { label: "Vyhnanec", cls: "r-vyhnanec" },
  };
  var STATUS_IMG = {
    gold: "img/status-gold.png",
    platinum: "img/status-platinum.png",
  };
  var STATUSES = {
    platinum: { label: "Platinum", cls: "r-platinum" },
    gold: { label: "Gold", cls: "r-gold" },
  };
  // buňka Statusu: premium ikony a ostatní statusy
  function statusCellHtml(r) {
    var out = (r.status || [])
      .map(function (x) {
        if (STATUSES[x])
          return (
            '<img class="st-ico st-img st-' +
            x +
            '" src="' +
            STATUS_IMG[x] +
            '" alt="' +
            STATUSES[x].label +
            '" title="' +
            STATUSES[x].label +
            '" style="vertical-align:middle;display:inline-block">'
          );
        if (ROLES[x])
          return (
            '<span class="rolechip ' +
            ROLES[x].cls +
            '" style="padding:1px 6px;font-size:10px;margin-left:2px">' +
            ROLES[x].label +
            "</span>"
          );
        return "";
      })
      .join("");
    return out || '<span class="empty">—</span>';
  }
  function statusBadge(st) {
    var m = STATUSES[st];
    if (!m) return "";
    return (
      '<img class="st-ico st-img st-' +
      st +
      '" src="' +
      STATUS_IMG[st] +
      '" alt="' +
      m.label +
      '" title="' +
      m.label +
      '">'
    );
  }

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // norm() se volá pro každý záznam (rasa, nick), ale stejných vstupů je málo — cache to zrychlí
  var normCache = new Map();
  function norm(s) {
    var key = s == null ? "" : String(s);
    var hit = normCache.get(key);
    if (hit !== undefined) return hit;
    var v = key
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "");
    if (normCache.size < 400000) normCache.set(key, v);
    return v;
  }
  // mapa znaku normalizovaného nicku na pozice v původním nicku (kvůli zvýraznění)
  function normMap(nick) {
    var m = [];
    for (var i = 0; i < nick.length; i++) if (norm(nick.charAt(i))) m.push(i);
    m.push(nick.length);
    return m;
  }
  function fmt(n) {
    if (n == null || n === "") return "—";
    var x = Number(n);
    return isFinite(x) ? x.toLocaleString("cs-CZ") : String(n);
  }
  var AGE_LABELS = {};
  function ageLabel(v) {
    var l = AGE_LABELS[v];
    return l === undefined || l === null || l === "" ? v : l;
  }
  function plural(n, one, few, many) {
    return n === 1 ? one : n >= 2 && n <= 4 ? few : many;
  }
  // „Admin“ není rasa – hra ho tak jen někde vede v tabulkách
  function isAdminRasa(rasa) {
    return !!rasa && norm(rasa) === "admin";
  }
  function roleOf(rec) {
    var f = rec.funkce;
    if (f && ROLES[f]) return f;
    if (rec.rasa && norm(rec.rasa) === "admin") return "admin";
    return null;
  }
  function roleLabel(f) {
    return f && ROLES[f] ? ROLES[f].label : "";
  }
  var STATUS_ROLE_ORDER = ["admin", "rs", "veteran", "moderator", "ucitel", "novacek"];
  function colorRole(r, f) {
    if (f && f !== "obcan") return f;
    var st = r.status || [];
    for (var i = 0; i < STATUS_ROLE_ORDER.length; i++) {
      if (st.indexOf(STATUS_ROLE_ORDER[i]) >= 0) return STATUS_ROLE_ORDER[i];
    }
    return f;
  }
  function roleCls(f) {
    return f && ROLES[f] ? ROLES[f].cls : "r-none";
  }
  function nickCls(f) {
    return f && ROLES[f] ? ROLES[f].cls : "r-accent";
  }

  /* ---------- fuzzy ---------- */
  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev = new Array(b.length + 1),
      cur = new Array(b.length + 1),
      i,
      j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur[0] = i;
      for (j = 1; j <= b.length; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) {
          cur[j] = Math.min(cur[j], prev[j - 2] + 1); // transpozice
        }
      }
      var t = prev;
      prev = cur;
      cur = t;
    }
    return prev[b.length];
  }
  function bigrams(s) {
    var out = [];
    for (var i = 0; i < s.length - 1; i++) out.push(s.substr(i, 2));
    return out;
  }
  function dice(a, b) {
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    var A = bigrams(a),
      B = bigrams(b),
      hits = 0,
      used = new Array(B.length);
    for (var i = 0; i < A.length; i++) {
      for (var j = 0; j < B.length; j++) {
        if (!used[j] && A[i] === B[j]) {
          used[j] = 1;
          hits++;
          break;
        }
      }
    }
    return (2 * hits) / (A.length + B.length);
  }
  function subseq(q, s) {
    // kolik znaku dotazu jde v poradi najit
    var i = 0;
    for (var j = 0; j < s.length && i < q.length; j++) if (s.charAt(j) === q.charAt(i)) i++;
    return q.length ? i / q.length : 0;
  }
  /* skóre podobnosti 0..1 */
  function similarity(q, name) {
    if (!q || !name) return 0;
    if (q === name) return 1;
    if (name.indexOf(q) === 0) return 0.97 - Math.min(0.2, (name.length - q.length) * 0.01);
    if (name.indexOf(q) > 0) return 0.88;
    var L = Math.max(q.length, name.length);
    var lev = 1 - levenshtein(q, name) / L;
    var d = dice(q, name);
    var sub = subseq(q, name) * 0.72;
    var s = Math.max(lev, d, sub);
    if (q.charAt(0) === name.charAt(0)) s += 0.04;
    if (q.charAt(q.length - 1) === name.charAt(name.length - 1)) s += 0.04;
    // shoda částí: hledej 3znakové a delší kousky dotazu uvnitř jména
    if (q.length >= 4) {
      for (var len = Math.min(q.length, 6); len >= 4; len--) {
        for (var i = 0; i + len <= q.length; i++) {
          if (name.indexOf(q.substr(i, len)) >= 0) {
            s = Math.max(s, 0.56 + 0.02 * len);
          }
        }
      }
    }
    return s;
  }

  /* ---------- index hráčů ---------- */
  var players = new Map(); // nick -> {nick, recs[]}
  var byNorm = new Map(); // norm(nick) -> nick
  var list = []; // [{nick, nrm, last}]

  function buildIndex() {
    players.clear();
    byNorm.clear();
    list.length = 0;
    DATA.records.forEach(function (r) {
      if (!r || !r.nick) return;
      var nick = String(r.nick).trim();
      if (!nick || nick === "-") return;
      var p = players.get(nick);
      if (!p) {
        p = { nick: nick, recs: [] };
        players.set(nick, p);
      }
      p.recs.push(r);
    });
    players.forEach(function (p) {
      // sloučení duplicitních záznamů stejného věku (např. vláda + čísla)
      var byVek = new Map();
      p.recs.forEach(function (r) {
        var cur = byVek.get(r.vek);
        if (!cur) {
          byVek.set(r.vek, r);
          return;
        }
        if (cur.planety == null && r.planety != null) cur.planety = r.planety;
        if (cur.populace == null && r.populace != null) cur.populace = r.populace;
        if (!cur.rasa && r.rasa) cur.rasa = r.rasa;
        if (!cur.funkce && r.funkce) cur.funkce = r.funkce;
        if (!cur.aliance && r.aliance) cur.aliance = r.aliance;
        var st = {};
        (cur.status || []).concat(r.status || []).forEach(function (x) {
          st[x] = 1;
        });
        cur.status = Object.keys(st);
      });
      p.recs = Array.from(byVek.values());
      // kazdy status jen jednou
      p.recs.forEach(function (r) {
        r.status = Array.from(new Set(r.status || []));
      });
      p.recs.forEach(function (r) {
        // novacek je jen status, funkce zustava obcan
        if (r.funkce === "novacek") {
          r.status = (r.status || []).concat(["novacek"]);
          r.funkce = null;
        }
        if ((r.status || []).indexOf("admin") >= 0 && !r.funkce) r.funkce = "admin";
        if (r.funkce === "admin" && (!r.rasa || norm(r.rasa) === "admin")) r.rasa = null; // admin neni rasa
        // admin a NPC Tartarus/Ashrak maji vzdy Platinum
        if (r.funkce === "admin" || /^(tartarus|ashrak)$/i.test(r.nick)) {
          var st = (r.status || []).filter(function (x) {
            return x !== "gold";
          });
          if (st.indexOf("platinum") < 0) st.push("platinum");
          r.status = st;
        }
        if (!r.funkce && (r.planety != null || r.populace != null || r.rasa)) r.funkce = "obcan";
      });
      if (p.recs.length > 1) {
        p.recs.sort(function (a, b) {
          return a.vek - b.vek;
        });
      }
      var nrm = norm(p.nick);
      if (!byNorm.has(nrm)) byNorm.set(nrm, p.nick);
      p.nrm = nrm;
      p.map = normMap(p.nick);
      p.last = p.recs[p.recs.length - 1];
      list.push(p);
    });
    // localeCompare je na 52 tisích jmen drahý; předpočítaný klíč je mnohonásobně rychlejší
    list.forEach(function (p) {
      p.sortName = p.nick.toLowerCase();
    });
    list.sort(function (a, b) {
      if (b.recs.length !== a.recs.length) return b.recs.length - a.recs.length;
      return a.sortName < b.sortName ? -1 : a.sortName > b.sortName ? 1 : 0;
    });
  }

  /* ---------- kandidáti pro našeptávač ---------- */
  function candidates(term, limit) {
    var q = norm(term);
    if (!q) return [];
    var out = [],
      ql = q.length;
    for (var i = 0; i < list.length; i++) {
      var p = list[i],
        n = p.nrm,
        nl = n.length;
      // rychlé síto, aby se podobnost nepočítala u všech jmen
      if (ql === 1) {
        if (n.indexOf(q) !== 0) continue;
      } else if (Math.abs(nl - ql) > 3 && n.indexOf(q) < 0) continue;
      var sc = similarity(q, n);
      if (sc >= 0.42) out.push({ p: p, score: sc });
    }
    out.sort(function (a, b) {
      return b.score - a.score || b.p.recs.length - a.p.recs.length;
    });
    return out.slice(0, limit || 8);
  }

  /* ---------- stav hráče ---------- */
  function summarize(p) {
    var recs = p.recs;
    var maxP = 0,
      maxPop = 0,
      raceCount = {},
      statuses = {},
      roles = {},
      bestRole = null;
    recs.forEach(function (r) {
      if (r.planety != null && r.planety > maxP) maxP = r.planety;
      if (r.populace != null && r.populace > maxPop) maxPop = r.populace;
      if (r.rasa && norm(r.rasa) !== "admin") raceCount[r.rasa] = (raceCount[r.rasa] || 0) + 1;
      (r.status || []).forEach(function (s) {
        statuses[s] = (statuses[s] || 0) + 1;
      });
      var f = roleOf(r);
      if (
        f &&
        ["vudce", "zastupce", "ministr", "admin", "veteran", "moderator", "ucitel", "rs"].indexOf(f) >= 0
      ) {
        roles[f] = (roles[f] || 0) + 1;
      }
    });
    var topRace =
      Object.keys(raceCount).sort(function (a, b) {
        return raceCount[b] - raceCount[a];
      })[0] || null;
    var topRole =
      Object.keys(roles).sort(function (a, b) {
        return roles[b] - roles[a];
      })[0] || null;
    return {
      maxP: maxP,
      maxPop: maxPop,
      topRace: topRace,
      topRole: topRole,
      statuses: Object.keys(statuses),
    };
  }

  /* ---------- sparkline ---------- */
  var svgSeq = 0;
  function sparkline(recs) {
    var pts = recs.filter(function (r) {
      return r.planety != null || r.populace != null;
    });
    if (pts.length < 2) return "";
    var W = 640,
      H = 120,
      P = 8;
    var maxP =
      Math.max.apply(
        null,
        pts.map(function (r) {
          return r.planety || 0;
        }),
      ) || 1;
    var maxPop =
      Math.max.apply(
        null,
        pts.map(function (r) {
          return r.populace || 0;
        }),
      ) || 1;
    function x(i) {
      return P + (i * (W - 2 * P)) / Math.max(1, pts.length - 1);
    }
    function yP(v) {
      return H - P - ((v || 0) / maxP) * (H - 2 * P);
    }
    function yPop(v) {
      return H - P - ((v || 0) / maxPop) * (H - 2 * P);
    }
    var lineP = "",
      linePop = "",
      areaP = "";
    pts.forEach(function (r, i) {
      lineP += (i ? " L" : "M") + x(i).toFixed(1) + " " + yP(r.planety).toFixed(1);
      linePop += (i ? " L" : "M") + x(i).toFixed(1) + " " + yPop(r.populace).toFixed(1);
    });
    areaP = lineP + " L" + x(pts.length - 1).toFixed(1) + " " + (H - P) + " L" + P + " " + (H - P) + " Z";
    var id = "g" + ++svgSeq;
    return (
      '<svg viewBox="0 0 ' +
      W +
      " " +
      H +
      '" preserveAspectRatio="none" role="img" aria-label="Vývoj planet a populace">' +
      "<defs>" +
      '<linearGradient id="' +
      id +
      'a" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="var(--accent)" stop-opacity=".34"/>' +
      '<stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>' +
      "</linearGradient>" +
      "</defs>" +
      '<path d="' +
      areaP +
      '" fill="url(#' +
      id +
      'a)"/>' +
      '<path d="' +
      lineP +
      '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>' +
      '<path d="' +
      linePop +
      '" fill="none" stroke="var(--accent2)" stroke-width="1.6" stroke-dasharray="5 4" stroke-linejoin="round" opacity=".85" vector-effect="non-scaling-stroke"/>' +
      "</svg>"
    );
  }

  /* ---------- pořadí v rámci věku (planety, populace) ---------- */
  // pro každý věk se spočítá pořadí hráčů podle planet a podle populace;
  // stejná hodnota = stejné pořadí (1., 1., 3., …)
  var RANKS = { planety: new Map(), populace: new Map() };
  var RANK_KEYS = ["planety", "populace"];
  var RANK_TITLE = { planety: "Umístění v planetách", populace: "Umístění v populaci" };
  function buildRanks() {
    RANK_KEYS.forEach(function (key) {
      var byAge = new Map();
      (DATA.records || []).forEach(function (r) {
        if (!r || !r.nick || r[key] == null) return;
        var arr = byAge.get(r.vek);
        if (!arr) {
          arr = [];
          byAge.set(r.vek, arr);
        }
        arr.push(r);
      });
      var out = new Map();
      byAge.forEach(function (arr, vek) {
        arr.sort(function (a, b) {
          return b[key] - a[key];
        });
        var m = new Map(),
          prev = null,
          prevRank = 0;
        arr.forEach(function (r, i) {
          if (prev === null || r[key] !== prev) {
            prevRank = i + 1;
            prev = r[key];
          }
          m.set(r.nick, prevRank);
        });
        out.set(vek, m);
      });
      RANKS[key] = out;
    });
  }
  // 1.–3. má vlastní barvu, 4.–20. společnou, zbytek neutrální
  function rankLevel(rank) {
    return rank <= 3 ? rank : rank <= 20 ? 4 : 0;
  }
  function numCell(r, key) {
    return '<td class="num">' + (r[key] == null ? '<span class="empty">—</span>' : fmt(r[key])) + "</td>";
  }
  function rankCell(r, key) {
    if (r[key] == null) return '<td class="rankcell"><span class="empty">—</span></td>';
    var m = RANKS[key].get(r.vek);
    var rank = m ? m.get(r.nick) : null;
    if (rank == null) return '<td class="rankcell"><span class="empty">—</span></td>';
    return (
      '<td class="rankcell"><span class="rk rk' +
      rankLevel(rank) +
      '" title="' +
      RANK_TITLE[key] +
      " v " +
      esc(ageLabel(r.vek)) +
      ". věku: " +
      rank +
      '.">' +
      rank +
      ".</span></td>"
    );
  }

  /* ---------- karta hráče ---------- */
  // avatar: z archivu profilů, jinak výchozí obrázek hry (0.jpg)
  function avatarHtml(nick, cls) {
    var pr = profilOf(nick);
    var src = (pr && pr.a) || DEFAULT_AV;
    return (
      '<div class="avatar has-img ' +
      cls +
      '">' +
      '<img src="' +
      esc(src) +
      '" alt="Avatar hráče ' +
      esc(nick) +
      '" width="56" height="56" loading="lazy" decoding="async" data-fb="' +
      esc(DEFAULT_AV_URL) +
      '">' +
      "</div>"
    );
  }

  // sekce „Profil z archivu“: medaile + text ze stránky o mně
  function profilSection(nick) {
    var pr = profilOf(nick);
    if (!pr) return "";

    var medals = "";
    // medaile za umístění se nezobrazují – umístění je vidět v tabulce věků
    var medalList = (pr.m || []).filter(function (m) {
      return !/umístěn/i.test((m && m[0]) || "");
    });
    if (medalList.length) {
      medals =
        '<div class="medaile">' +
        medalList
          .map(function (m) {
            var label = esc(m[0]);
            if (m[1])
              return (
                '<span class="medal" title="' +
                label +
                '"><img src="' +
                esc(m[1]) +
                '" alt="" width="20" height="20" loading="lazy" decoding="async">' +
                label +
                "</span>"
              );
            return '<span class="medal noimg" title="' + label + '"><i></i>' + label + "</span>";
          })
          .join("") +
        "</div>";
    }

    var text = pr.t ? String(pr.t) : "";
    var long = text.length > 420 || text.split("\n").length > 6;
    var body = text
      ? '<div class="ptext' +
        (long ? " clamp" : "") +
        '">' +
        esc(text) +
        "</div>" +
        (long ? '<button type="button" class="ptext-more" data-expand="1">Celý profil</button>' : "")
      : "";

    if (!medals && !body) return "";

    return (
      '<section class="parchiv">' +
      '<div class="parchiv-head"><span class="parchiv-t">Profil z archivu</span>' +
      (pr.d ? '<span class="parchiv-d">staženo ' + esc(pr.d) + "</span>" : "") +
      "</div>" +
      medals +
      body +
      "</section>"
    );
  }

  function playerCard(p) {
    var s = summarize(p);
    var last = p.last,
      lastRole = roleOf(last) || s.topRole;
    var lastRecTmp = p.recs[p.recs.length - 1] || {};
    var cls = nickCls(colorRole(lastRecTmp, lastRole));
    var recs = p.recs;
    var first = recs[0].vek,
      lastVek = recs[recs.length - 1].vek;
    var hasAli = recs.some(function (r) {
      return r.aliance;
    });

    var badges = "";
    var lastRec = p.recs[p.recs.length - 1] || {};
    // nahore jen statusy z posledniho veku
    s.statuses = sortStatuses(lastRec.status || []);
    lastRole = (lastRec.status || []).indexOf("admin") >= 0 ? "admin" : roleOf(lastRec);
    s.statuses.forEach(function (st) {
      if (st === lastRole) return;
      if (ROLES[st] && ROLES[lastRole] && ROLES[st].label === ROLES[lastRole].label) return;
      if (STATUSES[st]) badges += statusBadge(st);
      else if (ROLES[st])
        badges += '<span class="badge ' + ROLES[st].cls + '">' + ROLES[st].label + "</span>";
    });
    if (lastRole)
      badges += '<span class="badge ' + roleCls(lastRole) + '">' + esc(roleLabel(lastRole)) + "</span>";
    playedElsewhere(p.nick).forEach(function (k) {
      badges +=
        '<a class="badge game-link r-' +
        k +
        '" href="' +
        esc(hrefGameNick(k, p.nick)) +
        '" data-goto="' +
        k +
        '" data-nick="' +
        esc(p.nick) +
        '"' +
        ' title="Zobrazit v: ' +
        GAMES[k].name +
        '" aria-label="Zobrazit v ' +
        GAMES[k].name +
        '">' +
        GAME_ICON[k] +
        "</a>";
    });

    var strip = recs
      .map(function (r) {
        var f = roleOf(r);
        var t = "Věk " + ageLabel(r.vek) + (r.rasa ? " · " + r.rasa : "") + (f ? " · " + roleLabel(f) : "");
        return '<span class="' + roleCls(f) + '" title="' + esc(t) + '"></span>';
      })
      .join("");

    var stats =
      tile(recs.length, plural(recs.length, "věk", "věky", "věků")) +
      tile(first + "–" + lastVek, "rozsah") +
      tile(fmt(s.maxP || null), "max planet") +
      tile(fmt(s.maxPop || null), "max populace") +
      tile(s.topRace || "—", "převažující rasa") +
      (s.topRole ? tile(roleLabel(s.topRole), "nejčastěji") : "") +
      tile(
        (function () {
          var v = recs.filter(function (r) {
            return r.planety != null;
          });
          return v.length
            ? Math.round(
                v.reduce(function (a, r) {
                  return a + r.planety;
                }, 0) / v.length,
              )
            : null;
        })(),
        "průměrně planet",
      );

    var ordered = recs.slice().reverse();
    if (CARD_SORT.key && CARD_SORT.dir) {
      ordered.sort(function (a, b) {
        var va = a[CARD_SORT.key],
          vb = b[CARD_SORT.key];
        if (va == null) return 1;
        if (vb == null) return -1;
        return CARD_SORT.dir > 0 ? vb - va : va - vb;
      });
    }
    var rows = ordered
      .map(function (r) {
        var isAdmin = (r.status || []).indexOf("admin") >= 0 || (r.rasa && norm(r.rasa) === "admin");
        if (r.rasa && norm(r.rasa) === "admin") r.rasa = null;
        var f = isAdmin ? "admin" : roleOf(r);
        return (
          "<tr>" +
          '<td class="num"><a href="' +
          esc(hrefAge(r.vek)) +
          '" data-age="' +
          r.vek +
          '" style="color:inherit;text-decoration:none;border-bottom:1px dotted currentColor">' +
          esc(ageLabel(r.vek)) +
          "</a></td>" +
          '<td class="rasa' +
          (isAdmin ? " admin" : "") +
          '">' +
          (r.rasa
            ? '<a href="' +
              esc(hrefRace(r.rasa)) +
              '" data-race="' +
              esc(r.rasa) +
              '" data-race-age="' +
              r.vek +
              '" style="color:inherit;text-decoration:none;border-bottom:1px dotted currentColor">' +
              esc(r.rasa) +
              "</a>"
            : "—") +
          "</td>" +
          (hasAli ? '<td class="rasa">' + esc(r.aliance || "—") + "</td>" : "") +
          "<td>" +
          (f
            ? '<span class="rolechip ' + roleCls(f) + '"><i class="dot"></i>' + esc(roleLabel(f)) + "</span>"
            : '<span class="empty">—</span>') +
          "</td>" +
          "<td>" +
          (function () {
            var st = sortStatuses(
              (r.status || []).filter(function (x) {
                return !(ROLES[x] && f && ROLES[x].label === roleLabel(f));
              }),
            )
              .map(function (x) {
                if (STATUSES[x])
                  return (
                    '<img class="st-ico st-img st-' +
                    x +
                    '" src="' +
                    STATUS_IMG[x] +
                    '" alt="' +
                    STATUSES[x].label +
                    '" title="' +
                    STATUSES[x].label +
                    '" style="vertical-align:middle;display:inline-block">'
                  );
                if (ROLES[x])
                  return (
                    '<span class="rolechip ' +
                    ROLES[x].cls +
                    '" style="padding:1px 6px;font-size:10px">' +
                    ROLES[x].label +
                    "</span>"
                  );
                return "";
              })
              .join(" ");
            return st || '<span class="empty">—</span>';
          })() +
          "</td>" +
          numCell(r, "planety") +
          rankCell(r, "planety") +
          numCell(r, "populace") +
          rankCell(r, "populace") +
          "</tr>"
        );
      })
      .join("");

    var chart = sparkline(recs);

    return (
      '<article class="pcard">' +
      '<div class="pcard-head">' +
      avatarHtml(p.nick, cls) +
      '<div class="head-txt">' +
      '<h2 class="nick ' +
      cls +
      '">' +
      esc(p.nick) +
      "</h2>" +
      '<div class="sub">' +
      esc(last.rasa || "—") +
      " · " +
      recs.length +
      " " +
      (recs.length === 1 ? "věk" : recs.length < 5 ? "věky" : "věků") +
      " · " +
      ageLabel(first) +
      "–" +
      ageLabel(lastVek) +
      (function () {
        var sp = playedText(recs.length);
        return sp ? " · " + sp : "";
      })() +
      "</div>" +
      "</div>" +
      '<div class="badges">' +
      badges +
      "</div>" +
      "</div>" +
      profilSection(p.nick) +
      '<div class="strip">' +
      strip +
      "</div>" +
      '<div class="stats">' +
      stats +
      "</div>" +
      (chart
        ? '<div class="chart">' +
          chart +
          '<div class="chart-legend"><span><i style="background:var(--accent)"></i>planety</span><span><i style="background:var(--accent2)"></i>populace</span></div></div>'
        : "") +
      '<div class="tablewrap"><table><thead><tr>' +
      "<th>Věk</th><th>Rasa</th>" +
      (hasAli ? "<th>Aliance</th>" : "") +
      "<th>Funkce</th><th>Status</th>" +
      '<th class="sortable" data-sort="planety" style="text-align:right;cursor:pointer">Planety' +
      (CARD_SORT.key === "planety" ? (CARD_SORT.dir > 0 ? " ▲" : " ▼") : "") +
      "</th>" +
      '<th class="rankhead" title="Umístění v počtu planet v daném věku">Pořadí</th>' +
      '<th class="sortable" data-sort="populace" style="text-align:right;cursor:pointer">Populace' +
      (CARD_SORT.key === "populace" ? (CARD_SORT.dir > 0 ? " ▲" : " ▼") : "") +
      "</th>" +
      '<th class="rankhead" title="Umístění v populaci v daném věku">Pořadí</th>' +
      "</tr></thead><tbody>" +
      rows +
      "</tbody></table></div>" +
      "</article>"
    );
  }
  /* odehrana doba: jeden odehrany vek = 2 mesice */
  function playedText(n) {
    var mes = (n || 0) * 2;
    if (!mes) return "";
    var roky = Math.floor(mes / 12),
      mm = mes % 12;
    return (
      (roky ? roky + " " + (roky === 1 ? "rok" : roky < 5 ? "roky" : "let") : "") +
      (roky && mm ? " a " : "") +
      (mm ? mm + " " + (mm === 1 ? "měsíc" : mm < 5 ? "měsíce" : "měsíců") : "")
    );
  }
  function tile(v, label) {
    return '<div class="stat"><b>' + esc(v) + "</b><span>" + esc(label) + "</span></div>";
  }
  function initials(nick) {
    var clean = String(nick).replace(/[^A-Za-z0-9]/g, "");
    return (clean.substr(0, 2) || "?")[0].toUpperCase() + (clean.substr(1, 1) || "").toLowerCase();
  }

  /* ---------- vyhledávání ---------- */
  var form = document.getElementById("searchForm");
  var input = document.getElementById("q");
  var sugBox = document.getElementById("suggest");
  var results = document.getElementById("results");
  var sugItems = [],
    sugSel = -1;

  function termOf(value) {
    var i = value.lastIndexOf(",");
    return (i >= 0 ? value.slice(i + 1) : value).trim();
  }
  function replaceTerm(value, repl) {
    var i = value.lastIndexOf(",");
    var head = i >= 0 ? value.slice(0, i + 1) : "";
    return head + (head && !head.endsWith(" ") ? " " : "") + repl;
  }

  function renderSuggest() {
    var term = termOf(input.value);
    if (!term) {
      hideSuggest();
      return;
    }
    var c = candidates(term, 8);
    sugItems = c;
    sugSel = -1;
    if (!c.length) {
      hideSuggest();
      return;
    }
    var q = norm(term);
    var html =
      '<div class="sug-head">Našeptávač · ' + c.length + " " + (c.length === 1 ? "shoda" : "shod") + "</div>";
    html += c
      .map(function (it, i) {
        var p = it.p,
          f = roleOf(p.last) || null;
        var n = p.nick,
          nrm = p.nrm,
          pos = nrm.indexOf(q);
        var label = esc(n);
        if (pos >= 0 && q.length >= 1) {
          // zvýraznění v originálním nicku podle pozice v normalizovaném tvaru
          var map = p.map || normMap(n);
          var start = pos < map.length ? map[pos] : -1;
          if (start >= 0) {
            var end = map[Math.min(pos + q.length, map.length - 1)];
            label =
              esc(n.slice(0, start)) + "<mark>" + esc(n.slice(start, end)) + "</mark>" + esc(n.slice(end));
          }
        }
        return (
          '<a class="sug" href="' +
          esc(hrefNick(n)) +
          '" data-nick="' +
          esc(n) +
          '" role="option">' +
          '<i class="sug-dot ' +
          roleCls(f) +
          '"></i>' +
          '<span class="sug-name ' +
          roleCls(f) +
          '">' +
          label +
          "</span>" +
          '<span class="sug-meta">' +
          esc(p.last.rasa || "") +
          " · věk " +
          p.last.vek +
          "</span>" +
          '<span class="sug-why">' +
          p.recs.length +
          " věků</span>" +
          "</a>"
        );
      })
      .join("");
    sugBox.innerHTML = html;
    sugBox.classList.add("on");
    sugSel = -1;
  }
  var sugTick = 0;
  function hideSuggest() {
    if (sugTick) {
      cancelAnimationFrame(sugTick);
      sugTick = 0;
    }
    sugBox.classList.remove("on");
    sugSel = -1;
  }
  // našeptávač se počítá nejvýš jednou za snímek, ne při každém stisku klávesy
  function scheduleSuggest() {
    if (sugTick) return;
    sugTick = requestAnimationFrame(function () {
      sugTick = 0;
      renderSuggest();
    });
  }

  function selectSug(i) {
    if (i < 0 || i >= sugItems.length) return;
    var nick = sugItems[i].p.nick;
    input.value = replaceTerm(input.value, nick);
    hideSuggest();
    submit();
  }

  function submit() {
    var raw = input.value.trim();
    if (!raw) return;
    if (!list.length) {
      results.innerHTML = emptyState();
      return;
    }
    var terms = raw
      .split(",")
      .map(function (t) {
        return t.trim();
      })
      .filter(Boolean);
    var exact = [],
      missing = [],
      starts = [];
    terms.forEach(function (t) {
      var n = norm(t);
      // přesný nick má přednost, ať se nezamění třeba „Ada“ a „ada“
      var hit = players.has(t) ? t : byNorm.get(n);
      if (hit) {
        if (exact.indexOf(hit) < 0) exact.push(hit);
        return;
      }
      // začátek nicku: hledaný text je začátkem nicku
      var pre = list
        .filter(function (p) {
          return p.nrm.indexOf(n) === 0;
        })
        .slice(0, 3);
      if (pre.length) {
        pre.forEach(function (p) {
          if (starts.indexOf(p.nick) < 0) starts.push(p.nick);
        });
      } else missing.push(t);
    });

    var html = "";
    var all = exact.concat(starts);
    if (all.length) {
      html +=
        '<div class="results-head section-title" style="margin:0 0 -6px">' +
        all.length +
        " " +
        plural(all.length, "hráč", "hráči", "hráčů") +
        "</div>";
      html += all
        .map(function (n) {
          return playerCard(players.get(n));
        })
        .join("");
    }

    missing.forEach(function (t) {
      var c = candidates(t, 8);
      if (c.length) {
        html +=
          '<div class="notice"><h3>Nemysleli jste náhodou: „' +
          esc(t) +
          "“?</h3>" +
          '<p>Přesná shoda neexistuje — našel jsem nicky, které znějí nebo vypadají podobně.</p><div class="chips">' +
          c
            .map(function (it) {
              var p = it.p,
                f = roleOf(p.last);
              return (
                '<a class="chip ' +
                roleCls(colorRole(p, f)) +
                '" href="' +
                esc(hrefNick(p.nick)) +
                '" data-nick="' +
                esc(p.nick) +
                '">' +
                '<i class="dot"></i>' +
                esc(p.nick) +
                "<small>věk " +
                p.last.vek +
                "</small></a>"
              );
            })
            .join("") +
          "</div></div>";
      } else {
        html +=
          '<div class="notice"><h3>„' +
          esc(t) +
          "“ nikde není</h3><p>Ani podobný nick jsem v archivu nenašel. Zkus jiný tvar jména, nebo kratší část.</p></div>";
      }
    });

    results.innerHTML = html;
    results.scrollIntoView({ behavior: "smooth", block: "nearest" });
    syncUrl(true);
  }

  /* ---------- odkaz na hledani (URL) ---------- */
  var urlMute = false; // pri obnove z historie se nezapisuje novy stav
  var urlDepth = 0; // kolik hledani je v historii
  var nav = { tab: "search", mode: "age", vek: null, rasa: "", sekce: "hraci" }; // co je zrovna na obrazovce

  // každý odkaz v aplikaci míří na skutečnou URL (stejný tvar, jaký skládá syncUrl),
  // aby šel otevřít v nové kartě prostředním tlačítkem nebo přes ctrl+klik
  function urlParams(params) {
    if (current !== "sg1") params.unshift("hra=" + encodeURIComponent(current));
    return "?" + params.join("&");
  }
  function hrefNick(nick) {
    return urlParams(["q=" + encodeURIComponent(nick).replace(/%2C/gi, ",")]);
  }
  function hrefAge(vek) {
    return urlParams(["tab=veky", "vek=" + vek]);
  }
  function hrefRace(rasa) {
    return urlParams(["tab=rasy", "rasa=" + encodeURIComponent(rasa)]);
  }
  function hrefRaceAge(rasa, vek) {
    return urlParams(["tab=rasy", "rasa=" + encodeURIComponent(rasa), "vek=" + vek]);
  }
  function hrefGameNick(k, nick) {
    var p = ["q=" + encodeURIComponent(nick).replace(/%2C/gi, ",")];
    if (k !== "sg1") p.unshift("hra=" + encodeURIComponent(k));
    return "?" + p.join("&");
  }

  function syncUrl(push) {
    if (urlMute) return;
    var params = [];
    if (current !== "sg1") params.push("hra=" + encodeURIComponent(current));
    if (nav.tab === "ages") {
      params.push("tab=veky");
      if (nav.mode !== "race" && nav.vek != null) params.push("vek=" + nav.vek);
      if (AGE_VIEW.vek != null) {
        if (AGE_VIEW.part && AGE_VIEW.part !== "rasy") params.push("cast=" + AGE_VIEW.part);
        if (AGE_VIEW.races) {
          var onRaces = AGE_VIEW.raceMenu.filter(function (k) {
            return AGE_VIEW.races[k];
          });
          if (onRaces.length)
            params.push("rasa=" + encodeURIComponent(onRaces.join(",")).replace(/%2C/gi, ","));
        }
        if (AGE_VIEW.roles) {
          var onRoles = AGE_VIEW.roleMenu.filter(function (k) {
            return AGE_VIEW.roles[k];
          });
          if (onRoles.length)
            params.push(
              "funkce=" +
                encodeURIComponent(
                  onRoles
                    .map(function (k) {
                      return k === "" ? "zadna" : k;
                    })
                    .join(","),
                ).replace(/%2C/gi, ","),
            );
        }
        if (AGE_VIEW.filter) params.push("filtr=" + encodeURIComponent(AGE_VIEW.filter));
        if (AGE_VIEW.statuses) {
          var onStatus = AGE_VIEW.statusMenu.filter(function (k) {
            return AGE_VIEW.statuses[k];
          });
          if (onStatus.length)
            params.push("status=" + encodeURIComponent(onStatus.join(",")).replace(/%2C/gi, ","));
        }
        if (AGE_VIEW.sortKey !== "planety" || AGE_VIEW.sortDir !== -1) {
          params.push("sort=" + AGE_VIEW.sortKey);
          if (AGE_VIEW.sortDir === 1) params.push("dir=asc");
        }
      }
    } else if (nav.tab === "races") {
      params.push("tab=rasy");
      if (nav.rasa) params.push("rasa=" + encodeURIComponent(nav.rasa));
      if (nav.mode === "raceAge" && nav.vek != null) params.push("vek=" + nav.vek);
    } else if (nav.tab === "hall") {
      params.push("tab=sin-slavy");
      if (nav.sekce === "rasy") params.push("sekce=rasy");
      else if (nav.sekce === "aliance") params.push("sekce=aliance");
    } else {
      var q = input.value.trim();
      if (q && results.children.length) params.push("q=" + encodeURIComponent(q).replace(/%2C/gi, ","));
    }
    var url = location.pathname + (params.length ? "?" + params.join("&") : "");
    if (url === location.pathname + location.search) {
      return;
    }
    if (push) {
      urlDepth++;
      history.pushState({ i: urlDepth }, "", url);
    } else {
      history.replaceState({ i: urlDepth }, "", url);
    }
  }

  // stav záložky Věky z URL: podsekce, filtr, statusy a řazení tabulky Hráči
  function applyAgeUrl(p, rasa) {
    var cast = p.get("cast");
    if (
      cast === "rasy" ||
      cast === "hraci-rasy" ||
      cast === "hraci" ||
      cast === "statusy" ||
      cast === "topop"
    )
      AGE_VIEW.part = cast;
    if (AGE_VIEW.part === "topop" && !AGE_VIEW.hasTopop) AGE_VIEW.part = "rasy";
    if (rasa) {
      var onRaces = rasa.split(",");
      var rmap = {};
      AGE_VIEW.raceMenu.forEach(function (k) {
        rmap[k] = onRaces.indexOf(k) >= 0;
      });
      AGE_VIEW.races = rmap;
    }
    var funkce = p.get("funkce");
    if (funkce != null) {
      var onRoles = funkce.split(",").map(function (t) {
        return t === "zadna" ? "" : t;
      });
      var fmap = {};
      AGE_VIEW.roleMenu.forEach(function (k) {
        fmap[k] = onRoles.indexOf(k) >= 0;
      });
      AGE_VIEW.roles = fmap;
    }
    var filtr = p.get("filtr");
    if (filtr) {
      AGE_VIEW.filter = filtr;
      var fi = document.getElementById("ageFilter");
      if (fi) fi.value = filtr;
    }
    var st = p.get("status");
    if (st != null) {
      var on = st.split(",");
      var map = {};
      AGE_VIEW.statusMenu.forEach(function (k) {
        map[k] = on.indexOf(k) >= 0;
      });
      AGE_VIEW.statuses = map;
      Array.prototype.forEach.call(
        document.querySelectorAll("#ageStatusMenu input[data-st]"),
        function (cb) {
          cb.checked = !!map[cb.getAttribute("data-st")];
        }
      );
    }
    var sort = p.get("sort");
    if (sort) {
      AGE_VIEW.sortKey = sort;
      AGE_VIEW.sortDir = p.get("dir") === "asc" ? 1 : -1;
    }
    renderAgePart();
    renderAgePlayers();
  }

  function applyUrl() {
    var p = new URLSearchParams(location.search);
    var hra = p.get("hra");
    var tab = p.get("tab") || "search";
    var q = p.get("q") || "";
    var rasa = p.get("rasa") || "";
    var vekRaw = p.get("vek");
    var vek = vekRaw && /^\d+$/.test(vekRaw) ? Number(vekRaw) : null;
    // chybejici "hra" znamena vychozi SG-1
    var target = hra && GAMES[hra] ? hra : "sg1";
    if (target !== current) switchGame(target, true);

    urlMute = true;
    input.value = "";
    results.innerHTML = "";
    hideSuggest();
    nav.tab = "search";
    nav.mode = "age";
    nav.rasa = "";
    nav.vek = null;

    if (tab === "veky" || tab === "rasy") {
      if (tab === "rasy" && rasa) {
        // rasa patří do záložky Rasy
        if (vek != null) {
          showRaceAge(rasa, vek);
          nav.mode = "raceAge";
        } else {
          showRace(rasa);
          nav.mode = "race";
        }
        nav.tab = "races";
        nav.rasa = rasa;
        nav.vek = vek;
      } else if (tab === "rasy") {
        showTab("races");
        nav.mode = "age";
        nav.tab = "races";
      } else {
        showTab("ages");
        var vv = vek != null ? vek : null;
        if (vv != null) {
          AGE_VIEW.race = "";
          ageSelect.value = String(vv);
          showAge(vv, true);
          applyAgeUrl(p, rasa);
        }
        nav.mode = "age";
        nav.tab = "ages";
        nav.rasa = rasa;
        nav.vek = vek;
      }
    } else if (tab === "sin-slavy") {
      var sekce = p.get("sekce");
      nav.sekce = sekce === "rasy" || sekce === "aliance" ? sekce : "hraci";
      hallFor = null;
      showTab("hall");
    } else {
      showTab("search");
      nav.tab = "search";
      if (q) {
        input.value = q;
        submit();
      }
    }
    urlMute = false;
  }

  window.addEventListener("popstate", function (e) {
    urlDepth = (e.state && e.state.i) || 0;
    applyUrl();
  });

  /* ---------- události ---------- */
  input.addEventListener("input", scheduleSuggest);
  input.addEventListener("focus", function () {
    if (input.value.trim()) scheduleSuggest();
  });
  input.addEventListener("keydown", function (e) {
    var open = sugBox.classList.contains("on");
    if (e.key === "ArrowDown" && open) {
      e.preventDefault();
      sugSel = (sugSel + 1) % sugItems.length;
      paintSel();
    } else if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      sugSel = (sugSel - 1 + sugItems.length) % sugItems.length;
      paintSel();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && sugSel >= 0 && sugItems[sugSel]) {
        selectSug(sugSel);
      } else {
        hideSuggest();
        submit();
      }
    } else if (e.key === "Tab" && open && sugItems.length) {
      e.preventDefault();
      selectSug(0);
    } else if (e.key === "Escape") {
      hideSuggest();
    }
  });
  function paintSel() {
    Array.prototype.forEach.call(sugBox.querySelectorAll(".sug"), function (el, i) {
      el.classList.toggle("sel", i === sugSel);
    });
    var el = sugBox.querySelectorAll(".sug")[sugSel];
    if (el) el.scrollIntoView({ block: "nearest" });
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    hideSuggest();
    submit();
  });
  sugBox.addEventListener("click", function (e) {
    var b = e.target.closest(".sug");
    if (!b) return;
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    var nick = b.getAttribute("data-nick");
    input.value = replaceTerm(input.value, nick);
    hideSuggest();
    submit();
  });
  function openNick(nick) {
    input.value = nick;
    hideSuggest();
    showTab("search");
    nav.tab = "search";
    submit();
  }
  document.addEventListener("click", function (e) {
    // ctrl/cmd/shift klik nebo jiné než levé tlačítko necháme prohlížeči,
    // aby odkaz otevřel v nové kartě (odkazy mají skutečnou URL)
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    // rozbalení dlouhého textu z archivu profilů
    var exp = e.target.closest("[data-expand]");
    if (exp) {
      e.preventDefault();
      var sec = exp.parentElement;
      var box = sec && sec.querySelector(".ptext");
      if (box) {
        var opened = !box.classList.toggle("clamp");
        exp.textContent = opened ? "Skrýt profil" : "Celý profil";
      }
      return;
    }
    var srt = e.target.closest("[data-sort]");
    if (srt) {
      e.preventDefault();
      var k = srt.getAttribute("data-sort");
      if (CARD_SORT.key !== k) {
        CARD_SORT.key = k;
        CARD_SORT.dir = 1;
      } else if (CARD_SORT.dir === 1) {
        CARD_SORT.dir = -1;
      } else {
        CARD_SORT.key = null;
        CARD_SORT.dir = 0;
      }
      submit();
      return;
    }
    var ra = e.target.closest("[data-race]");
    if (ra && !e.target.closest("[data-race-age]")) {
      e.preventDefault();
      showRace(ra.getAttribute("data-race"));
      nav.mode = "race";
      nav.rasa = ra.getAttribute("data-race");
      nav.vek = null;
      syncUrl(true);
      return;
    }
    if (ra) {
      e.preventDefault();
      showRace(ra.getAttribute("data-race"));
      nav.mode = "race";
      nav.rasa = ra.getAttribute("data-race");
      nav.vek = null;
      syncUrl(true);
      return;
    }
    var rv = e.target.closest("[data-race-vek]");
    if (rv) {
      e.preventDefault();
      var rvRasa = rv.getAttribute("data-rasa"),
        rvVek = Number(rv.getAttribute("data-race-vek"));
      showRaceAge(rvRasa, rvVek);
      nav.mode = "raceAge";
      nav.rasa = rvRasa;
      nav.vek = rvVek;
      syncUrl(true);
      return;
    }
    var ag = e.target.closest("[data-age]");
    if (ag) {
      e.preventDefault();
      var v2 = Number(ag.getAttribute("data-age"));
      var rf = ag.getAttribute("data-race-filter");
      document.querySelector('.tab[data-view="ages"]').click();
      ageSelect.value = v2;
      AGE_VIEW.races = null;
      showAge(v2, true);
      if (rf) {
        var rmap0 = {};
        (AGE_VIEW.raceMenu || []).forEach(function (k) {
          rmap0[k] = k === rf;
        });
        AGE_VIEW.races = rmap0;
      }
      renderAgePlayers();
      nav.mode = "age";
      nav.vek = v2;
      nav.rasa = rf || "";
      syncUrl(true);
      return;
    }
    var rc = e.target.closest("[data-race]");
    if (rc) {
      e.preventDefault();
      var rmap1 = {};
      (AGE_VIEW.raceMenu || []).forEach(function (k) {
        rmap1[k] = k === rc.getAttribute("data-race");
      });
      AGE_VIEW.races = rmap1;
      AGE_VIEW.part = "hraci";
      renderAgePart();
      renderAgePlayers();
      nav.mode = "age";
      nav.rasa = rc.getAttribute("data-race");
      nav.vek = AGE_VIEW.vek;
      syncUrl(true);
      var box = document.getElementById("agePlayers");
      if (box) box.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    var gl = e.target.closest("[data-goto]");
    if (gl) {
      e.preventDefault();
      var k = gl.getAttribute("data-goto"),
        nick = gl.getAttribute("data-nick");
      switchGame(k);
      input.value = nick;
      submit();
      return;
    }
    // položky našeptávače řeší vlastní handler (doplní jen poslední jméno za čárkou)
    if (e.target.closest(".sug")) return;
    var b = e.target.closest("[data-nick]");
    if (b) {
      e.preventDefault();
      openNick(b.getAttribute("data-nick"));
    }
  });
  document.addEventListener("click", function (e) {
    if (!form.contains(e.target)) hideSuggest();
  });
  document.addEventListener("keydown", function (e) {
    if (
      e.key === "/" &&
      document.activeElement !== input &&
      !/input|textarea|select/i.test(document.activeElement.tagName)
    ) {
      e.preventDefault();
      input.focus();
      input.select();
    }
  });

  /* ---------- záložky ---------- */
  var views = {
    search: document.getElementById("view-search"),
    ages: document.getElementById("view-ages"),
    races: document.getElementById("view-races"),
    hall: document.getElementById("view-hall"),
  };
  // přepínače (záložky, hra, sekce síně slávy) jsou odkazy se skutečnou URL,
  // takže jdou otevřít v nové kartě; href se drží podle aktuální hry a záložky
  var TAB_PARAMS = { search: [], ages: ["tab=veky"], races: ["tab=rasy"], hall: ["tab=sin-slavy"] };
  function updateNavHrefs() {
    Object.keys(TAB_PARAMS).forEach(function (v) {
      var a = document.querySelector('.tab[data-view="' + v + '"]');
      if (a) a.setAttribute("href", urlParams(TAB_PARAMS[v].slice()));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-game]"), function (a) {
      var k = a.getAttribute("data-game");
      var p =
        nav.tab === "ages"
          ? ["tab=veky"]
          : nav.tab === "races"
            ? ["tab=rasy"]
            : nav.tab === "hall"
              ? ["tab=sin-slavy"]
              : [];
      if (k !== "sg1") p.unshift("hra=" + encodeURIComponent(k));
      a.setAttribute("href", "?" + p.join("&"));
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-hall]"), function (a) {
      var sec = a.getAttribute("data-hall");
      var p = ["tab=sin-slavy"];
      if (sec === "rasy" || sec === "aliance") p.push("sekce=" + sec);
      a.setAttribute("href", urlParams(p));
    });
    var brand = document.getElementById("brandLink");
    if (brand) brand.setAttribute("href", urlParams(TAB_PARAMS.search.slice()));
  }
  function showTab(v) {
    Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (t) {
      t.classList.toggle("active", t.getAttribute("data-view") === v);
    });
    Object.keys(views).forEach(function (k) {
      views[k].hidden = k !== v;
    });
    nav.tab = v;
    updateNavHrefs();
    if (v === "races") renderRaces();
    if (v === "hall") renderHall();
  }
  Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (tab) {
    tab.addEventListener("click", function (e) {
      // ctrl/cmd/shift klik nebo prostřední tlačítko necháme prohlížeči (odkaz je skutečná URL)
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      var v = tab.getAttribute("data-view");
      if (v === "races") {
        nav.mode = "age";
        nav.rasa = "";
        nav.vek = null;
        renderRaces();
      }
      if (v === "ages") {
        // Věky se otevřou bez vybraného věku – věk si vybereš až tady
        AGE_VIEW.vek = null;
        AGE_VIEW.races = null;
        ageSelect.value = "";
        ageBody.innerHTML = "";
        ageDates.style.display = "none";
        nav.mode = "age";
        nav.rasa = "";
        nav.vek = null;
      }
      showTab(v);
      syncUrl(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  /* ---------- téma ---------- */
  var themeBtn = document.getElementById("themeBtn");
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    try {
      localStorage.setItem("sgg-theme", t);
    } catch (err) {}
    drawStars();
  }
  themeBtn.addEventListener("click", function () {
    setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });
  (function initTheme() {
    var saved = null;
    try {
      saved = localStorage.getItem("sgg-theme");
    } catch (err) {}
    if (!saved)
      saved =
        window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", saved);
  })();

  /* ---------- hvězdy ---------- */
  var cv = document.getElementById("stars");
  // pozadí je statické: hvězdy se generují z pevného semínka, takže při překreslení
  // (resize, přepnutí tématu) vypadají pořád stejně a nikde nic neposkakuje
  function seededRandom(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var starsKey = "";
  function drawStars() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth,
      h = window.innerHeight;
    var light = document.documentElement.getAttribute("data-theme") === "light";
    var key = w + "x" + h + "x" + dpr + (light ? "l" : "d");
    if (key === starsKey) return;
    starsKey = key;
    var rnd = seededRandom(20080301);
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.width = w + "px";
    cv.style.height = h + "px";
    var ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var n = Math.round((w * h) / 16000);
    for (var i = 0; i < n; i++) {
      var x = rnd() * w,
        y = rnd() * h,
        r = rnd() * 1.2 + 0.25,
        a = rnd() * 0.55 + 0.15;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 6.2832);
      ctx.fillStyle = light ? "rgba(30,70,140," + a * 0.5 + ")" : "rgba(200,230,255," + a + ")";
      ctx.fill();
    }
    // pár jasnějších hvězd s křížkem
    for (var k = 0; k < 7; k++) {
      var sx = rnd() * w,
        sy = rnd() * h * 0.85,
        len = rnd() * 7 + 4;
      ctx.strokeStyle = light ? "rgba(30,70,140,.18)" : "rgba(160,220,255,.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - len, sy);
      ctx.lineTo(sx + len, sy);
      ctx.moveTo(sx, sy - len);
      ctx.lineTo(sx, sy + len);
      ctx.stroke();
    }
  }
  window.addEventListener("resize", function () {
    clearTimeout(window.__st);
    window.__st = setTimeout(drawStars, 180);
  });

  /* ---------- věky ---------- */
  var ageSelect = document.getElementById("ageSelect");
  var ageBody = document.getElementById("ageBody");
  var ageDates = document.getElementById("ageDates");
  ageBody.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-agepart]") : null;
    if (!b) return;
    e.preventDefault();
    AGE_VIEW.part = b.getAttribute("data-agepart");
    renderAgePart();
    syncUrl(true);
  });
  function renderAges() {
    var ages = (DATA.ages || []).slice().sort(function (a, b) {
      return b.vek - a.vek;
    });
    if (!ages.length) {
      ageSelect.innerHTML = "<option>—</option>";
      ageBody.innerHTML =
        DATA_STATE === "loading"
          ? loadingNotice()
          : '<div class="notice"><h3>Zatím žádné věky</h3><p>Pro tuhle hru nejsou v datech žádné věky.</p></div>';
      return;
    }
    ageSelect.innerHTML =
      '<option value="">Vyber věk…</option>' +
      ages
        .map(function (a) {
          var lbl = ageLabel(a.vek);
          var txt = typeof lbl === "number" ? lbl + ". věk" : String(lbl);
          return '<option value="' + a.vek + '">' + txt + (a.rasa ? " · " + esc(a.rasa) : "") + "</option>";
        })
        .join("");
    // Věky se otevřou bez vybraného věku, věk si vybereš až tady
    ageSelect.value = "";
    AGE_VIEW.vek = null;
    nav.vek = null;
    nav.rasa = "";
    nav.mode = "age";
    ageBody.innerHTML = "";
  }
  ageSelect.addEventListener("change", function () {
    if (ageSelect.value === "") {
      AGE_VIEW.vek = null;
      nav.vek = null;
      nav.rasa = "";
      nav.mode = "age";
      ageBody.innerHTML = "";
      ageDates.style.display = "none";
      syncUrl(true);
      return;
    }
    var v = Number(ageSelect.value);
    showAge(v);
    nav.mode = "age";
    nav.vek = v;
    nav.rasa = "";
    syncUrl(true);
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-age]");
    if (a) {
      var v = Number(a.getAttribute("data-age"));
      ageSelect.value = v;
      showAge(v);
      nav.vek = v;
      syncUrl(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  var AGE_VIEW = {
    vek: null,
    filter: "",
    races: null,           // null = všechny rasy, jinak mapa {rasa: true/false}
    roles: null,           // null = všechny funkce, jinak mapa {funkce: true/false}
    raceMenu: [],          // rasy v aktuálním věku (nabídka filtru)
    roleMenu: [],          // funkce v aktuálním věku (nabídka filtru)
    part: "rasy",          // rasy | hraci-rasy | hraci | statusy
    sortKey: "planety",    // sloupec, podle kterého je tabulka Hráči seřazená
    sortDir: -1,           // -1 sestupně, 1 vzestupně
    statuses: null,        // null = všechny statusy, jinak mapa {status: true/false}
    statusMenu: [],        // nabídka statusů pro aktuální věk
    hasTopop: false,       // má aktuální věk tabulku TOP lovec OP
  };
  var CARD_SORT = { key: null, dir: 0 };
  function ageRecords(vek) {
    var out = new Map();
    DATA.records.forEach(function (r) {
      if (r.vek !== vek) return;
      var cur = out.get(r.nick);
      if (!cur) {
        out.set(r.nick, r);
        return;
      }
      ["planety", "populace", "rasa", "funkce", "aliance", "topop"].forEach(function (f) {
        if ((cur[f] == null || cur[f] === "") && r[f] != null && r[f] !== "") cur[f] = r[f];
      });
      cur.status = Array.from(new Set((cur.status || []).concat(r.status || [])));
    });
    return Array.from(out.values());
  }
  function showAge(vek, keepRace) {
    var keepRaces = keepRace ? AGE_VIEW.races : null;
    AGE_VIEW.vek = vek;
    AGE_VIEW.filter = "";
    AGE_VIEW.races = keepRaces;
    AGE_VIEW.roles = null;
    AGE_VIEW.statuses = null;
    AGE_VIEW.sortKey = "planety";
    AGE_VIEW.sortDir = -1;
    if (ageSelect && ageSelect.parentElement) ageSelect.parentElement.style.display = "";
    var age =
      (DATA.ages || []).filter(function (a) {
        return a.vek === vek;
      })[0] || {};
    if (age.od && age.do) {
      ageDates.textContent = age.od + " – " + age.do;
      ageDates.style.display = "";
    } else {
      ageDates.style.display = "none";
    }
    var recs = ageRecords(vek);
    var aliRows = alianceOfAge(vek);
    if (!recs.length) {
      ageBody.innerHTML =
        '<div class="notice"><h3>Věk ' +
        esc(ageLabel(vek)) +
        "</h3><p>Pro tento věk nejsou v datech záznamy.</p></div>";
      return;
    }
    var totP = 0,
      totPop = 0,
      cntP = 0,
      raceSet = {};
    recs.forEach(function (r) {
      if (r.planety != null) {
        totP += r.planety;
        cntP++;
      }
      if (r.populace != null) totPop += r.populace;
      if (r.rasa && !isAdminRasa(r.rasa)) raceSet[r.rasa] = 1;
    });
    var stats =
      tile(recs.length, "hráčů") +
      tile(fmt(totP), "planet celkem") +
      tile(fmt(totPop), "populace celkem") +
      tile(cntP ? Math.round(totP / cntP) : "—", "Ø planet na hráče") +
      tile(Object.keys(raceSet).length || "—", "ras") +
      (aliRows.length ? tile(aliRows.length, "aliancí") : "");

    // --- seřazení ras
    var byRace = {};
    recs.forEach(function (r) {
      if (!r.rasa || isAdminRasa(r.rasa)) return;
      var x = (byRace[r.rasa] = byRace[r.rasa] || { n: 0, p: 0, pop: 0, cp: 0 });
      x.n++;
      if (r.planety != null) {
        x.p += r.planety;
        x.cp++;
      }
      if (r.populace != null) x.pop += r.populace;
    });
    var raceRows = Object.keys(byRace)
      .map(function (k) {
        return [k, byRace[k]];
      })
      .sort(function (a, b) {
        return b[1].p - a[1].p;
      })
      .map(function (it, i) {
        var k = it[0],
          x = it[1];
        return (
          '<tr data-race="' +
          esc(k) +
          '" style="cursor:pointer"><td class=\'num\'>' +
          (i + 1) +
          "</td><td><a href='" +
          esc(hrefRace(k)) +
          "' data-race='" +
          esc(k) +
          "' style='color:inherit;text-decoration:none;border-bottom:1px dotted currentColor'>" +
          esc(k) +
          "</a></td><td class='num'>" +
          x.n +
          "</td><td class='num'>" +
          fmt(x.p) +
          "</td><td class='num'>" +
          fmt(x.pop) +
          "</td><td class='num'>" +
          (x.cp ? Math.round(x.p / x.cp) : "—") +
          "</td></tr>"
        );
      })
      .join("");
    var raceHtml = raceRows
      ? '<div class="tablewrap" style="max-height:none"><table><thead><tr><th>#</th><th>Rasa</th>' +
        '<th style="text-align:right">Hráčů</th><th style="text-align:right">Planety</th>' +
        '<th style="text-align:right">Populace</th><th style="text-align:right">Ø planet</th></tr></thead><tbody>' +
        raceRows +
        "</tbody></table></div>"
      : "";

    // --- aliance (jen za věky a hru, kde je tabulka zveřejnila)
    var aliHtml = aliRows.length
      ? '<div class="section-title">Aliance</div><div class="tablewrap" style="max-height:none"><table><thead><tr>' +
        "<th>#</th><th>Aliance (rasy)</th>" +
        "<th style='text-align:right'>Hráči</th><th style='text-align:right'>Planety</th>" +
        "<th style='text-align:right'>Populace</th><th style='text-align:right'>Obsazení</th>" +
        "<th style='text-align:right'>Rozloha</th></tr></thead><tbody>" +
        aliRows
          .map(function (r, i) {
            return (
              "<tr><td class='num'>" +
              (i + 1) +
              "</td><td>" +
              esc(alianceName(r.rasy)) +
              "</td><td class='num'>" +
              fmt(r.hraci) +
              "</td><td class='num'>" +
              fmt(r.planety) +
              "</td><td class='num'>" +
              fmt(r.populace) +
              "</td><td class='num'>" +
              (r.obsazeni != null ? r.obsazeni.toLocaleString("cs-CZ") + " %" : "—") +
              "</td><td class='num'>" +
              fmt(r.rozloha) +
              "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table></div>"
      : "";

    // --- hráči podle ras
    var byRacePlayers = {};
    recs.forEach(function (r) {
      if (!r.rasa || isAdminRasa(r.rasa)) return;
      (byRacePlayers[r.rasa] = byRacePlayers[r.rasa] || []).push(r);
    });
    var raceCards = Object.keys(byRacePlayers)
      .sort(function (a, b) {
        return a.localeCompare(b, "cs");
      })
      .map(function (rasa) {
        var list = byRacePlayers[rasa]
          .slice()
          .sort(function (a, b) {
            if (a.planety == null) return 1;
            if (b.planety == null) return -1;
            return b.planety - a.planety;
          })
          .slice(0, 60);
        return (
          '<div class="gov"><h4>' +
          esc(rasa) +
          " (" +
          byRacePlayers[rasa].length +
          ")</h4>" +
          '<div class="tablewrap" style="max-height:none"><table><thead><tr>' +
          "<th>Umístění</th><th>Jméno</th><th>Funkce</th>" +
          "<th style='text-align:right'>Planety</th><th style='text-align:right'>Populace</th>" +
          "</tr></thead><tbody>" +
          list
            .map(function (r, i) {
              var f = roleOf(r);
              var stList = Array.from(new Set(r.status || [])).filter(function (x) {
                return !(ROLES[x] && f && ROLES[x].label === roleLabel(f));
              });
              var seenLbl = {},
                st = "";
              stList.forEach(function (x) {
                var m = STATUSES[x] || ROLES[x];
                if (!m || seenLbl[m.label]) return;
                seenLbl[m.label] = 1;
                if (STATUSES[x])
                  st +=
                    '<img class="st-ico st-img st-' +
                    x +
                    '" src="' +
                    STATUS_IMG[x] +
                    '" alt="' +
                    m.label +
                    '" title="' +
                    m.label +
                    '">';
                else
                  st +=
                    '<span class="rolechip ' +
                    m.cls +
                    '" style="padding:1px 6px;font-size:10px">' +
                    m.label +
                    "</span>";
              });
              return (
                "<tr><td class='num'>" +
                (i + 1) +
                ".</td>" +
                "<td><a href='" +
                esc(hrefNick(r.nick)) +
                "' data-nick='" +
                esc(r.nick) +
                "' class='" +
                roleCls(colorRole(r, f)) +
                "' style='text-decoration:none;font-weight:600'>" +
                esc(r.nick) +
                "</a></td>" +
                "<td><div class='funkce'>" +
                (f
                  ? '<span class="rolechip ' +
                    roleCls(f) +
                    '"><i class="dot"></i>' +
                    esc(roleLabel(f)) +
                    "</span>"
                  : '<span class="empty">—</span>') +
                (st ? " " + st : "") +
                "</div></td>" +
                "<td class='num'>" +
                fmt(r.planety) +
                "</td>" +
                "<td class='num'>" +
                fmt(r.populace) +
                "</td></tr>"
              );
            })
            .join("") +
          "</tbody></table></div></div>"
        );
      })
      .join("");

    // --- statusy
    var stGroups = {};
    recs.forEach(function (r) {
      (r.status || []).forEach(function (s) {
        (stGroups[s] = stGroups[s] || []).push(r.nick);
      });
    });
    var stHtml = Object.keys(stGroups)
      .map(function (s) {
        var meta = STATUSES[s] || ROLES[s] || { label: s, cls: "r-obcan" };
        return (
          '<div class="gov"><h4>' +
          esc(meta.label) +
          " (" +
          stGroups[s].length +
          ')</h4><div class="gov-row"><span>' +
          stGroups[s]
            .sort(function (a, b) {
              return a.localeCompare(b, "cs");
            })
            .map(function (n) {
              return (
                '<a href="' +
                esc(hrefNick(n)) +
                '" data-nick="' +
                esc(n) +
                '" class="rolechip ' +
                meta.cls +
                '" style="text-decoration:none"><i class="dot"></i>' +
                esc(n) +
                "</a>"
              );
            })
            .join("") +
          "</span></div></div>"
        );
      })
      .join("");

    // --- TOP lovec OP (hra stránku zveřejňuje od 76. věku)
    var topopList = recs.filter(function (r) {
      return r.topop;
    });
    // --- tabulka TOP lovec OP (počet nasbíraných OP je v záznamu jako r.topop)
    var topopRows = topopList.slice().sort(function (a, b) {
      var ca = typeof a.topop === "number" ? a.topop : -1;
      var cb = typeof b.topop === "number" ? b.topop : -1;
      return cb - ca || a.nick.localeCompare(b.nick, "cs");
    });
    var topopPrev = null,
      topopRank = 0;
    var topopTable = topopList.length
      ? '<div class="section-title">TOP lovec OP</div>' +
        '<div class="tablewrap" style="max-height:none"><table><thead><tr>' +
        "<th>#</th><th>Hráč</th><th>Rasa</th>" +
        '<th style="text-align:right">Nasbíráno OP</th></tr></thead><tbody>' +
        topopRows
          .map(function (r, i) {
            var cnt = typeof r.topop === "number" ? r.topop : null;
            if (cnt !== topopPrev) {
              topopRank = i + 1;
              topopPrev = cnt;
            }
            return (
              "<tr><td class='num'>" +
              topopRank +
              ".</td><td><a href='" +
              esc(hrefNick(r.nick)) +
              "' data-nick='" +
              esc(r.nick) +
              "' style='text-decoration:none'>" +
              esc(r.nick) +
              "</a></td><td class='rasa'>" +
              esc(r.rasa && !isAdminRasa(r.rasa) ? r.rasa : "—") +
              "</td><td class='num'>" +
              fmt(cnt) +
              "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table></div>"
      : "";
    AGE_VIEW.hasTopop = topopList.length > 0;

    // --- přepínač sekcí věku
    var ageParts = [
      ["rasy", "Seřazení ras a Aliance"],
      ["hraci-rasy", "Hráči podle ras"],
      ["hraci", "Hráči"],
      ["statusy", "Statusy"],
    ];
    if (topopList.length) ageParts.push(["topop", "TOP lovec OP"]);
    var partSwitch =
      '<div class="hof-switch age-switch" role="group" aria-label="Sekce věku">' +
      ageParts
        .map(function (p) {
          return (
            '<a href="#" data-agepart="' +
            p[0] +
            '" aria-pressed="' +
            (AGE_VIEW.part === p[0] ? "true" : "false") +
            '">' +
            p[1] +
            "</a>"
          );
        })
        .join("") +
      "</div>";

    AGE_VIEW.statusMenu = statusMenuKeys(stGroups);

    ageBody.innerHTML =
      '<div class="stats" style="margin:0 0 6px">' +
      stats +
      "</div>" +
      partSwitch +
      '<div class="age-part" data-part="rasy">' +
      (raceHtml ? '<div class="section-title">Seřazení ras</div>' + raceHtml : "") +
      aliHtml +
      "</div>" +
      '<div class="age-part" data-part="hraci-rasy">' +
      (raceCards
        ? '<div class="section-title">Hráči podle ras</div><div class="race-tables">' + raceCards + "</div>"
        : "") +
      "</div>" +
      '<div class="age-part" data-part="hraci">' +
      '<div class="section-title">Hráči</div>' +
      '<div class="toolbar" style="margin-bottom:12px">' +
      '<input id="ageFilter" type="text" placeholder="filtr nicku…" style="flex:1; min-width:180px; padding:11px 14px; border-radius:13px; border:1px solid var(--line); background:var(--panel); color:var(--txt); font-size:14px">' +
      '<span class="kbd" id="ageCount"></span>' +
      "</div>" +
      '<div class="tablewrap" id="agePlayers" style="max-height:none"></div>' +
      "</div>" +
      '<div class="age-part" data-part="statusy">' +
      (stHtml ? '<div class="section-title">Statusy</div><div class="gov-grid">' + stHtml + "</div>" : "") +
      "</div>" +
      '<div class="age-part" data-part="topop">' +
      topopTable +
      "</div>";

    var fi = document.getElementById("ageFilter");
    fi.value = "";
    fi.addEventListener("input", function () {
      AGE_VIEW.filter = this.value;
      renderAgePlayers();
      syncUrl(false);
    });
    // nabídky filtrů v záhlaví sloupců Rasa / Funkce / Status
    AGE_VIEW.raceMenu = Object.keys(raceSet).sort(function (a, b) {
      return a.localeCompare(b, "cs");
    });
    (function () {
      var m = {};
      recs.forEach(function (r) {
        m[roleOf(r) || ""] = 1;
      });
      AGE_VIEW.roleMenu = Object.keys(m).sort(function (a, b) {
        if (a === "") return 1;
        if (b === "") return -1;
        return roleLabel(a).localeCompare(roleLabel(b), "cs");
      });
    })();
    renderAgePart();
    renderAgePlayers();
  }

  // nabídka statusů do filtru tabulky Hráči
  function statusMenuKeys(stGroups) {
    var order = ["gold", "platinum", "admin", "rs", "veteran", "moderator", "ucitel", "novacek"];
    var keys = [];
    order.forEach(function (k) {
      if (stGroups[k]) keys.push(k);
    });
    Object.keys(stGroups).forEach(function (k) {
      if (keys.indexOf(k) < 0) keys.push(k);
    });
    keys.push("nopremium");
    return keys;
  }
  function statusMenuLabel(k) {
    if (k === "nopremium") return "bez Gold/Platinum";
    if (STATUSES[k]) return STATUSES[k].label;
    if (ROLES[k]) return ROLES[k].label;
    return k;
  }
  // filtry sloupců tabulky Hráči (rasa / funkce / status) – plovoucí nabídka
  var colFilterPanel = document.createElement("div");
  colFilterPanel.className = "cfilter-panel";
  colFilterPanel.id = "ageColFilter";
  colFilterPanel.hidden = true;
  document.body.appendChild(colFilterPanel);
  document.addEventListener("click", function (e) {
    if (colFilterPanel.hidden) return;
    if (e.target.closest && e.target.closest("#ageColFilter")) return;
    if (e.target.closest && e.target.closest("[data-colfilter]")) return;
    colFilterPanel.hidden = true;
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") colFilterPanel.hidden = true;
  });
  function ageFilterItems(col) {
    if (col === "rasa") return AGE_VIEW.raceMenu || [];
    if (col === "funkce") return AGE_VIEW.roleMenu || [];
    return AGE_VIEW.statusMenu || [];
  }
  function ageFilterMap(col) {
    if (col === "rasa") return AGE_VIEW.races;
    if (col === "funkce") return AGE_VIEW.roles;
    return AGE_VIEW.statuses;
  }
  function ageFilterSet(col, map) {
    if (col === "rasa") AGE_VIEW.races = map;
    else if (col === "funkce") AGE_VIEW.roles = map;
    else AGE_VIEW.statuses = map;
  }
  function ageFilterLabel(col, k) {
    if (col === "rasa") return k;
    if (col === "funkce") return k ? roleLabel(k) : "—";
    return statusMenuLabel(k);
  }
  function ageFilterActive(col) {
    var map = ageFilterMap(col);
    if (!map) return false;
    return ageFilterItems(col).some(function (k) {
      return map[k];
    });
  }
  function openAgeColFilter(col, anchor) {
    var items = ageFilterItems(col);
    var map = ageFilterMap(col);
    colFilterPanel.innerHTML =
      '<div class="cfilter-head">' +
      (col === "rasa" ? "Rasa" : col === "funkce" ? "Funkce" : "Status") +
      "</div>" +
      items
        .map(function (k) {
          var on = !!(map && map[k]);
          return (
            '<label class="msel-item"><input type="checkbox" data-cf="' +
            esc(k) +
            '"' +
            (on ? " checked" : "") +
            "> " +
            esc(ageFilterLabel(col, k)) +
            "</label>"
          );
        })
        .join("");
    colFilterPanel.setAttribute("data-col", col);
    colFilterPanel.hidden = false;
    var r = anchor.getBoundingClientRect();
    colFilterPanel.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 220)) + "px";
    colFilterPanel.style.top = r.bottom + 6 + "px";
    Array.prototype.forEach.call(colFilterPanel.querySelectorAll("input[data-cf]"), function (cb) {
      cb.addEventListener("change", function () {
        var m = ageFilterMap(col);
        if (!m) {
          m = {};
          items.forEach(function (k) {
            m[k] = false;
          });
          ageFilterSet(col, m);
        }
        m[cb.getAttribute("data-cf")] = cb.checked;
        // nic zaškrtnuté = žádný filtr
        if (
          !items.some(function (k) {
            return m[k];
          })
        )
          ageFilterSet(col, null);
        renderAgePlayers();
        syncUrl(true);
      });
    });
  }
  function renderAgePart() {
    Array.prototype.forEach.call(ageBody.querySelectorAll("[data-agepart]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-agepart") === AGE_VIEW.part));
    });
    Array.prototype.forEach.call(ageBody.querySelectorAll(".age-part"), function (d) {
      d.hidden = d.getAttribute("data-part") !== AGE_VIEW.part;
    });
  }
  function ageSortValue(r, key) {
    if (key === "nick") return r.nick;
    if (key === "rasa") return r.rasa || "";
    if (key === "funkce") {
      var f = roleOf(r);
      return f ? roleLabel(f) : "";
    }
    if (key === "topop") return r.topop ? 1 : 0;
    return r[key];
  }
  function renderAgePlayers() {
    var box = document.getElementById("agePlayers");
    if (!box || AGE_VIEW.vek == null) return;
    var recs = ageRecords(AGE_VIEW.vek);
    var q = (AGE_VIEW.filter || "").toLowerCase();
    if (q)
      recs = recs.filter(function (r) {
        return r.nick.toLowerCase().indexOf(q) >= 0;
      });
    if (AGE_VIEW.races && ageFilterActive("rasa"))
      recs = recs.filter(function (r) {
        return AGE_VIEW.races[r.rasa || ""] === true;
      });
    if (AGE_VIEW.roles && ageFilterActive("funkce"))
      recs = recs.filter(function (r) {
        return AGE_VIEW.roles[roleOf(r) || ""] === true;
      });
    var sel = AGE_VIEW.statuses;
    if (sel && ageFilterActive("status")) {
      recs = recs.filter(function (r) {
        var st = r.status || [];
        for (var i = 0; i < st.length; i++) if (sel[st[i]]) return true;
        if (sel.nopremium && st.indexOf("gold") < 0 && st.indexOf("platinum") < 0) return true;
        return false;
      });
    }
    var key = AGE_VIEW.sortKey || "planety";
    var dir = AGE_VIEW.sortDir || -1;
    recs.sort(function (a, b) {
      var va = ageSortValue(a, key);
      var vb = ageSortValue(b, key);
      if (key === "nick" || key === "rasa" || key === "funkce")
        return dir * String(va).localeCompare(String(vb), "cs");
      if (va == null) return 1;
      if (vb == null) return -1;
      return dir * (va - vb);
    });
    var cnt = document.getElementById("ageCount");
    if (cnt) cnt.textContent = recs.length + " hráčů";

    function colFilterBtn(col) {
      var act = ageFilterActive(col);
      return (
        ' <span class="colfilter' +
        (act ? " on" : "") +
        '" data-colfilter="' +
        col +
        '" role="button" tabindex="0" title="Filtr" aria-label="Filtr">' +
        '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>' +
        "</span>"
      );
    }
    function th(k, label, right, filt) {
      var on = key === k;
      var mark = on ? (dir < 0 ? " ▾" : " ▴") : "";
      return (
        "<th class=\"sortable\"" +
        (right ? " style='text-align:right'" : "") +
        ' data-sortkey="' +
        k +
        '">' +
        label +
        mark +
        (filt ? colFilterBtn(filt) : "") +
        "</th>"
      );
    }

    box.innerHTML =
      "<table><thead><tr><th>#</th>" +
      th("nick", "Hráč") +
      th("rasa", "Rasa", false, "rasa") +
      th("funkce", "Funkce", false, "funkce") +
      '<th class="colhead">Status' +
      colFilterBtn("status") +
      "</th>" +
      th("planety", "Planety", true) +
      th("populace", "Populace", true) +
      "</tr></thead><tbody>" +
      recs
        .map(function (r, i) {
          var f = roleOf(r);
          return (
            "<tr><td class='num'>" +
            (i + 1) +
            "</td>" +
            '<td><a href="' +
            esc(hrefNick(r.nick)) +
            '" data-nick="' +
            esc(r.nick) +
            '" class="' +
            roleCls(colorRole(r, f)) +
            '" style="text-decoration:none">' +
            esc(r.nick) +
            "</a></td>" +
            '<td class="rasa">' +
            esc(r.rasa && !isAdminRasa(r.rasa) ? r.rasa : "—") +
            "</td>" +
            "<td>" +
            (f
              ? '<span class="rolechip ' +
                roleCls(f) +
                '"><i class="dot"></i>' +
                esc(roleLabel(f)) +
                "</span>"
              : '<span class="empty">—</span>') +
            "</td>" +
            "<td>" +
            statusCellHtml(r) +
            "</td>" +
            "<td class='num'>" +
            fmt(r.planety) +
            "</td><td class='num'>" +
            fmt(r.populace) +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table>";

    Array.prototype.forEach.call(box.querySelectorAll("[data-colfilter]"), function (b) {
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        ev.preventDefault();
        var col = b.getAttribute("data-colfilter");
        if (!colFilterPanel.hidden && colFilterPanel.getAttribute("data-col") === col) {
          colFilterPanel.hidden = true;
          return;
        }
        openAgeColFilter(col, b);
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll("[data-sortkey]"), function (h) {
      h.addEventListener("click", function () {
        var k = h.getAttribute("data-sortkey");
        if (AGE_VIEW.sortKey === k) AGE_VIEW.sortDir = -AGE_VIEW.sortDir;
        else {
          AGE_VIEW.sortKey = k;
          AGE_VIEW.sortDir = k === "nick" || k === "rasa" || k === "funkce" ? 1 : -1;
        }
        renderAgePlayers();
        syncUrl(true);
      });
    });
  }
  /* ---------- záložka Rasy: výběr rasy ze selectu ---------- */
  var racesBody = document.getElementById("racesBody");
  var raceSelect = document.getElementById("raceSelect");
  function renderRaceSelect(aktivni) {
    if (!raceSelect) return;
    var names = {};
    DATA.records.forEach(function (r) {
      if (r.rasa && !isAdminRasa(r.rasa)) names[r.rasa] = 1;
    });
    raceSelect.innerHTML =
      '<option value="">Vyber rasu…</option>' +
      Object.keys(names)
        .sort(function (a, b) {
          return a.localeCompare(b, "cs");
        })
        .map(function (n) {
          return '<option value="' + esc(n) + '">' + esc(n) + "</option>";
        })
        .join("");
    raceSelect.value = aktivni || "";
  }
  // výběr věku rasy: menu vedle selectu rasy (na stránce rasy i rasa × věk)
  var raceAgeSelect = document.getElementById("raceAgeSelect");
  function renderRaceAgeSelect(rasa, vek) {
    if (!raceAgeSelect) return;
    if (!rasa) {
      raceAgeSelect.innerHTML = "";
      raceAgeSelect.hidden = true;
      raceAgeSelect.removeAttribute("data-rasa");
      return;
    }
    var veky = [];
    DATA.records.forEach(function (r) {
      if (r.rasa === rasa && veky.indexOf(r.vek) < 0) veky.push(r.vek);
    });
    veky.sort(function (a, b) {
      return b - a;
    });
    raceAgeSelect.innerHTML =
      '<option value="">Vyber věk…</option>' +
      veky
        .map(function (v) {
          var lbl = ageLabel(v);
          var txt = typeof lbl === "number" ? lbl + ". věk" : String(lbl);
          return '<option value="' + v + '">' + esc(txt) + "</option>";
        })
        .join("");
    raceAgeSelect.value = vek != null ? String(vek) : "";
    raceAgeSelect.setAttribute("data-rasa", rasa);
    raceAgeSelect.hidden = false;
  }
  if (raceAgeSelect)
    raceAgeSelect.addEventListener("change", function () {
      var rasa = raceAgeSelect.getAttribute("data-rasa");
      if (!rasa) return;
      if (raceAgeSelect.value === "") {
        showRace(rasa);
        nav.mode = "race";
        nav.rasa = rasa;
        nav.vek = null;
        syncUrl(true);
        return;
      }
      var v = Number(raceAgeSelect.value);
      showRaceAge(rasa, v);
      nav.mode = "raceAge";
      nav.rasa = rasa;
      nav.vek = v;
      syncUrl(true);
    });
  function renderRaces() {
    // bez vybrané rasy je v záložce jen menu rasy
    if (racesBody) racesBody.innerHTML = "";
    renderRaceSelect("");
    renderRaceAgeSelect("", null);
    if (!DATA.records.length && racesBody) racesBody.innerHTML = emptyState();
  }
  if (raceSelect)
    raceSelect.addEventListener("change", function () {
      if (raceSelect.value === "") {
        nav.mode = "age";
        nav.rasa = "";
        nav.vek = null;
        renderRaces();
        syncUrl(true);
        return;
      }
      showRace(raceSelect.value);
      nav.mode = "race";
      nav.rasa = raceSelect.value;
      nav.vek = null;
      syncUrl(true);
    });
  function showRaceAge(rasa, vek) {
    showTab("races");
    if (raceSelect) raceSelect.value = rasa;
    renderRaceAgeSelect(rasa, vek);
    var recs = DATA.records.filter(function (r) {
      return r.vek === vek && r.rasa === rasa;
    });
    var seen = {},
      uniq = [];
    recs.forEach(function (r) {
      if (seen[r.nick]) {
        var cur = seen[r.nick];
        ["planety", "populace", "funkce"].forEach(function (f) {
          if (cur[f] == null && r[f] != null) cur[f] = r[f];
        });
        cur.status = Array.from(new Set((cur.status || []).concat(r.status || [])));
        return;
      }
      seen[r.nick] = r;
      uniq.push(r);
    });
    uniq.sort(function (a, b) {
      if (a.planety == null) return 1;
      if (b.planety == null) return -1;
      return b.planety - a.planety;
    });
    var totP = 0,
      cp = 0,
      totPop = 0;
    uniq.forEach(function (r) {
      if (r.planety != null) {
        totP += r.planety;
        cp++;
      }
      if (r.populace != null) totPop += r.populace;
    });
    var rows = uniq
      .map(function (r, i) {
        var f = (r.status || []).indexOf("admin") >= 0 ? "admin" : roleOf(r);
        return (
          "<tr><td class='num'>" +
            (i + 1) +
            "</td>" +
            "<td><a href='" +
            esc(hrefNick(r.nick)) +
            "' data-nick='" +
            esc(r.nick) +
            "' class='" +
            roleCls(colorRole(r, f)) +
            "' style='text-decoration:none;font-weight:600'>" +
            esc(r.nick) +
            "</a></td>" +
            "<td>" +
            (f
              ? '<span class="rolechip ' +
                roleCls(f) +
                '"><i class="dot"></i>' +
                esc(roleLabel(f)) +
                "</span>"
              : '<span class="empty">—</span>') +
            "</td>" +
            "<td>" +
            (sortStatuses(r.status)
              .map(function (x) {
                if (STATUSES[x])
                  return (
                    '<img class="st-ico st-img st-' +
                    x +
                    '" src="' +
                    STATUS_IMG[x] +
                    '" alt="' +
                    STATUSES[x].label +
                    '" title="' +
                    STATUSES[x].label +
                    '" style="vertical-align:middle;display:inline-block">'
                  );
                if (ROLES[x])
                  return (
                    '<span class="rolechip ' +
                    ROLES[x].cls +
                    '" style="padding:1px 6px;font-size:10px">' +
                    ROLES[x].label +
                    "</span>"
                  );
                return "";
              })
              .join(" ") || '<span class="empty">—</span>') +
            "</td>" +
            "<td class='num'>" +
            fmt(r.planety) +
            "</td><td class='num'>" +
            fmt(r.populace) +
            "</td></tr>"
        );
      })
      .join("");
    racesBody.innerHTML =
      '<div class="hero" style="text-align:left;max-width:none;margin-bottom:10px">' +
      '<p style="margin:0 0 6px"><a href="' +
      esc(hrefRace(rasa)) +
      '" data-race="' +
      esc(rasa) +
      '" style="color:var(--accent);text-decoration:none">← ' +
      esc(rasa) +
      "</a></p>" +
      '<h1 style="font-size:clamp(22px,2.8vw,32px)">' +
      esc(rasa) +
      " — " +
      esc(ageLabel(vek)) +
      ". věk</h1></div>" +
      '<div class="stats" style="margin:0 0 16px">' +
      tile(uniq.length, "hráčů") +
      tile(fmt(totP), "planet") +
      tile(fmt(totPop), "populace") +
      tile(cp ? Math.round(totP / cp) : null, "průměrně planet") +
      "</div>" +
      '<div class="tablewrap" style="max-height:none"><table><thead><tr><th>#</th><th>Hráč</th><th>Funkce</th><th>Status</th>' +
      '<th style="text-align:right">Planety</th><th style="text-align:right">Populace</th></tr></thead><tbody>' +
      (rows || "<tr><td colspan='6'>Žádní hráči.</td></tr>") +
      "</tbody></table></div>";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function showRace(rasa) {
    showTab("races");
    if (raceSelect) raceSelect.value = rasa;
    renderRaceAgeSelect(rasa, null);
    var byAge = {};
    DATA.records.forEach(function (r) {
      if (r.rasa !== rasa) return;
      var a = (byAge[r.vek] = byAge[r.vek] || {
        n: 0,
        p: 0,
        pop: 0,
        vudce: [],
        zastupce: [],
        ministr: [],
        cp: 0,
      });
      a.n++;
      if (r.planety != null) {
        a.p += r.planety;
        a.cp++;
      }
      if (r.populace != null) a.pop += r.populace;
      var f = (r.status || []).indexOf("admin") >= 0 ? "admin" : roleOf(r);
      if (f === "vudce") a.vudce.push(r.nick);
      if (f === "zastupce") a.zastupce.push(r.nick);
      if (f === "ministr") a.ministr.push(r.nick);
    });
    var veky = Object.keys(byAge)
      .map(Number)
      .sort(function (a, b) {
        return b - a;
      });
    if (!veky.length) {
      racesBody.innerHTML = '<div class="notice"><h3>' + esc(rasa) + "</h3><p>Žádná data.</p></div>";
      return;
    }
    var tot = { n: 0, p: 0, pop: 0 };
    veky.forEach(function (v) {
      tot.n += byAge[v].n;
      tot.p += byAge[v].p;
      tot.pop += byAge[v].pop;
    });
    var rows = veky
      .map(function (v) {
        var a = byAge[v];
        function chips(arr, role) {
          return arr.length
            ? arr
                .map(function (n) {
                  return (
                    '<a href="' +
                    esc(hrefNick(n)) +
                    '" data-nick="' +
                    esc(n) +
                    '" class="rolechip ' +
                    roleCls(role) +
                    '" style="text-decoration:none"><i class="dot"></i>' +
                    esc(n) +
                    "</a>"
                  );
                })
                .join("")
            : '<span class="empty">—</span>';
        }
        return (
          "<tr><td class='num'><a href='" +
          esc(hrefAge(v)) +
          "' data-age='" +
          v +
          "' style='color:inherit'>" +
          esc(ageLabel(v)) +
          "</a></td>" +
          "<td class='num'>" +
          a.n +
          "</td><td class='num'>" +
          fmt(a.p) +
          "</td><td class='num'>" +
          fmt(a.pop) +
          "</td>" +
          "<td>" +
          chips(a.vudce, "vudce") +
          "</td><td>" +
          chips(a.zastupce, "zastupce") +
          "</td><td>" +
          chips(a.ministr, "ministr") +
          "</td></tr>"
        );
      })
      .join("");
    racesBody.innerHTML =
      '<div class="hero" style="text-align:left;max-width:none;margin-bottom:10px"><h1 style="font-size:clamp(24px,3vw,34px)">' +
      esc(rasa) +
      "</h1></div>" +
      '<div class="stats" style="margin:0 0 18px">' +
      tile(veky.length, "věků") +
      tile(tot.n, "záznamů hráčů") +
      tile(fmt(tot.p), "planet celkem") +
      tile(fmt(tot.pop), "populace celkem") +
      tile(Math.round(tot.p / (tot.n || 1)), "Ø planet na hráče") +
      "</div>" +
      '<div class="tablewrap" style="max-height:none"><table><thead><tr><th>Věk</th><th style="text-align:right">Hráčů</th>' +
      '<th style="text-align:right">Planety</th><th style="text-align:right">Populace</th><th>Vůdce</th><th>Zástupce</th><th>Ministři</th></tr></thead><tbody>' +
      rows +
      "</tbody></table></div>";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function govRowOld(label, arr, role) {
    var inner = arr.length
      ? arr
          .map(function (n) {
            return '<span class="rolechip ' + roleCls(role) + '"><i class="dot"></i>' + esc(n) + "</span>";
          })
          .join("")
      : '<span class="empty">—</span>';
    return '<div class="gov-row"><b>' + label + "</b><span>" + inner + "</span></div>";
  }

  /* ---------- ikonky her ---------- */
  var GAME_ICON = {
    sg1: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1.6 22.4 L12 8.4 L22.4 22.4 L14.3 22.4 L16.7 19 L12 13 L7.3 19 L9.7 22.4 Z"/><circle cx="12" cy="4.6" r="3.4"/><circle cx="12" cy="4.6" r="1.5"/></svg>',
    web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.6"/><path d="M12 3v3.4M12 17.6V21M3 12h3.4M17.6 12H21M5.6 5.6l2.4 2.4M16 16l2.4 2.4M18.4 5.6L16 8M8 16l-2.4 2.4"/></svg>',
    arch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3.2h11M6.5 20.8h11"/><path d="M8.2 3.2c0 4 3.8 5.6 3.8 8.8 0-3.2 3.8-4.8 3.8-8.8"/><path d="M8.2 20.8c0-4 3.8-5.6 3.8-8.8 0 3.2 3.8 4.8 3.8 8.8"/></svg>',
    sga: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.4 16c3.9.2 7.2-1.9 9.4-5.6"/><path d="M6.4 16c4.6-.9 7.8-3.7 9.4-7.4"/><path d="M8.3 12.6c2.6.1 5-1.2 6.6-3.6"/></svg>',
  };
  var nickSets = {};
  function nickSet(k) {
    if (!nickSets[k]) {
      var st = new Set(),
        d = GAMES[k].data;
      if (d && d.records)
        d.records.forEach(function (r) {
          if (r.nick) st.add(norm(r.nick));
        });
      nickSets[k] = st;
    }
    return nickSets[k];
  }
  function playedElsewhere(nick) {
    var out = [],
      nk = norm(nick);
    Object.keys(GAMES).forEach(function (k) {
      if (k !== current && nickSet(k).has(nk)) out.push(k);
    });
    return out;
  }

  /* ---------- pomocné převody hodnot ---------- */
  function txt(el) {
    return el ? (el.textContent || "").replace(/\s+/g, " ").trim() : "";
  }
  function num(v) {
    if (v == null) return null;
    var s = String(v)
      .replace(/\u00a0/g, " ")
      .replace(/[\s,]/g, "")
      .replace(/\.$/, "");
    return /^-?\d+$/.test(s) ? parseInt(s, 10) : null;
  }
  function clean(v) {
    var t = (v || "").trim();
    return t === "" || t === "-" || t === "—" || t === "?" || t === "–" ? null : t;
  }

  var STATUS_ORDER = {
    platinum: 0,
    gold: 1,
    admin: 2,
    rs: 3,
    veteran: 4,
    moderator: 5,
    ucitel: 6,
    novacek: 7,
  };
  function sortStatuses(arr) {
    return Array.from(new Set(arr || [])).sort(function (a, b) {
      var x = STATUS_ORDER[a] === undefined ? 9 : STATUS_ORDER[a],
        y = STATUS_ORDER[b] === undefined ? 9 : STATUS_ORDER[b];
      return x - y;
    });
  }

  /* ---------- nápověda ---------- */
  // v Info kartě: krátký hash commitu a datum sestavení podle GitHubu
  // (sgg-archiv.github.io -> repo sgg-archiv/sgg-archiv.github.io)
  var stampLoaded = false;
  function loadStamp() {
    if (stampLoaded) return;
    stampLoaded = true;
    var stamp = document.getElementById("stamp");
    if (!stamp) return;
    var row = stamp.parentNode;
    function hide() {
      if (!stamp.textContent.trim() && row) row.style.display = "none";
    }
    var m = /^([^.]+)\.github\.io$/i.exec(location.hostname);
    if (!m || !window.fetch) {
      hide();
      return;
    }
    var owner = m[1];
    var seg = location.pathname.split("/")[1];
    var repo = seg ? seg : owner + ".github.io";
    var api = "https://api.github.com/repos/" + owner + "/" + repo;
    function json(url) {
      return fetch(url)
        .then(function (r) {
          return r.ok ? r.json() : null;
        })
        .catch(function () {
          return null;
        });
    }
    // co je na GitHub Pages opravdu nasazené (deployment github-pages) → větev a commit
    json(api + "/deployments?environment=github-pages&per_page=1")
      .then(function (d) {
        var dep = d && d[0];
        if (dep && dep.sha) return dep;
        // starší způsob nasazení: vzít poslední commit (výchozí větev)
        return json(api + "/commits?per_page=1").then(function (c) {
          return c && c[0] ? { sha: c[0].sha, ref: "" } : null;
        });
      })
      .then(function (dep) {
        if (!dep || !dep.sha) return null;
        return json(api + "/commits/" + dep.sha).then(function (c) {
          return c ? { commit: c, ref: dep.ref } : null;
        });
      })
      .then(function (res) {
        if (!res || !res.commit) {
          hide();
          return;
        }
        var date = new Date(res.commit.commit.author.date);
        stamp.textContent =
          res.commit.sha.slice(0, 7) + " · build " + date.toLocaleDateString("cs-CZ");
      })
      .catch(hide);
  }
  var helpModal = document.getElementById("helpModal");
  document.getElementById("helpBtn").addEventListener("click", function () {
    helpModal.classList.add("on");
    loadStamp();
  });
  document.getElementById("helpClose").addEventListener("click", function () {
    helpModal.classList.remove("on");
  });
  helpModal.addEventListener("click", function (e) {
    if (e.target === helpModal) helpModal.classList.remove("on");
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") helpModal.classList.remove("on");
  });

  /* ---------- síň slávy ---------- */
  var HALL_LIMIT = 10;
  var hallFor = null; // pro kterou hru je síň slávy vykreslená (počítá se až při otevření)
  // admini a NPC se do rekordů a prvních míst nepočítají
  function isNpc(nick) {
    return /^(tartarus|ashrak)$/i.test(nick);
  }
  function competes(r) {
    return !(
      isNpc(r.nick) ||
      roleOf(r) === "admin" ||
      (r.status || []).indexOf("admin") >= 0 ||
      (r.rasa && norm(r.rasa) === "admin")
    );
  }
  function ageLink(vek) {
    return (
      '<a href="' + esc(hrefAge(vek)) + '" data-age="' + vek + '">' + esc(ageLabel(vek)) + ". věk</a>"
    );
  }
  function recordNote(r) {
    return ageLink(r.vek) + (r.rasa ? " · " + esc(r.rasa) : "");
  }
  function agesNote(veky) {
    return (veky.length === 1 ? "věk " : "věky ") + veky.map(ageLabel).join(", ");
  }
  // seřadí, přidá pořadí (stejná hodnota = stejné pořadí) a nechá prvních HALL_LIMIT míst
  // (při shodě na posledním z nich vypíše všechny, takže řádků může být víc)
  function hallTop(items) {
    var arr = items
      .filter(function (x) {
        return x.val > 0;
      })
      .sort(function (a, b) {
        return b.val - a.val || a.nick.localeCompare(b.nick, "cs");
      });
    arr.forEach(function (x, i) {
      x.rank = i && arr[i - 1].val === x.val ? arr[i - 1].rank : i + 1;
    });
    return arr.filter(function (x) {
      return x.rank <= HALL_LIMIT;
    });
  }
  function computeHall() {
    var KEYS = ["planety", "populace"];
    var best = { planety: new Map(), populace: new Map() }; // vek -> nejvyšší hodnota
    players.forEach(function (p) {
      p.recs.forEach(function (r) {
        if (!competes(r)) return;
        KEYS.forEach(function (k) {
          if (r[k] > (best[k].get(r.vek) || 0)) best[k].set(r.vek, r[k]);
        });
      });
    });

    var out = {};
    function add(key, nick, val, note, plain) {
      (out[key] = out[key] || []).push({ nick: nick, val: val, note: note, plain: plain || "" });
    }
    players.forEach(function (p) {
      if (isNpc(p.nick)) return;
      var max = {},
        sum = { planety: 0, populace: 0 },
        first = { planety: [], populace: [] },
        roles = { vudce: [], zastupce: [], ministr: [] };
      p.recs.forEach(function (r) {
        var f = roleOf(r);
        if (roles[f]) roles[f].push(r);
        if (!competes(r)) return;
        KEYS.forEach(function (k) {
          if (!r[k]) return;
          sum[k] += r[k];
          if (r[k] === best[k].get(r.vek)) first[k].push(r.vek);
          add("all_" + k, p.nick, r[k], recordNote(r));
          if (!max[k] || r[k] > max[k][k]) max[k] = r;
        });
      });
      Object.keys(max).forEach(function (k) {
        add("max_" + k, p.nick, max[k][k], recordNote(max[k]));
      });
      KEYS.forEach(function (k) {
        var t = agesNote(first[k]);
        add("first_" + k, p.nick, first[k].length, esc(t), t);
        add("sum_" + k, p.nick, sum[k], p.recs.length + " " + plural(p.recs.length, "věk", "věky", "věků"));
      });
      Object.keys(roles).forEach(function (f) {
        var byRace = {};
        roles[f].forEach(function (r) {
          if (r.rasa) byRace[r.rasa] = (byRace[r.rasa] || 0) + 1;
        });
        var t = Object.keys(byRace)
          .sort(function (a, b) {
            return byRace[b] - byRace[a];
          })
          .map(function (x) {
            return x + " " + byRace[x] + "×";
          })
          .join(", ");
        add("role_" + f, p.nick, roles[f].length, esc(t), t);
      });
      // do "Nejvíc věků ve hře" se nepočítají věky, kdy byl hráč admin nebo vyvrhel
      var veky = p.recs.filter(function (r) {
        return competes(r) && !(r.rasa && norm(r.rasa) === "vyvrhelove");
      });
      if (!veky.length) return;
      var a = ageLabel(veky[0].vek),
        b = ageLabel(veky[veky.length - 1].vek);
      add("ages", p.nick, veky.length, a === b ? "věk " + esc(a) : "věky " + esc(a) + "–" + esc(b));
    });
    return out;
  }
  // souhrn za celou rasu v jednom věku; vyvrhelové ani admini rasa nejsou
  var HALL_MIN_AVG = 5; // průměr na hráče má smysl až od pár hráčů
  function computeRaceHall() {
    var KEYS = ["planety", "populace"];
    var sums = new Map(); // vek -> rasa -> součty
    players.forEach(function (p) {
      p.recs.forEach(function (r) {
        if (!r.rasa || /^(admin|vyvrhelove)$/.test(norm(r.rasa))) return;
        if (!sums.has(r.vek)) sums.set(r.vek, new Map());
        var races = sums.get(r.vek);
        var x = races.get(r.rasa);
        if (!x) races.set(r.rasa, (x = { n: 0, np: 0, planety: 0, populace: 0 }));
        x.n++;
        if (r.planety != null) x.np++;
        KEYS.forEach(function (k) {
          x[k] += r[k] || 0;
        });
      });
    });

    // rekordy: každý věk každé rasy je samostatný výsledek, rasa se tak může objevit víckrát
    var out = { max_planety: [], max_populace: [], max_prumer: [], first_planety: [], first_populace: [] };
    var firsts = {};
    Array.from(sums.keys())
      .sort(function (a, b) {
        return a - b;
      })
      .forEach(function (vek) {
        var top = { planety: 0, populace: 0 };
        sums.get(vek).forEach(function (x) {
          x.prumer = x.np >= HALL_MIN_AVG ? Math.round(x.planety / x.np) : 0;
          KEYS.forEach(function (k) {
            top[k] = Math.max(top[k], x[k]);
          });
        });
        sums.get(vek).forEach(function (x, rasa) {
          var note =
            '<a href="' +
            esc(hrefRaceAge(rasa, vek)) +
            '" data-race-vek="' +
            vek +
            '" data-rasa="' +
            esc(rasa) +
            '">' +
            esc(ageLabel(vek)) +
            ". věk</a> · " +
            x.n +
            " " +
            plural(x.n, "hráč", "hráči", "hráčů");
          ["planety", "populace", "prumer"].forEach(function (k) {
            out["max_" + k].push({ nick: rasa, val: x[k], note: note, plain: "" });
          });
          var o = (firsts[rasa] = firsts[rasa] || { planety: [], populace: [] });
          KEYS.forEach(function (k) {
            if (x[k] && x[k] === top[k]) o[k].push(vek);
          });
        });
      });

    Object.keys(firsts).forEach(function (rasa) {
      KEYS.forEach(function (k) {
        var t = agesNote(firsts[rasa][k]);
        out["first_" + k].push({ nick: rasa, val: firsts[rasa][k].length, note: esc(t), plain: t });
      });
    });
    return out;
  }
  // aliance: tabulka hry je vede jako skupinu dvou až pěti ras v jednom věku
  function computeAlianceHall() {
    var KEYS = ["planety", "populace", "hraci"];
    var byAge = new Map(); // vek -> řádky tabulky
    (ALIANCE.records || []).forEach(function (r) {
      if (!byAge.has(r.vek)) byAge.set(r.vek, []);
      byAge.get(r.vek).push(r);
    });
    var out = {
      max_planety: [],
      max_populace: [],
      max_hraci: [],
      max_prumer: [],
      first_planety: [],
      first_populace: [],
    };
    var groups = new Map(); // seřazené rasy -> souhrn za celou historii
    Array.from(byAge.keys())
      .sort(function (a, b) {
        return a - b;
      })
      .forEach(function (vek) {
        var rows = byAge.get(vek);
        var top = { planety: 0, populace: 0 };
        rows.forEach(function (r) {
          top.planety = Math.max(top.planety, r.planety || 0);
          top.populace = Math.max(top.populace, r.populace || 0);
        });
        rows.forEach(function (r) {
          var key = r.rasy.slice().sort().join("|");
          var g = groups.get(key);
          if (!g)
            groups.set(
              key,
              (g = {
                name: alianceName(r.rasy),
                first_planety: 0,
                first_populace: 0,
                ages_planety: [],
                ages_populace: [],
              }),
            );
          var note = ageLink(vek) + " · " + r.hraci + " " + plural(r.hraci, "hráč", "hráči", "hráčů");
          KEYS.forEach(function (k) {
            // u počtu hráčů je hodnota v řádku sama, v poznámce by se jen opakovala
            out["max_" + k].push({ nick: g.name, val: r[k], note: k === "hraci" ? ageLink(vek) : note });
          });
          out.max_prumer.push({
            nick: g.name,
            val: r.hraci ? Math.round(r.planety / r.hraci) : 0,
            note: note,
          });
          if (r.planety && r.planety === top.planety) {
            g.first_planety++;
            g.ages_planety.push(vek);
          }
          if (r.populace && r.populace === top.populace) {
            g.first_populace++;
            g.ages_populace.push(vek);
          }
        });
      });
    groups.forEach(function (g) {
      var tp = agesNote(g.ages_planety);
      out.first_planety.push({ nick: g.name, val: g.first_planety, note: esc(tp), plain: tp });
      var tpop = agesNote(g.ages_populace);
      out.first_populace.push({ nick: g.name, val: g.first_populace, note: esc(tpop), plain: tpop });
    });
    return out;
  }
  function hallCard(title, items, unit, races, ali) {
    var top = hallTop(items || []);
    if (!top.length) return "";
    var solo = !top[1] || top[1].rank > 1; // jediný vítěz dostane větší řádek
    return (
      '<div class="gov hof"><h4>' +
      esc(title) +
      "</h4>" +
      top
        .map(function (x, i) {
          return (
            '<div class="hof-row' +
            (solo && !i ? " lead" : "") +
            '"><span class="rk rk' +
            rankLevel(x.rank) +
            '">' +
            x.rank +
            ".</span>" +
            (races || ali ? "" : avatarHtml(x.nick, "r-none")) +
            '<div class="hof-who">' +
            (ali
              ? '<span class="hof-nick ali">' + esc(x.nick) + "</span>"
              : '<a href="' +
                esc(races ? hrefRace(x.nick) : hrefNick(x.nick)) +
                '" class="hof-nick" ' +
                (races ? "data-race" : "data-nick") +
                '="' +
                esc(x.nick) +
                '">' +
                esc(x.nick) +
                "</a>") +
            '<small title="' +
            esc(x.plain) +
            '">' +
            x.note +
            '</small></div><b class="hof-val">' +
            fmt(x.val) +
            (unit || "") +
            "</b></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function renderHall() {
    var body = document.getElementById("hallBody");
    if (views.hall.hidden || hallFor === current) return;
    if (!DATA.records.length) {
      body.innerHTML = emptyState();
      return;
    }
    hallFor = current;
    function section(title, cards) {
      cards = cards.join("");
      return cards
        ? '<div class="section-title">' + title + '</div><div class="gov-grid hof-grid">' + cards + "</div>"
        : "";
    }
    // aliance jsou jen za SG-1; u ostatních her tlačítko zmizí
    var hasAli = current === "sg1" && (ALIANCE.records || []).length > 0;
    var aliBtn = document.querySelector('[data-hall="aliance"]');
    if (aliBtn) aliBtn.hidden = !hasAli;
    if (nav.sekce === "aliance" && !hasAli) nav.sekce = "hraci";
    var races = nav.sekce === "rasy";
    var ali = nav.sekce === "aliance";
    var h = ali ? computeAlianceHall() : races ? computeRaceHall() : computeHall();
    Array.prototype.forEach.call(document.querySelectorAll("[data-hall]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-hall") === nav.sekce));
    });
    if (ali) {
      body.innerHTML =
        section("Rekordy", [
          hallCard("Nejvíc planet", h.max_planety, "", false, true),
          hallCard("Největší populace", h.max_populace, "", false, true),
          hallCard("Nejvíc hráčů", h.max_hraci, "", false, true),
          hallCard("Nejvyšší průměr planet na hráče", h.max_prumer, "", false, true),
        ]) +
        section("Aliance nejvíckrát první", [
          hallCard("1. místo v planetách", h.first_planety, "×", false, true),
          hallCard("1. místo v populaci", h.first_populace, "×", false, true),
        ]);
      return;
    }
    if (races) {
      body.innerHTML =
        section("Rekordy", [
          hallCard("Nejvíc planet", h.max_planety, "", true),
          hallCard("Největší populace", h.max_populace, "", true),
          hallCard("Nejvyšší průměr planet na hráče", h.max_prumer, "", true),
        ]) +
        section("Rasa nejvíckrát první", [
          hallCard("1. místo v planetách", h.first_planety, "×", true),
          hallCard("1. místo v populaci", h.first_populace, "×", true),
        ]);
      return;
    }
    body.innerHTML =
      section("Rekordy", [
        hallCard("Nejvíc planet", h.all_planety),
        hallCard("Největší populace", h.all_populace),
      ]) +
      section("Unikátní rekordy · každý hráč jen jednou", [
        hallCard("Nejvíc planet", h.max_planety),
        hallCard("Největší populace", h.max_populace),
      ]) +
      section("Nejvíckrát první", [
        hallCard("1. místo v planetách", h.first_planety, "×"),
        hallCard("1. místo v populaci", h.first_populace, "×"),
      ]) +
      section("Nejvíckrát ve vládě", [
        hallCard("Vůdce", h.role_vudce, "×"),
        hallCard("Zástupce", h.role_zastupce, "×"),
        hallCard("Ministr", h.role_ministr, "×"),
      ]) +
      section("Za celou historii", [
        hallCard("Planety celkem", h.sum_planety),
        hallCard("Populace celkem", h.sum_populace),
        hallCard("Nejvíc věků ve hře", h.ages),
      ]);
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-hall]"), function (b) {
    b.addEventListener("click", function (e) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      nav.sekce = b.getAttribute("data-hall");
      hallFor = null;
      renderHall();
      syncUrl(true);
    });
  });

  /* ---------- start ---------- */
  function updateHeader() {
    var g = GAMES[current],
      nAges = (DATA.ages || []).length;
    document.getElementById("dataLine").textContent =
      DATA_STATE === "loading"
        ? "archiv se načítá…"
        : DATA_STATE === "error"
          ? "archiv se nepodařilo načíst"
          : DATA.records.length
            ? g.name +
              " · " +
              nAges +
              " " +
              plural(nAges, "věk", "věky", "věků") +
              " · " +
              players.size +
              " " +
              plural(players.size, "hráč", "hráči", "hráčů") +
              (window.innerWidth < 520
                ? ""
                : " · " +
                  DATA.records.length +
                  " " +
                  plural(DATA.records.length, "záznam", "záznamy", "záznamů"))
            : "archiv " + g.name + " je prázdný";
    document.getElementById("gameSg1").classList.toggle("active", current === "sg1");
    document.getElementById("gameSga").classList.toggle("active", current === "sga");
    document.getElementById("gameArch").classList.toggle("active", current === "arch");
    document.getElementById("gameWeb").classList.toggle("active", current === "web");
  }
  function emptyState() {
    if (DATA_STATE === "loading") return loadingNotice();
    if (DATA_STATE === "error")
      return (
        '<div class="notice"><h3>Archiv se nepodařilo načíst</h3><p>' +
        esc(DATA_ERROR || "Zkuste stránku obnovit.") +
        "</p></div>"
      );
    var g = GAMES[current];
    return (
      '<div class="notice"><h3>Archiv ' +
      g.name +
      " je zatím prázdný</h3>" +
      "<p>Pro tuhle hru nejsou v souboru <code>data/archiv.json</code> žádná data.</p></div>"
    );
  }
  function refresh() {
    if (DATA.records && DATA.records.length) {
      var r = document.getElementById("results");
      if (r && /je zatím prázdný|Načítání/.test(r.textContent)) r.innerHTML = "";
    }
    AGE_LABELS = {};
    (DATA.ages || []).forEach(function (a) {
      if (a && a.vek != null) AGE_LABELS[a.vek] = a.label != null ? a.label : a.vek;
    });
    buildIndex();
    buildRanks();
    renderAges();
    hallFor = null;
    renderHall();
    if (nav.tab === "races") {
      nav.mode = "age";
      nav.rasa = "";
      nav.vek = null;
      renderRaces();
    }
    updateHeader();
    updateNavHrefs();
    if (!DATA.records.length) results.innerHTML = emptyState();
  }
  function switchGame(k, quiet) {
    if (!GAMES[k]) return;
    current = k;
    DATA = GAMES[k].data || emptyData();
    if (!quiet) {
      input.value = "";
      results.innerHTML = "";
    }
    refresh();
    if (!quiet) {
      syncUrl(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-game]"), function (b) {
    b.addEventListener("click", function (e) {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      switchGame(b.getAttribute("data-game"));
    });
  });
  document.querySelector(".brand").addEventListener("click", function (e) {
    // ctrl/cmd/shift klik nebo prostřední tlačítko necháme prohlížeči (odkaz je skutečná URL)
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    document.querySelector('.tab[data-view="search"]').click();
    input.value = "";
    results.innerHTML = "";
    hideSuggest();
    AGE_VIEW.vek = null;
    AGE_VIEW.filter = "";
    AGE_VIEW.races = null;
    AGE_VIEW.roles = null;
    AGE_VIEW.statuses = null;
    AGE_VIEW.sortKey = "planety";
    AGE_VIEW.sortDir = -1;
    CARD_SORT = { key: null, dir: 0 };
    if (ageSelect && ageSelect.parentElement) ageSelect.parentElement.style.display = "";
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  DATA = GAMES[current].data || emptyData();

  refresh();
  drawStars();

  // veřejné API pro konzoli
  window.SGG = { players: players, data: DATA, profily: PROFILY, search: submit };

  // když avatar z archivu chybí nebo se nenačte, nastoupí výchozí obrázek hry
  document.addEventListener(
    "error",
    function (e) {
      var img = e.target;
      if (img && img.tagName === "IMG" && img.getAttribute && img.getAttribute("data-fb")) {
        var fb = img.getAttribute("data-fb");
        img.removeAttribute("data-fb");
        img.src = fb;
      }
    },
    true,
  );

  /* ---------- načtení archivu z data/archiv.json ---------- */
  var GAME_KEYS = ["sg1", "sga", "arch", "web"];
  // prostý JSON; GitHub Pages ho sám servíruje s gzip/brotli
  var DATA_URL = "data/archiv.json";
  var PROFILY_URL = "data/profily.json";
  var ALIANCE_URL = "data/aliance.json";

  function loadJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function applyArchive(archive) {
    GAME_KEYS.forEach(function (k) {
      if (archive[k]) {
        GAMES[k].data = {
          meta: { source: "archiv.json" },
          ages: archive[k].ages,
          records: archive[k].records,
        };
        nickSets[k] = null;
      }
    });
    if (GAMES.sg1.data && !(DATA.records && DATA.records.length)) {
      DATA = GAMES.sg1.data;
      current = "sg1";
      ["gameSg1", "gameSga", "gameArch", "gameWeb"].forEach(function (id, i) {
        var b = document.getElementById(id);
        if (b) b.classList.toggle("active", i === 0);
      });
    }
    DATA_STATE = "ready";
    refresh();
    applyUrl();
  }

  // profily a archiv se stahují paralelně; když profily chybí, karty jedou s výchozím avatarem
  Promise.all([
    loadJson(PROFILY_URL).catch(function (err) {
      console.warn("Načtení " + PROFILY_URL + " selhalo:", err);
      return null;
    }),
    loadJson(DATA_URL),
    loadJson(ALIANCE_URL).catch(function (err) {
      console.warn("Načtení " + ALIANCE_URL + " selhalo:", err);
      return null;
    }),
  ])
    .then(function (res) {
      var prof = res[0];
      if (prof && prof.profily) {
        PROFILY = prof;
        if (prof.meta && prof.meta.vychozi) DEFAULT_AV = prof.meta.vychozi;
        window.SGG.profily = PROFILY;
      }
      // aliance jsou jen za SG-1 a jen za věky, kde je hra zveřejnila
      if (res[2] && res[2].records) {
        ALIANCE = res[2];
        window.SGG.aliance = ALIANCE;
      }
      return res[1];
    })
    .then(applyArchive)
    .catch(function (err) {
      DATA_STATE = "error";
      DATA_ERROR = "Chyba při stahování " + DATA_URL + " (" + err.message + ").";
      var line = document.getElementById("dataLine");
      if (line) line.textContent = "archiv se nepodařilo načíst (" + err.message + ")";
      refresh();
      console.error("Načtení " + DATA_URL + " selhalo:", err);
    });
})();
