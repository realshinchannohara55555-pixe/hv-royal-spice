// Default products (ek var darek device ma add thase, pachi tame edit/delete kari shako)
(function () {
  const NAMES = ['Coriander Cumin Powder', 'Red Chilli Powder', 'Turmeric Powder', 'Ginger Powder', 'Garlic Powder', 'Onion Powder'];
  const FLAG = 'hvrs_default_products_v1';
  window.hvSeedDefaults = function () {
    try {
      if (localStorage.getItem(FLAG)) return;
      const have = new Set(db.products.map(p => String(p.name).trim().toLowerCase()));
      let added = 0;
      NAMES.forEach((n, i) => {
        if (have.has(n.toLowerCase())) return;
        db.products.push({ id: Date.now() + i, name: n, cat: 'Finished Product', unit: 'KG', stock: 0, cost: 0, reorder: 0 });
        added++;
      });
      localStorage.setItem(FLAG, '1');
      if (added) persist();
    } catch (e) {}
  };
  const cfg = window.FIREBASE_CONFIG;
  const cloud = cfg && cfg.apiKey && !/PASTE/i.test(cfg.apiKey);
  if (!cloud) window.hvSeedDefaults(); // cloud na hoy to turant; cloud hoy to sync thaya pachi
})();
