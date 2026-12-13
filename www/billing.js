// Billing: multi-item bill, GST, discount, stock ghatvo, print / PDF
(function () {
  let cart = [];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const today = () => new Date().toISOString().slice(0, 10);

  function nextBillNo() {
    let max = 0;
    (db.bills || []).forEach(b => { const m = String(b.no || '').match(/(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
    return 'HV-INV-' + String(max + 1).padStart(4, '0');
  }

  function calc() {
    const subtotal = r2(cart.reduce((a, i) => a + i.qty * i.rate, 0));
    const discount = Math.min(Math.max(num('bDiscount'), 0), subtotal);
    const gstPct = num('bGst');
    const delivery = Math.max(num('bDelivery'), 0);
    const taxable = r2(subtotal - discount);
    const tax = r2(taxable * gstPct / 100);
    const raw = taxable + tax + delivery;
    const total = Math.round(raw);
    return { subtotal, discount, gstPct, delivery, taxable, tax, roundoff: r2(total - raw), total };
  }

  function renderCart() {
    const c = calc();
    $('billCart').innerHTML = cart.length
      ? addRowTable(['Product', 'Qty', 'Rate', 'Amount', ''], cart.map((i, k) => [
          esc(i.name), i.qty + ' ' + esc(i.unit), fmt(i.rate), fmt(r2(i.qty * i.rate)),
          '<button class="delete-record" onclick="billRemoveItem(' + k + ')">✕</button>']))
      : '<div class="empty">Koi item add nathi karyo.</div>';
    $('billTotals').innerHTML = cart.length
      ? '<div style="margin-left:auto;max-width:340px;line-height:1.9;margin-top:10px">Subtotal: ' + fmt(c.subtotal)
        + '<br>Discount: − ' + fmt(c.discount)
        + '<br>GST (' + c.gstPct + '%): ' + fmt(c.tax)
        + '<br>Delivery / extra: ' + fmt(c.delivery)
        + '<br>Round off: ' + (c.roundoff >= 0 ? '+' : '−') + fmt(Math.abs(c.roundoff))
        + '<hr><b style="font-size:20px;color:#0a3822">Total: ' + fmt(c.total) + '</b></div>'
      : '';
  }

  window.billRemoveItem = k => { cart.splice(k, 1); renderCart(); };
  window.billAddItem = function () {
    const p = db.products.find(x => String(x.id) === $('bProduct').value);
    const qty = num('bQty'), rate = num('bRate');
    if (!p || qty <= 0 || rate < 0 || !$('bRate').value) return alert('Product, quantity ane rate barabar nakho');
    const have = cart.filter(i => i.pid === p.id).reduce((a, i) => a + i.qty, 0);
    if (p.stock < have + qty) return alert('Stock ochho che. Available: ' + p.stock + ' ' + p.unit);
    const ex = cart.find(i => i.pid === p.id && i.rate === rate);
    if (ex) ex.qty = r2(ex.qty + qty); else cart.push({ pid: p.id, name: p.name, unit: p.unit, qty, rate });
    $('bQty').value = ''; $('bRate').value = ''; $('bProduct').value = '';
    renderCart();
  };

  window.billProductChanged = function () {
    const p = db.products.find(x => String(x.id) === $('bProduct').value);
    if (!p) return;
    const last = db.sales.find(s => s.product === p.name && s.rate);
    if (last && !$('bRate').value) $('bRate').value = last.rate;
  };

  window.billClear = function () {
    cart = [];
    ['bQty', 'bRate', 'bDiscount', 'bDelivery', 'bPaid', 'bNote'].forEach(x => $(x).value = '');
    $('bProduct').value = ''; $('bCustomer').value = '';
    $('bNo').value = nextBillNo(); $('bDate').value = today();
    renderCart();
  };

  window.billSave = function () {
    if (!cart.length) return alert('Pehla item add karo');
    const date = val('bDate');
    if (!date) return alert('Date nakho');
    let no = val('bNo') || nextBillNo();
    if ((db.bills || []).some(b => b.no === no)) return alert('Aa bill number pehla thi che: ' + no);
    // stock check
    const need = {};
    cart.forEach(i => need[i.pid] = (need[i.pid] || 0) + i.qty);
    for (const pid in need) {
      const p = db.products.find(x => String(x.id) === pid);
      if (!p || p.stock < need[pid]) return alert('Stock ochho: ' + (p ? p.name + ' (available ' + p.stock + ' ' + p.unit + ')' : 'product malyo nahi'));
    }
    const c = calc();
    if (!c.total) return alert('Total 0 che');
    const mode = val('bMode');
    let paid = $('bPaid').value === '' ? (mode === 'Credit (Due)' ? 0 : c.total) : num('bPaid');
    if (paid < 0 || paid > c.total) return alert('Received amount barabar nathi');
    const cust = db.customers.find(x => String(x.id) === $('bCustomer').value);

    // line-wise sales rows (reports / dues / stock mate)
    const sub = c.subtotal || 1;
    let lines = cart.map((i, k) => {
      const base = i.qty * i.rate, d = c.discount * base / sub, t = (base - d) * c.gstPct / 100;
      return r2(base - d + t + (k === 0 ? c.delivery : 0));
    });
    lines[lines.length - 1] = r2(lines[lines.length - 1] + (c.total - lines.reduce((a, b) => a + b, 0)));
    let left = paid;
    const base = Date.now();
    const saleIds = [];
    cart.forEach((i, k) => {
      const lp = r2(Math.min(left, lines[k])); left = r2(left - lp);
      const row = { id: base + k, no, date, customer: cust ? cust.name : 'Walk-in', product: i.name, qty: i.qty, unit: i.unit,
        rate: i.rate, extra: k === 0 ? c.delivery : 0, total: lines[k], paid: lp, due: r2(lines[k] - lp), status: 'Delivered', billId: base };
      db.sales.unshift(row); saleIds.push(row.id);
      const p = db.products.find(x => x.id === i.pid); if (p) p.stock = r2(p.stock - i.qty);
    });
    db.bills = db.bills || [];
    db.bills.unshift({ id: base, no, date, customer: cust ? cust.name : 'Walk-in customer',
      phone: cust ? cust.phone || '' : '', gstin: cust ? cust.gst || '' : '', address: cust ? [cust.address, cust.city].filter(Boolean).join(', ') : '',
      items: cart.map(i => ({ name: i.name, unit: i.unit, qty: i.qty, rate: i.rate, amount: r2(i.qty * i.rate) })),
      subtotal: c.subtotal, discount: c.discount, gstPct: c.gstPct, tax: c.tax, delivery: c.delivery, roundoff: c.roundoff,
      total: c.total, paid, due: r2(c.total - paid), mode, note: val('bNote'), saleIds });
    persist();
    billClear();
    viewBill(base);
    toast('Bill saved');
  };

  window.viewBill = function (id) {
    const b = (db.bills || []).find(x => x.id === id);
    if (!b) return;
    const s = db.settings || {};
    const el = $('billPreview');
    el.style.display = 'block';
    el.dataset.no = b.no;
    el.innerHTML = '<div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="btn goldbtn" onclick="window.print()">🖨 Print</button><button class="btn goldbtn" onclick="hvPDF(\'pdf\')">📄 Save PDF</button><button class="btn soft" onclick="$(\'billPreview\').style.display=\'none\'">Close</button></div>'
      + '<div style="background:#fffdf7;border:2px solid #d8b95d;padding:22px;color:#17251d">'
      + '<div style="background:#082d1b;color:#f2d77e;padding:18px"><div style="font:700 26px Georgia">♛ ' + esc((s.name || 'H V ROYAL SPICE').toUpperCase()) + '</div>'
      + '<div style="color:white;letter-spacing:2px;font-size:10px">' + esc(s.tag || 'FOOD PRODUCTS • PURITY • TRUST') + '</div>'
      + '<div style="margin-top:7px;font-size:12px;color:#fff">' + [s.address, s.phone && 'Ph: ' + s.phone, s.email, s.gst && 'GSTIN: ' + s.gst, s.fssai && 'FSSAI: ' + s.fssai].filter(Boolean).map(esc).join(' • ') + '</div></div>'
      + '<h2 style="text-align:center;margin:18px 0">TAX INVOICE / BILL</h2>'
      + '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><p><b>Bill to:</b> ' + esc(b.customer)
      + (b.phone ? '<br>Ph: ' + esc(b.phone) : '') + (b.gstin ? '<br>GSTIN: ' + esc(b.gstin) : '') + (b.address ? '<br>' + esc(b.address) : '')
      + '</p><p><b>Bill No.:</b> ' + esc(b.no) + '<br><b>Date:</b> ' + esc(b.date) + '<br><b>Payment:</b> ' + esc(b.mode) + '</p></div>'
      + '<table style="min-width:0"><tr><th>#</th><th>Product</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>'
      + b.items.map((i, k) => '<tr><td>' + (k + 1) + '</td><td>' + esc(i.name) + '</td><td>' + i.qty + ' ' + esc(i.unit) + '</td><td>' + fmt(i.rate) + '</td><td>' + fmt(i.amount) + '</td></tr>').join('')
      + '</table><div style="margin-left:auto;max-width:330px;line-height:1.9;margin-top:15px">Subtotal: ' + fmt(b.subtotal)
      + (b.discount ? '<br>Discount: − ' + fmt(b.discount) : '')
      + (b.gstPct ? '<br>GST (' + b.gstPct + '%): ' + fmt(b.tax) : '')
      + (b.delivery ? '<br>Delivery / extra: ' + fmt(b.delivery) : '')
      + (b.roundoff ? '<br>Round off: ' + (b.roundoff >= 0 ? '+' : '−') + fmt(Math.abs(b.roundoff)) : '')
      + '<hr><b style="font-size:22px;color:#0a3822">Grand Total: ' + fmt(b.total) + '</b>'
      + '<br>Received: ' + fmt(b.paid) + (b.due ? '<br><b style="color:#a43d32">Balance Due: ' + fmt(b.due) + '</b>' : '<br><b style="color:#0a3822">PAID</b>') + '</div>'
      + '<p><b>Amount in words:</b> ' + numberWords(Math.round(b.total)) + ' Rupees Only</p>'
      + (b.note ? '<p style="font-size:12px"><b>Note:</b> ' + esc(b.note) + '</p>' : '')
      + '<div style="background:#082d1b;color:#f2d77e;text-align:center;padding:14px;font:italic 20px Georgia">Thank You for Choosing ' + esc(s.name || 'H V ROYAL SPICE') + '</div></div>';
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  window.deleteBill = function (id) {
    const k = (db.bills || []).findIndex(x => x.id === id);
    if (k < 0) return;
    if (!confirm('Aa bill delete karvo? Stock pacho umerai jashe ane tena sales entries pan nikli jashe.')) return;
    const b = db.bills[k];
    (b.saleIds || []).forEach(sid => {
      const i = db.sales.findIndex(x => x.id === sid);
      if (i >= 0) { stockEffect('sales', db.sales[i], -1); db.sales.splice(i, 1); }
    });
    db.bills.splice(k, 1);
    if ($('billPreview').dataset.no === b.no) $('billPreview').style.display = 'none';
    persist(); toast('Bill deleted');
  };

  function renderBilling() {
    if (!$('billing')) return;
    fillSelect('bProduct', db.products, 'Choose product');
    fillSelect('bCustomer', db.customers, 'Walk-in customer');
    if (!$('bNo').value) $('bNo').value = nextBillNo();
    if (!$('bDate').value) $('bDate').value = today();
    const q = ($('billSearch').value || '').toLowerCase();
    const bills = (db.bills || []).filter(b => !q || (b.no + ' ' + b.customer).toLowerCase().includes(q));
    $('billTable').innerHTML = addRowTable(['Date', 'Bill No.', 'Customer', 'Items', 'Total', 'Received', 'Due', 'Actions'],
      bills.map(b => [b.date, esc(b.no), esc(b.customer), b.items.length, fmt(b.total), fmt(b.paid), fmt(b.due),
        '<div class="record-actions"><button class="edit-record" onclick="viewBill(' + b.id + ')">👁 View / Print</button><button class="delete-record" onclick="deleteBill(' + b.id + ')">✕ Delete</button></div>']));
    renderCart();
  }
  window.renderBilling = renderBilling;

  const baseRenderAll = window.renderAll;
  window.renderAll = function () { baseRenderAll(); renderBilling(); };
  renderAll();
})();
