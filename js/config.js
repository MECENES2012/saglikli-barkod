// Bu dosya dev/build_db.py tarafından üretilmiştir. Elle değiştirmeyin.
window.SCORE_CONFIG = {
  "algorithm": "S = 100 - (w1·Pşeker + w2·PdoymuşYağ + w3·Ptuz + w4·Penerji) + (w5·Plif + w6·Pprotein)",
  "scales": {
    "sugarLow": 5.0,
    "sugarHigh": 30.0,
    "drinkSugarLow": 3.0,
    "drinkSugarHigh": 15.0,
    "satFat": 10.0,
    "salt": 3.0,
    "energyLow": 100,
    "energyHigh": 500,
    "fiber": 10.0,
    "protein": 25.0
  },
  "weights": {
    "sugar": 0.976,
    "satFat": 0.55,
    "salt": 0.693,
    "energy": 0.268,
    "fiber": 0.25,
    "protein": 0.3
  },
  "dailyRefs": {
    "energy": 2000,
    "sugar": 50,
    "satFat": 20,
    "salt": 5,
    "fiber": 25,
    "protein": 50
  },
  "bands": [
    {
      "min": 90,
      "label": "Çok İyi",
      "key": "excellent"
    },
    {
      "min": 75,
      "label": "İyi",
      "key": "good"
    },
    {
      "min": 50,
      "label": "Orta",
      "key": "medium"
    },
    {
      "min": 25,
      "label": "Zayıf",
      "key": "poor"
    },
    {
      "min": 0,
      "label": "Çok Zayıf",
      "key": "bad"
    }
  ],
  "categories": {
    "sut": "Süt ve Süt Ürünleri",
    "tahil": "Tahıl ve Kahvaltılık Gevrekler",
    "atistirmalik": "Paketli Atıştırmalıklar",
    "icecek": "Gazlı ve Meyveli İçecekler",
    "sos": "Hazır Soslar ve Konserveler"
  },
  "targets": {
    "sut": 74.5,
    "tahil": 61.2,
    "atistirmalik": 28.4,
    "icecek": 32.0,
    "sos": 53.8
  }
};
