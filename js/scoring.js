/* ============================================================
   scoring.js — Makaledeki Sağlık Skoru algoritmasının JS uygulaması
   S = 100 - (w1·Pşeker + w2·PdoymuşYağ + w3·Ptuz + w4·Penerji)
             + (w5·Plif + w6·Pprotein)          [0..100]

   P değerleri 100 g/ml bazında DSÖ (WHO) referans eşiklerine göre
   0-100 aralığına normalize edilir. Katsayılar ve eşikler js/config.js
   içindedir ve dev/build_db.py tarafından üretilir.
   ============================================================ */
(function () {
  "use strict";

  var CFG = window.SCORE_CONFIG;

  function clamp(x, lo, hi) {
    return Math.max(lo, Math.min(hi, x));
  }

  function round1(x) {
    return Math.round(x * 10) / 10;
  }

  /** Bir ürünün 6 bileşen puanını (0-100) döndürür. */
  function components(product) {
    var s = CFG.scales;
    var n = product.per100 || {};
    var isDrink = product.category === "icecek";
    var low = isDrink ? s.drinkSugarLow : s.sugarLow;
    var high = isDrink ? s.drinkSugarHigh : s.sugarHigh;

    var sugar = num(n.sugar);
    var satFat = num(n.satFat);
    var salt = num(n.salt);
    var energy = num(n.energy);
    var fiber = num(n.fiber);
    var protein = num(n.protein);

    return {
      sugar: 100 * clamp((sugar - low) / (high - low), 0, 1),
      satFat: 100 * Math.min(1, satFat / s.satFat),
      salt: 100 * Math.min(1, salt / s.salt),
      energy: clamp((energy - s.energyLow) / (s.energyHigh - s.energyLow) * 100, 0, 100),
      fiber: 100 * Math.min(1, fiber / s.fiber),
      protein: 100 * Math.min(1, protein / s.protein)
    };
  }

  function num(v) {
    var x = parseFloat(v);
    return isFinite(x) ? x : 0;
  }

  /* ---------------------------------------------------------------
     İçindekilerdeki zararlı katkılara göre EKSTRA ceza (0..20).
     Makaledeki 6 bileşenli formül aynen korunur; bu kural yalnızca
     etiket bilgisine dayalı tamamlayıcı bir düzeltmedir.
     Bulgular sekmesindeki Tablo 2 / özet tabloları statik veridir,
     buradaki değişiklikten etkilenmez.
     ------------------------------------------------------------- */
  var BAD_RULES = [
    { key: "trans", label: "Trans / hidrojenize yağ", pen: 12,
      re: /trans\s*(ya[ğg]|fat|acid|asit)|hidrojenize|hydrogenated/i },
    { key: "koruyucu", label: "Koruyucu madde", pen: 5,
      re: /benzoat|benzoate|sorbat|sorbate|nitrit|nitrat|nitrite|nitrate|koruyucu/i },
    { key: "yapay", label: "Yapay renk / aroma", pen: 4,
      re: /yapay\s*(renk|aroma)|artificial\s*(colou?r|flavou?r)|tartrazin|tartrazine|azorubin|azorubine|allura red|ponceau|fast green|brilliant blue/i },
    { key: "asit", label: "Asit / asitlik düzenleyici", pen: 4,
      re: /asitlik\s*düzenleyici|fosforik\s*asit|phosphoric\s*acid|aspartam|aspartame|acesulfam|sükraloz|sucralose/i }
  ];

  /* Bunlar zararsızdır: "sitrik asit", "laktik asit" vb. cezaya girmez */
  var BENIGN_ACIDS =
    /(sitrik|laktik|tartarik|askorbik|asetik|malik|fumarik|glutamik|stearik|oleik|linoleik|laurik|kaprilik|kaprik|miristik|palmitik|benzoik|sorbik|folik|pantotenik|nikotinik|rainik)\s*asit/gi;

  /** Ürünün içindekiler metnini çözer (yerel dosya ya da OFF verisi). */
  function ingText(product) {
    if (!product) return "";
    if (product.ingredients) return String(product.ingredients);
    var m = window.INGREDIENTS;
    var code = product.barcode || product.code || "";
    return (m && m[code]) ? String(m[code]) : "";
  }

  var PEN_CACHE = {};

  /** İçindekiler cezası: {total: 0..20, items: [{label, pen}]} */
  function ingPenalty(text) {
    text = String(text || "");
    if (!text) return { total: 0, items: [] };
    if (PEN_CACHE[text] !== undefined) return PEN_CACHE[text];

    var low = text.toLowerCase();
    var items = [];
    for (var i = 0; i < BAD_RULES.length; i++) {
      var r = BAD_RULES[i];
      var hay = (r.key === "asit") ? low.replace(BENIGN_ACIDS, "") : low;
      if (r.re.test(hay)) items.push({ label: r.label, pen: r.pen });
    }
    var total = 0;
    for (var j = 0; j < items.length; j++) total += items[j].pen;
    var res = { total: Math.min(total, 20), items: items };
    PEN_CACHE[text] = res;
    return res;
  }

  /** 0-100 arası sağlık skoru. */
  function score(product) {
    var c = components(product);
    var w = CFG.weights;
    var neg = w.sugar * c.sugar + w.satFat * c.satFat +
              w.salt * c.salt + w.energy * c.energy;
    var pos = w.fiber * c.fiber + w.protein * c.protein;
    var base = 100 - neg + pos;
    var pen = ingPenalty(ingText(product)).total;   // zararlı katkı cezası
    return round1(clamp(base - pen, 0, 100));
  }

  /** Skorun ait olduğu bandı {label, key, color} döndürür. */
  function band(s) {
    var bands = CFG.bands;
    for (var i = 0; i < bands.length; i++) {
      if (s >= bands[i].min) {
        return {
          label: bands[i].label,
          key: bands[i].key,
          min: bands[i].min
        };
      }
    }
    return { label: bands[bands.length - 1].label, key: bands[bands.length - 1].key, min: 0 };
  }

  /* Bant renkleri CSS değişkenlerinden okunur (--s-excellent …),
     böylece açık/koyu mod geçişinde skor renkleri de otomatik uyum sağlar. */
  var FALLBACK_COLORS = {
    excellent: "#16a34a",
    good: "#65a30d",
    medium: "#d97706",
    poor: "#ea580c",
    bad: "#dc2626"
  };

  function cssVar(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement)
        .getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) {
      return fallback;
    }
  }

  function color(s) {
    var key = band(s).key;
    return cssVar("--s-" + key, FALLBACK_COLORS[key]) || "#16a34a";
  }

  /**
   * Alternatif öneri: aynı kategoride, skoru taranan üründen yüksek olan
   * ürünlerin ilk 3'ü (yüksekten düşüğe).
   */
  function alternatives(product, pool) {
    var cur = score(product);
    return (pool || window.LOCAL_PRODUCTS || [])
      .filter(function (p) {
        return p.category === product.category && p.barcode !== product.barcode;
      })
      .map(function (p) { return { product: p, score: score(p) }; })
      .filter(function (x) { return x.score > cur; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 3);
  }

  /** Skor yorumu (tüketiciye yönelik kısa metin). */
  function note(s) {
    if (s >= 90) return "Bu ürün 100 g/ml başına son derece dengeli bir besin profili sunuyor.";
    if (s >= 75) return "Bu ürün sağlıklı bir tercih; günlük tüketimde sorun oluşturmaz.";
    if (s >= 50) return "Kabul edilebilir, ancak aynı kategoride daha sağlıklı alternatifler mevcut.";
    if (s >= 25) return "Yüksek şeker/doymuş yağ/tuz içeriyor. Sınırlı tüketilmeli.";
    return "Bu ürün sağlık açısından zayıf profilde. Aynı kategorideki alternatiflere bakın.";
  }

  window.Scorer = {
    components: components,
    score: score,
    band: band,
    color: color,
    alternatives: alternatives,
    note: note,
    ingText: ingText,
    ingPenalty: ingPenalty,
    clamp: clamp,
    round1: round1,
    num: num
  };
})();
