// Tampilan modul lanjutan SPA + utilitas pencarian & paginasi bernomor (10/25/50/100/Semua)
// untuk seluruh modul Backoffice: Dokumen Resmi, Laporan, Notifikasi CRM,
// Pengaturan (OAuth, NIP, Tema, Banner, Kop Surat, Pop-Up, Impor CSV, Log Aktivitas, Migrasi), dan Profil.

window.LMS_VIEWS_EXTRA = (function () {
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svg(nama) {
    return window.LMS_IKON.svg(nama);
  }

  function formatRp(n) {
    return 'Rp' + String(Math.round(Number(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  // Kontroler pencarian + jumlah baris per halaman (10/25/50/100/Semua) + paginasi bernomor (#14).
  function getPg(ui, key) {
    if (!ui.pg) ui.pg = {};
    if (!ui.pg[key]) ui.pg[key] = { q: '', size: 10, page: 1 };
    return ui.pg[key];
  }

  function paginate(items, ui, key, textFn) {
    var pg = getPg(ui, key);
    var q = String(pg.q || '').trim().toLowerCase();
    var filtered = !q ? (items || []) : (items || []).filter(function (it) {
      return String(textFn ? textFn(it) : JSON.stringify(it)).toLowerCase().indexOf(q) > -1;
    });
    var total = filtered.length;
    var size = pg.size === 'all' ? Math.max(1, total) : Number(pg.size || 10);
    var totalPages = Math.max(1, Math.ceil(total / size));
    if (pg.page > totalPages) pg.page = totalPages;
    if (pg.page < 1) pg.page = 1;
    var start = (pg.page - 1) * size;
    var slice = pg.size === 'all' ? filtered : filtered.slice(start, start + size);
    return { items: slice, total: total, page: pg.page, totalPages: totalPages, start: total ? start + 1 : 0, end: Math.min(total, start + slice.length), pg: pg };
  }

  function renderToolbar(key, pg, placeholder) {
    var opts = [
      { v: '10', l: '10 baris' },
      { v: '25', l: '25 baris' },
      { v: '50', l: '50 baris' },
      { v: '100', l: '100 baris' },
      { v: 'all', l: 'Semua' }
    ];
    return '<div class="table-toolbar">' +
      '<div class="table-toolbar-search"><label for="pg-q-' + esc(key) + '" class="sr-only">Cari data</label>' +
      '<input id="pg-q-' + esc(key) + '" class="input pg-search" data-pg-key="' + esc(key) + '" type="search" value="' + esc(pg.q) + '" placeholder="' + esc(placeholder || 'Cari data pada tabel ini...') + '" /></div>' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
      '<label for="pg-s-' + esc(key) + '" class="field-hint" style="font-weight:700;">Tampilkan:</label>' +
      '<select id="pg-s-' + esc(key) + '" class="select pg-size" data-pg-key="' + esc(key) + '" style="width:auto;min-width:116px;">' +
      opts.map(function (o) {
        return '<option value="' + o.v + '"' + (String(pg.size) === o.v ? ' selected' : '') + '>' + o.l + '</option>';
      }).join('') + '</select></div></div>';
  }

  function renderPagination(key, res) {
    if (res.total === 0) return '';
    var btns = '';
    btns += '<button type="button" class="page-btn" data-act="pg-go" data-pg-key="' + esc(key) + '" data-page="' + (res.page - 1) + '"' + (res.page <= 1 ? ' disabled' : '') + '>&lsaquo;</button>';
    var from = Math.max(1, res.page - 2);
    var to = Math.min(res.totalPages, res.page + 2);
    for (var p = from; p <= to; p++) {
      btns += '<button type="button" class="page-btn' + (p === res.page ? ' active' : '') + '" data-act="pg-go" data-pg-key="' + esc(key) + '" data-page="' + p + '">' + p + '</button>';
    }
    btns += '<button type="button" class="page-btn" data-act="pg-go" data-pg-key="' + esc(key) + '" data-page="' + (res.page + 1) + '"' + (res.page >= res.totalPages ? ' disabled' : '') + '>&rsaquo;</button>';

    return '<div class="pagination-bar">' +
      '<span class="field-hint tabular">Menampilkan <strong>' + res.start + '</strong> sampai <strong>' + res.end + '</strong> dari <strong>' + res.total + '</strong> data</span>' +
      '<div class="page-buttons" role="navigation" aria-label="Paginasi">' + btns + '</div></div>';
  }

  function renderDokumenView(ctx) {
    var db = ctx.db;
    var isAdmin = db.user.peran === 'Admin';
    var tpls = db.dokumenTemplate || [];
    var res = paginate(db.dokumenResmi || [], ctx.ui, 'dokumen', function (d) {
      return d.no_dokumen + ' ' + d.nama_dokumen + ' ' + d.status + ' ' + d.kode_qr;
    });

    var html = '<div class="section-head">' +
      '<div><h1 class="page-title">Dokumen Akademik Resmi</h1>' +
      '<p class="page-sub">Penerbitan surat, kartu kendali bimbingan, dan berita acara berkop surat formal dengan QR ISO scannable serta SHA-256.</p></div>' +
      (isAdmin ? '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
        '<button type="button" class="btn btn-outline" data-act="open-de-tpl">' + svg('plus') + '<span>Template Google Docs</span></button>' +
        '<button type="button" class="btn btn-primary" data-act="open-de-buat">' + svg('file') + '<span>Buat Dokumen Resmi</span></button>' +
      '</div>' : '') +
      '</div>';

    if (isAdmin) {
      html += '<section class="card" aria-label="Daftar template dokumen">' +
        '<div class="section-head" style="margin-bottom:12px;">' +
        '<h2 style="font-size:15.5px;">Template Dokumen Aktif (' + tpls.length + ')</h2>' +
        '<span class="badge badge-blue">Placeholder {{FIELD | modifier}}</span></div>' +
        '<div class="grid-2">' +
        tpls.map(function (t) {
          var skema = Array.isArray(t.skema_field) ? t.skema_field : [];
          return '<div class="card card-compact" style="box-shadow:none;">' +
            '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">' +
            '<div><span class="badge badge-sky">' + esc(t.kode_surat) + ' | ' + esc(t.jenis_sumber) + '</span>' +
            '<h3 style="font-size:14.5px;margin-top:6px;">' + esc(t.nama_template) + '</h3>' +
            '<p class="field-hint" style="margin-top:4px;">' + skema.length + ' kolom formulir otomatis</p></div>' +
            '<button type="button" class="btn btn-sm btn-soft" data-act="open-de-buat" data-id="' + esc(t.id_template) + '">Pakai</button>' +
            '</div></div>';
        }).join('') + '</div></section>';
    }

    html += renderToolbar('dokumen', res.pg, 'Cari nomor dokumen, judul, atau kode QR...');
    if (res.total === 0) {
      return html + '<div class="state-box">' + svg('file') +
        '<h3>Belum ada dokumen resmi</h3>' +
        '<p>' + (isAdmin ? 'Pilih template di atas untuk menerbitkan surat keterangan atau berita acara ber-QR.' : 'Dokumen resmi berstatus TERBIT atas nama Anda akan tampil di sini.') + '</p></div>';
    }

    html += '<div class="table-wrap"><table class="table"><thead><tr>' +
      '<th>Nomor & Nama Dokumen</th><th>Status</th><th>Kode Verifikasi QR</th><th>Aksi</th>' +
      '</tr></thead><tbody>' +
      res.items.map(function (d) {
        var bCls = d.status === 'TERBIT' ? 'badge-green' : (d.status === 'BATAL' ? 'badge-red' : 'badge-yellow');
        return '<tr>' +
          '<td><div class="mono" style="font-size:12px;color:var(--text-muted);">' + esc(d.no_dokumen) + '</div>' +
          '<strong>' + esc(d.nama_dokumen) + '</strong>' +
          '<div class="field-hint">Dibuat: ' + esc(d.dibuat_pada) + (d.disetujui_pada ? (' | Disetujui: ' + esc(d.disetujui_pada)) : '') + '</div></td>' +
          '<td><span class="badge ' + bCls + '">' + esc(d.status) + '</span></td>' +
          '<td><span class="mono" style="font-size:12px;">' + esc(d.kode_qr) + '</span></td>' +
          '<td><div style="display:flex;flex-wrap:wrap;gap:6px;">' +
          '<button type="button" class="btn btn-sm btn-outline" data-act="de-cetak" data-id="' + esc(d.id_dokumen) + '">' + svg('printer') + '<span>PDF</span></button>' +
          '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-barcode" data-judul="' + esc(d.nama_dokumen) + '" data-kode="' + esc(d.no_dokumen) + '" data-sub="' + esc(d.status) + '" data-qr="' + esc(d.kode_qr) + '">' + svg('barcode') + '<span>Label</span></button>' +
          (d.file_pdf_url ? '<a class="btn btn-sm btn-soft" href="' + esc(d.file_pdf_url) + '" target="_blank" rel="noopener noreferrer">Drive</a>' : '') +
          (isAdmin && d.status === 'DRAF' ? '<button type="button" class="btn btn-sm btn-green" data-act="open-de-pin" data-id="' + esc(d.id_dokumen) + '">Setujui PIN</button>' : '') +
          (isAdmin && d.status !== 'BATAL' ? '<button type="button" class="btn btn-sm btn-danger" data-act="de-batal" data-id="' + esc(d.id_dokumen) + '">Batal</button>' : '') +
          '</div></td></tr>';
      }).join('') +
      '</tbody></table></div>' + renderPagination('dokumen', res);
    return html;
  }

  function renderLaporanView(ctx) {
    var db = ctx.db;
    var st = ctx.ui.laporan;
    var lap = st.data;
    var semuaBaris = (lap && lap.baris) ? lap.baris : [];
    var res = paginate(semuaBaris, ctx.ui, 'laporan', function (r) { return r.nim + ' ' + r.nama + ' ' + r.email; });

    var html = '<div class="section-head">' +
      '<div><h1 class="page-title">Laporan Statistik & Ekspor Periode Kustom</h1>' +
      '<p class="page-sub">Saring rekap kehadiran, nilai rubrik, bimbingan skripsi, dan poin gift; ekspor Excel atau PDF berkop surat formal (NIP ' + esc(db.pengaturan.nip) + ').</p></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
      '<button type="button" class="btn btn-green" data-act="lap-excel">' + svg('download') + '<span>Ekspor Excel (.xls)</span></button>' +
      '<button type="button" class="btn btn-primary" data-act="lap-pdf">' + svg('printer') + '<span>Cetak PDF Berkop</span></button>' +
      '</div></div>';

    html += '<form id="form-filter-laporan" class="card">' +
      '<div class="form-grid-3">' +
      '<div class="field"><label for="lap-dari">Dari Tanggal</label><input id="lap-dari" class="input" type="date" value="' + esc(st.dari) + '" required /></div>' +
      '<div class="field"><label for="lap-sampai">Sampai Tanggal</label><input id="lap-sampai" class="input" type="date" value="' + esc(st.sampai) + '" required /></div>' +
      '<div class="field"><label for="lap-mk">Mata Kuliah</label><select id="lap-mk" class="select">' +
      '<option value="Semua">Semua Mata Kuliah</option>' +
      (db.mataKuliah || []).map(function (mk) {
        return '<option value="' + esc(mk.id_mk) + '"' + (st.id_mk === mk.id_mk ? ' selected' : '') + '>' + esc(mk.kode_mk + ' - ' + mk.nama_mk) + '</option>';
      }).join('') + '</select></div></div>' +
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-top:14px;">' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
      '<button type="button" class="btn btn-sm btn-outline" data-act="lap-preset" data-preset="30hari">30 Hari Terakhir</button>' +
      '<button type="button" class="btn btn-sm btn-outline" data-act="lap-preset" data-preset="semester">1 Semester Penuh</button></div>' +
      '<button type="submit" class="btn btn-sm btn-primary">' + svg('refresh') + '<span>Terapkan Filter</span></button></div></form>';

    if (st.loading) return html + '<div class="card"><div class="skeleton-block" style="width:40%;margin-bottom:12px;"></div><div class="skeleton-block" style="height:120px;"></div></div>';
    if (st.error) return html + '<div class="state-box"><h3>Gagal memuat laporan</h3><p>' + esc(st.error) + '</p><button type="button" class="btn btn-primary" data-act="lap-muat">Coba Lagi</button></div>';
    if (semuaBaris.length === 0) return html + '<div class="state-box">' + svg('chart') + '<h3>Belum ada data pada rentang tanggal ini</h3><p>Perluas rentang tanggal atau pastikan presensi sudah tercatat.</p></div>';

    var avgHadir = Math.round(semuaBaris.reduce(function (a, r) { return a + r.pct_hadir; }, 0) / semuaBaris.length);
    var avgNilai = Math.round(semuaBaris.reduce(function (a, r) { return a + r.rata_nilai; }, 0) / semuaBaris.length);
    var totPoin = semuaBaris.reduce(function (a, r) { return a + r.poin_gift; }, 0);

    html += '<div class="stats-grid">' +
      '<div class="stat-card"><span class="stat-label">Jumlah Mahasiswa</span><span class="stat-val tabular">' + semuaBaris.length + '</span></div>' +
      '<div class="stat-card"><span class="stat-label">Rata-rata Kehadiran</span><span class="stat-val blue tabular">' + avgHadir + '%</span></div>' +
      '<div class="stat-card"><span class="stat-label">Rata-rata Nilai</span><span class="stat-val green tabular">' + avgNilai + '</span></div>' +
      '<div class="stat-card"><span class="stat-label">Akumulasi Poin Gift</span><span class="stat-val yellow tabular">' + totPoin + '</span></div></div>';

    html += renderToolbar('laporan', res.pg, 'Cari NIM atau nama mahasiswa di laporan...');
    html += '<section class="card" aria-label="Grafik perbandingan kehadiran dan nilai">' +
      '<div class="section-head" style="margin-bottom:14px;"><h2 style="font-size:15.5px;">Grafik Kehadiran & Rata-rata Nilai</h2>' +
      '<div style="display:flex;gap:8px;"><span class="badge badge-blue">Kehadiran (%)</span><span class="badge badge-green">Rata Nilai</span></div></div>' +
      '<div style="display:flex;flex-direction:column;gap:12px;">' +
      res.items.map(function (r) {
        return '<div><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:5px;">' +
          '<span>' + esc(r.nama) + ' <span class="mono field-hint">(' + esc(r.nim) + ')</span></span>' +
          '<span class="tabular">Hadir ' + r.pct_hadir + '% | Nilai ' + r.rata_nilai + '</span></div>' +
          '<div class="grid-2" style="gap:8px;">' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + Math.min(100, r.pct_hadir) + '%;"></div></div>' +
          '<div class="progress-track"><div class="progress-fill green" style="width:' + Math.min(100, r.rata_nilai) + '%;"></div></div>' +
          '</div></div>';
      }).join('') + '</div></section>';

    html += '<div class="table-wrap"><table class="table"><thead><tr>' +
      '<th>NIM</th><th>Nama Mahasiswa</th><th>Kehadiran</th><th>Rata Nilai</th><th>Bimbingan ACC</th><th>Poin Gift</th>' +
      '</tr></thead><tbody>' +
      res.items.map(function (r) {
        return '<tr><td class="mono">' + esc(r.nim) + '</td><td><strong>' + esc(r.nama) + '</strong></td>' +
          '<td class="tabular"><span class="badge badge-blue">' + r.pct_hadir + '% (' + r.hadir + '/' + r.total_sesi + ')</span></td>' +
          '<td class="tabular"><strong>' + r.rata_nilai + '</strong></td>' +
          '<td class="tabular">' + r.bimbingan_acc + ' / ' + r.total_bimbingan + '</td>' +
          '<td class="tabular"><span class="badge badge-yellow">' + r.poin_gift + ' Poin</span></td></tr>';
      }).join('') + '</tbody></table></div>' + renderPagination('laporan', res);
    return html;
  }

  function renderNotifCrmView(ctx) {
    var db = ctx.db;
    var crm = ctx.ui.crm.data;
    var tab = ctx.ui.crm.tab || 'matriks';

    var html = '<div class="section-head">' +
      '<div><h1 class="page-title">Notifikasi Email/WA, CRM & Template Struk</h1>' +
      '<p class="page-sub">Kelola pengingat H-1, bukti bimbingan HTML ke email Google terdaftar, kontak CRM, serta template thermal 58/80mm.</p></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
      '<button type="button" class="btn btn-yellow" data-act="crm-uji-reminder">' + svg('bell') + '<span>Uji Reminder H-1</span></button>' +
      '<button type="button" class="btn btn-primary" data-act="open-crm-kirim">' + svg('mail') + '<span>Kirim Pesan Manual</span></button>' +
      '</div></div>';

    html += '<div class="tabs" role="tablist">' +
      '<button type="button" role="tab" aria-selected="' + (tab === 'matriks') + '" class="tab-btn' + (tab === 'matriks' ? ' active' : '') + '" data-act="crm-tab" data-tab="matriks">Matriks & Antrean</button>' +
      '<button type="button" role="tab" aria-selected="' + (tab === 'kontak') + '" class="tab-btn' + (tab === 'kontak' ? ' active' : '') + '" data-act="crm-tab" data-tab="kontak">Kontak CRM & Opt-Out</button>' +
      '<button type="button" role="tab" aria-selected="' + (tab === 'struk') + '" class="tab-btn' + (tab === 'struk' ? ' active' : '') + '" data-act="crm-tab" data-tab="struk">Template Struk 58/80mm</button>' +
      '</div>';

    if (tab === 'struk') {
      var listTpl = db.strukTemplate || [];
      html += '<div class="grid-2">' +
        listTpl.map(function (t) {
          return '<form class="card form-struk-tpl" data-kode="' + esc(t.kode_template) + '">' +
            '<div class="section-head" style="margin-bottom:10px;">' +
            '<div><span class="badge badge-blue">' + esc(t.kode_template) + '</span>' +
            '<h3 style="font-size:15px;margin-top:6px;">' + esc(t.nama_template) + '</h3></div>' +
            '<select name="lebar_mm" class="select" style="width:auto;min-height:38px;" aria-label="Lebar kertas">' +
            '<option value="58"' + (Number(t.lebar_mm) === 58 ? ' selected' : '') + '>58 mm</option>' +
            '<option value="80"' + (Number(t.lebar_mm) === 80 ? ' selected' : '') + '>80 mm</option></select></div>' +
            '<div class="field"><label for="tpl-' + esc(t.kode_template) + '">Direktif ([C], [LR], [B], [BIG], [---], [===], [QR])</label>' +
            '<textarea id="tpl-' + esc(t.kode_template) + '" name="isi_template" class="textarea mono" rows="10" style="font-size:12px;">' + esc(t.isi_template) + '</textarea></div>' +
            '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">' +
            '<button type="button" class="btn btn-sm btn-outline" data-act="preview-struk-tpl" data-kode="' + esc(t.kode_template) + '">Pratinjau</button>' +
            '<button type="submit" class="btn btn-sm btn-primary">Simpan Template</button></div></form>';
        }).join('') + '</div>';
      return html;
    }

    if (ctx.ui.crm.loading) return html + '<div class="card"><div class="skeleton-block" style="width:35%;margin-bottom:10px;"></div><div class="skeleton-block" style="height:100px;"></div></div>';

    var setN = (crm && crm.pengaturan_notif) ? crm.pengaturan_notif : db.pengaturan;
    var matriks = setN.notif_matriks || {};
    var antrean = (crm && crm.antrean) ? crm.antrean : [];
    var remLog = (crm && crm.reminder_log) ? crm.reminder_log : [];
    var kontak = (crm && crm.kontak) ? crm.kontak : [];

    if (tab === 'kontak') {
      var resK = paginate(kontak, ctx.ui, 'crmKontak', function (k) { return k.nama + ' ' + k.email + ' ' + k.hp_62 + ' ' + k.peran; });
      html += renderToolbar('crmKontak', resK.pg, 'Cari nama, email, atau nomor WhatsApp...');
      html += '<div class="card"><div class="section-head" style="margin-bottom:12px;">' +
        '<div><h2 style="font-size:15.5px;">Buku Kontak CRM Mahasiswa & Orang Tua (' + resK.total + ')</h2></div>' +
        '<button type="button" class="btn btn-sm btn-soft" data-act="crm-sinkron">' + svg('refresh') + '<span>Sinkronkan dari Pengguna</span></button></div>' +
        (resK.total === 0 ? '<p class="field-hint">Belum ada kontak CRM.</p>' :
          '<div class="table-wrap"><table class="table"><thead><tr><th>Nama & Peran</th><th>Email</th><th>WhatsApp (62)</th><th>Opt-Out</th></tr></thead><tbody>' +
          resK.items.map(function (k) {
            return '<tr><td><strong>' + esc(k.nama) + '</strong><div><span class="badge badge-neutral">' + esc(k.peran) + '</span></div></td>' +
              '<td>' + esc(k.email) + '</td><td class="mono">' + esc(k.hp_62 || '-') + '</td>' +
              '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
              '<button type="button" class="btn btn-sm ' + (k.opt_out_email === 'YA' ? 'btn-danger' : 'btn-outline') + '" data-act="crm-opt" data-id="' + esc(k.id_kontak) + '" data-email="' + (k.opt_out_email !== 'YA') + '" data-wa="' + (k.opt_out_wa === 'YA') + '">Email: ' + (k.opt_out_email === 'YA' ? 'Berhenti' : 'Aktif') + '</button>' +
              '<button type="button" class="btn btn-sm ' + (k.opt_out_wa === 'YA' ? 'btn-danger' : 'btn-outline') + '" data-act="crm-opt" data-id="' + esc(k.id_kontak) + '" data-email="' + (k.opt_out_email === 'YA') + '" data-wa="' + (k.opt_out_wa !== 'YA') + '">WA: ' + (k.opt_out_wa === 'YA' ? 'Berhenti' : 'Aktif') + '</button></div></td></tr>';
          }).join('') + '</tbody></table></div>' + renderPagination('crmKontak', resK)) + '</div>';
      return html;
    }

    var daftarEvent = [
      { key: 'bimbingan_acc', label: 'Bukti & Arahan Bimbingan Skripsi (Mahasiswa + Orang Tua)' },
      { key: 'tugas_dinilai', label: 'Nilai Tugas & Rubrik Terbit' },
      { key: 'presensi_alpha', label: 'Pemberitahuan Alpha Kuliah (Mahasiswa + Orang Tua)' },
      { key: 'reminder_h1', label: 'Pengingat Tenggat Tugas H-1 & Rekap Dosen' },
      { key: 'antrean_dipanggil', label: 'Panggilan Giliran Antrean Bimbingan' },
      { key: 'klaim_hadiah', label: 'Persetujuan Penukaran Hadiah Poin' }
    ];

    html += '<form id="form-crm-matriks" class="card">' +
      '<div class="section-head" style="margin-bottom:14px;"><div><h2 style="font-size:15.5px;">Sakelar 2 Lapis & Matriks Event</h2>' +
      '<p class="field-hint">Token WA Fonnte: ' + (setN.fonnte_siap ? '<strong style="color:var(--brand-green-ink);">Terpasang</strong>' : 'Belum diisi (aturTokenFonnte di Apps Script)') + '</p></div>' +
      '<button type="submit" class="btn btn-sm btn-primary">Simpan Matriks</button></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:18px;margin-bottom:14px;padding:12px;border-radius:10px;background:var(--bg-subtle);">' +
      '<label style="display:inline-flex;align-items:center;gap:8px;font-weight:700;"><input type="checkbox" name="notif_email_aktif"' + (setN.notif_email_aktif ? ' checked' : '') + ' /> Aktifkan Email (MailApp)</label>' +
      '<label style="display:inline-flex;align-items:center;gap:8px;font-weight:700;"><input type="checkbox" name="notif_wa_aktif"' + (setN.notif_wa_aktif ? ' checked' : '') + ' /> Aktifkan WhatsApp (Fonnte)</label></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Peristiwa Akademik</th><th>Email</th><th>WhatsApp</th></tr></thead><tbody>' +
      daftarEvent.map(function (ev) {
        var cur = matriks[ev.key] || { email: true, wa: false };
        return '<tr><td>' + esc(ev.label) + '</td>' +
          '<td><input type="checkbox" name="ev_email_' + ev.key + '"' + (cur.email ? ' checked' : '') + ' /></td>' +
          '<td><input type="checkbox" name="ev_wa_' + ev.key + '"' + (cur.wa ? ' checked' : '') + ' /></td></tr>';
      }).join('') + '</tbody></table></div></form>';

    var resAnt = paginate(antrean, ctx.ui, 'antrianNotif', function (a) { return a.subjek + ' ' + a.tujuan + ' ' + a.status + ' ' + a.saluran; });
    html += renderToolbar('antrianNotif', resAnt.pg, 'Cari antrean notifikasi...') +
      '<div class="grid-2">' +
      '<section class="card"><div class="section-head" style="margin-bottom:10px;"><h2 style="font-size:15px;">Antrean Notifikasi (' + resAnt.total + ')</h2>' +
      '<button type="button" class="btn btn-sm btn-soft" data-act="crm-proses-antrean">Proses Sekarang</button></div>' +
      (resAnt.total === 0 ? '<p class="field-hint">Antrean kosong.</p>' :
        '<div style="display:flex;flex-direction:column;gap:8px;">' + resAnt.items.map(function (a) {
          var bc = a.status === 'TERKIRIM' ? 'badge-green' : (a.status === 'GAGAL' ? 'badge-red' : 'badge-yellow');
          return '<div style="padding:10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-canvas);">' +
            '<div style="display:flex;justify-content:space-between;gap:8px;"><strong>' + esc(a.subjek) + '</strong><span class="badge ' + bc + '">' + esc(a.status) + '</span></div>' +
            '<div class="field-hint">' + esc(a.saluran) + ' ke ' + esc(a.tujuan) + ' | ' + esc(a.dibuat_pada) + '</div></div>';
        }).join('') + '</div>' + renderPagination('antrianNotif', resAnt)) + '</section>' +
      '<section class="card"><h2 style="font-size:15px;margin-bottom:10px;">Log Pengingat H-1 (' + remLog.length + ')</h2>' +
      (remLog.length === 0 ? '<p class="field-hint">Belum ada log pengingat harian.</p>' :
        '<div style="display:flex;flex-direction:column;gap:8px;">' + remLog.slice(0, 10).map(function (r) {
          return '<div style="padding:10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-canvas);">' +
            '<div style="display:flex;justify-content:space-between;gap:8px;"><strong>' + esc(r.tipe) + '</strong><span class="badge badge-blue">' + esc(r.tanggal) + '</span></div>' +
            '<div class="field-hint">' + esc(r.id_ref) + ' | ' + esc(r.status) + ' (' + esc(r.waktu_kirim) + ')</div></div>';
        }).join('') + '</div>') + '</section></div>';
    return html;
  }

  function renderAdminView(ctx) {
    var db = ctx.db;
    var tab = ctx.ui.adminTab || 'situs';
    var set = db.pengaturan;

    var html = '<div class="section-head">' +
      '<div><h1 class="page-title">Pengaturan Situs, Kustomisasi, Pengguna & Log Aktivitas</h1>' +
      '<p class="page-sub">Kelola Google OAuth, NIP dosen, warna tema, gambar banner/kartu, Kop Surat PDF, Pop-Up pengumuman, impor CSV, serta jejak audit situs.</p></div></div>';

    var tabs = [
      { id: 'situs', label: 'Identitas, NIP & OAuth' },
      { id: 'tampilan', label: 'Tema, Banner & Kop' },
      { id: 'popup', label: 'Pop-Up Pengumuman' },
      { id: 'pengguna', label: 'Pengguna & Impor CSV (' + db.pengguna.length + ')' },
      { id: 'mk', label: 'Mata Kuliah (' + db.mataKuliah.length + ')' },
      { id: 'aktivitas', label: 'Activity Log & Migrasi' }
    ];
    html += '<div class="tabs" role="tablist">' +
      tabs.map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (tab === t.id) + '" class="tab-btn' + (tab === t.id ? ' active' : '') + '" data-act="admin-tab" data-tab="' + t.id + '">' + esc(t.label) + '</button>';
      }).join('') + '</div>';

    if (tab === 'situs') {
      html += '<form id="form-pengaturan-situs" class="card">' +
        '<h2 style="font-size:15.5px;margin-bottom:14px;">Identitas Situs, NIP Dosen, Klasifikasi Bimbingan & Google OAuth 2.0</h2>' +
        '<div class="form-grid">' +
        '<div class="field"><label for="set-short">Nama Singkat LMS</label><input id="set-short" name="nama_lms" class="input" value="' + esc(set.nama_lms) + '" required /></div>' +
        '<div class="field"><label for="set-judul">Judul Lengkap LMS</label><input id="set-judul" name="judul_lengkap" class="input" value="' + esc(set.judul_lengkap) + '" required /></div>' +
        '<div class="field"><label for="set-sem">Semester Aktif</label><select id="set-sem" name="semester_aktif" class="select">' +
        '<option value="Semester Ganjil"' + (set.semester_aktif === 'Semester Ganjil' ? ' selected' : '') + '>Semester Ganjil</option>' +
        '<option value="Semester Genap"' + (set.semester_aktif === 'Semester Genap' ? ' selected' : '') + '>Semester Genap</option></select></div>' +
        '<div class="field"><label for="set-ta">Tahun Akademik</label><input id="set-ta" name="tahun_akademik" class="input" value="' + esc(set.tahun_akademik) + '" required /></div>' +
        '<div class="field"><label for="set-dosen">Nama Dosen Pengampu</label><input id="set-dosen" name="nama_dosen" class="input" value="' + esc(set.nama_dosen) + '" required /></div>' +
        '<div class="field"><label for="set-nip">NIP Dosen</label><input id="set-nip" name="nip" class="input mono" value="' + esc(set.nip || '199801082025051002') + '" required /></div>' +
        '<div class="field"><label for="set-email">Email Dosen</label><input id="set-email" name="email_dosen" type="email" class="input" value="' + esc(set.email_dosen) + '" /></div>' +
        '<div class="field"><label for="set-wa">No. WhatsApp Dosen</label><input id="set-wa" name="wa_dosen" class="input mono" value="' + esc(set.wa_dosen) + '" /></div>' +
        '<div class="field field-full"><label for="set-inst">Program Studi / Institusi</label><input id="set-inst" name="institusi" class="input" value="' + esc(set.institusi) + '" /></div>' +
        '<div class="field field-full"><label for="set-site">URL Publik Web App (untuk Tautan QR Verifikasi Publik)</label><input id="set-site" name="site_url" type="url" class="input mono" value="' + esc(set.site_url || '') + '" placeholder="https://alpinjolala.github.io/dev-lms-alfin-ramadhan/" /></div>' +
        '<div class="field field-full"><label for="set-gcid">Google OAuth 2.0 Client ID (Google Identity Services)</label><input id="set-gcid" name="google_client_id" class="input mono" value="' + esc(set.google_client_id || '') + '" placeholder="1234567890-xxxx.apps.googleusercontent.com" />' +
        '<span class="field-hint">Isi Client ID dari Google Cloud Console (Authorized JavaScript origin = URL GitHub Pages Anda) agar tombol Masuk dengan Google aktif.</span></div>' +
        '<div class="field"><label for="set-fmtbim">Klasifikasi Penomoran Bukti Bimbingan</label><input id="set-fmtbim" name="format_nomor_bimbingan" class="input mono" value="' + esc(set.format_nomor_bimbingan || 'BMB/IPII/{ROM}/{YYYY}/{SEQ}') + '" />' +
        '<span class="field-hint">Token tersedia: {ROM} bulan romawi, {MM}, {YYYY}, {SEQ} nomor urut 4 digit.</span></div>' +
        '<div class="field"><label for="set-kurs">Nilai Tukar 1 Poin (Rupiah)</label><input id="set-kurs" name="kurs_rupiah_per_poin" type="number" min="10" class="input tabular" value="' + esc(set.kurs_rupiah_per_poin || 100) + '" />' +
        '<span class="field-hint">Minimal deposit kas apresiasi ditetapkan minimal Rp1.000.000.</span></div>' +
        '</div>' +
        '<div style="display:flex;justify-content:flex-end;margin-top:16px;"><button type="submit" class="btn btn-primary">Simpan Pengaturan Situs</button></div></form>';
      return html;
    }

    if (tab === 'tampilan') {
      html += '<form id="form-tampilan-situs" class="card">' +
        '<h2 style="font-size:15.5px;margin-bottom:14px;">Kustomisasi Tema, Favicon, Banner Halaman Depan, Kartu Digital & Kop Surat PDF</h2>' +
        '<div class="form-grid">' +
        '<div class="field"><label for="tm-pri">Warna Tema Primer</label><input id="tm-pri" name="tema_primer" type="color" class="input" style="padding:4px;height:44px;" value="' + esc(set.tema_primer || '#1A64EB') + '" /></div>' +
        '<div class="field"><label for="tm-aks">Warna Aksen (Gift / Highlight)</label><input id="tm-aks" name="tema_aksen" type="color" class="input" style="padding:4px;height:44px;" value="' + esc(set.tema_aksen || '#6D28D9') + '" /></div>' +
        '<div class="field"><label for="tm-logo">URL Logo Situs / Sidebar</label><input id="tm-logo" name="logo_url" class="input" value="' + esc(set.logo_url || '') + '" placeholder="https://... (atau Google Drive link)" /></div>' +
        '<div class="field"><label for="tm-fav">URL Favicon Browser</label><input id="tm-fav" name="favicon_url" class="input" value="' + esc(set.favicon_url || '') + '" placeholder="https://.../favicon.png" /></div>' +
        '<div class="field field-full"><label for="tm-ban">URL Gambar Banner Utama Dashboard</label><input id="tm-ban" name="banner_depan_url" class="input" value="' + esc(set.banner_depan_url || '') + '" placeholder="https://... (rekomendasi rasio 21:7 Desktop / 1600x540px)" />' +
        '<span class="field-hint">Standar responsif otomatis: Desktop rasio 21:7 (min-height 220px), Tablet 16:6 (196px), HP 16:9 (180px) dengan overlay kontras otomatis.</span></div>' +
        '<div class="field field-full"><label for="tm-lbg">URL Gambar Latar Halaman Login (Frontoffice)</label><input id="tm-lbg" name="login_bg_url" class="input" value="' + esc(set.login_bg_url || '') + '" placeholder="https://... (overlay otomatis konsisten di mode terang & gelap)" /></div>' +
        '<div class="field"><label for="tm-klogo">URL Logo Khusus Kartu Digital</label><input id="tm-klogo" name="kartu_logo_url" class="input" value="' + esc(set.kartu_logo_url || '') + '" placeholder="Kosongkan untuk pakai logo utama" /></div>' +
        '<div class="field"><label for="tm-kbg">URL Gambar Latar Kartu Digital Mahasiswa</label><input id="tm-kbg" name="kartu_bg_url" class="input" value="' + esc(set.kartu_bg_url || '') + '" placeholder="https://... (opsional)" /></div>' +
        '</div>' +
        '<h3 style="font-size:14.5px;margin:18px 0 10px;padding-top:14px;border-top:1px solid var(--border-subtle);">Kop Surat Formal Laporan PDF & Kartu Bimbingan</h3>' +
        '<div class="form-grid">' +
        '<div class="field"><label for="kop-i">Baris 1 (Institusi / Universitas)</label><input id="kop-i" name="kop_institusi" class="input" value="' + esc(set.kop_institusi || '') + '" /></div>' +
        '<div class="field"><label for="kop-f">Baris 2 (Fakultas / Unit)</label><input id="kop-f" name="kop_fakultas" class="input" value="' + esc(set.kop_fakultas || '') + '" /></div>' +
        '<div class="field"><label for="kop-p">Baris 3 (Program Studi)</label><input id="kop-p" name="kop_prodi" class="input" value="' + esc(set.kop_prodi || '') + '" /></div>' +
        '<div class="field"><label for="kop-l">URL Logo Kop Surat</label><input id="kop-l" name="kop_logo_url" class="input" value="' + esc(set.kop_logo_url || '') + '" /></div>' +
        '<div class="field field-full"><label for="kop-a">Alamat & Kontak Kop Surat</label><input id="kop-a" name="kop_alamat" class="input" value="' + esc(set.kop_alamat || '') + '" /></div>' +
        '</div>' +
        '<div style="display:flex;justify-content:flex-end;margin-top:16px;"><button type="submit" class="btn btn-primary">Simpan Kustomisasi Visual & Kop Surat</button></div></form>';
      return html;
    }

    if (tab === 'popup') {
      var pf = set.popup_front || {};
      var pb = set.popup_back || {};
      var blok = function (prefix, judulBlok, pObj) {
        return '<div class="card card-compact" style="box-shadow:none;">' +
          '<div class="section-head" style="margin-bottom:10px;"><h3 style="font-size:15px;">' + judulBlok + '</h3>' +
          '<button type="button" class="btn btn-sm btn-outline" data-act="preview-popup" data-scope="' + prefix + '">' + svg('eye') + '<span>Pratinjau Langsung</span></button></div>' +
          '<div class="form-grid">' +
          '<div class="field"><label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" name="' + prefix + '_aktif"' + (pObj.aktif ? ' checked' : '') + ' /> Aktifkan Pop-Up (On/Off)</label></div>' +
          '<div class="field"><label for="' + prefix + '-mode">Mode Tampilan</label><select id="' + prefix + '-mode" name="' + prefix + '_mode" class="select">' +
          '<option value="gambar_teks"' + (pObj.mode !== 'gambar_saja' ? ' selected' : '') + '>Gambar & Tulisan</option>' +
          '<option value="gambar_saja"' + (pObj.mode === 'gambar_saja' ? ' selected' : '') + '>Gambar Saja</option></select></div>' +
          '<div class="field field-full"><label for="' + prefix + '-judul">Judul Pengumuman</label><input id="' + prefix + '-judul" name="' + prefix + '_judul" class="input" value="' + esc(pObj.judul || '') + '" /></div>' +
          '<div class="field field-full"><label for="' + prefix + '-isi">Isi Pesan</label><textarea id="' + prefix + '-isi" name="' + prefix + '_isi" class="textarea">' + esc(pObj.isi || '') + '</textarea></div>' +
          '<div class="field field-full"><label for="' + prefix + '-img">URL Gambar Banner Pop-Up</label><input id="' + prefix + '-img" name="' + prefix + '_gambar_url" class="input" value="' + esc(pObj.gambar_url || '') + '" placeholder="https://..." /></div>' +
          '<div class="field"><label for="' + prefix + '-ctal">Label Tombol CTA (opsional)</label><input id="' + prefix + '-ctal" name="' + prefix + '_cta_label" class="input" value="' + esc(pObj.cta_label || '') + '" placeholder="Mis. Lihat Jadwal" /></div>' +
          '<div class="field"><label for="' + prefix + '-ctau">Tautan CTA (opsional)</label><input id="' + prefix + '-ctau" name="' + prefix + '_cta_url" class="input" value="' + esc(pObj.cta_url || '') + '" placeholder="https://... atau #/tugas" /></div>' +
          '</div></div>';
      };
      html += '<form id="form-popup-settings" class="card">' +
        '<div class="section-head" style="margin-bottom:14px;"><div><h2 style="font-size:15.5px;">Pengaturan Pop-Up Pengumuman Terpisah</h2>' +
        '<p class="field-hint">Frontoffice tampil di halaman depan/login, Backoffice tampil saat pengguna masuk dashboard.</p></div>' +
        '<button type="submit" class="btn btn-primary">Simpan Pengaturan Pop-Up</button></div>' +
        '<div class="grid-2">' + blok('pf', 'Pop-Up Frontoffice (Halaman Depan)', pf) + blok('pb', 'Pop-Up Backoffice (Dashboard)', pb) + '</div></form>';
      return html;
    }

    if (tab === 'pengguna') {
      var resU = paginate(db.pengguna, ctx.ui, 'pengguna', function (u) { return u.nama_lengkap + ' ' + u.username + ' ' + u.nim_nidn + ' ' + u.email + ' ' + u.peran; });
      html += renderToolbar('pengguna', resU.pg, 'Cari nama, NIM, username, email, atau peran...');
      html += '<div class="card"><div class="section-head" style="margin-bottom:14px;">' +
        '<h2 style="font-size:15.5px;">Daftar Akun Pengguna (' + resU.total + ')</h2>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
        '<button type="button" class="btn btn-sm btn-outline" data-act="open-impor-csv">' + svg('upload') + '<span>Impor Massal CSV/Excel</span></button>' +
        '<button type="button" class="btn btn-sm btn-primary" data-act="open-user-form">' + svg('plus') + '<span>Tambah Pengguna</span></button></div></div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Nama & Username</th><th>NIM / NIP</th><th>Peran</th><th>Kontak</th><th>Aksi</th></tr></thead><tbody>' +
        resU.items.map(function (u) {
          var badge = u.peran === 'Admin' ? 'badge-blue' : (u.peran === 'Mahasiswa' ? 'badge-green' : 'badge-yellow');
          var anak = u.id_mahasiswa_terkait ? db.pengguna.find(function (m) { return m.id_user === u.id_mahasiswa_terkait; }) : null;
          return '<tr><td><strong>' + esc(u.nama_lengkap) + '</strong><div class="field-hint mono">' + esc(u.username) + (anak ? (' | Wali dari ' + esc(anak.nama_lengkap)) : '') + '</div></td>' +
            '<td class="mono">' + esc(u.nim_nidn) + '</td>' +
            '<td><span class="badge ' + badge + '">' + esc(u.peran) + '</span></td>' +
            '<td><div>' + esc(u.email) + '</div><div class="field-hint mono">' + esc(u.no_hp || '-') + '</div></td>' +
            '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            (u.peran === 'Mahasiswa' ? '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-barcode" data-judul="' + esc(u.nama_lengkap) + '" data-kode="' + esc(u.nim_nidn) + '" data-sub="Kartu Mahasiswa" data-qr="' + esc(u.kode_qr_kartu || ('KDM-' + u.nim_nidn)) + '">' + svg('barcode') + '<span>Code128</span></button>' : '') +
            '<button type="button" class="btn btn-sm btn-outline" data-act="open-user-form" data-id="' + esc(u.id_user) + '">Edit</button>' +
            (u.id_user !== db.user.id_user ? '<button type="button" class="btn btn-sm btn-danger" data-act="hapus-user" data-id="' + esc(u.id_user) + '">Hapus</button>' : '') +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>' + renderPagination('pengguna', resU) + '</div>';
      return html;
    }

    if (tab === 'mk') {
      var resMk = paginate(db.mataKuliah, ctx.ui, 'mk', function (m) { return m.kode_mk + ' ' + m.nama_mk + ' ' + m.ruang + ' ' + m.deskripsi; });
      html += renderToolbar('mk', resMk.pg, 'Cari kode, nama mata kuliah, atau ruang...');
      html += '<div class="card"><div class="section-head" style="margin-bottom:14px;">' +
        '<h2 style="font-size:15.5px;">Daftar Mata Kuliah Diampu (' + resMk.total + ')</h2>' +
        '<button type="button" class="btn btn-sm btn-primary" data-act="open-mk-form">' + svg('plus') + '<span>Tambah Mata Kuliah</span></button></div>' +
        '<div class="grid-2">' + resMk.items.map(function (mk, idx) {
          var jmlMhs = db.pesertaKuliah.filter(function (p) { return p.id_mk === mk.id_mk; }).length;
          return '<div class="card card-compact course-card accent-' + ((idx % 3) + 1) + '" style="box-shadow:none;">' +
            '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">' +
            '<div><span class="badge badge-blue">' + esc(mk.kode_mk) + ' | ' + esc(mk.sks) + ' SKS</span>' +
            '<h3 style="font-size:15px;margin-top:6px;">' + esc(mk.nama_mk) + '</h3>' +
            '<p class="field-hint" style="margin-top:3px;">' + esc(mk.hari_jam) + ' | ' + esc(mk.ruang) + ' | ' + jmlMhs + ' peserta</p>' +
            '<p style="font-size:13px;color:var(--text-sub);margin-top:6px;">' + esc(mk.deskripsi) + '</p></div>' +
            '<div style="display:flex;gap:6px;flex-shrink:0;">' +
            '<button type="button" class="btn btn-sm btn-outline" data-act="open-mk-form" data-id="' + esc(mk.id_mk) + '">Edit</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-act="hapus-mk" data-id="' + esc(mk.id_mk) + '">Hapus</button></div></div></div>';
        }).join('') + '</div>' + renderPagination('mk', resMk) + '</div>';
      return html;
    }

    // Tab Activity Log & Migrasi DB (#8)
    var logs = db.activityLog || [];
    var resLog = paginate(logs, ctx.ui, 'activityLog', function (l) {
      return l.waktu + ' ' + l.nama_user + ' ' + l.peran + ' ' + l.aksi + ' ' + l.modul + ' ' + l.ringkasan;
    });
    var mig = ctx.ui.migrasi;

    html += renderToolbar('activityLog', resLog.pg, 'Cari pengguna, aksi, modul, atau perubahan situs...') +
      '<section class="card"><div class="section-head" style="margin-bottom:12px;">' +
      '<div><h2 style="font-size:15.5px;">Track Activity Log & Audit Perubahan Situs (' + resLog.total + ')</h2>' +
      '<p class="field-hint">Mencatat seluruh login, perubahan pengaturan situs, penilaian, deposit kas poin, dan aksi penting lainnya.</p></div>' +
      '<button type="button" class="btn btn-sm btn-outline" data-act="refresh-data">' + svg('refresh') + '<span>Segarkan Log</span></button></div>' +
      (resLog.total === 0 ? '<p class="field-hint">Belum ada catatan aktivitas.</p>' :
        '<div class="table-wrap"><table class="table"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Modul & Aksi</th><th>Ringkasan Perubahan</th></tr></thead><tbody>' +
        resLog.items.map(function (l) {
          return '<tr><td class="mono" style="white-space:nowrap;font-size:12px;">' + esc(l.waktu) + '</td>' +
            '<td><strong>' + esc(l.nama_user) + '</strong><div><span class="badge badge-neutral">' + esc(l.peran) + '</span></div></td>' +
            '<td><span class="badge badge-blue">' + esc(l.modul) + '</span><div class="mono field-hint" style="font-size:11px;margin-top:2px;">' + esc(l.aksi) + '</div></td>' +
            '<td>' + esc(l.ringkasan) + '</td></tr>';
        }).join('') + '</tbody></table></div>' + renderPagination('activityLog', resLog)) + '</section>';

    html += '<section class="card"><h2 style="font-size:15.5px;margin-bottom:6px;">Migrasi & Delta-Sync Spreadsheet Lama</h2>' +
      '<p class="page-sub" style="margin-bottom:14px;">Spreadsheet lama hanya dibaca secara read-only tanpa mengubah satu sel pun.</p>' +
      '<form id="form-migrasi" style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;">' +
      '<div class="field" style="flex:1;min-width:240px;"><label for="mig-id">URL atau ID Spreadsheet Lama</label>' +
      '<input id="mig-id" class="input mono" placeholder="https://docs.google.com/spreadsheets/d/..." value="' + esc(mig.idLama) + '" required /></div>' +
      '<button type="submit" class="btn btn-outline">' + svg('search') + '<span>Pindai (Dry-Run)</span></button>' +
      '<button type="button" class="btn btn-primary" data-act="mig-jalankan">' + svg('database') + '<span>Jalankan Delta-Sync</span></button></form>' +
      (mig.hasil ? '<div style="margin-top:14px;"><p style="font-weight:700;margin-bottom:8px;">Hasil ' + esc(mig.hasil.mode) + ': ' + esc(mig.hasil.nama_spreadsheet_lama) + '</p>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Sheet</th><th>Info</th></tr></thead><tbody>' +
        (mig.hasil.ringkasan || mig.hasil.laporan || []).map(function (it) {
          var d = it.baris_sumber !== undefined ? ('Sumber: ' + it.baris_sumber + ' | Baru: ' + it.baris_baru + ' | Update: ' + it.baris_update) : ('Disisip: ' + it.disisip + ' | Diperbarui: ' + it.diperbarui);
          return '<tr><td class="mono">' + esc(it.sheet) + '</td><td>' + esc(d) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>' : '') + '</section>';
    return html;
  }

  function renderProfilView(ctx) {
    var u = ctx.db.user;
    var foto = u.foto_url || window.LMS_IKON.avatarInisial(u.nama_lengkap, u.peran);
    var tema = document.documentElement.getAttribute('data-theme') || 'light';

    return '<div class="section-head"><div><h1 class="page-title">Profil Pribadi & Preferensi</h1>' +
      '<p class="page-sub">Perbarui foto Kartu Digital, email untuk login Google OAuth 2.0 & notifikasi otomatis, nomor WhatsApp, serta sandi.</p></div></div>' +
      '<form id="form-profil-saya" class="card" style="max-width:720px;">' +
      '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;margin-bottom:18px;">' +
      '<img id="profil-foto-prev" src="' + foto + '" width="68" height="68" alt="Foto profil ' + esc(u.nama_lengkap) + '" class="avatar-lg" />' +
      '<div><label for="profil-foto-file" class="btn btn-sm btn-soft" style="display:inline-flex;">Ganti Foto Profil</label>' +
      '<input id="profil-foto-file" type="file" accept="image/*" class="sr-only" />' +
      '<p class="field-hint" style="margin-top:6px;">Foto ini otomatis tampil pada Kartu Digital Mahasiswa (JPG/PNG, maks 2MB).</p></div></div>' +
      '<div class="form-grid">' +
      '<div class="field"><label for="prof-nama">Nama Lengkap</label><input id="prof-nama" name="nama_lengkap" class="input" value="' + esc(u.nama_lengkap) + '" required /></div>' +
      '<div class="field"><label for="prof-nim">' + (u.peran === 'Admin' ? 'NIP Dosen' : 'NIM / Identitas') + '</label><input id="prof-nim" class="input mono" value="' + esc(u.nim_nidn) + '" disabled /></div>' +
      '<div class="field"><label for="prof-email">Email Aktif (Google OAuth & Notifikasi)</label><input id="prof-email" name="email" type="email" class="input" value="' + esc(u.email) + '" required /></div>' +
      '<div class="field"><label for="prof-hp">No. HP / WhatsApp</label><input id="prof-hp" name="no_hp" class="input mono" value="' + esc(u.no_hp || '') + '" placeholder="08..." /></div>' +
      (u.peran === 'Mahasiswa' ? '<div class="field field-full"><label for="prof-skripsi">Judul Skripsi / Tugas Akhir</label><input id="prof-skripsi" name="judul_skripsi" class="input" value="' + esc(u.judul_skripsi || '') + '" placeholder="Tuliskan rencana atau judul skripsi Anda" /></div>' : '') +
      '<div class="field field-full"><label for="prof-sandi">Sandi / PIN Baru (kosongkan jika tidak diganti)</label><input id="prof-sandi" name="sandi_baru" type="password" class="input" placeholder="Minimal 4 karakter" autocomplete="new-password" /></div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-top:18px;padding-top:14px;border-top:1px solid var(--border-subtle);">' +
      '<button type="button" class="btn btn-outline" data-act="toggle-theme">' + svg(tema === 'dark' ? 'sun' : 'moon') + '<span>Mode Tampilan: ' + (tema === 'dark' ? 'Gelap' : 'Terang') + '</span></button>' +
      '<button type="submit" class="btn btn-primary">Simpan Perubahan Profil</button></div></form>';
  }

  return {
    formatRp: formatRp,
    paginate: paginate,
    renderToolbar: renderToolbar,
    renderPagination: renderPagination,
    renderDokumenView: renderDokumenView,
    renderLaporanView: renderLaporanView,
    renderNotifCrmView: renderNotifCrmView,
    renderAdminView: renderAdminView,
    renderProfilView: renderProfilView
  };
})();
