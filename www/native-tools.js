// PDF (Save) + Print, web ane Android app banne mate
(function () {
  const C = window.Capacitor;
  const native = !!(C && C.isNativePlatform && C.isNativePlatform());
  const P = (C && C.Plugins) || {};
  const cancelled = e => /cancel/i.test(String((e && e.message) || e));
  const toB64 = b => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(b);
  });

  async function shareBlob(blob, name, dialog) {
    if (!P.Filesystem || !P.Share) throw new Error('Share plugin nathi – app fari build karo');
    const data = await toB64(blob);
    await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE' });
    const r = await P.Filesystem.getUri({ path: name, directory: 'CACHE' });
    await P.Share.share({ title: name, url: r.uri, dialogTitle: dialog });
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function buildPDF() {
    const panel = document.querySelector('.panel.active');
    if (!panel) return null;
    let src = panel, name = 'HVRS-' + panel.id;
    if (panel.id === 'quotation') {
      const q = document.getElementById('quotePreview');
      if (q.style.display === 'none' && typeof previewQuote === 'function') previewQuote();
      if (q.style.display === 'none') return null;
      src = q;
      name = (document.getElementById('qNo').value || 'Quotation').replace(/[^\w-]+/g, '_');
    } else if (panel.id === 'billing') {
      const b = document.getElementById('billPreview');
      if (!b || b.style.display === 'none') { alert('Pehla bill save karo ke Register ma thi View karo'); return null; }
      src = b;
      name = (b.dataset.no || 'Bill').replace(/[^\w-]+/g, '_');
    } else if (panel.id === 'reports') {
      src = document.getElementById('reportContent');
      name = 'HVRS-Report-' + new Date().toISOString().slice(0, 10);
    }
    if (typeof html2pdf === 'undefined') { alert('PDF engine load nathi thayu. Internet chalu kari app fari kholo.'); return null; }
    toast('PDF banavi rahyo chhu…');
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff;color:#000';
    const clone = src.cloneNode(true);
    clone.querySelectorAll('.no-print,button').forEach(e => e.remove());
    clone.style.display = 'block';
    wrap.appendChild(clone);
    document.body.appendChild(wrap);
    try {
      const blob = await html2pdf().set({
        margin: 8, filename: name + '.pdf',
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, windowWidth: 794 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] }
      }).from(clone).outputPdf('blob');
      return { blob, name: name + '.pdf' };
    } finally { wrap.remove(); }
  }

  // mode: 'pdf' = PDF save/share, 'print' = (app ma) share menu ma thi Print
  window.hvPDF = async function (mode) {
    try {
      const r = await buildPDF();
      if (!r) return;
      if (native) await shareBlob(r.blob, r.name, mode === 'print' ? 'Print ke Share karo' : 'PDF Save / Share karo');
      else downloadBlob(r.blob, r.name);
    } catch (e) {
      if (!cancelled(e)) alert('PDF error: ' + ((e && e.message) || e));
    }
  };

  if (!native) return;

  // Android: window.print kaam nathi karti, etle PDF + share menu
  window.print = function () { return window.hvPDF('print'); };

  // Android: backup / CSV download
  const blobs = new Map();
  const origCreate = URL.createObjectURL;
  URL.createObjectURL = function (b) { const u = origCreate.call(URL, b); blobs.set(u, b); return u; };
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && blobs.has(this.href)) {
      const b = blobs.get(this.href), name = this.download;
      shareBlob(b, name, 'Save / Share karo').catch(e => { if (!cancelled(e)) alert('Save error: ' + (e.message || e)); });
      return;
    }
    return origClick.apply(this, arguments);
  };
})();
