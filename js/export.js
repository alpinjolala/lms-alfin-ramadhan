// Mesin ekspor sisi klien bebas CDN eksternal:
// Kartu Digital Mahasiswa WYSIWYG (JPG & PDF ber-QR ISO scannable + custom logo/bg),
// Kartu Bukti Bimbingan PDF + Token Verifikasi, Label Barcode Code128,
// dan Laporan Periode Kustom Excel (.xls) & PDF berkop surat formal + NIP.

window.LMS_EXPORT = (function () {
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function tampilkanDanCetak(htmlIsi) {
    var area = document.getElementById('print-area');
    if (!area) return;
    area.innerHTML = htmlIsi;
    area.classList.remove('hidden');
    window.print();
    setTimeout(function () { area.classList.add('hidden'); }, 450);
  }

  function kopSuratHtml(pengaturan) {
    var logo = pengaturan.kop_logo_url || pengaturan.logo_url || '';
    return '<div style="display:flex;align-items:center;gap:14px;border-bottom:3px double #0F172A;padding-bottom:10px;margin-bottom:16px;">' +
      (logo ? '<img src="' + esc(logo) + '" width="64" height="64" alt="Logo institusi" style="width:64px;height:64px;object-fit:contain;flex-shrink:0;"/>' : '') +
      '<div style="flex:1;text-align:center;">' +
      '<div style="font-size:13px;font-weight:800;letter-spacing:0.03em;">' + esc(pengaturan.kop_institusi || 'UNIVERSITAS ISLAM NEGERI ANTASARI BANJARMASIN') + '</div>' +
      '<div style="font-size:12px;font-weight:700;">' + esc(pengaturan.kop_fakultas || 'FAKULTAS TARBIYAH DAN KEGURUAN') + '</div>' +
      '<div style="font-size:13.5px;font-weight:800;color:#1E40AF;">' + esc(pengaturan.kop_prodi || pengaturan.institusi || 'PROGRAM STUDI ILMU PERPUSTAKAAN DAN INFORMASI ISLAM') + '</div>' +
      '<div style="font-size:11px;color:#475569;margin-top:2px;">' + esc(pengaturan.kop_alamat || '') + '</div>' +
      '</div></div>';
  }

  function qrUrlUntuk(kode, pengaturan) {
    return window.LMS_PRINTER.buatUrlVerifikasi(kode, pengaturan && pengaturan.site_url);
  }

  function loadImgAman(url) {
    return new Promise(function (resolve) {
      if (!url) { resolve(null); return; }
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
  }

  // Kartu Digital Mahasiswa WYSIWYG JPG (1080x648) dengan QR ISO 18004 scannable menuju halaman verifikasi publik.
  function unduhKartuDigitalJPG(student, courses, pengaturan) {
    if (!student) return;
    var kodeKartu = student.kode_qr_kartu || ('KDM-' + student.nim_nidn + '-LOCAL');
    var urlQr = qrUrlUntuk(kodeKartu, pengaturan);
    var bgUrl = pengaturan.kartu_bg_url || '';
    var logoUrl = pengaturan.kartu_logo_url || pengaturan.logo_url || '';
    var fotoUrl = student.foto_url || '';

    Promise.all([loadImgAman(bgUrl), loadImgAman(logoUrl), loadImgAman(fotoUrl)]).then(function (imgs) {
      var bgImg = imgs[0], logoImg = imgs[1], fotoImg = imgs[2];
      var canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 648;
      var ctx = canvas.getContext('2d');

      var grad = ctx.createLinearGradient(0, 0, 1080, 648);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.55, '#1E3A8A');
      grad.addColorStop(1, pengaturan.tema_primer || '#1A64EB');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 648);

      if (bgImg) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.drawImage(bgImg, 0, 0, 1080, 648);
        ctx.restore();
      }

      // Garis aksen atas
      ctx.fillStyle = '#38BDF8'; ctx.fillRect(44, 30, 440, 7);
      ctx.fillStyle = '#FACC15'; ctx.fillRect(492, 30, 310, 7);
      ctx.fillStyle = '#22C55E'; ctx.fillRect(810, 30, 226, 7);

      var headX = 44;
      if (logoImg) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(44, 54, 62, 62);
        ctx.drawImage(logoImg, 48, 58, 54, 54);
        headX = 122;
      }

      ctx.fillStyle = '#93C5FD';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('KARTU DIGITAL MAHASISWA RESMI', headX, 74);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(pengaturan.judul_lengkap || 'LMS Muhammad Alfin Ramadhan, S.IP., M.A.', headX, 104);
      ctx.fillStyle = '#DBEAFE';
      ctx.font = '600 16px sans-serif';
      ctx.fillText((pengaturan.semester_aktif || '') + ' ' + (pengaturan.tahun_akademik || '') + ' | NIP. ' + (pengaturan.nip || '199801082025051002'), headX, 128);

      // Kotak foto mahasiswa
      ctx.fillStyle = '#0369A1';
      ctx.fillRect(44, 164, 152, 152);
      if (fotoImg) {
        ctx.drawImage(fotoImg, 46, 166, 148, 148);
      } else {
        var kata = String(student.nama_lengkap || 'M').trim().split(/\s+/);
        var ini = ((kata[0] ? kata[0].charAt(0) : 'M') + (kata[1] ? kata[1].charAt(0) : '')).toUpperCase();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 54px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ini, 120, 258);
        ctx.textAlign = 'left';
      }
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 4;
      ctx.strokeRect(44, 164, 152, 152);

      // Identitas mahasiswa
      ctx.fillStyle = '#93C5FD';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('NAMA LENGKAP MAHASISWA', 220, 188);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText(student.nama_lengkap || '-', 220, 226);

      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 22px monospace';
      ctx.fillText('NIM: ' + (student.nim_nidn || '-'), 220, 264);

      ctx.fillStyle = '#DBEAFE';
      ctx.font = '18px sans-serif';
      ctx.fillText(student.email || '-', 220, 296);

      // QR Code ISO 18004 scannable pada kanan kartu (ukuran 196x196 agar sangat mudah dipindai kamera HP)
      if (window.LMS_QR && window.LMS_QR.drawToCanvas) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(832, 148, 204, 228);
        window.LMS_QR.drawToCanvas(ctx, urlQr, 838, 154, 192);
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('PINDAI VALIDASI', 934, 366);
        ctx.textAlign = 'left';
      }

      // Daftar mata kuliah
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(44, 344); ctx.lineTo(806, 344); ctx.stroke();

      ctx.fillStyle = '#93C5FD';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('MATA KULIAH DIAMPU ' + String(pengaturan.nama_dosen || '').toUpperCase(), 44, 376);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 19px sans-serif';
      var listMk = (courses && courses.length) ? courses : [];
      for (var i = 0; i < Math.min(listMk.length, 5); i++) {
        ctx.fillText((i + 1) + '. ' + listMk[i].kode_mk + ' - ' + listMk[i].nama_mk + ' (' + listMk[i].sks + ' SKS)', 44, 412 + i * 34);
      }

      ctx.fillStyle = '#BFDBFE';
      ctx.font = '14px monospace';
      ctx.fillText('Kode Verifikasi: ' + kodeKartu + '  |  © 2026 Muhammad Alfin Ramadhan, M.A.', 44, 614);

      var link = document.createElement('a');
      link.download = 'Kartu_Digital_' + (student.nim_nidn || 'Mahasiswa') + '.jpg';
      link.href = canvas.toDataURL('image/jpeg', 0.95);
      link.click();
    });
  }

  function cetakKartuDigitalPDF(student, courses, pengaturan) {
    if (!student) return;
    var kodeKartu = student.kode_qr_kartu || ('KDM-' + student.nim_nidn + '-LOCAL');
    var urlQr = qrUrlUntuk(kodeKartu, pengaturan);
    var foto = student.foto_url || window.LMS_IKON.avatarInisial(student.nama_lengkap, 'Mahasiswa');
    var logo = pengaturan.kartu_logo_url || pengaturan.logo_url || '';
    var qrSvg = window.LMS_QR.svg(urlQr, 118);
    var bcSvg = window.LMS_QR.code128Svg(student.nim_nidn || 'NIM', 38);
    var mkHtml = (courses || []).map(function (c) {
      return '<li style="margin-bottom:4px;"><strong>' + esc(c.kode_mk) + '</strong> - ' + esc(c.nama_mk) + ' (' + esc(c.sks) + ' SKS)</li>';
    }).join('');

    tampilkanDanCetak(
      '<div style="max-width:660px;margin:20px auto;font-family:sans-serif;color:#0F172A;">' +
      '<div style="border:2px solid #1E40AF;border-radius:16px;overflow:hidden;">' +
      '<div style="background:linear-gradient(135deg,#0F172A,#1E3A8A,#1A64EB);color:#FFFFFF;padding:18px 22px;display:flex;justify-content:space-between;align-items:center;gap:12px;">' +
      '<div style="display:flex;align-items:center;gap:12px;">' +
      (logo ? '<img src="' + esc(logo) + '" width="48" height="48" alt="Logo" style="width:48px;height:48px;background:#fff;padding:3px;border-radius:8px;object-fit:contain;"/>' : '') +
      '<div><div style="font-size:17px;font-weight:800;">KARTU DIGITAL MAHASISWA</div>' +
      '<div style="font-size:12px;opacity:0.9;">' + esc(pengaturan.judul_lengkap) + ' | ' + esc(pengaturan.semester_aktif) + ' ' + esc(pengaturan.tahun_akademik) + '</div></div></div>' +
      '<div style="background:#FFFFFF;padding:5px;border-radius:8px;text-align:center;">' + qrSvg + '</div></div>' +
      '<div style="height:5px;background:linear-gradient(90deg,#38BDF8,#FACC15,#22C55E);"></div>' +
      '<div style="padding:20px 22px;display:flex;gap:18px;align-items:center;">' +
      '<img src="' + foto + '" width="92" height="92" alt="Foto mahasiswa" style="width:92px;height:92px;border-radius:12px;object-fit:cover;border:2px solid #1A64EB;"/>' +
      '<div><div style="font-size:20px;font-weight:800;">' + esc(student.nama_lengkap) + '</div>' +
      '<div style="font-family:monospace;font-size:14px;font-weight:700;color:#1E40AF;margin-top:4px;">NIM: ' + esc(student.nim_nidn) + '</div>' +
      '<div style="font-size:13px;color:#475569;margin-top:2px;">' + esc(student.email) + '</div>' +
      '<div style="font-family:monospace;font-size:11px;color:#475569;margin-top:4px;">Kode Validasi: ' + esc(kodeKartu) + '</div></div></div>' +
      '<div style="padding:0 22px 14px;">' +
      '<div style="font-size:12px;font-weight:800;color:#475569;margin-bottom:6px;">MATA KULIAH DIAMPU (' + esc(pengaturan.nama_dosen) + ' | NIP. ' + esc(pengaturan.nip) + '):</div>' +
      '<ul style="margin:0;padding-left:18px;font-size:13px;">' + mkHtml + '</ul></div>' +
      '<div style="padding:10px 22px 16px;border-top:1px solid #E2E8F0;display:flex;justify-content:space-between;align-items:center;">' +
      '<div style="max-width:220px;">' + bcSvg + '</div>' +
      '<div style="font-size:11px;color:#64748B;text-align:right;">Pindai QR untuk verifikasi publik<br/>&copy; 2026 Muhammad Alfin Ramadhan, M.A.</div></div></div></div>'
    );
  }

  // Desain Baru Kartu Bukti Bimbingan PDF (#5) dengan Kop Surat, Klasifikasi Penomoran, Token Verifikasi & QR Scannable.
  function cetakBuktiBimbinganPDF(log, student, pengaturan) {
    if (!log || !student) return;
    var token = log.token_verifikasi || ('TBIM-' + log.id_bimbingan);
    var urlQr = qrUrlUntuk(token, pengaturan);
    var qrSvg = window.LMS_QR.svg(urlQr, 114);
    var bcSvg = window.LMS_QR.code128Svg(log.no_bukti_bimbingan || log.id_bimbingan, 40);

    tampilkanDanCetak(
      '<div style="font-family:Segoe UI,Arial,sans-serif;color:#0F172A;max-width:740px;margin:0 auto;padding:12px;">' +
      kopSuratHtml(pengaturan) +
      '<div style="text-align:center;margin-bottom:16px;">' +
      '<div style="font-size:17px;font-weight:800;color:#1E40AF;">KARTU BUKTI BIMBINGAN SKRIPSI RESMI</div>' +
      '<div style="font-family:monospace;font-size:13px;font-weight:700;margin-top:3px;">Nomor Klasifikasi: ' + esc(log.no_bukti_bimbingan || log.id_bimbingan) + '</div>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;gap:16px;padding:16px;border:1.5px solid #1E40AF;border-radius:12px;background:#F8FAFC;margin-bottom:16px;">' +
      '<table style="flex:1;font-size:13px;border-collapse:collapse;">' +
      '<tr><td style="padding:4px 8px 4px 0;width:150px;color:#475569;">Nama Mahasiswa</td><td><strong>' + esc(student.nama_lengkap) + '</strong></td></tr>' +
      '<tr><td style="padding:4px 8px 4px 0;color:#475569;">NIM</td><td style="font-family:monospace;font-weight:700;">' + esc(student.nim_nidn) + '</td></tr>' +
      '<tr><td style="padding:4px 8px 4px 0;color:#475569;">Judul Skripsi</td><td>' + esc(student.judul_skripsi || '-') + '</td></tr>' +
      '<tr><td style="padding:4px 8px 4px 0;color:#475569;">Tanggal & Metode</td><td>' + esc(log.tanggal_bimbingan + ' (' + (log.metode || 'Offline') + ')') + '</td></tr>' +
      '<tr><td style="padding:4px 8px 4px 0;color:#475569;">Status Bimbingan</td><td><strong style="color:' + (log.status_acc === 'ACC' ? '#166534' : '#B45309') + ';">' + esc(log.status_acc) + '</strong></td></tr>' +
      '<tr><td style="padding:4px 8px 4px 0;color:#475569;">Token Verifikasi</td><td style="font-family:monospace;font-weight:800;color:#1E40AF;">' + esc(token) + '</td></tr>' +
      '</table>' +
      '<div style="text-align:center;flex-shrink:0;background:#FFFFFF;padding:8px;border:1px solid #CBD5E1;border-radius:10px;">' + qrSvg +
      '<div style="font-size:10px;font-weight:700;margin-top:4px;">PINDAI VERIFIKASI</div></div></div>' +
      '<div style="border:1px solid #CBD5E1;border-radius:10px;padding:14px;margin-bottom:14px;">' +
      '<div style="font-size:12px;font-weight:800;color:#475569;">TOPIK / BAB BIMBINGAN</div>' +
      '<div style="font-size:14.5px;font-weight:700;margin-top:4px;">' + esc(log.topik_bab) + '</div>' +
      '<div style="font-size:13px;margin-top:8px;"><strong>Ringkasan Progres Mahasiswa:</strong><br/>' + esc(log.catatan_mahasiswa) + '</div>' +
      '<div style="font-size:13px;margin-top:10px;padding:10px;background:#EFF6FF;border-left:4px solid #1A64EB;"><strong>Arahan Dosen Pembimbing:</strong><br/>' + esc(log.arahan_dosen || 'Menunggu arahan dosen pembimbing.') + '</div>' +
      (log.foto_bimbingan_url ? '<div style="margin-top:10px;"><div style="font-size:11.5px;font-weight:700;color:#475569;margin-bottom:4px;">Dokumentasi Bimbingan:</div><img src="' + esc(log.foto_bimbingan_url) + '" width="220" height="140" alt="Dokumentasi bimbingan" style="max-height:140px;border-radius:8px;object-fit:cover;border:1px solid #CBD5E1;"/></div>' : '') +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:20px;">' +
      '<div style="max-width:240px;">' + bcSvg + '<div style="font-size:10.5px;color:#64748B;">&copy; 2026 Muhammad Alfin Ramadhan, M.A.</div></div>' +
      '<div style="text-align:center;min-width:250px;font-size:12.5px;">' +
      '<div>Dosen Pembimbing,</div><div style="height:54px;"></div>' +
      '<div style="font-weight:700;text-decoration:underline;">' + esc(pengaturan.nama_dosen) + '</div>' +
      '<div>NIP. ' + esc(pengaturan.nip || '199801082025051002') + '</div></div></div></div>'
    );
  }

  // Cetak Label Barcode Code128 + QR (#6).
  function cetakLabelBarcode(judul, kode, subjudul, kodeQr, pengaturan) {
    var bcSvg = window.LMS_QR.code128Svg(kode, 54);
    var qrSvg = kodeQr ? window.LMS_QR.svg(qrUrlUntuk(kodeQr, pengaturan), 84) : '';
    tampilkanDanCetak(
      '<div style="max-width:420px;margin:20px auto;border:2px solid #0F172A;border-radius:12px;padding:14px;font-family:sans-serif;color:#0F172A;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">' +
      '<div><div style="font-size:11px;font-weight:800;color:#1E40AF;">' + esc(pengaturan.nama_lms || 'LMS Alfin') + '</div>' +
      '<div style="font-size:15px;font-weight:800;margin-top:2px;">' + esc(judul) + '</div>' +
      '<div style="font-size:12px;color:#475569;">' + esc(subjudul || '') + '</div></div>' +
      (qrSvg ? '<div>' + qrSvg + '</div>' : '') + '</div>' +
      '<div style="margin-top:10px;border-top:1px dashed #64748B;padding-top:8px;">' + bcSvg + '</div></div>'
    );
  }

  function eksporLaporanExcel(baris, periode, pengaturan) {
    var headers = ['NIM', 'Nama Mahasiswa', 'Email', 'Hadir', 'Izin/Sakit', 'Alpha', 'Total Sesi', 'Kehadiran (%)', 'Tugas Kumpul', 'Rata-rata Nilai', 'Bimbingan', 'Bimbingan ACC', 'Saldo Poin Gift'];
    var xmlRows = '<Row>' + headers.map(function (h) {
      return '<Cell><Data ss:Type="String">' + esc(h) + '</Data></Cell>';
    }).join('') + '</Row>';

    (baris || []).forEach(function (r) {
      var vals = [r.nim, r.nama, r.email, r.hadir, r.izin_sakit, r.alpha, r.total_sesi, r.pct_hadir, r.tugas_kumpul, r.rata_nilai, r.total_bimbingan, r.bimbingan_acc, r.poin_gift];
      xmlRows += '<Row>' + vals.map(function (v, idx) {
        return '<Cell><Data ss:Type="' + (idx >= 3 ? 'Number' : 'String') + '">' + esc(v) + '</Data></Cell>';
      }).join('') + '</Row>';
    });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n' +
      '<Worksheet ss:Name="Laporan_LMS"><Table>\n' +
      '<Row><Cell><Data ss:Type="String">' + esc(pengaturan.judul_lengkap) + ' (NIP. ' + esc(pengaturan.nip) + ')</Data></Cell></Row>\n' +
      '<Row><Cell><Data ss:Type="String">Periode: ' + esc(periode.dari) + ' s.d. ' + esc(periode.sampai) + '</Data></Cell></Row>\n' +
      xmlRows + '\n</Table></Worksheet></Workbook>';

    var blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'Laporan_LMS_Alfin_' + periode.dari + '_' + periode.sampai + '.xls';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function cetakLaporanPDF(baris, periode, pengaturan) {
    var rowsHtml = (baris || []).map(function (r, idx) {
      return '<tr>' +
        '<td style="border:1px solid #CBD5E1;padding:6px 8px;text-align:center;">' + (idx + 1) + '</td>' +
        '<td style="border:1px solid #CBD5E1;padding:6px 8px;font-family:monospace;">' + esc(r.nim) + '</td>' +
        '<td style="border:1px solid #CBD5E1;padding:6px 8px;">' + esc(r.nama) + '</td>' +
        '<td style="border:1px solid #CBD5E1;padding:6px 8px;text-align:center;">' + esc(r.pct_hadir) + '% (' + esc(r.hadir) + '/' + esc(r.total_sesi) + ')</td>' +
        '<td style="border:1px solid #CBD5E1;padding:6px 8px;text-align:center;">' + esc(r.rata_nilai) + '</td>' +
        '<td style="border:1px solid #CBD5E1;padding:6px 8px;text-align:center;">' + esc(r.bimbingan_acc) + '/' + esc(r.total_bimbingan) + '</td>' +
        '<td style="border:1px solid #CBD5E1;padding:6px 8px;text-align:center;">' + esc(r.poin_gift) + '</td>' +
        '</tr>';
    }).join('');

    tampilkanDanCetak(
      '<div style="font-family:Segoe UI,Arial,sans-serif;color:#0F172A;padding:12px;">' +
      kopSuratHtml(pengaturan) +
      '<div style="text-align:center;margin-bottom:14px;">' +
      '<div style="font-size:16px;font-weight:800;">LAPORAN STATISTIK AKADEMIK PERKULIAHAN</div>' +
      '<div style="font-size:12px;color:#475569;">Periode: ' + esc(periode.dari) + ' s.d. ' + esc(periode.sampai) + ' | ' + esc(pengaturan.semester_aktif) + ' ' + esc(pengaturan.tahun_akademik) + '</div></div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
      '<thead><tr style="background:#EFF6FF;">' +
      '<th style="border:1px solid #CBD5E1;padding:7px;">No</th><th style="border:1px solid #CBD5E1;padding:7px;">NIM</th><th style="border:1px solid #CBD5E1;padding:7px;">Nama Mahasiswa</th><th style="border:1px solid #CBD5E1;padding:7px;">Kehadiran</th><th style="border:1px solid #CBD5E1;padding:7px;">Rata Nilai</th><th style="border:1px solid #CBD5E1;padding:7px;">Bimbingan ACC</th><th style="border:1px solid #CBD5E1;padding:7px;">Poin Gift</th>' +
      '</tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '<div style="margin-top:28px;display:flex;justify-content:space-between;align-items:flex-end;font-size:12px;">' +
      '<div style="color:#64748B;">&copy; 2026 Muhammad Alfin Ramadhan, M.A.</div>' +
      '<div style="text-align:center;min-width:250px;"><div>Dosen Pengampu,</div><div style="height:56px;"></div>' +
      '<div style="font-weight:700;text-decoration:underline;">' + esc(pengaturan.nama_dosen) + '</div>' +
      '<div>NIP. ' + esc(pengaturan.nip || '199801082025051002') + '</div></div></div></div>'
    );
  }

  function cetakKartuBimbinganPDF(student, logs, pengaturan) {
    if (!student) return;
    var rows = (logs || []).map(function (b, idx) {
      return '<tr>' +
        '<td style="border:1px solid #94A3B8;padding:7px;text-align:center;">' + (idx + 1) + '</td>' +
        '<td style="border:1px solid #94A3B8;padding:7px;white-space:nowrap;">' + esc(b.tanggal_bimbingan) + '<br/><span style="font-family:monospace;font-size:10px;">' + esc(b.no_bukti_bimbingan || '') + '</span></td>' +
        '<td style="border:1px solid #94A3B8;padding:7px;"><strong>' + esc(b.topik_bab) + '</strong><br/>' + esc(b.catatan_mahasiswa) + '</td>' +
        '<td style="border:1px solid #94A3B8;padding:7px;">' + esc(b.arahan_dosen || 'Menunggu arahan') + '</td>' +
        '<td style="border:1px solid #94A3B8;padding:7px;text-align:center;font-weight:700;">' + esc(b.status_acc) + '</td>' +
        '</tr>';
    }).join('') || '<tr><td colspan="5" style="border:1px solid #94A3B8;padding:12px;text-align:center;">Belum ada riwayat bimbingan tercatat.</td></tr>';

    tampilkanDanCetak(
      '<div style="font-family:Segoe UI,Arial,sans-serif;color:#0F172A;padding:12px;">' +
      kopSuratHtml(pengaturan) +
      '<div style="text-align:center;margin-bottom:14px;"><div style="font-size:16px;font-weight:800;">LEMBAR KENDALI BIMBINGAN SKRIPSI</div></div>' +
      '<table style="width:100%;font-size:12.5px;margin-bottom:14px;">' +
      '<tr><td style="width:150px;padding:3px 0;">Nama Mahasiswa</td><td>: <strong>' + esc(student.nama_lengkap) + '</strong></td></tr>' +
      '<tr><td style="padding:3px 0;">NIM</td><td>: ' + esc(student.nim_nidn) + '</td></tr>' +
      '<tr><td style="padding:3px 0;">Judul Skripsi</td><td>: ' + esc(student.judul_skripsi || '-') + '</td></tr>' +
      '<tr><td style="padding:3px 0;">Dosen Pembimbing</td><td>: ' + esc(pengaturan.nama_dosen) + ' (NIP. ' + esc(pengaturan.nip || '199801082025051002') + ')</td></tr></table>' +
      '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
      '<thead><tr style="background:#EFF6FF;">' +
      '<th style="border:1px solid #94A3B8;padding:7px;">No</th><th style="border:1px solid #94A3B8;padding:7px;">Tanggal & Nomor</th><th style="border:1px solid #94A3B8;padding:7px;">Topik & Progres</th><th style="border:1px solid #94A3B8;padding:7px;">Arahan Pembimbing</th><th style="border:1px solid #94A3B8;padding:7px;">Status</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div style="margin-top:28px;display:flex;justify-content:space-between;font-size:12px;">' +
      '<div style="text-align:center;min-width:200px;"><div>Mahasiswa Bimbingan,</div><div style="height:54px;"></div><div style="font-weight:700;text-decoration:underline;">' + esc(student.nama_lengkap) + '</div><div>NIM. ' + esc(student.nim_nidn) + '</div></div>' +
      '<div style="text-align:center;min-width:250px;"><div>Dosen Pembimbing,</div><div style="height:54px;"></div><div style="font-weight:700;text-decoration:underline;">' + esc(pengaturan.nama_dosen) + '</div><div>NIP. ' + esc(pengaturan.nip || '199801082025051002') + '</div></div></div></div>'
    );
  }

  function cetakDokumenResmiPDF(doc, pengaturan) {
    var fields = {};
    try { fields = JSON.parse(doc.payload_json || '{}'); } catch (e) {}
    var urlQr = qrUrlUntuk(doc.kode_qr || doc.no_dokumen, pengaturan);
    var qrSvg = window.LMS_QR.svg(urlQr, 108);
    var detailRows = Object.keys(fields).map(function (k) {
      return '<tr><td style="padding:6px 10px;border:1px solid #CBD5E1;width:220px;background:#F8FAFC;font-weight:700;">' + esc(k.replace(/_/g, ' ')) + '</td>' +
        '<td style="padding:6px 10px;border:1px solid #CBD5E1;">' + esc(fields[k]) + '</td></tr>';
    }).join('');

    tampilkanDanCetak(
      '<div style="font-family:Segoe UI,Arial,sans-serif;color:#0F172A;padding:16px;max-width:740px;margin:0 auto;">' +
      kopSuratHtml(pengaturan) +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">' +
      '<div><div style="font-size:17px;font-weight:800;color:#1E40AF;">' + esc(doc.nama_dokumen) + '</div>' +
      '<div style="font-size:12.5px;margin-top:3px;">Nomor: <strong>' + esc(doc.no_dokumen) + '</strong> | Status: <strong>' + esc(doc.status) + '</strong></div></div>' +
      '<div>' + qrSvg + '</div></div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">' + detailRows + '</table>' +
      '<div style="font-size:11.5px;color:#475569;padding:10px;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;">' +
      '<div><strong>Kode Verifikasi HMAC:</strong> <span style="font-family:monospace;">' + esc(doc.kode_qr) + '</span></div>' +
      '<div><strong>Sidik Digital SHA-256:</strong> <span style="font-family:monospace;">' + esc(doc.sha256_hash) + '</span></div>' +
      '<div><strong>Disetujui pada:</strong> ' + esc(doc.disetujui_pada || 'Belum disetujui (Draf)') + '</div></div>' +
      '<div style="margin-top:26px;text-align:right;font-size:12.5px;">' +
      '<div>Pengesahan Dosen Pengampu,</div><div style="height:48px;"></div>' +
      '<div style="font-weight:700;text-decoration:underline;">' + esc(pengaturan.nama_dosen) + '</div>' +
      '<div>NIP. ' + esc(pengaturan.nip || '199801082025051002') + '</div></div></div>'
    );
  }

  return {
    unduhKartuDigitalJPG: unduhKartuDigitalJPG,
    cetakKartuDigitalPDF: cetakKartuDigitalPDF,
    cetakBuktiBimbinganPDF: cetakBuktiBimbinganPDF,
    cetakLabelBarcode: cetakLabelBarcode,
    eksporLaporanExcel: eksporLaporanExcel,
    cetakLaporanPDF: cetakLaporanPDF,
    cetakKartuBimbinganPDF: cetakKartuBimbinganPDF,
    cetakDokumenResmiPDF: cetakDokumenResmiPDF
  };
})();
