/* ============================================================
   app.js — Sağlıklı Barkod arayüz ve karar destek mantığı
   TÜBİTAK 2204-A • Yazılım Alanı
   ============================================================ */
(function () {
  "use strict";

  var CFG = window.SCORE_CONFIG;
  var PAPER = window.LOCAL_PRODUCTS || [];      // makaledeki 50 örnek ürün
  var S = window.Scorer;

  /* ---------------------------------------------------------------
     Okul gıdası (okul kantinleri için uygun sağlıklı ürünler).
     Aşağıdaki barkodlar ve anahtar kelimelerle belirlenen ürünler
     ürün listesinde ve detay sayfasında yeşil “Okul Gıdası” rozetiyle
     işaretlenir. toModel'den önce tanımlanmalı çünkü toModel bu
     değişkenleri kullanır.
     --------------------------------------------------------------- */
  var SCHOOL_KEYWORDS = [
    "süt", "ayran", "kefir", "yoğurt", "peynir", "tel peynir", "kaşar",
    "elma", "muz", "armut", "portakal", "mandalina", "çilek", "üzüm",
    "ekmek", "tam buğday", "yulaf", "macun", "bal", "tereyağı",
    "hindistancevizi", "fındık", "ceviz", "badem", "kayısı incir"
  ];
  var SCHOOL_BARCODES = [
    "8690504100010", "8690504100027", "8690565026335", "8690521100017",
    "8690574100064", "8695077092021", "8690632100029", "8690632100104"
  ];

  function isSchoolProduct(p) {
    if (!p) return false;
    var code = String(p.barcode || p.code || "");
    if (SCHOOL_BARCODES.indexOf(code) !== -1) return true;
    var nm = String((p.name || "") + " " + (p.brand || "")).toLowerCase();
    for (var i = 0; i < SCHOOL_KEYWORDS.length; i++) {
      if (nm.indexOf(SCHOOL_KEYWORDS[i]) !== -1) return true;
    }
    return false;
  }

  /* Geniş katalog: Open Food Facts'ten çekilen gerçek ürünler (dev/fetch_catalog.py)
     Makaledeki 50 ürün AYRI durur; ikisi birleştirilip tek arama havuzu oluşur. */
  var CATALOG = (window.CATALOG_PRODUCTS || []).map(toModel);
  var POOL = PAPER.concat(CATALOG.filter(function (c) {
    return !PAPER.some(function (p) { return p.barcode === c.barcode; });
  }));
  var LOCAL = POOL;   // geriye uyumluluk: eski çağrılar havuzu kullanır

  function toModel(p) {
    var prod = {
      barcode: p.code,
      name: p.name,
      brand: p.brand,
      category: p.category,
      quantity: p.quantity,
      origin: "catalog",
      isSchool: isSchoolProduct(p),
      per100: {
        energy: p.kcal,
        fat: p.fat,
        satFat: p.satFat,
        sugar: p.sugar,
        salt: p.salt,
        fiber: p.fiber,
        protein: p.protein
      }
    };
    prod.score = S.score(prod);
    prod.components = S.components(prod);
    return prod;
  }

  /* Makaledeki 50 ürüne de okul gıdası işaretini ekle (products.js değişmez). */
  PAPER.forEach(function (p) { p.isSchool = isSchoolProduct(p); });

  /* ---------------------------------------------------------------
     Ürün karşılaştırması: en fazla 4 ürün seçilebilir ve yan yana
     karşılaştırılabilir.
     --------------------------------------------------------------- */
  var COMPARE = [];      // seçilen barkodlar
  var compareMode = false;

  function toggleCompare(code) {
    var i = COMPARE.indexOf(code);
    if (i !== -1) { COMPARE.splice(i, 1); }
    else if (COMPARE.length < 4) { COMPARE.push(code); }
    renderList();
    renderCompareBar();
  }

  function inCompare(code) { return COMPARE.indexOf(code) !== -1; }

  function renderCompareBar() {
    var wrap = $("compareBar");
    if (!wrap) return;
    if (COMPARE.length === 0) { wrap.className = "compare-bar hidden"; return; }
    wrap.className = "compare-bar";
    wrap.innerHTML = '<span class="compare-label">' + COMPARE.length +
      " ürün seçildi — karşılaştırmak için tıklayın</span>" +
      COMPARE.map(function (code) {
        var p = localFind(code);
        if (!p) return "";
        return '<button class="compare-chip" data-code="' + esc(code) + '">' +
          '<span class="compare-remove" title="Çıkar">×</span>' +
          '<span class="compare-name">' + esc(p.name) + "</span>" +
          '<span class="compare-score" style="background:' + S.color(p.score) + '">' +
          fmt(p.score, 0) + "</span></button>";
      }).join("") +
      '<button class="btn primary compare-open" style="margin-left:auto;">Karşılaştır</button>';
    Array.prototype.forEach.call(wrap.querySelectorAll(".compare-remove"), function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleCompare(b.parentElement.dataset.code);
      });
    });
    var openBtn = wrap.querySelector(".compare-open");
    if (openBtn) openBtn.addEventListener("click", function () {
      showComparePanel();
    });
  }

  function showComparePanel() {
    if (COMPARE.length < 2) { showAlert("En az 2 ürün seçiniz."); return; }
    var rows = COMPARE.map(function (code) {
      var p = localFind(code);
      if (!p) return "";
      var c = p.components || {};
      var ing = (p.ingredients || window.INGREDIENTS && window.INGREDIENTS[p.barcode]) || "";
      return {
        name: p.name, brand: p.brand, barcode: p.barcode, score: p.score,
        energy: p.per100.energy, fat: p.per100.fat, satFat: p.per100.satFat,
        sugar: p.per100.sugar, salt: p.per100.salt, fiber: p.per100.fiber,
        protein: p.per100.protein, isSchool: !!p.isSchool,
        ing: trIngredient(ing)
      };
    }).filter(Boolean);
    var thead = ['Ürün', 'Skor', 'Enerji', 'Yağ', 'D. Yağ', 'Şeker', 'Tuz', 'Lif', 'Protein', 'Okul Gıdası'];
    var html = '<div class="card compare-panel">' +
      '<h2 class="section-title">Ürün Karşılaştırması</h2>' +
      '<table class="data-table compare-table"><thead><tr>' +
      thead.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") +
      "</tr></thead><tbody>" +
      rows.map(function (r) {
        return "<tr><td><strong>" + esc(r.name) + "</strong><br>" +
          '<span style="font-size:.74rem;color:var(--muted)">' + esc(r.brand) +
          " • " + esc(r.barcode) + "</span></td>" +
          '<td class="num"><span style="background:' + S.color(r.score) +
          ';color:#fff;padding:2px 8px;border-radius:6px;font-weight:700">' +
          fmt(r.score, 0) + "</span></td>" +
          '<td class="num">' + fmt(r.energy, 0) + "</td>" +
          '<td class="num">' + fmt(r.fat, 1) + "</td>" +
          '<td class="num">' + fmt(r.satFat, 1) + "</td>" +
          '<td class="num">' + fmt(r.sugar, 1) + "</td>" +
          '<td class="num">' + fmt(r.salt, 1) + "</td>" +
          '<td class="num">' + fmt(r.fiber, 1) + "</td>" +
          '<td class="num">' + fmt(r.protein, 1) + "</td>" +
          '<td class="num">' + (r.isSchool ? "Evet" : "Hayır") + "</td></tr>";
      }).join("") +
      "</tbody></table>" +
      '<p class="section-sub" style="margin-top:10px">Aşağıdaki ürünlerin içindekiler (Türkçe):</p>' +
      '<div class="compare-ings">' +
      rows.map(function (r) {
        var chips = String(r.ing).split(/[,;\n•·]+/).map(function (s) {
          s = s.replace(/\s+/g, " ").trim();
          return s.length > 1 && s.length < 40 ? '<span class="ing-chip">' + esc(s) + "</span>" : "";
        }).join("");
        return '<div class="compare-ing"><strong>' + esc(r.name) + '</strong><div>' + chips + "</div></div>";
      }).join("") +
      '</div><button class="btn ghost" style="margin-top:8px" onclick="closeComparePanel()">Kapat</button>' +
      "</div>";
    $("result").innerHTML = html;
    revealResult();
  }

  window.closeComparePanel = function () {
    revealResult();
  };
  var CIRC = 2 * Math.PI * 52;   // skor halkasının çevresi (r=52)

  var $ = function (id) { return document.getElementById(id); };

  /* Sekme değişiminde sayfa başa kaydırılır; ancak bir sonuç açılıyorsa
     bu kaydırma iptal edilir ki revealResult ile çakışmasın. */
  var pendingReveal = false;
  var lastResult = null;   // ekrandaki son ürün (tema değişince yeniden boyanır)

  /* ---------------- Genel yardımcılar ---------------- */

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /** 12.5 -> "12,5" */
  function fmt(x, d) {
    var v = Number(x);
    if (!isFinite(v)) return "—";
    return v.toFixed(d == null ? 1 : d).replace(".", ",");
  }

  function catLabel(key) {
    if (key && CFG.categories && CFG.categories[key]) return CFG.categories[key];
    return "Diğer kategori";
  }

  function showAlert(msg, kind, actionLabel, actionFn) {
    var box = $("alertBox");
    box.className = "alert" + (kind === "info" ? " info" : "");
    box.innerHTML = msg;
    if (actionLabel && typeof actionFn === "function") {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn primary";
      btn.style.cssText = "margin-top:10px;padding:8px 14px;font-size:.84rem;";
      btn.textContent = actionLabel;
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        hideAlert();
        actionFn();
      });
      box.appendChild(btn);
    }
  }
  function hideAlert() { $("alertBox").className = "alert hidden"; }

  function setLoading(on, text) {
    var box = $("loading");
    if (text) $("loadingText").textContent = text;
    box.className = on ? "loading card" : "loading card hidden";
  }

  /* ---------------- Sekmeler ---------------- */

  Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (btn) {
    btn.addEventListener("click", function () {
      Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (b) {
        b.classList.toggle("active", b === btn);
        b.setAttribute("aria-selected", b === btn ? "true" : "false");
      });
      Array.prototype.forEach.call(document.querySelectorAll(".panel"), function (p) {
        p.classList.toggle("active", p.id === "tab-" + btn.dataset.tab);
      });
      // Tara sekmesine gelince kamera otomatik (yeniden) başlatılır
      if (btn.dataset.tab === "scan" && typeof autoStartCamera === "function") {
        autoStartCamera();
      }
      if (!pendingReveal) window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  /* ---------------- Veri kaynakları ---------------- */

  var OFF_FIELDS = [
    "code", "product_name", "product_name_tr", "brands", "quantity",
    "categories", "categories_tags", "image_small_url", "nutriscore_grade",
    "ingredients_text", "ingredients_text_tr",
    "nutriments"
  ].join(",");

  function fetchOFF(barcode) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = null;
    if (ctrl) timer = setTimeout(function () { ctrl.abort(); }, 5000);
    var url = "https://world.openfoodfacts.org/api/v2/product/" +
      encodeURIComponent(barcode) + ".json?fields=" + OFF_FIELDS;
    return fetch(url, ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (timer) clearTimeout(timer);
        return (data && data.status === 1 && data.product) ? data.product : null;
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        return null;   // çevrimdışı / zaman aşımı -> yerel veri tabanı
      });
  }

  function localFind(barcode) {
    for (var i = 0; i < LOCAL.length; i++) {
      if (LOCAL[i].barcode === barcode) return LOCAL[i];
    }
    return null;
  }

  /* --- Open Food Facts verisini yerel modele çevirme --- */

  function nz(v) {
    var x = parseFloat(v);
    return isFinite(x) ? x : null;
  }

  var CATEGORY_KEYWORDS = {
    sut: ["süt", "sut", "süt ürün", "yoğurt", "yogurt", "peynir", "ayran", "kefir",
          "labne", "kaymak", "tereyağ", "milk", "yogurt", "cheese", "dairy", "butter"],
    sos: ["sos", "ketçap", "ketcap", "ketchup", "mayonez", "mayonnaise", "hardal",
          "mustard", "konserve", "konserv", "zeytin", "olive", "ton balığ", "ton balig",
          "tuna", "salça", "salca", "soya sosu", "barbekü", "bbq", "sauce", "paste"],
    icecek: ["içecek", "icecek", "kola", "cola", "gazoz", "limonata", "meyve suyu",
             "meyveli", "soda", "enerji içeceği", "energy drink", "nectar", "juice",
             "beverage", "drink", "çay", "tea", "soda",
             "water", "waters", "su", "kaynak suyu", "doğal su", "maden suyu"],
    atistirmalik: ["atıştırmalık", "atistirmalik", "cips", "chips", "çikolata",
                   "cikolata", "chocolate", "bisküvi", "biskuvi", "gofret", "jelibon",
                   "jelly", "badem", "fındık", "kuruyemiş", "snack", "cookie", "kek",
                   "cake", "popcorn", "cracker", "kraker", "wafer", "caramel"],
    tahil: ["ekmek", "gevrek", "müsli", "muesli", "yulaf", "makarna", "pasta",
            "tahıl", "tahil", "un", "cereal", "bread", "oat", "granola", "biscuit",
            "noodle", "kraker"]
  };

  var CAT_ORDER = ["sut", "sos", "icecek", "atistirmalik", "tahil"];

  /** Anahtar kelimeler kelime sınırıyla aranır:
   *  - "chocolate" içindeki "cola" gibi yanlış alt dizin eşleşmeleri önlenir,
   *  - "colas", "crisps" gibi çoğul hâller (tek "s" eki) hâlâ eşleşir,
   *  - "sos" kelimesi "sosisli", "soslu" gibi ifadelere karışmaz. */
  var LEAD = "(^|[^a-zçğıöşü])";
  var TAIL = "(?=($|[^a-zçğıöşü]|s($|[^a-zçğıöşü])))";

  function hasKeyword(text, kw) {
    if (kw === "sos") return new RegExp(LEAD + "sos(?!l|i)").test(text);
    if (kw.length <= 5) {
      var safe = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(LEAD + safe + TAIL).test(text);
    }
    return text.indexOf(kw) !== -1;
  }

  function detectCategory(text) {
    var t = String(text || "").toLowerCase();
    var best = null, bestCount = 0;
    CAT_ORDER.forEach(function (cat) {
      var count = 0;
      CATEGORY_KEYWORDS[cat].forEach(function (kw) {
        if (hasKeyword(t, kw)) count++;
      });
      if (count > bestCount) { best = cat; bestCount = count; }
    });
    return best;   // eşleşme yoksa null
  }

  function fromOFF(p, barcode) {
    var n = p.nutriments || {};
    var kcal = nz(n["energy-kcal_100g"]);
    if (kcal == null) {
      var kj = nz(n["energy_100g"]);
      if (kj != null) kcal = kj / 4.184;
    }
    var salt = nz(n["salt_100g"]);
    if (salt == null) {
      var sod = nz(n["sodium_100g"]);
      if (sod != null) salt = sod * 2.5;   // sodyum -> tuz
    }
    var catText = [p.categories, (p.categories_tags || []).join(" "),
                   p.product_name_tr, p.product_name].join(" ");
    var cat = detectCategory(catText) || detectCategory(p.product_name || "");

    return {
      barcode: barcode,
      name: p.product_name_tr || p.product_name || ("Ürün " + barcode),
      brand: (p.brands || "").split(",")[0].trim() || "Bilinmiyor",
      category: cat,
      quantity: p.quantity || "",
      image: p.image_small_url || "",
      nutriGrade: (p.nutriscore_grade || "").toUpperCase(),
      ingredients: String(p.ingredients_text_tr || p.ingredients_text || "").trim(),
      per100: {
        energy: kcal == null ? null : Math.round(kcal),
        fat: nz(n["fat_100g"]),
        satFat: nz(n["saturated-fat_100g"]),
        sugar: nz(n["sugars_100g"]),
        salt: salt,
        fiber: nz(n["fiber_100g"]),
        protein: nz(n["proteins_100g"])
      },
      source: "off"
    };
  }

  /* ---------------- Analiz akışı ---------------- */

  var lastCode = "";

  function analyze(barcode) {
    barcode = String(barcode || "").replace(/\D/g, "");
    hideAlert();

    if (barcode.length < 6) {
      showAlert("Lütfen geçerli bir barkod numarası giriniz (en az 6 hane).");
      return;
    }

    setLoading(true, "Ürün verisi getiriliyor…");
    $("result").innerHTML = "";
    lastCode = barcode;

    var local = localFind(barcode);
    var promise;
    var offline = (typeof navigator.onLine === "boolean") && !navigator.onLine;

    if (local && offline) {
      promise = Promise.resolve({ product: local, source: "local" });
    } else {
      promise = fetchOFF(barcode).then(function (p) {
        if (p) return { product: fromOFF(p, barcode), source: "off" };
        if (local) return { product: local, source: "local" };
        return null;
      });
    }

    promise.then(function (res) {
      setLoading(false);
      if (!res) {
        showAlert("<strong>Ürün bulunamadı.</strong><br>Barkod " + esc(barcode) +
          " hem Open Food Facts’te hem de yerel veri tabanında kayıtlı değil. " +
          "Barkodu kontrol edin ya da “Ürünler” sekmesinden örnek bir ürün seçin.");
        return;
      }
      if (res.source === "off") {
        var nutri = res.product.nutriGrade;
        showAlert("Veri <strong>Open Food Facts</strong> açık veri tabanından alındı." +
          (nutri ? " (Nutri-Score: " + esc(nutri) + ")" : ""), "info");
      } else {
        showAlert("Bu barkod açık veri tabanında kayıtlı değil; analiz " +
          "<strong>yerel veri tabanından</strong> yapıldı.", "info");
      }
      renderResult(res.product, res.source);
      revealResult();
    });
  }

  /* ---------------- Sepet (satın alma) ---------------- */

  var CART_KEY = "saglikli_barkod_cart_v1";
  var CART = [];

  function cartLoad() {
    try {
      var raw = localStorage.getItem(CART_KEY);
      CART = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(CART)) CART = [];
    } catch (e) { CART = []; }
  }

  function cartSave() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(CART)); } catch (e) { /* yoksay */ }
  }

  function cartUnits() {
    return CART.reduce(function (n, it) { return n + it.qty; }, 0);
  }

  /* Sepetteki bir ürünün adedi (yoksa 0) */
  function cartQty(code) {
    for (var i = 0; i < CART.length; i++) if (CART[i].code === code) return CART[i].qty;
    return 0;
  }

  /* Ürün listesindeki adet sayaçlarını sepetle eşitle */
  function syncSteppers() {
    var list = $("productList");
    if (!list) return;
    Array.prototype.forEach.call(list.querySelectorAll(".list-item"), function (row) {
      var st = row.querySelector(".qty-stepper");
      if (!st) return;
      var q = cartQty(row.dataset.code);
      st.classList.toggle("zero", q === 0);
      var n = st.querySelector(".qs-n");
      if (n && n.textContent !== String(q)) n.textContent = q;
    });
  }

  function switchTab(name) {
    var btn = document.querySelector('.tab[data-tab="' + name + '"]');
    if (btn) btn.click();
  }

  function addToCart(p, openCart) {
    var found = null;
    for (var i = 0; i < CART.length; i++) {
      if (CART[i].code === p.barcode) { found = CART[i]; break; }
    }
    if (found) {
      found.qty += 1;
    } else {
      CART.push({
        code: p.barcode,
        name: p.name,
        brand: p.brand || "",
        category: p.category,
        quantity: p.quantity || "",
        per100: p.per100 || {},
        score: S.score(p),
        qty: 1
      });
    }
    cartSave();
    renderCart();
    if (openCart) switchTab("cart");
  }

  function cartChangeQty(code, delta) {
    for (var i = 0; i < CART.length; i++) {
      if (CART[i].code === code) {
        CART[i].qty += delta;
        if (CART[i].qty <= 0) CART.splice(i, 1);
        break;
      }
    }
    cartSave();
    renderCart();
  }

  function cartRemove(code) {
    CART = CART.filter(function (it) { return it.code !== code; });
    cartSave();
    renderCart();
  }

  function cartTotals() {
    var t = { units: 0, kinds: CART.length, energy: 0, fat: 0, satFat: 0,
              sugar: 0, salt: 0, fiber: 0, protein: 0, scoreSum: 0 };
    CART.forEach(function (it) {
      var n = it.per100 || {}, q = it.qty;
      t.units += q;
      t.energy += (Number(n.energy) || 0) * q;
      t.fat += (Number(n.fat) || 0) * q;
      t.satFat += (Number(n.satFat) || 0) * q;
      t.sugar += (Number(n.sugar) || 0) * q;
      t.salt += (Number(n.salt) || 0) * q;
      t.fiber += (Number(n.fiber) || 0) * q;
      t.protein += (Number(n.protein) || 0) * q;
      t.scoreSum += (Number(it.score) || 0) * q;
    });
    t.avgScore = t.units ? t.scoreSum / t.units : 0;
    return t;
  }

  function totTile(label, value, unit, ref, dec) {
    var shown = fmt(value, dec);
    var html = '<div class="tot">' +
      '<div class="t-label">' + label + "</div>" +
      '<div class="t-val">' + shown + (unit ? " " + unit : "") + "</div>";
    if (ref != null && isFinite(value)) {
      var dv = value / ref * 100;
      var cls = dv > 100 ? "over" : (dv > 75 ? "near" : "");
      html += '<div class="t-sub">Günlük referansın %' + fmt(dv, 0) + "’i</div>" +
        '<div class="dv-mini"><div class="dv-track"><div class="dv-fill ' + cls +
        '" style="width:' + Math.min(100, dv).toFixed(1) + '%"></div></div></div>';
    }
    return html + "</div>";
  }

  /* Sepete ekleme bildirimi: ürünün miktarı (ör. 1 L) + sepetteki adet sayısı */
  function addedMsg(p) {
    var qty = p && p.quantity ? " <span class='qtag'>" + esc(p.quantity) + "</span>" : "";
    var thisKind = 0;
    for (var i = 0; i < CART.length; i++) if (CART[i].code === p.barcode) thisKind = CART[i].qty;
    return "<strong>" + esc(p.name) + "</strong>" + qty + " sepete eklendi — " +
      "bu üründen <strong>" + thisKind + "</strong> adet, sepette toplam <strong>" +
      cartUnits() + "</strong> ürün (" + CART.length + " çeşit) var.";
  }

  function renderCart() {
    var badge = $("cartBadge");
    var units = cartUnits();
    badge.textContent = units > 99 ? "99+" : String(units);
    badge.classList.toggle("hidden", units === 0);
    $("cartCount").textContent = units + " ürün (" + CART.length + " çeşit)";
    var greet = $("cartGreet");
    if (greet) greet.textContent = USER ? " • Merhaba, " + USER.name.split(" ")[0] : "";

    syncSteppers();   // sepet değişince liste sayaçları da güncellenir

    /* Ortalama sağlık puanı: alt menüdeki “Sepet” yazısının yanında
       ve Sepet bölümünün başlığında gösterilir */
    var avg = CART.length ? cartTotals().avgScore : null;
    var ts = $("tabScore");
    if (ts) {
      if (avg == null) { ts.classList.remove("on"); ts.textContent = ""; }
      else {
        ts.textContent = fmt(avg, 0);
        ts.style.background = S.color(avg);
        ts.classList.add("on");
      }
    }
    var cs = $("cartScore");
    if (cs) {
      if (avg == null) { cs.classList.add("hidden"); cs.innerHTML = ""; }
      else {
        cs.innerHTML = 'Sağlık puanı <strong style="color:' + S.color(avg) + '">' +
          fmt(avg, 0) + "</strong> / 100";
        cs.classList.remove("hidden");
      }
    }

    var empty = CART.length === 0;
    $("cartSummary").classList.toggle("hidden", empty);
    $("cartListCard").classList.toggle("hidden", false);
    $("cartEmpty").classList.toggle("hidden", !empty);
    $("cartList").classList.toggle("hidden", empty);
    $("btnClearCart").classList.toggle("hidden", empty);
    if (empty) { $("cartTotals").innerHTML = ""; $("cartList").innerHTML = ""; return; }

    var t = cartTotals();
    var r = CFG.dailyRefs;
    $("cartTotals").innerHTML =
      totTile("Toplam enerji", t.energy, "kcal", r.energy, 0) +
      totTile("Toplam yağ", t.fat, "g", null, 1) +
      totTile("Doymuş yağ", t.satFat, "g", r.satFat, 1) +
      totTile("Toplam şeker", t.sugar, "g", r.sugar, 1) +
      totTile("Toplam tuz", t.salt, "g", r.salt, 2) +
      totTile("Diyet lifi", t.fiber, "g", r.fiber, 1) +
      totTile("Protein", t.protein, "g", r.protein, 1) +
      '<div class="tot hl"><div class="t-label">Ortalama sağlık skoru</div>' +
        '<div class="t-val">' + fmt(t.avgScore, 0) + " / 100</div>" +
        '<div class="t-sub">' + t.kinds + " çeşit • " + t.units + " adet ürün</div></div>" +
      '<div class="tot wide"><div class="t-label">Sepet özeti</div>' +
        '<div class="t-val">' + fmt(t.energy, 0) + " kcal • " +
          fmt(t.protein, 1) + " g protein • " + fmt(t.sugar, 1) + " g şeker</div>" +
        '<div class="t-sub">Her ürünün 100 g/ml değeri × adet sayısına göre hesaplanmıştır.</div></div>';

    $("cartList").innerHTML = CART.map(function (it) {
      var n = it.per100 || {};
      var col = S.color(it.score);
      return '<div class="cart-item" data-code="' + esc(it.code) + '">' +
        '<div class="ci-score" style="background:' + col + '">' + fmt(it.score, 0) + "</div>" +
        '<div class="ci-main">' +
          '<div class="ci-name">' + esc(it.name) + "</div>" +
          '<div class="ci-sub">' + esc(it.brand) + (it.quantity ? " • " + esc(it.quantity) : "") +
            " • " + esc(catLabel(it.category)) + "</div>" +
          '<div class="ci-kcal">100 g/ml’de <strong>' + fmt(n.energy, 0) + " kcal</strong>" +
            " • şeker " + fmt(n.sugar, 1) + " g • tuz " + fmt(n.salt, 2) + " g" +
            " • toplam <strong>" + fmt((Number(n.energy) || 0) * it.qty, 0) + " kcal</strong></div>" +
        "</div>" +
        '<div class="qty">' +
          '<button type="button" data-act="dec" aria-label="Azalt">−</button>' +
          "<span>" + it.qty + "</span>" +
          '<button type="button" data-act="inc" aria-label="Artır">+</button>' +
        "</div>" +
        '<button class="ci-del" data-act="del" aria-label="Ürünü sepetten çıkar">×</button>' +
      "</div>";
    }).join("");

    Array.prototype.forEach.call($("cartList").querySelectorAll(".cart-item"), function (row) {
      var code = row.dataset.code;
      Array.prototype.forEach.call(row.querySelectorAll("button"), function (b) {
        b.addEventListener("click", function () {
          var act = b.dataset.act;
          if (act === "inc") cartChangeQty(code, 1);
          else if (act === "dec") cartChangeQty(code, -1);
          else if (act === "del") cartRemove(code);
        });
      });
    });
  }

  /* ---------------- Sonuç görünümü ---------------- */

  /* --- İçindekiler: katalog/yerel ürünlerinde OFF'dan ayrıca çekilir --- */
  /* Yerel içerik veri tabanı (js/ingredients.js): açılışta belleğe alınır,
     böylece içerik göstermek için ağ isteği gerekmez.
     "" değeri "OFF'da içerik yok" demektir; o da önbelleğe alınır ki
     tekrar tekrar ağ isteği atılmasın. */
  var ING_CACHE = (function () {
    var src = window.INGREDIENTS || {};
    var out = {};
    for (var k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k)) {
        out[k] = String(src[k] || "");
      }
    }
    return out;
  })();

  /* attempt: 0=ilk deneme. Ağ/503 hatasında 3 kez tekrar dener;
     hata ASLA önbelleğe alınmaz (aksi halde "içerik yok" diye kalıcı yazılırdı). */
  function loadIngredients(barcode, attempt) {
    attempt = attempt || 0;
    if (ING_CACHE[barcode] !== undefined) {
      paintIngredients(barcode, ING_CACHE[barcode]);
      return;
    }
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
    fetch("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(barcode) +
          ".json?fields=ingredients_text,ingredients_text_tr,ingredients_text_en",
          ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) {
        if (timer) clearTimeout(timer);
        if (!r.ok) throw new Error("HTTP " + r.status);   // 429/503 -> tekrar dene
        return r.json();
      })
      .then(function (d) {
        var pr = d && d.product;
        if (!pr) {                    // OFF'da kayıt yok -> kesin cevap
          ING_CACHE[barcode] = "";
          paintIngredients(barcode, "");
          return;
        }
        var txt = String(pr.ingredients_text_tr || pr.ingredients_text ||
                         pr.ingredients_text_en || "").trim();
        ING_CACHE[barcode] = txt;     // kayıt var, içerik de olabilir -> kesin
        paintIngredients(barcode, txt);
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        if (attempt < 2) {            // ağ hatası / hız sınırı -> 3 deneme
          setTimeout(function () { loadIngredients(barcode, attempt + 1); },
                     900 * (attempt + 1));
          return;
        }
        paintIngredients(barcode, null);   // önbelleğe ALMA, "Yeniden Deneyiniz" göster
      });
  }

  function paintIngredients(barcode, txt) {
    var box = document.getElementById("ingBox");
    // arada başka ürün açıldıysa eski yanıtı yazma
    if (!box || box.getAttribute("data-code") !== barcode) return;

    if (txt === null) {               // istek başarısız: yeniden denenebilir
      box.innerHTML = '<span class="ing-none">İçindekiler bilgileri alınamadı.</span> ' +
        '<button type="button" class="ing-retry" id="ingRetry">Yeniden Deneyiniz</button>';
      var btn = document.getElementById("ingRetry");
      if (btn) btn.addEventListener("click", function () {
        box.innerHTML = '<span class="ing-none">İçindekiler bilgileri alınıyor…</span>';
        loadIngredients(barcode);
      });
      return;
    }
    box.innerHTML = txt ? ingChipsHtml(txt)
      : '<span class="ing-none">Bu ürün için içerik bilgisi bulunamadı.</span>';
  }

  /* ---------------------------------------------------------------
     İngilizce malzeme terimlerini Türkçeye çevirir (TDK).
     Sözlük js/tr_terms.js içindeki window.FOOD_TR'dir.
     Hem yerel ingredients.js metinlerinde hem de OFF'tan gelen
     metinlerde çalışır; Türkçe metinlerde sözlük eşleşmez, olduğu
     gibi kalır.
     ------------------------------------------------------------- */
  var PHRASE_KEYS = null, WORD_KEYS = null;

  function matchCase(target, src) {
    if (src === src.toUpperCase() && /[A-ZÇĞİÖŞÜ]/.test(src)) {
      return target.toLocaleUpperCase("tr");
    }
    if (/^[A-ZÇĞİÖŞÜ]/.test(src)) {
      return target.charAt(0).toLocaleUpperCase("tr") + target.slice(1);
    }
    return target;
  }

  function wordRe(w) {
    return new RegExp("(^|[^A-Za-zÇĞİÖŞÜçğıöşü])(" +
      w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
      ")(?![A-Za-zÇĞİÖŞÜçğıöşü])", "gi");
  }

  /* Çok kelimeli ifadeler: aralarındaki boşluklar \s+ ile eşleşir */
  function phraseRe(phrase) {
    return new RegExp("(^|[^A-Za-zÇĞİÖŞÜçğıöşü])(" +
      phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+") +
      ")(?![A-Za-zÇĞİÖŞÜçğıöşü])", "gi");
  }

  function trIngredient(s) {
    var F = window.FOOD_TR;
    if (!F || !s) return s;
    if (!PHRASE_KEYS) {
      PHRASE_KEYS = Object.keys(F.phrases || {}).sort(function (a, b) {
        return b.length - a.length;
      });
      WORD_KEYS = Object.keys(F.words || {});
    }
    var out = String(s);

    /* yüzde biçimi Türkçeleştir: "91.6%" -> "%91,6" */
    out = out.replace(/(\d+(?:\.\d+)?)\s*%/g, function (m, n) {
      return "%" + n.replace(".", ",");
    });

    /* önce çok kelimeli ifadeler ("wheat flour" -> "buğday unu") */
    for (var i = 0; i < PHRASE_KEYS.length; i++) {
      var k = PHRASE_KEYS[i];
      out = out.replace(phraseRe(k), (function (key) {
        return function () {
          return arguments[1] + matchCase(F.phrases[key], arguments[2]);
        };
      })(k));
    }

    /* sonra tek kelimeler */
    for (var j = 0; j < WORD_KEYS.length; j++) {
      var w = WORD_KEYS[j];
      out = out.replace(wordRe(w), (function (key) {
        return function () {
          return arguments[1] + matchCase(F.words[key], arguments[2]);
        };
      })(w));
    }
    return out;
  }

  /* Tanılama: çeviri fonksiyonunu konsoldan denemek için */
  window.__trIngredient = trIngredient;

  /* “Un, şeker, tuz…” metnini tek tek malzeme çiplerine çevirir */
  function ingChipsHtml(txt) {
    var t = trIngredient(txt);
    var items = String(t).split(/[,;\n•·]+/).map(function (s) {
      return s.replace(/\s+/g, " ").trim();
    }).filter(function (s) {
      return s.length > 1 && s.length < 70;
    });
    if (!items.length) items = [String(t).trim()];
    if (items.length === 1 && items[0].length > 70) {
      return '<div class="ing-text">' + esc(items[0]) + "</div>";
    }
    return '<div class="ing-chips">' + items.slice(0, 40).map(function (s) {
      return '<span class="ing-chip">' + esc(s) + "</span>";
    }).join("") + "</div>";
  }

  function renderResult(p, source) {
    lastResult = { p: p, source: source };
    var sc = S.score(p);
    var b = S.band(sc);
    var col = S.color(sc);
    var comps = S.components(p);
    var alts = S.alternatives(p, LOCAL);
    var refs = CFG.dailyRefs;

    /* İçindekiler: OFF verisinde varsa direkt, yoksa barkodla ayrıca çekilir */
    var ing = String(p.ingredients || "").trim();
    var ingHtml = ing ? ingChipsHtml(ing)
      : '<span class="ing-none">İçindekiler getiriliyor…</span>';

    var rows = [
      { key: "energy", name: "Enerji", unit: "kcal", ref: refs.energy, dec: 0 },
      { key: "fat", name: "Yağ", unit: "g", ref: null, dec: 1 },
      { key: "satFat", name: "Doymuş yağ", unit: "g", ref: refs.satFat, dec: 1 },
      { key: "sugar", name: "Şeker", unit: "g", ref: refs.sugar, dec: 1 },
      { key: "salt", name: "Tuz", unit: "g", ref: refs.salt, dec: 2 },
      { key: "fiber", name: "Diyet lifi", unit: "g", ref: refs.fiber, dec: 1 },
      { key: "protein", name: "Protein", unit: "g", ref: refs.protein, dec: 1 }
    ];

    var nutriHtml = rows.map(function (r) {
      var v = p.per100 ? p.per100[r.key] : null;
      var val = (v == null || !isFinite(v)) ? null : Number(v);
      var bar = "";
      if (val != null && r.ref) {
        var dv = val / r.ref * 100;
        var cls = dv > 100 ? " over" : (dv > 75 ? " near" : "");
        var w = Math.min(100, dv);
        bar = '<td class="n-bar"><div class="dv-track"><div class="dv-fill' + cls +
          '" style="width:' + w.toFixed(1) + '%"></div></div>' +
          '<div class="dv-cap">Günlük referansın %' + fmt(dv, 0) + '’i</div></td>';
      } else {
        bar = '<td class="n-bar"></td>';
      }
      return "<tr>" +
        '<td class="n-name">' + r.name + "</td>" +
        '<td class="n-val">' + (val == null ? "—" : fmt(val, r.dec) + " " + r.unit) + "</td>" +
        bar + "</tr>";
    }).join("");

    var compRows = [
      { key: "sugar", name: "Şeker", neg: true },
      { key: "satFat", name: "Doymuş yağ", neg: true },
      { key: "salt", name: "Tuz", neg: true },
      { key: "energy", name: "Enerji", neg: true },
      { key: "fiber", name: "Diyet lifi", neg: false },
      { key: "protein", name: "Protein", neg: false }
    ].map(function (c) {
      var v = comps[c.key];
      var w = CFG.weights[c.key];
      var pts = w * v;
      return '<div class="component">' +
        '<div class="component-head"><strong>' + c.name + "</strong>" +
        '<span class="pts" style="color:' + (c.neg ? "#dc2626" : "var(--accent)") + '">' +
        (c.neg ? "−" : "+") + fmt(pts, 1) + " puan</span></div>" +
        '<div class="c-track"><div class="c-fill ' + (c.neg ? "neg" : "pos") +
        '" style="width:' + v.toFixed(1) + '%"></div></div></div>';
    }).join("");

    /* İçindekilerdeki zararlı katkılar (trans yağ, koruyucu, asit…)
       skordan ayrıca düşülür ve aşağıda açıkça gösterilir. */
    var pen = S.ingPenalty(S.ingText(p));
    var penHtml = pen.total > 0
      ? pen.items.map(function (it) {
          return '<div class="component penalty">' +
            '<div class="component-head"><strong>' + esc(it.label) + "</strong>" +
            '<span class="pts" style="color:#dc2626">−' + it.pen + " puan</span></div>" +
            '<div class="c-track"><div class="c-fill neg" style="width:' +
            Math.min(100, it.pen * 8).toFixed(0) + '%"></div></div></div>';
        }).join("") +
        '<div class="legend"><span class="l-neg">İçindekilerde bulunduğu için skordan düşüldü (−' +
        pen.total + ")</span></div>"
      : "";

    var altHtml;
    if (alts.length) {
      altHtml = '<ul class="alts">' + alts.map(function (a, i) {
        var delta = a.score - sc;
        var pct = sc > 0 ? Math.round(delta / sc * 100) : null;
        return '<li><button class="alt-item" data-code="' + esc(a.product.barcode) + '">' +
          '<span class="alt-rank">' + (i + 1) + "</span>" +
          '<span class="alt-main"><span class="alt-name">' + esc(a.product.name) + "</span>" +
          '<span class="alt-sub">' + esc(a.product.brand) + " • " +
          (pct != null ? "%" + pct + " daha yüksek" : "+" + fmt(delta, 0) + " puan") +
          "</span></span>" +
          '<span class="alt-score"><span class="val" style="color:' + S.color(a.score) + '">' +
          fmt(a.score, 0) + '</span><span class="delta">skor</span></span>' +
          "</button></li>";
      }).join("") + "</ul>" +
      '<div class="legend"><span class="l-pos">Aynı kategoride, taranan üründen daha yüksek skorlu ilk 3 ürün</span></div>';
    } else {
      var hasLocalInCat = LOCAL.some(function (x) { return x.category === p.category; });
      if (!hasLocalInCat) {
        altHtml = '<p class="no-alt">Bu ürünün kategorisi (<strong>' + catLabel(p.category) +
          "</strong>) yerel veri tabanında temsil edilmediği için alternatif önerisi yapılamıyor. " +
          "“Ürünler” sekmesindeki 50 örnek ürün üzerinde deneyebilirsiniz.</p>";
      } else {
        altHtml = '<p class="no-alt">Bu ürün <strong>' + catLabel(p.category) +
          "</strong> kategorisindeki en yüksek skorlu ürün. Daha sağlıklı bir alternatif bulunmuyor.</p>";
      }
    }

    var html =
      '<div class="card result-card">' +
        '<div class="src-badge' + (source === "off" ? "" : " local") + '">' +
          '<span class="dot"></span>' +
          (source === "off" ? "Kaynak: Open Food Facts açık veri tabanı"
            : p.origin === "catalog"
              ? "Kaynak: Open Food Facts — yerel kopya (çevrimdışı da çalışır)"
                            : "Kaynak: Yerel bulut veri tabanı (makale örneklemi)") +
        "</div>" +
        '<div class="result-body">' +
          '<h2 class="product-name">' + esc(p.name) + (p.isSchool ?
            ' <span class="school-badge" title="Okul Gıdası" aria-label="Okul Gıdası"><img src="img/logo-okul.png" alt="Okul Gıdası"></span>' : "") + "</h2>" +
          '<p class="product-meta">' + esc(p.brand) +
            (p.quantity ? " • " + esc(p.quantity) : "") +
            " • Barkod " + esc(p.barcode) + "</p>" +
          '<span class="cat-chip">' + esc(catLabel(p.category)) + "</span>" +

          '<div class="score-row">' +
            '<div class="ring">' +
              '<svg width="118" height="118" viewBox="0 0 118 118">' +
                '<circle class="ring-bg" cx="59" cy="59" r="52" fill="none" stroke-width="11"/>' +
                '<circle class="ring-fg" cx="59" cy="59" r="52" fill="none" stroke-width="11" ' +
                'stroke-linecap="round" stroke="' + col + '" stroke-dasharray="0 ' + CIRC.toFixed(1) + '"/>' +
              "</svg>" +
              '<div class="ring-value"><div class="ring-number" style="color:' + col + '">' +
                fmt(sc, 0) + '</div><div class="ring-of">100 üzerinden</div></div>' +
            "</div>" +
            '<div class="score-info">' +
              '<span class="band-label" style="background:' + col + '">' + b.label + "</span>" +
              '<p class="score-note">' + S.note(sc) + "</p>" +
            "</div>" +
          "</div>" +

          '<h3 class="sub-title">100 g / ml başına besin değerleri</h3>' +
          '<table class="nutri"><tbody>' + nutriHtml + "</tbody></table>" +

          '<div class="buy-row">' +
            '<button class="btn buy" id="btnBuy">Satın Al</button>' +
          "</div>" +

          '<h3 class="sub-title">Bu puan nasıl hesaplandı?</h3>' +
          compRows +
          penHtml +
          '<div class="legend"><span class="l-neg">Skordan düşen (olumsuz)</span>' +
          '<span class="l-pos">Skora eklenen (olumlu)</span></div>' +

          '<h3 class="sub-title">En sağlıklı alternatifler</h3>' +
          altHtml +

          '<h3 class="sub-title">İçindekiler</h3>' +
          '<div class="ing-box" id="ingBox" data-code="' + esc(p.barcode) + '">' +
            ingHtml + "</div>" +
        "</div>" +
      "</div>";

    $("result").innerHTML = html;
    if (!ing) loadIngredients(p.barcode);   // içerik yoksa barkodla ayrıca çek

    // halkayı animasyonla doldur
    var fg = document.querySelector("#result .ring-fg");
    if (fg) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          var len = (sc / 100) * CIRC;
          fg.setAttribute("stroke-dasharray", len.toFixed(1) + " " + CIRC.toFixed(1));
        });
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll("#result .alt-item"), function (btn) {
      btn.addEventListener("click", function () {
        var code = btn.dataset.code;
        var prod = localFind(code);
        if (prod) {
          $("barcodeInput").value = code;
          hideAnalyzeBtn();
          renderResult(prod, "local");
          showAlert("Alternatif ürün yerel veri tabanından analiz edildi.", "info");
          revealResult();
        }
      });
    });

    // Satın alma (sepete ekler ve sepet sekmesini açar)
    var buyBtn = $("btnBuy");
    if (buyBtn) {
      buyBtn.addEventListener("click", function () {
        addToCart(p, true);
        buyBtn.textContent = "✓ Sepete eklendi";
        buyBtn.classList.add("added");
      });
    }
  }

  /* ---------------- Kamera / barkod okuma ---------------- */

  var stream = null, detector = null, zxingReader = null, rafId = null;
  var lastDetect = { code: "", time: 0 };

  function setStatus(msg) { $("scanStatus").textContent = msg; }

  /* --- Ortam teşhisi: neden kamera/barkod çalışmıyor? --- */

  function mark(ok) { return ok ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>'; }

  function renderDiagnostics(extra) {
    var secure = !!window.isSecureContext;
    var media = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    var native = "BarcodeDetector" in window;
    var zxing = !!window.ZXing;
    var engine = native ? "BarcodeDetector" : (zxing ? "ZXing" : "yükleniyor…");

    var html =
      "Güvenli bağlam (HTTPS/localhost): " + mark(secure) + "<br>" +
      "Kamera API (getUserMedia): " + mark(media) + "<br>" +
      "Barkod motoru: " + (native || zxing ? '<span class="ok">' + engine + "</span>"
                                           : '<span class="warn">' + engine + "</span>");
    if (extra) html += "<br>" + extra;
    $("diag").innerHTML = html;
  }

  function cameraErrorText(err) {
    var n = (err && err.name) || "";
    if (n === "NotAllowedError" || n === "PermissionDeniedError")
      return "<strong>Kamera izni reddedildi.</strong> Adres çubuğundaki kamera/kilit " +
        "simgesinden “İzin ver” seçeneğini seçiniz, ardından sayfayı yenileyiniz. İzin yalnızca güvenli " +
        "bağlamda (HTTPS veya localhost) verilebilir.";
    if (n === "NotFoundError" || n === "DevicesNotFoundError")
      return "<strong>Kamera bulunamadı.</strong> Cihazda kullanılabilir bir kamera olduğundan emin olunuz.";
    if (n === "NotReadableError" || n === "TrackStartError")
      return "<strong>Kamera meşgul.</strong> Kamerayı kullanan diğer uygulamaları (Zoom, Teams, " +
        "kamera uygulaması) kapatıp tekrar deneyiniz.";
    if (n === "OverconstrainedError")
      return "Kamera istenen ayarları desteklemiyor.";
    if (n === "SecurityError")
      return "<strong>Güvenli bağlam değil.</strong> Kamera yalnızca HTTPS veya " +
        "<code>http://localhost</code> üzerinden açılır. Telefonla denemek için " +
        "<code>python server.py --https</code> komutunu kullanınız.";
    return "Kamera erişimi sağlanamadı" + (n ? " (" + esc(n) + ")" : "") + ".";
  }

  /* Elle girişte "Analiz Et" tuşu yalnızca sayı yazılmaya başlandığında görünür.
     Tarama, örnek çip veya listeden seçimde analiz otomatik olduğundan tuş gizlenir. */
  function syncAnalyzeBtn() {
    var v = $("barcodeInput").value;
    $("btnAnalyze").classList.toggle("hidden", v.length === 0);
  }

  function hideAnalyzeBtn() {
    $("btnAnalyze").classList.add("hidden");
  }

  /* Sonucu ekranda aç: kamera akışındayken kullanıcı aşağıda kalmış olabilir */
  function revealResult() {
    var el = $("result");
    if (!el || !el.firstChild) { pendingReveal = false; return; }
    pendingReveal = true;
    // rAF arka plandaki sekmede tetiklenmeyebilir; setTimeout her koşulda çalışır
    setTimeout(function () {
      pendingReveal = false;
      var y = Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - 12);
      if (Math.abs(window.pageYOffset - y) < 8) return;
      window.scrollTo({ top: y, behavior: "smooth" });
      // Sekme arka plandaysa animasyon uygulanmayabilir -> kısa süre sonra zorla
      setTimeout(function () {
        if (Math.abs(window.pageYOffset - y) > 8) window.scrollTo(0, y);
      }, 450);
    }, 60);
  }

  function handleDetected(code) {
    var now = Date.now();
    if (!code) return;
    if (lastDetect.code === code && now - lastDetect.time < 4000) return;
    lastDetect = { code: code, time: now };
    setStatus("Barkod bulundu: " + code);
    $("barcodeInput").value = code;
    hideAnalyzeBtn();          // taramada tuşa basmaya gerek yok
    analyze(code);             // sonuç gelince otomatik açılır
  }

  function scanLoop() {
    if (!detector || !stream) return;
    detector.detect(videoElement()).then(function (codes) {
      if (codes && codes.length) handleDetected(codes[0].rawValue);
    }).catch(function () { /* geçici hata: yinele */ }).finally(function () {
      rafId = setTimeout(scanLoop, 220);
    });
  }

  function videoElement() { return $("video"); }

  function stopCamera() {
    if (rafId) { clearTimeout(rafId); rafId = null; }
    if (zxingReader) { try { zxingReader.stop(); } catch (e) {} zxingReader = null; }
    if (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    videoElement().srcObject = null;
    torchOn = false;
    $("scanner").classList.add("off");
    $("btnCamera").textContent = "Kamerayı Başlat";
    $("btnTorch").classList.add("hidden");
    $("btnTorch").textContent = "Fener";
    setStatus("Kamera durduruldu — Tara sekmesine dönünce otomatik yeniden başlar");
  }

  var torchOn = false;

  function tryTorch() {
    if (!stream) return;
    var track = stream.getVideoTracks()[0];
    var caps = track.getCapabilities ? track.getCapabilities() : {};
    if (!caps.torch) { showAlert("Bu cihazda fener (torch) desteklenmiyor.", "info"); return; }
    torchOn = !torchOn;
    track.applyConstraints({ advanced: [{ torch: torchOn }] })
      .then(function () { $("btnTorch").textContent = torchOn ? "Feneri Kapat" : "Fener"; })
      .catch(function () { torchOn = false; });
  }

  function startCamera() {
    if (stream) { stopCamera(); return; }   // düğme: açıksa kapatır

    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      renderDiagnostics('<span class="bad">kamera bu sayfada açılamaz</span>');
      showAlert("<strong>Kamera yalnızca güvenli bağlamda çalışır.</strong><br>" +
        "Şu anki adres: <code>" + esc(location.protocol + "//" + location.host) + "</code><br>" +
        "• Bilgisayarda: <code>http://localhost:8000</code> kullanın.<br>" +
        "• Telefonda: bilgisayarda <code>python server.py --https</code> çalıştırıp " +
        "<code>https://&lt;bilgisayar-ip&gt;:8443</code> adresini açın (ilk açılışta " +
        "“Gelişmiş → Yine de devam et” demeniz yeterli).<br>" +
        "Bu arada barkodu “Barkodu Elle Giriniz” düğmesi üzerinden girebilir ya da “Ürünler” bölümünden bir ürün seçebilirsiniz.");
      return;
    }

    setStatus("");   // başlatılırken durum yazısı gösterilmez
    renderDiagnostics();

    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }
    }).then(function (s) {
      stream = s;
      var v = videoElement();
      v.srcObject = s;
      $("scanner").classList.remove("off");
      $("btnCamera").textContent = "Kamerayı Durdur";
      return v.play();
    }).then(function () {
      var track = stream.getVideoTracks()[0];
      var caps = track.getCapabilities ? track.getCapabilities() : {};
      if (caps.torch) $("btnTorch").classList.remove("hidden");

      if ("BarcodeDetector" in window) {
        try {
          detector = new window.BarcodeDetector({
            formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"]
          });
          setStatus("Kamera hazırdır. Barkodu tarama çerçevesine tutunuz");
          renderDiagnostics('<span class="ok">yerel motor: BarcodeDetector</span>');
          scanLoop();
          return;
        } catch (e) { detector = null; }
      }
      loadZXing(function (ok) {
        if (ok) startZXing(); else failEngine();
      });
    }).catch(function (err) {
      setStatus("");   // kalıcı hata yazısı gösterilmez, tarama paneli sade kalır
      $("scanner").classList.add("off");
      showAlert("<strong>Kamera açılamadı.</strong><br>" +
        cameraErrorText(err) +
        "<br><br>Alternatif olarak barkodu “Barkodu Elle Giriniz” üzerinden girebilir " +
        "ya da “Ürünler” bölümünden bir ürün seçebilirsiniz.", "info",
        "Kamerayı tekrar deneyiniz", startCamera);
      renderDiagnostics('<span class="bad">kamera erişimi sağlanamadı</span>');
    });
  }

  /* Barkod motoru: önce yerel kopya, olmazsa CDN. Hiçbiri olmazsa elle giriş. */
  function loadZXing(cb) {
    if (window.ZXing) { cb(true); return; }
    var sources = ["js/vendor/zxing.min.js",
                   "https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js"];
    var i = 0;

    function tryNext() {
      if (i >= sources.length) { cb(false); return; }
      var s = document.createElement("script");
      s.src = sources[i++];
      s.onload = function () { if (window.ZXing) cb(true); else tryNext(); };
      s.onerror = tryNext;
      document.head.appendChild(s);
    }

    tryNext();
  }

  function failEngine() {
    setStatus("Barkod okuma motoru yüklenemedi. Barkodu elle giriniz.");
    renderDiagnostics('<span class="bad">barkod okuma motoru bulunamadı</span>');
    showAlert("<strong>Barkod okuma motoru yüklenemedi.</strong> Kamera görüntü veriyor " +
      "ancak kod çözücü çalışamıyor. Barkodu elle girebilirsiniz; “Ürünler” bölümünde " +
      "50 örnek ürün de bulunmaktadır.", "info");
  }

  function startZXing() {
    try {
      zxingReader = new window.ZXing.BrowserMultiFormatReader();
      zxingReader.decodeFromVideoElement(videoElement(), function (result) {
        if (result) handleDetected(result.getText());
      });
      setStatus("Kamera hazırdır. Barkodu tarama çerçevesine tutunuz");
      renderDiagnostics('<span class="ok">motor: ZXing</span>');
    } catch (e) { failEngine(); }
  }

  /* ---------------- Ürün listesi ---------------- */

  var activeCat = "all";

  /* Alt kategoriler — ana kategori içinde ürün adına göre anahtar kelime
     eşleşmesi (TR/EN/FR). Sıra önemlidir: ilk eşleşen alt kategori alınır. */
  var SUBCATS = {
    sut: [
      { key: "peynir",   label: "Peynir",          w: ["cheese","fromage","peynir","cheddar","mozzarella","emmental","gouda","feta","brie","halloumi","kasar","ricotta","parmesan","gruyere","camembert","mascarpone","roquefort","edam","bleu"] },
      { key: "yogurt",   label: "Yoğurt",          w: ["yogurt","yaourt","greek","suzme","strained","skyr","labne","labneh"] },
      { key: "ayran",    label: "Ayran & Kefir",   w: ["ayran","kefir","leben","buttermilk","raibi","viili"] },
      { key: "tereyagi", label: "Tereyağı & Krema", w: ["butter","beurre","tereya","margarine","cream","creme","krem"] },
      { key: "suticecek", label: "Süt İçecek",     w: ["shake","milk drink","chocolate milk","cikolatali sut","icilek sut"] },
      { key: "sut",      label: "Süt",             w: ["milk","lait","sut","uht","whole","demi","entier","pasteurise","fresh milk","leben"] }
    ],
    tahil: [
      { key: "makarna",  label: "Makarna",         w: ["pasta","nouille","noodle","makarna","spaghetti","penne","fusilli","lasagne","lasagna","ramen","vermicelli","tortellini","ravioli","shirataki","tagliatelle"] },
      { key: "ekmek",    label: "Ekmek",           w: ["bread","pain","ekmek","toast","baguette","brioche","sourdough","pita","naan","simit","pretzel"] },
      { key: "gevrek",   label: "Kahvaltılık Gevrek", w: ["cereal","cereale","gevrek","flake","flocon","granola","musli","muesli","porridge","yulaf","oat","avoine"] },
      { key: "un",       label: "Un & İrmik",      w: ["flour","farine","semolina","irmik","buckwheat","sarrasin","starch"] },
      { key: "mekan",    label: "Hazır Yemek",     w: ["ravioli","soupe","soup","ready meal","prepared"] }
    ],
    atistirmalik: [
      { key: "cikolata", label: "Çikolata",        w: ["chocolat","cikolata","cocoa","cacao","praline","ganache"] },
      { key: "cips",     label: "Cips & Kraker",   w: ["chip","crisp","cips","kraker","cracker","saltine","popcorn","tortilla","nacho"] },
      { key: "biskuvi",  label: "Bisküvi & Kek",   w: ["biscuit","biskuvi","cookie","cake","kek","waffle","wafer","gaufrette","gateau","shortbread","sable","meringue","muffin","brownie","pudding"] },
      { key: "seker",    label: "Şeker & Sakız",   w: ["candy","bonbon","pastille","gummy","gum","chew","haribo","dragee","jelly","lolipop","lollipop"] },
      { key: "kuruyemis", label: "Kuruyemiş",      w: ["nut","amande","almond","cashew","fındik","ceviz","badem","peanut","pistache","hazelnut","walnut","graine","seed","raisin"] },
      { key: "bar",      label: "Bar & Snack",     w: ["cereal bar","energy bar","snack bar","protein bar","fruit bar"] }
    ],
    icecek: [
      { key: "kola",     label: "Kola & Gazoz",    w: ["coca","cola","pepsi","sprite","fanta","gazoz","soda","tonic","schweppes","7up","mirinda","sparkling","gazeuse","gaseuse","limonata","lemonade","orangina","ginger"] },
      { key: "enerji",   label: "Enerji & Spor",   w: ["red bull","energy","monster","powerade","gatorade","isotonic","electrolyte","predator"] },
      { key: "caykahve", label: "Çay & Kahve",     w: ["tea","cay","coffee","cafe","kahve","infus","infusion","espresso","earl"] },
      { key: "meyvesuyu", label: "Meyve Suyu",     w: ["juice","jus","nectar","meyve suyu","naranja","zumo","pomme","orange","apple"] },
      { key: "suticecek", label: "Süt İçecek",     w: ["milk","lait","shake","yogurt drink"] },
      { key: "su",       label: "Su",              w: ["water", "eau", "mineral", "su", "suyu", "kaynak suyu", "maden suyu"] }
    ],
    sos: [
      { key: "ketcap",   label: "Ketçap & Hardal", w: ["ketchup","ketcap","mustard","moutarde","hardal"] },
      { key: "mayonez",  label: "Mayonez",         w: ["mayo","mayonnaise","mayonez"] },
      { key: "domates",  label: "Domates Sosu",    w: ["tomato","tomate","domates","arrabbiata","basilico","marinara","pastasaus","pizza","provencale","frito","coulis","tomacouli"] },
      { key: "soya",     label: "Soya & Et Sosu",  w: ["soy","soja","worcester","viandox","maggi","bouillon"] },
      { key: "zeytin",   label: "Zeytin & Turşu",  w: ["olive","zeytin","pickl","tursu","cornichon"] },
      { key: "corba",    label: "Çorba",           w: ["soup","soupe","corba"] },
      { key: "konserve", label: "Konserve",        w: ["conserva","konserve","canned","thon","tuna","maize","haricot","lentil"] }
    ]
  };

  /* Ürünü alt kategorisine eşle (ascii + küçük harfe çevirerek) */
  var subCache = {};
  function ascii(s) {
    return (s || "").toLowerCase()
      .replace(/ı/g, "i").replace(/İ/g, "i")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function subOf(p) {
    if (subCache[p.barcode] !== undefined) return subCache[p.barcode];
    var defs = SUBCATS[p.category] || [];
    var name = ascii(p.name + " " + p.brand);
    var out = "";
    for (var i = 0; i < defs.length && !out; i++) {
      var ws = defs[i].w;
      for (var j = 0; j < ws.length; j++) {
        var kw = ascii(ws[j]);
        if (!kw) continue;
        var re = new RegExp("(^|[^a-z0-9])" + kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "s?([^a-z0-9]|$)");
        if (re.test(name)) { out = defs[i].key; break; }
      }
    }
    subCache[p.barcode] = out || "diger";
    return subCache[p.barcode];
  }
  function subLabel(cat, key) {
    var defs = SUBCATS[cat] || [];
    for (var i = 0; i < defs.length; i++) if (defs[i].key === key) return defs[i].label;
    // "Tümü" kategorisinde: tüm kategorilerde ara
    var cats = Object.keys(SUBCATS);
    for (var c = 0; c < cats.length; c++) {
      var ds = SUBCATS[cats[c]];
      for (var j = 0; j < ds.length; j++) if (ds[j].key === key) return ds[j].label;
    }
    return "Diğer";
  }

  var activeSub = "all";
  var activeSort = "score";

  function renderChips() {
    var wrap = $("categoryChips");
    var items = [{ key: "all", label: "Tümü" }].concat(
      Object.keys(CFG.categories).map(function (k) {
        return { key: k, label: CFG.categories[k] };
      })
    );
    wrap.innerHTML = items.map(function (it) {
      return '<button class="chip' + (it.key === activeCat ? " active" : "") +
        '" data-cat="' + it.key + '">' + esc(it.label) + "</button>";
    }).join("");
    // Küçük düğmenin yazısı seçili kategoriyi gösterir
    var lbl = $("catToggleLabel");
    if (lbl) lbl.textContent = "Kategoriler — " +
      (activeCat === "all" ? "Tümü" : CFG.categories[activeCat]);
    Array.prototype.forEach.call(wrap.querySelectorAll(".chip"), function (c) {
      c.addEventListener("click", function () {
        activeCat = c.dataset.cat;
        activeSub = "all";      // kategori değişince alt filtre sıfırlanır
        renderChips();
        collapseCats();         // seçim sonrası liste kısılır
        renderList();
      });
    });
  }

  /* Filtre çiplerini (tüm satırları) aç / kapat */
  function filtersBox() { return $("filtersBox"); }

  function collapseCats() {
    var box = filtersBox();
    if (!box) return;
    box.classList.add("hidden");
    var t = $("btnCatToggle");
    if (t) t.setAttribute("aria-expanded", "false");
  }

  /* Alt kategori çipleri — sayılar mevcut filtreye göre hesaplanır */
  function renderSubChips() {
    var wrap = $("subChips");
    if (!wrap) return;
    var q = ($("searchInput").value || "").toLowerCase().trim();
    var base = LOCAL.filter(function (p) {
      if (activeOrigin === "tr" && !isTurkish(p)) return false;
      if (activeCat !== "all" && p.category !== activeCat) return false;
      if (activeSource === "catalog" && p.origin !== "catalog") return false;
      if (activeSource === "paper" && p.origin === "catalog") return false;
      if (!q) return true;
      return (p.name + " " + p.brand + " " + p.barcode).toLowerCase().indexOf(q) !== -1;
    });

    // sayım: anahtar → adet
    var counts = { all: base.length }, order = [];
    base.forEach(function (p) {
      var k = subOf(p);
      if (counts[k] === undefined) { counts[k] = 0; order.push(k); }
      counts[k]++;
    });
    // kategori tanımlı sırayı koru, sonra "Diğer"
    var defs = [];
    if (activeCat !== "all") {
      defs = SUBCATS[activeCat] || [];
    } else {
      // Tümü seçiliyken tüm kategorilerin alt başlıkları birleşir (tekrarsız)
      var seen = {};
      Object.keys(SUBCATS).forEach(function (c) {
        SUBCATS[c].forEach(function (d) {
          if (!seen[d.key]) { seen[d.key] = 1; defs.push(d); }
        });
      });
    }
    var keys = defs.map(function (d) { return d.key; }).filter(function (k, i, arr) {
      return counts[k] !== undefined && arr.indexOf(k) === i;
    }).concat(order.filter(function (k) {
      return k === "diger" && counts[k] !== undefined;
    }));
    if (activeSub !== "all" && counts[activeSub] === undefined) activeSub = "all";

    var items = [{ key: "all", label: "Tümü", n: counts.all }]
      .concat(keys.map(function (k) {
        return { key: k, label: subLabel(activeCat, k), n: counts[k] };
      }));

    wrap.innerHTML = items.map(function (it) {
      return '<button class="chip' + (it.key === activeSub ? " active" : "") +
        '" data-sub="' + it.key + '">' + esc(it.label) +
        '<span class="chip-n">' + it.n + "</span></button>";
    }).join("");
    Array.prototype.forEach.call(wrap.querySelectorAll(".chip"), function (c) {
      c.addEventListener("click", function () {
        activeSub = c.dataset.sub;
        renderList();
      });
    });
  }

  /* Sıralama çipleri */
  var SORTS = [
    { key: "score", label: "Skor ↓" },
    { key: "score-asc", label: "Skor ↑" },
    { key: "az", label: "A → Z" }
  ];
  function renderSortChips() {
    var wrap = $("sortChips");
    if (!wrap) return;
    wrap.innerHTML = SORTS.map(function (it) {
      return '<button class="chip' + (it.key === activeSort ? " active" : "") +
        '" data-sort="' + it.key + '">' + esc(it.label) + "</button>";
    }).join("");
    Array.prototype.forEach.call(wrap.querySelectorAll(".chip"), function (c) {
      c.addEventListener("click", function () {
        activeSort = c.dataset.sort;
        renderSortChips();
        renderList();
      });
    });
  }

  /* Menşe filtresi — varsayılan: yalnızca Türk markaları (869 barkod veya
     Türkçeye özgü karakter içeren marka adı) */
  function isTurkish(p) {
    if (!p) return false;
    if (String(p.barcode || "").indexOf("869") === 0) return true;
    var b = String(p.brand || "") + " " + String(p.name || "");
    return /[şı̇ığİŞĞ]/.test(b) || /Türk|Turkiye|Türkiye/i.test(b);
  }
  var activeOrigin = "tr";   // "tr" | "all"

  function renderOriginChips() {
    var wrap = $("originChips");
    if (!wrap) return;
    var nTr = 0, nAll = LOCAL.length;
    LOCAL.forEach(function (p) { if (isTurkish(p)) nTr++; });
    var items = [
      { key: "tr", label: "🇹🇷 Türk markaları (" + nTr + ")" },
      { key: "all", label: "Tüm ürünler (" + nAll + ")" }
    ];
    wrap.innerHTML = items.map(function (it) {
      return '<button class="chip' + (it.key === activeOrigin ? " active" : "") +
        '" data-origin="' + it.key + '">' + esc(it.label) + "</button>";
    }).join("");
    Array.prototype.forEach.call(wrap.querySelectorAll(".chip"), function (c) {
      c.addEventListener("click", function () {
        activeOrigin = c.dataset.origin;
        renderList();
      });
    });
  }

  var activeSource = "all";

  function renderSourceChips() {
    var nPaper = PAPER.length, nCat = CATALOG.length;
    var items = [
      { key: "all", label: "Tümü (" + (nPaper + nCat) + ")" },
      { key: "catalog", label: "Gerçek ürünler (" + nCat + ")" },
      { key: "paper", label: "Makale örneklemi (" + nPaper + ")" }
    ];
    var wrap = $("sourceChips");
    wrap.innerHTML = items.map(function (it) {
      return '<button class="chip' + (it.key === activeSource ? " active" : "") +
        '" data-src="' + it.key + '">' + esc(it.label) + "</button>";
    }).join("");
    Array.prototype.forEach.call(wrap.querySelectorAll(".chip"), function (c) {
      c.addEventListener("click", function () {
        activeSource = c.dataset.src;
        renderSourceChips();
        renderList();
      });
    });
  }

  function renderList() {
    var q = ($("searchInput").value || "").toLowerCase().trim();
    var items = LOCAL.filter(function (p) {
      if (activeOrigin === "tr" && !isTurkish(p)) return false;
      if (activeCat !== "all" && p.category !== activeCat) return false;
      if (activeSub !== "all" && subOf(p) !== activeSub) return false;
      if (activeSource === "catalog" && p.origin !== "catalog") return false;
      if (activeSource === "paper" && p.origin === "catalog") return false;
      if (!q) return true;
      return (p.name + " " + p.brand + " " + p.barcode).toLowerCase().indexOf(q) !== -1;
    }).map(function (p) {
      return { p: p, s: S.score(p) };
    });

    if (activeSort === "az") {
      items.sort(function (a, b) {
        return a.p.name.localeCompare(b.p.name, "tr");
      });
    } else if (activeSort === "score-asc") {
      items.sort(function (a, b) { return a.s - b.s; });
    } else {
      items.sort(function (a, b) { return b.s - a.s; });
    }

    renderSubChips();
    renderOriginChips();

    $("listCount").innerHTML = "<strong>" + items.length + "</strong> ürün" +
      (activeOrigin === "tr" ? " — 🇹🇷 Türk markaları" : "") +
      (activeCat !== "all" ? " — " + esc(catLabel(activeCat)) : "") +
      (activeSub !== "all" ? " › " + esc(subLabel(activeCat, activeSub)) : "") +
      (activeSource === "paper" ? " — makaledeki Tablo 2 örneklemi" :
       activeSource === "catalog" ? " — Open Food Facts kaynaklı gerçek ürünler" : "");

    $("listEmpty").className = items.length ? "empty hidden" : "empty";
    $("productList").innerHTML = items.map(function (x) {
      var tag = x.p.origin === "catalog" ? "" :
        ' <span class="tag">Makale</span>';
      var school = x.p.isSchool ?
        ' <span class="school-badge" title="Okul Gıdası" aria-label="Okul Gıdası"><img src="img/logo-okul.png" alt="Okul Gıdası"></span>' : "";
      var cmp = compareMode ?
        '<label class="compare-sel" style="margin-left:8px"><input type="checkbox" ' +
        (inCompare(x.p.barcode) ? "checked" : "") + ' data-code="' + esc(x.p.barcode) +
        '"><span class="compare-check"></span></label>' : "";
      var q = cartQty(x.p.barcode);
      return '<div class="list-item' + (inCompare(x.p.barcode) ? " compare-selected" : "") +
        '" data-code="' + esc(x.p.barcode) + '">' +
        cmp +
        '<button class="li-open" type="button">' +
        '<span class="li-main"><span class="li-name">' + esc(x.p.name) + tag + school + "</span>" +
        '<span class="li-sub">' + esc(x.p.brand) + " • " + esc(catLabel(x.p.category)) +
        (x.p.quantity ? " • " + esc(x.p.quantity) : "") +
        " • " + esc(x.p.barcode) + "</span></span>" +
        '<span class="score-pill" style="background:' + S.color(x.s) + '">' +
        fmt(x.s, 0) + "</span></button>" +
        '<div class="qty-stepper' + (q ? "" : " zero") + '">' +
          '<button class="qs-dec" type="button" aria-label="Adet azalt">−</button>' +
          '<span class="qs-n">' + q + "</span>" +
          '<button class="qs-inc" type="button" title="Adet artır" aria-label="' +
            esc(x.p.name) + ' — adet artır">＋</button>' +
        "</div>" +
        "</div>";
    }).join("");

    Array.prototype.forEach.call($("productList").querySelectorAll(".list-item"), function (b) {
      var openBtn = b.querySelector(".li-open");
      var incBtn = b.querySelector(".qs-inc");
      var decBtn = b.querySelector(".qs-dec");
      if (openBtn) openBtn.addEventListener("click", function () {
        var prod = localFind(b.dataset.code);
        if (!prod) return;
        pendingReveal = true;   // sekmenin başa kaydırmasını engelle
        document.querySelector('.tab[data-tab="scan"]').click();
        $("barcodeInput").value = prod.barcode;
        hideAnalyzeBtn();
        renderResult(prod, "local");
        revealResult();
      });
      /* ＋ tuşu: sepetteki adedi 1 artırır (yoksa ekler) */
      if (incBtn) incBtn.addEventListener("click", function () {
        var prod = localFind(b.dataset.code);
        if (!prod) return;
        addToCart(prod, false);                 // renderCart -> sayaçlar güncellenir
        var n = b.querySelector(".qs-n");
        if (n) { n.classList.remove("pop"); void n.offsetWidth; n.classList.add("pop"); }
      });
      /* − tuşu: adedi 1 azaltır (0 olunca ürün sepetten çıkar) */
      if (decBtn) decBtn.addEventListener("click", function () {
        if (!cartQty(b.dataset.code)) return;
        cartChangeQty(b.dataset.code, -1);
      });
      if (compareMode) {
        var cb = b.querySelector('input[type="checkbox"]');
        if (cb) cb.addEventListener("change", function () {
          toggleCompare(b.dataset.code);
        });
      }
    });
    renderCompareBar();
  }

  /* ---------------- Bulgular sekmesi ---------------- */

  var PAPER_TABLE = [
    ["Süt ve Süt Ürünleri", 10, "%100", "1,2 sn", "74,5"],
    ["Tahıl ve Kahvaltılık Gevrekler", 10, "%100", "1,3 sn", "61,2"],
    ["Paketli Atıştırmalıklar", 10, "%100", "1,4 sn", "28,4"],
    ["Gazlı ve Meyveli İçecekler", 10, "%90", "1,6 sn", "32,0"],
    ["Hazır Soslar ve Konserveler", 10, "%100", "1,5 sn", "53,8"],
    ["TOPLAM / GENEL ORTALAMA", 50, "%98", "1,4 sn", "49,9", true]
  ];

  function renderFindings() {
    $("paperTable").innerHTML = PAPER_TABLE.map(function (r) {
      return "<tr" + (r[5] ? ' class="total"' : "") + "><td>" + esc(r[0]) + "</td>" +
        '<td class="num">' + r[1] + "</td>" +
        '<td class="num">' + r[2] + "</td>" +
        '<td class="num">' + r[3] + "</td>" +
        '<td class="num">' + r[4] + "</td></tr>";
    }).join("");

    var summary = window.LOCAL_SUMMARY || [];
    var totalN = 0, totalSum = 0;
    var rows = summary.map(function (s) {
      totalN += s.n;
      totalSum += s.avgScore * s.n;
      return "<tr><td>" + esc(catLabel(s.category)) + "</td>" +
        '<td class="num">' + s.n + "</td>" +
        '<td class="num">' + fmt(s.avgScore, 1) + "</td></tr>";
    });
    var gen = totalN ? totalSum / totalN : 0;
    rows.push('<tr class="total"><td>GENEL ORTALAMA</td>' +
      '<td class="num">' + totalN + '</td><td class="num">' + fmt(gen, 1) + "</td></tr>");
    $("localTable").innerHTML = rows.join("");

    var max = Math.max.apply(null, summary.map(function (s) { return s.avgScore; }));
    $("avgBars").innerHTML = summary.map(function (s) {
      return '<div class="bar-row"><div>' +
        '<div class="bar-label">' + esc(catLabel(s.category)) + "</div>" +
        '<div class="bar-track"><div class="bar-fill" style="width:' +
        (s.avgScore / max * 100).toFixed(1) + '%"></div></div></div>' +
        '<div class="bar-val">' + fmt(s.avgScore, 1) + "</div></div>";
    }).join("");
  }

  /* ---------------- Algoritma sekmesi ---------------- */

  function renderAlgo() {
    var w = CFG.weights, s = CFG.scales;

    $("formulaBox").innerHTML =
      "Sağlık Skoru (S) = 100<br>" +
      "&nbsp;&nbsp;− ( w₁·P<sub>şeker</sub> + w₂·P<sub>doymuş_yağ</sub> + " +
      "w₃·P<sub>tuz</sub> + w₄·P<sub>enerji</sub> )<br>" +
      "&nbsp;&nbsp;+ ( w₅·P<sub>lif</sub> + w₆·P<sub>protein</sub> )<br><br>" +
      "P<sub>x</sub> = 100 × min( 1 , değer / eşik ) &nbsp;&nbsp;→&nbsp;&nbsp; " +
      "S ∈ [0, 100]";

    var rows = [
      ["Şeker (gıda)", "−", w.sugar, fmt(s.sugarLow, 0) + " → " + fmt(s.sugarHigh, 0) + " g/100 g"],
      ["Şeker (içecek)", "−", w.sugar, fmt(s.drinkSugarLow, 0) + " → " + fmt(s.drinkSugarHigh, 0) + " g/100 ml"],
      ["Doymuş yağ", "−", w.satFat, "0 → " + fmt(s.satFat, 0) + " g/100 g"],
      ["Tuz", "−", w.salt, "0 → " + fmt(s.salt, 0) + " g/100 g"],
      ["Enerji", "−", w.energy, fmt(s.energyLow, 0) + " → " + fmt(s.energyHigh, 0) + " kcal"],
      ["Diyet lifi", "+", w.fiber, "0 → " + fmt(s.fiber, 0) + " g/100 g"],
      ["Protein", "+", w.protein, "0 → " + fmt(s.protein, 0) + " g/100 g"]
    ];
    $("weightTable").querySelector("tbody").innerHTML = rows.map(function (r) {
      return "<tr><td>" + esc(r[0]) + "</td>" +
        '<td class="num" style="color:' + (r[1] === "−" ? "#dc2626" : "var(--accent)") +
        ';font-weight:700">' + r[1] + "</td>" +
        '<td class="num">' + fmt(r[2], 2) + "</td>" +
        "<td>" + esc(r[3]) + "</td></tr>";
    }).join("");

    var desc = {
      excellent: "Serbest tüketilebilir",
      good: "Sağlıklı tercih",
      medium: "Ölçülü tüketin",
      poor: "Sınırlayın",
      bad: "Önerilmez — alternatif bakın"
    };
    $("bandsBox").innerHTML = CFG.bands.map(function (b, i) {
      var upper = i === 0 ? 100 : CFG.bands[i - 1].min - 1;
      return '<div class="band-row"><span class="band-dot" style="background:' +
        ({ excellent: "var(--s-excellent)", good: "var(--s-good)",
           medium: "var(--s-medium)", poor: "var(--s-poor)",
           bad: "var(--s-bad)" })[b.key] + '"></span>' +
        '<span class="band-range">' + b.min + "–" + upper + "</span>" +
        '<strong>' + esc(b.label) + "</strong>" +
        '<span class="band-desc">' + esc(desc[b.key]) + "</span></div>";
    }).join("");

    var refs = CFG.dailyRefs;
    $("refsBox").innerHTML = [
      ["Enerji", refs.energy, "kcal"],
      ["Şeker", refs.sugar, "g"],
      ["Doymuş yağ", refs.satFat, "g"],
      ["Tuz", refs.salt, "g"],
      ["Diyet lifi", refs.fiber, "g"],
      ["Protein", refs.protein, "g"]
    ].map(function (r) {
      return '<div class="ref"><div class="r-name">' + r[0] +
        '</div><div class="r-val">' + r[1] + " " + r[2] + "</div></div>";
    }).join("");
  }

  /* ---------------- Örnek barkodlar ---------------- */

  function renderSamples() {
    var picks = ["Tam Yağlı Süt", "Yulaf Ezmesi", "Tuzlu Patates Cipsi",
                 "Kola", "Ton Balığı (Suda)", "Çilekli Meyveli Yoğurt"];
    var chips = [];
    picks.forEach(function (name) {
      var p = LOCAL.filter(function (x) { return x.name === name; })[0];
      if (p) chips.push('<button class="sample-chip" data-code="' + esc(p.barcode) +
        '" title="' + esc(p.name) + '">' + esc(p.barcode) + "</button>");
    });
    var wrap = $("samples");
    wrap.insertAdjacentHTML("beforeend", chips.join(""));
    Array.prototype.forEach.call(wrap.querySelectorAll(".sample-chip"), function (c) {
      c.addEventListener("click", function () {
        $("barcodeInput").value = c.dataset.code;
        hideAnalyzeBtn();
        analyze(c.dataset.code);
      });
    });
    $("scanHint").innerHTML =
      "Kamera ile gerçek zamanlı barkod okuma için <strong>Chrome / Edge / Android Chrome</strong> " +
      "kullanınız. Diğer tarayıcılarda barkodu elle girebilirsiniz. " +
      "Veriler öncelikle Open Food Facts API üzerinden alınır; kayıt bulunamadığında yerel veri tabanına başvurulur.";
  }

  /* ---------------- Olay bağlamaları ---------------- */

  /* Kamera otomatik başlatılır: “Kamerayı Başlat” düğmesi yoktur.
     Sayfa açılışında ve Tara sekmesine her dönüştede kamera çalışır. */
  function autoStartCamera() {
    if (stream) return;
    var scanTab = document.querySelector('.tab[data-tab="scan"]');
    if (scanTab && !scanTab.classList.contains("active")) return;
    startCamera();
  }
  function scheduleAutoStart() {
    // Açılış ekranı (splash) kaybolmadan hemen önce başlat: 4 sn splash + 0,4 sn
    setTimeout(autoStartCamera, 4400);
  }

  $("btnCamera").addEventListener("click", startCamera);
  $("btnTorch").addEventListener("click", tryTorch);
  $("btnManual").addEventListener("click", function () {
    var card = $("manualCard");
    var willOpen = card.classList.contains("hidden");
    card.classList.toggle("hidden", !willOpen);
    $("btnManual").textContent = willOpen ? "Gizleyiniz" : "Barkodu Elle Giriniz";
    if (willOpen) $("barcodeInput").focus();
  });
  $("btnCatToggle").addEventListener("click", function () {
    var box = filtersBox();
    var open = box.classList.toggle("hidden") === false;
    $("btnCatToggle").setAttribute("aria-expanded", open ? "true" : "false");
    if (open) compareMode = false;
    $("btnCompareToggle").classList.toggle("active", compareMode);
    renderCompareBar();
  });
  $("btnCompareToggle").addEventListener("click", function () {
    compareMode = !compareMode;
    this.classList.toggle("active", compareMode);
    if (compareMode) {
      var box = filtersBox();
      if (!box.classList.contains("hidden")) box.classList.add("hidden");
      $("btnCatToggle").setAttribute("aria-expanded", "false");
    }
    renderCompareBar();
    renderList();
  });
  if (document.readyState === "complete") scheduleAutoStart();
  else window.addEventListener("load", scheduleAutoStart);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) autoStartCamera();   // sekmeye dönünce
  });
  $("btnAnalyze").addEventListener("click", function () { analyze($("barcodeInput").value); });
  $("barcodeInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter") { hideAnalyzeBtn(); analyze($("barcodeInput").value); }
  });
  $("barcodeInput").addEventListener("input", function (e) {
    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 13);
    syncAnalyzeBtn();
  });
  $("searchInput").addEventListener("input", renderList);
  $("btnClearCart").addEventListener("click", function () {
    CART = [];
    cartSave();
    renderCart();
    showAlert("Sepet temizlendi.", "info");
  });

  /* ---------------- Açık / koyu mod ---------------- */

  var THEME_KEY = "saglikli_barkod_theme";

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark"
      ? "dark" : "light";
  }

  function applyTheme(t, rerender) {
    document.documentElement.setAttribute("data-theme", t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#0c1421" : "#eef3f0");
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* yoksay */ }
    // Skor renkleri CSS değişkenlerinden okunduğu için görünüm tazelenir
    if (rerender) {
      renderList();
      renderCart();
      if (lastResult) renderResult(lastResult.p, lastResult.source);
    }
  }

  $("btnTheme").addEventListener("click", function () {
    applyTheme(currentTheme() === "dark" ? "light" : "dark", true);
  });
  applyTheme(currentTheme(), false);   // meta rengini temayla eşitle

  /* ---------------- Google ile giriş (demo) ---------------- */

  var USER_KEY = "saglikli_barkod_user";
  var GOOGLE_G =
    '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">' +
    '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
    '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
    '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
    '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
    "</svg>";

  var USER = null;
  try { USER = JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch (e) { USER = null; }

  function closeAuthMenu() { /* başlık menüsü kaldırıldı — “Hesap” bölümüne taşındı */ }

  function renderAuth() {
    var box = $("accountBody");          // Google giriş artık “Hesap” bölümünde
    if (!box) return;
    if (USER) {
      box.innerHTML =
        '<div class="acct">' +
        '<span class="avatar big">' + esc((USER.name || "?").charAt(0)) + "</span>" +
        '<span class="acct-info"><strong>' + esc(USER.name) + "</strong><span>" +
        esc(USER.email) + "</span></span></div>" +
        '<div class="acct-actions">' +
        '<button class="btn primary" id="btnAcctCart" type="button">Sepetime Git</button>' +
        '<button class="btn ghost" id="btnSignOut" type="button">Çıkış yap</button>' +
        "</div>";
      $("btnAcctCart").addEventListener("click", function () { switchTab("cart"); });
      $("btnSignOut").addEventListener("click", function () {
        USER = null;
        try { localStorage.removeItem(USER_KEY); } catch (e) { /* yoksay */ }
        renderAuth();
        renderCart();
        showAlert("Çıkış yapıldı.", "info");
      });
    } else {
      box.innerHTML =
        '<button class="gbtn gbtn-lg" id="btnGoogle" type="button">' + GOOGLE_G +
        "<span>Google ile Giriş</span></button>" +
        '<p class="hint">Giriş yaptığınızda adınız ve e-postanız bu bölümde görünür; ' +
        "sepetiniz cihazınızda saklanmaktadır.</p>";
      $("btnGoogle").addEventListener("click", openGoogleModal);
    }
    renderCart();
  }

  function openGoogleModal() {
    renderLoginForm();
    $("gModal").classList.remove("hidden");
  }

  /* Kayıtlı özel hesaplar (Hesap ekle ile eklenenler) */
  var ACCOUNTS_KEY = "saglikli_barkod_accounts";
  function loadExtraAccounts() {
    try {
      var a = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "[]");
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function saveExtraAccounts(list) {
    try { localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list)); } catch (e) { /* yoksay */ }
  }

  /* ---------- Giriş formu: e-posta + şifre (başka kullanıcı listesi yok) ---------- */
  function renderLoginForm() {
    $("gList").innerHTML =
      '<form class="gform" id="gLoginForm" novalidate>' +
      '<label>E-posta<input id="gLEmail" type="email" autocomplete="username" ' +
      'placeholder="ornek@gmail.com"></label>' +
      '<label>Şifre<span class="pass-wrap">' +
      '<input id="gLPass" type="password" autocomplete="current-password" placeholder="Şifreniz">' +
      '<button class="pass-eye" type="button" id="gEye">Göster</button></span></label>' +
      '<p class="gerr hidden" id="gLErr"></p>' +
      '<div class="gform-actions">' +
      '<button class="btn ghost" type="button" id="gAdd">Hesap ekle</button>' +
      '<button class="btn primary" type="submit">Giriş yap</button>' +
      "</div></form>" +
      '<p class="ghint">Hesabınız yoksa “<strong>Hesap ekle</strong>” ile yeni bir hesap oluşturun.</p>';

    $("gAdd").addEventListener("click", renderAddForm);
    $("gEye").addEventListener("click", function () {
      var inp = $("gLPass");
      var show = inp.type === "password";
      inp.type = show ? "text" : "password";
      $("gEye").textContent = show ? "Gizle" : "Göster";
    });
    $("gLoginForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var err = $("gLErr");
      var mail = ($("gLEmail").value || "").trim().toLowerCase();
      var pass = $("gLPass").value || "";
      function fail(msg) { err.textContent = msg; err.classList.remove("hidden"); }

      if (mail.indexOf("@") < 1 || mail.indexOf(".") < 3 || !pass) {
        return fail("Lütfen e-posta adresinizi ve şifrenizi giriniz.");
      }
      var extra = loadExtraAccounts(), acc = null;
      for (var i = 0; i < extra.length; i++) {
        if (String(extra[i].email || "").toLowerCase() === mail) { acc = extra[i]; break; }
      }
      if (!acc) return fail("Bu e-posta ile kayıtlı hesap yok. “Hesap ekle” ile oluşturun.");
      if (acc.pass !== pass) {
        fail("Şifre hatalıdır. Lütfen tekrar deneyiniz.");
        $("gLPass").value = "";
        $("gLPass").focus();
        return;
      }
      var btn = this.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = "Giriş yapılıyor…";
      setTimeout(function () { signIn(acc); }, 700);
    });
    $("gLEmail").focus();
  }

  function finishLogin(a) {
    var btn = $("gList").querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = "Giriş yapılıyor…"; }
    setTimeout(function () { signIn(a); }, 500);
  }

  function renderAddForm() {
    var list = $("gList");
    list.innerHTML =
      '<form class="gform" id="gForm" novalidate>' +
      '<label>Ad Soyad<input id="gName" type="text" autocomplete="name" placeholder="Adınız Soyadınız" required></label>' +
      "<label>E-posta<input id=\"gMail\" type=\"email\" autocomplete=\"email\" placeholder=\"ornek@gmail.com\" required></label>" +
      '<label>Şifre<span class="pass-wrap">' +
      '<input id="gPass" type="password" autocomplete="new-password" placeholder="En az 4 karakter">' +
      '<button class="pass-eye" type="button" id="gEye2">Göster</button></span></label>' +
      '<p class="gerr hidden" id="gErr">Lütfen adınızı, geçerli bir e-posta adresini ve en az 4 karakterlik bir şifreyi giriniz.</p>' +
      '<div class="gform-actions">' +
      '<button class="btn ghost" type="button" id="gBack">Geri</button>' +
      '<button class="btn primary" type="submit">Kaydet ve Giriş Yap</button>' +
      "</div></form>";
    $("gBack").addEventListener("click", renderLoginForm);
    $("gEye2").addEventListener("click", function () {
      var inp = $("gPass");
      var show = inp.type === "password";
      inp.type = show ? "text" : "password";
      $("gEye2").textContent = show ? "Gizle" : "Göster";
    });
    $("gForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = ($("gName").value || "").trim();
      var mail = ($("gMail").value || "").trim();
      var pass = $("gPass").value || "";
      if (name.length < 2 || mail.indexOf("@") < 1 || mail.indexOf(".") < 3 || pass.length < 4) {
        $("gErr").classList.remove("hidden");
        return;
      }
      var extra = loadExtraAccounts();
      var acc = null;
      for (var i = 0; i < extra.length; i++) if (extra[i].email === mail) acc = extra[i];
      if (acc) { acc.name = name; acc.pass = pass; }
      else { acc = { name: name, email: mail, pass: pass }; extra.push(acc); }
      saveExtraAccounts(extra);
      finishLogin(acc);            // “Giriş yapılıyor…” sonra giriş
    });
    $("gName").focus();
  }

  function signIn(a) {
    USER = { name: a.name, email: a.email };
    try { localStorage.setItem(USER_KEY, JSON.stringify(USER)); } catch (e) { /* yoksay */ }
    $("gModal").classList.add("hidden");
    renderAuth();
    showAlert("Hoş geldin, <strong>" + esc(a.name) + "</strong> — Google hesabıyla giriş yapıldı.", "info");
  }

  $("gCancel").addEventListener("click", function () { $("gModal").classList.add("hidden"); });
  $("gModal").addEventListener("click", function (e) {
    if (e.target === $("gModal")) $("gModal").classList.add("hidden");
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      $("gModal").classList.add("hidden");
      closeAuthMenu();
    }
  });

  /* ---------------- Başlat ---------------- */

  cartLoad();
  renderSamples();
  renderChips();
  renderSortChips();
  renderSourceChips();
  renderOriginChips();
  renderList();
  renderFindings();
  renderAlgo();
  renderCart();
  renderAuth();

  // Ortam teşhisi + barkod motoru önyüklemesi (BarcodeDetector yoksa ZXing hazırlansın)
  renderDiagnostics();
  if (!("BarcodeDetector" in window)) {
    loadZXing(function (ok) {
      renderDiagnostics(ok ? '<span class="ok">motor: ZXing (hazır)</span>'
                           : '<span class="bad">barkod motoru yok</span>');
    });
  }

  // Kamera izni daha önce reddedildiyse kullanıcıya baştan haber ver
  if (navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: "camera" }).then(function (st) {
      if (st.state === "denied") {
        renderDiagnostics('<span class="bad">kamera izni: reddedildi</span>');
      }
      st.onchange = function () { renderDiagnostics(); };
    }).catch(function () { /* desteklenmiyorsa yoksay */ });
  }

  // Bilgi amaçlı: ilk ürünü örnek olarak göster
  if (LOCAL.length) {
    renderResult(LOCAL[0], "local");
  }
})();
