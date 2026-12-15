// Mesin Pratinjau & Cetak Struk Thermal 58mm / 80mm (gas-struk-resi-printer).
// Mendukung direktif [C], [L], [R], [LR], [B], [BIG], [---], [===], [QR],
// cetak browser, ESC/POS Web Bluetooth, RawBT Android, ekspor PNG, dan salin WhatsApp.

window.LMS_PRINTER = (function () {
  function escHtml(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Delegasikan pembuatan QR ke encoder ISO/IEC 18004 asli agar terbaca kamera ponsel.
  function buatQrSvg(teks, ukuranPx) {
    if (window.LMS_QR && window.LMS_QR.svg) {
      return window.LMS_QR.svg(teks, ukuranPx || 128);
    }
    return '';
  }

  function buatUrlVerifikasi(kode, siteUrl) {
    var base = String(siteUrl || (window.LMS_CONFIG && window.LMS_CONFIG.SITE_URL) || (window.location.origin + window.location.pathname)).replace(/\/+$/, '');
    if (base.indexOf('file:') === 0) base = 'https://alpinjolala.github.io/dev-lms-alfin-ramadhan';
    return base + '/?verifikasi=' + encodeURIComponent(String(kode || '').trim());
  }

  function isiVariabel(templateTeks, data) {
    return String(templateTeks || '').replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, function (_, k) {
      return data && data[k] !== undefined && data[k] !== null ? String(data[k]) : '-';
    });
  }

  function parseBaris(templateTeks, data) {
    var terisi = isiVariabel(templateTeks, data);
    var lines = terisi.split(/\r?\n/);
    return lines.map(function (raw) {
      var line = raw;
      if (line === '[---]') return { tipe: 'hr' };
      if (line === '[===]') return { tipe: 'hr-bold' };
      if (line.indexOf('[QR]') === 0) return { tipe: 'qr', val: line.slice(4).trim() };

      var align = 'left';
      var bold = false;
      var big = false;
      var changed = true;
      while (changed) {
        changed = false;
        if (line.indexOf('[C]') === 0) { align = 'center'; line = line.slice(3); changed = true; }
        else if (line.indexOf('[R]') === 0) { align = 'right'; line = line.slice(3); changed = true; }
        else if (line.indexOf('[L]') === 0) { align = 'left'; line = line.slice(3); changed = true; }
        else if (line.indexOf('[B]') === 0) { bold = true; line = line.slice(3); changed = true; }
        else if (line.indexOf('[BIG]') === 0) { big = true; bold = true; line = line.slice(5); changed = true; }
        else if (line.indexOf('[LR]') === 0) {
          var rest = line.slice(4);
          var idx = rest.indexOf('|');
          return {
            tipe: 'lr',
            kiri: idx > -1 ? rest.slice(0, idx) : rest,
            kanan: idx > -1 ? rest.slice(idx + 1) : '',
            bold: bold
          };
        }
      }
      return { tipe: 'teks', teks: line, align: align, bold: bold, big: big };
    });
  }

  function renderHtml(templateTeks, data, lebarMm) {
    var wCls = Number(lebarMm) === 80 ? 'w80' : 'w58';
    var parsed = parseBaris(templateTeks, data);
    var html = parsed.map(function (b) {
      if (b.tipe === 'hr') return '<div class="thermal-hr"></div>';
      if (b.tipe === 'hr-bold') return '<div class="thermal-hr-bold"></div>';
      if (b.tipe === 'qr') return '<div class="thermal-qr">' + buatQrSvg(b.val, 108) + '</div>';
      if (b.tipe === 'lr') {
        return '<div class="thermal-lr' + (b.bold ? ' thermal-b' : '') + '"><span>' + escHtml(b.kiri) + '</span><span>' + escHtml(b.kanan) + '</span></div>';
      }
      var cls = ['thermal-line'];
      if (b.align === 'center') cls.push('thermal-c');
      if (b.align === 'right') cls.push('thermal-r');
      if (b.bold) cls.push('thermal-b');
      if (b.big) cls.push('thermal-big');
      return '<div class="' + cls.join(' ') + '">' + escHtml(b.teks) + '</div>';
    }).join('');
    return '<div class="thermal-paper ' + wCls + '">' + html + '</div>';
  }

  function renderTeksPolos(templateTeks, data, lebarMm) {
    var cols = Number(lebarMm) === 80 ? 48 : 32;
    var parsed = parseBaris(templateTeks, data);
    return parsed.map(function (b) {
      if (b.tipe === 'hr') return new Array(cols + 1).join('-');
      if (b.tipe === 'hr-bold') return new Array(cols + 1).join('=');
      if (b.tipe === 'qr') return '[QR: ' + b.val + ']';
      if (b.tipe === 'lr') {
        var gap = Math.max(1, cols - b.kiri.length - b.kanan.length);
        return b.kiri + new Array(gap + 1).join(' ') + b.kanan;
      }
      if (b.align === 'center' && b.teks.length < cols) {
        var pad = Math.floor((cols - b.teks.length) / 2);
        return new Array(pad + 1).join(' ') + b.teks;
      }
      return b.teks;
    }).join('\n');
  }

  // Susun byte ESC/POS standar untuk printer thermal Bluetooth / RawBT Android.
  function bangunEscPosBytes(templateTeks, data, lebarMm) {
    var cols = Number(lebarMm) === 80 ? 48 : 32;
    var parsed = parseBaris(templateTeks, data);
    var bytes = [0x1B, 0x40]; // ESC @ reset printer

    function pushStr(s) {
      for (var i = 0; i < s.length; i++) {
        var code = s.charCodeAt(i);
        bytes.push(code < 128 ? code : 63);
      }
    }

    parsed.forEach(function (b) {
      if (b.tipe === 'hr') {
        bytes.push(0x1B, 0x61, 0x00);
        pushStr(new Array(cols + 1).join('-') + '\n');
        return;
      }
      if (b.tipe === 'hr-bold') {
        bytes.push(0x1B, 0x61, 0x00);
        pushStr(new Array(cols + 1).join('=') + '\n');
        return;
      }
      if (b.tipe === 'qr') {
        bytes.push(0x1B, 0x61, 0x01);
        var payload = String(b.val || '');
        var len = payload.length + 3;
        var pL = len % 256;
        var pH = Math.floor(len / 256);
        bytes.push(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);
        bytes.push(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, 0x06);
        bytes.push(0x1D, 0x28, 0x6B, pL, pH, 0x31, 0x50, 0x30);
        pushStr(payload);
        bytes.push(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30, 0x0A);
        return;
      }
      if (b.tipe === 'lr') {
        bytes.push(0x1B, 0x61, 0x00, 0x1B, 0x45, b.bold ? 1 : 0);
        var gap = Math.max(1, cols - b.kiri.length - b.kanan.length);
        pushStr(b.kiri + new Array(gap + 1).join(' ') + b.kanan + '\n');
        return;
      }
      var al = b.align === 'center' ? 1 : (b.align === 'right' ? 2 : 0);
      bytes.push(0x1B, 0x61, al);
      bytes.push(0x1B, 0x45, b.bold ? 1 : 0);
      bytes.push(0x1D, 0x21, b.big ? 0x11 : 0x00);
      pushStr(b.teks + '\n');
      bytes.push(0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00);
    });

    bytes.push(0x0A, 0x0A, 0x0A, 0x1D, 0x56, 0x00);
    return new Uint8Array(bytes);
  }

  function cetakBrowser(templateTeks, data, lebarMm) {
    var printArea = document.getElementById('print-area');
    if (!printArea) return;
    printArea.innerHTML = '<div style="display:flex;justify-content:center;padding:8px;">' + renderHtml(templateTeks, data, lebarMm) + '</div>';
    printArea.classList.remove('hidden');
    window.print();
    setTimeout(function () { printArea.classList.add('hidden'); }, 400);
  }

  function cetakBluetooth(templateTeks, data, lebarMm) {
    if (!navigator.bluetooth) {
      return Promise.reject(new Error('Peramban ini belum mendukung Web Bluetooth. Gunakan Cetak Browser atau RawBT Android.'));
    }
    var bytes = bangunEscPosBytes(templateTeks, data, lebarMm);
    return navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2']
    }).then(function (device) {
      return device.gatt.connect();
    }).then(function (server) {
      return server.getPrimaryServices();
    }).then(function (services) {
      if (!services.length) throw new Error('Layanan printer ESC/POS tidak ditemukan.');
      return services[0].getCharacteristics();
    }).then(function (chars) {
      var writer = chars.find(function (c) { return c.properties.write || c.properties.writeWithoutResponse; });
      if (!writer) throw new Error('Karakteristik tulis printer tidak tersedia.');
      var p = Promise.resolve();
      for (var i = 0; i < bytes.length; i += 100) {
        (function (chunk) {
          p = p.then(function () { return writer.writeValue(chunk); });
        })(bytes.slice(i, i + 100));
      }
      return p;
    });
  }

  function bukaRawBt(templateTeks, data, lebarMm) {
    var bytes = bangunEscPosBytes(templateTeks, data, lebarMm);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    var b64 = btoa(bin);
    var a = document.createElement('a');
    a.href = 'rawbt:base64,' + b64;
    a.click();
  }

  function unduhPng(templateTeks, data, lebarMm, namaBerkas) {
    var lines = renderTeksPolos(templateTeks, data, lebarMm).split('\n');
    var w = Number(lebarMm) === 80 ? 520 : 384;
    var lh = 22;
    var h = Math.max(220, lines.length * lh + 64);
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1E40AF';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 14px monospace';
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 18, 36 + i * lh);
    }
    var link = document.createElement('a');
    link.download = (namaBerkas || 'struk-lms') + '.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return {
    buatQrSvg: buatQrSvg,
    buatUrlVerifikasi: buatUrlVerifikasi,
    renderHtml: renderHtml,
    renderTeksPolos: renderTeksPolos,
    cetakBrowser: cetakBrowser,
    cetakBluetooth: cetakBluetooth,
    bukaRawBt: bukaRawBt,
    unduhPng: unduhPng
  };
})();
