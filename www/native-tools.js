// Android app ma Print / PDF / Download kaam kare te mate (web ma normal print j chale)
(function () {
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const P = C.Plugins || {};

  const blobs = new Map();
  const origCreate = URL.createObjectURL;
  URL.createObjectURL = function (b) { const u = origCreate.call(URL, b); blobs.set(u, b); return u; };

  const toB64 = b => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
  const cancelled = e => /cancel/i.test(String((e && e.message) || e));

  async function shareBlob(blob, name, title) {
    if (!P.Filesystem || !P.Share) throw new Error('Share plugin nathi – app fari build karo');
    const data = await toB64(blob);
    await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
    const r = await P.Filesystem.getUri({ path: name, directory: 'CACHE' });
    await P.Share.share({ title: title || name, url: r.uri, dialogTitle: 'Save / Share / Print' });
  }

  // CSV / Backup download
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && blobs.has(this.href)) {
      const b = blobs.get(this.href), name = this.download;
      shareBlob(b, name, name).catch(e => { if (!cancelled(e)) alert('Save error: ' + (e.message || e)); });
      return;
    }
    return origClick.apply(this, arguments);
  };

  // Print -> PDF -> Share sheet (WhatsApp / Drive / Print / Save)
  window.print = async function () {
    try {
      const panel = document.querySelector('.panel.active');
      if (!panel) return;
      let src = panel, name = 'HVRS-' + panel.id;
      if (panel.id === 'quotation') {
        const q = document.getElementById('quotePreview');
        if (q.style.display === 'none' && typeof previewQuote === 'function') previewQuote();
        if (q.style.display === 'none') return;
        src = q;
        name = (document.getElementById('qNo').value || 'Quotation').replace(/[^\w-]+/g, '_');
      } else if (panel.id === 'reports') {
        src = document.getElementById('reportContent');
        name = 'HVRS-Report-' + new Date().toISOString().slice(0, 10);
      }
      if (typeof html2pdf === 'undefined') { alert('PDF engine load nathi thayu. Internet chalu kari app fari kholo.'); return; }
      toast('PDF banavi rahyo chhu…');
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#000';
      const clone = src.cloneNode(true);
      clone.querySelectorAll('.no-print,button').forEach(e => e.remove());
      clone.style.display = 'block';
      wrap.appendChild(clone);
      document.body.appendChild(wrap);
      let blob;
      try {
        blob = await html2pdf().set({
          margin: 8, filename: name + '.pdf',
          image: { type: 'jpeg', quality: 0.95 },
          html2canvas: { scale: 2, useCORS: true, windowWidth: 794 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: ['css', 'legacy'] }
        }).from(clone).outputPdf('blob');
      } finally { wrap.remove(); }
      await shareBlob(blob, name + '.pdf', name);
    } catch (e) {
      if (!cancelled(e)) alert('PDF error: ' + ((e && e.message) || e));
    }
  };
})();
