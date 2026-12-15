// Kontroler SPA utama LMS Muhammad Alfin Ramadhan, S.IP., M.A. (v2.1.0).
// Mendukung Google OAuth 2.0, Landing Page Verifikasi Publik QR ISO, riwayat navigasi Back/Forward,
// Pop-Up Pengumuman Frontoffice/Backoffice, slider sidebar, paginasi di semua modul, dan kas deposit poin.

(function () {
  var API = window.LMS_API;
  var IKON = window.LMS_IKON;
  var QR = window.LMS_QR;
  var PRINTER = window.LMS_PRINTER;
  var EXPORTER = window.LMS_EXPORT;
  var EXTRA = window.LMS_VIEWS_EXTRA;

  var state = {
    db: null,
    publik: null,
    bootError: '',
    loadingBoot: false,
    route: 'dashboard',
    histStack: ['dashboard'],
    histIdx: 0,
    search: '',
    authTab: 'login',
    verifikasiLanding: false,
    verifikasiHasil: null,
    verifikasiKode: '',
    drawerOpen: false,
    sidebarCollapsed: false,
    lastFocusedEl: null,
    pendingPhotoDataUrl: null,
    pendingUploadDataUrl: null,
    pendingUploadName: '',
    popupFrontShown: false,
    popupBackShown: false,
    ui: {
      pg: {},
      sumberKat: 'Semua',
      sumberMk: 'Semua',
      presensiMk: '',
      presensiPertemuan: 1,
      presensiTanggal: new Date().toISOString().slice(0, 10),
      bimbinganTab: 'riwayat',
      adminTab: 'situs',
      cardStudentId: '',
      laporan: {
        dari: new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10),
        sampai: new Date().toISOString().slice(0, 10),
        id_mk: 'Semua',
        loading: false,
        error: '',
        data: null
      },
      crm: { tab: 'matriks', loading: false, data: null },
      migrasi: { idLama: '', hasil: null }
    }
  };

  try {
    state.sidebarCollapsed = localStorage.getItem('lms_alfin_sb_col') === '1';
  } catch (e) {}

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svg(nama, cls) {
    return IKON.svg(nama, cls);
  }

  function toast(pesan, tipe) {
    var box = document.getElementById('toast-region');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (tipe || 'info');
    el.setAttribute('role', 'status');
    el.textContent = pesan;
    box.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3600);
  }

  function terapkanTemaDanFavicon(cfg) {
    if (!cfg) return;
    var root = document.documentElement;
    if (cfg.tema_primer && /^#[0-9a-fA-F]{6}$/.test(cfg.tema_primer)) {
      root.style.setProperty('--brand-blue', cfg.tema_primer);
      root.style.setProperty('--focus-ring', cfg.tema_primer);
    }
    if (cfg.tema_aksen && /^#[0-9a-fA-F]{6}$/.test(cfg.tema_aksen)) {
      root.style.setProperty('--brand-accent', cfg.tema_aksen);
    }
    if (cfg.favicon_url) {
      var fav = document.getElementById('dynamic-favicon');
      if (fav) fav.setAttribute('href', cfg.favicon_url);
    }
    if (cfg.judul_lengkap) document.title = cfg.judul_lengkap;
  }

  function getUserById(id) {
    if (!state.db) return null;
    return (state.db.pengguna || []).find(function (u) { return u.id_user === id; }) || null;
  }

  function getCourseById(id) {
    if (!state.db) return { kode_mk: '-', nama_mk: 'Umum', sks: 0 };
    return (state.db.mataKuliah || []).find(function (m) { return m.id_mk === id; }) || { kode_mk: '-', nama_mk: 'Umum', sks: 0 };
  }

  function getTargetStudent() {
    if (!state.db || !state.db.user) return null;
    var u = state.db.user;
    if (u.peran === 'OrangTua') {
      return getUserById(u.id_mahasiswa_terkait) || (state.db.pengguna || []).find(function (x) { return x.peran === 'Mahasiswa'; }) || u;
    }
    if (u.peran === 'Mahasiswa') return u;
    return (state.db.pengguna || []).find(function (x) { return x.peran === 'Mahasiswa'; }) || u;
  }

  function getStudentCourses(studentId) {
    if (!state.db) return [];
    var rels = (state.db.pesertaKuliah || []).filter(function (p) { return p.id_mahasiswa === studentId; });
    if (rels.length === 0) return state.db.mataKuliah || [];
    return rels.map(function (r) { return getCourseById(r.id_mk); });
  }

  function hitungStatPresensi(studentId) {
    var recs = (state.db.presensi || []).filter(function (p) { return p.id_mahasiswa === studentId; });
    var hadir = recs.filter(function (p) { return p.status === 'Hadir'; }).length;
    var izinSakit = recs.filter(function (p) { return p.status === 'Izin' || p.status === 'Sakit'; }).length;
    var alpha = recs.filter(function (p) { return p.status === 'Alpha'; }).length;
    var pct = recs.length > 0 ? Math.round((hadir / recs.length) * 100) : 0;
    return { recs: recs, hadir: hadir, izinSakit: izinSakit, alpha: alpha, total: recs.length, pct: pct };
  }

  function getBatasEfektif(tugas, studentId) {
    var disp = (state.db.dispensasi || []).find(function (d) { return d.id_tugas === tugas.id_tugas && d.id_mahasiswa === studentId; });
    return disp ? { tanggal: disp.batas_baru, dispensasi: disp } : { tanggal: tugas.batas_waktu, dispensasi: null };
  }

  function bukaModal(judul, htmlBody) {
    state.lastFocusedEl = document.activeElement;
    var root = document.getElementById('modal-root');
    document.getElementById('modal-title').textContent = judul;
    document.getElementById('modal-body').innerHTML = htmlBody;
    document.getElementById('modal-close-btn').innerHTML = svg('close');
    root.classList.remove('hidden');
    var panel = root.querySelector('.modal-panel');
    if (panel) panel.focus();
  }

  function tutupModal() {
    var root = document.getElementById('modal-root');
    if (!root || root.classList.contains('hidden')) return;
    root.classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') state.lastFocusedEl.focus();
  }

  function tampilkanPopupPengumuman(pop, paksa) {
    if (!pop) return;
    if (!paksa && !pop.aktif) return;
    var gambarOnly = pop.mode === 'gambar_saja';
    var imgHtml = pop.gambar_url ? '<img src="' + esc(pop.gambar_url) + '" width="580" height="300" alt="Pengumuman" class="popup-img" />' : '';
    var teksHtml = gambarOnly ? '' : ('<div style="margin-top:12px;"><h3 style="font-size:17px;">' + esc(pop.judul || 'Pengumuman') + '</h3>' +
      '<p style="font-size:14px;color:var(--text-sub);margin-top:6px;white-space:pre-line;">' + esc(pop.isi || '') + '</p></div>');
    var ctaHtml = (pop.cta_label && pop.cta_url)
      ? (pop.cta_url.indexOf('#/') === 0
        ? '<button type="button" class="btn btn-primary" data-act="popup-nav" data-route="' + esc(pop.cta_url.slice(2)) + '">' + esc(pop.cta_label) + '</button>'
        : '<a class="btn btn-primary" href="' + esc(pop.cta_url) + '" target="_blank" rel="noopener noreferrer">' + esc(pop.cta_label) + '</a>')
      : '';
    bukaModal(gambarOnly ? 'Pengumuman' : (pop.judul || 'Pengumuman'),
      imgHtml + teksHtml +
      '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">' +
      ctaHtml + '<button type="button" class="btn btn-outline" data-act="close-modal">Tutup</button></div>');
  }

  function aturTema(temaBaru) {
    var t = temaBaru === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('lms_alfin_theme', t); } catch (e) {}
    renderApp();
  }

  function tutupDrawer() {
    state.drawerOpen = false;
    var sb = document.querySelector('.sidebar');
    var bd = document.getElementById('drawer-backdrop');
    if (sb) sb.classList.remove('open');
    if (bd) bd.classList.add('hidden');
  }

  function bukaDrawer() {
    state.drawerOpen = true;
    var sb = document.querySelector('.sidebar');
    var bd = document.getElementById('drawer-backdrop');
    if (sb) sb.classList.add('open');
    if (bd) bd.classList.remove('hidden');
  }

  function getNavItems(peran) {
    var items = [
      { id: 'dashboard', label: peran === 'OrangTua' ? 'Monitoring Anak' : 'Dashboard', icon: 'home', mobile: true },
      { id: 'sumber', label: 'Sumber Belajar', icon: 'book', mobile: true },
      { id: 'presensi', label: 'Presensi', icon: 'checkSquare', mobile: true },
      { id: 'tugas', label: 'Tugas & Rubrik', icon: 'clipboard', mobile: true },
      { id: 'bimbingan', label: 'Bimbingan & Antrean', icon: 'cap', mobile: false }
    ];
    if (peran !== 'OrangTua') items.push({ id: 'gift', label: 'Gift & Kas Poin', icon: 'gift', mobile: true });
    items.push({ id: 'dokumen', label: 'Dokumen Resmi', icon: 'file', mobile: false });
    if (peran === 'Admin') {
      items.push({ id: 'laporan', label: 'Laporan & Ekspor', icon: 'chart', mobile: false });
      items.push({ id: 'notif', label: 'Notifikasi & Struk', icon: 'bell', mobile: false });
      items.push({ id: 'admin', label: 'Pengguna & Situs', icon: 'users', mobile: false });
    }
    items.push({ id: 'profil', label: 'Profil Saya', icon: 'user', mobile: peran === 'OrangTua' });
    return items;
  }

  function siapkanDataRute(route) {
    if (!state.db) return;
    if (route === 'laporan' && state.db.user.peran === 'Admin' && !state.ui.laporan.data && !state.ui.laporan.loading) muatLaporanKustom();
    if (route === 'notif' && state.db.user.peran === 'Admin' && !state.ui.crm.data && !state.ui.crm.loading) muatCrmRingkasan();
    if (route === 'presensi' && !state.ui.presensiMk && state.db.mataKuliah.length > 0) state.ui.presensiMk = state.db.mataKuliah[0].id_mk;
  }

  // Navigasi SPA terintegrasi dengan riwayat browser (History API Back/Forward #11).
  function pindahRute(routeBaru, opsi) {
    var opt = opsi || {};
    tutupDrawer();
    state.route = routeBaru;
    if (!opt.fromHistory) {
      state.histStack = state.histStack.slice(0, state.histIdx + 1);
      if (state.histStack[state.histStack.length - 1] !== routeBaru) {
        state.histStack.push(routeBaru);
        state.histIdx = state.histStack.length - 1;
      }
      try {
        window.history.pushState({ route: routeBaru, idx: state.histIdx }, '', '#/' + routeBaru);
      } catch (e) {}
    }
    siapkanDataRute(routeBaru);
    renderApp();
    window.scrollTo(0, 0);
  }

  function riwayatKembali() {
    if (state.histIdx > 0) {
      state.histIdx--;
      pindahRute(state.histStack[state.histIdx], { fromHistory: true });
      try { window.history.replaceState({ route: state.route, idx: state.histIdx }, '', '#/' + state.route); } catch (e) {}
    }
  }

  function riwayatMaju() {
    if (state.histIdx < state.histStack.length - 1) {
      state.histIdx++;
      pindahRute(state.histStack[state.histIdx], { fromHistory: true });
      try { window.history.replaceState({ route: state.route, idx: state.histIdx }, '', '#/' + state.route); } catch (e) {}
    }
  }

  window.addEventListener('popstate', function (ev) {
    if (!state.db) return;
    var r = (ev.state && ev.state.route) || String(window.location.hash || '').replace(/^#\/?/, '').split('?')[0] || 'dashboard';
    if (ev.state && typeof ev.state.idx === 'number') state.histIdx = ev.state.idx;
    pindahRute(r, { fromHistory: true });
  });

  function muatBootstrap(opsi) {
    var opt = opsi || {};
    var seqId = API.seqBerikut();
    var tSkel = null;
    if (!state.db) {
      tSkel = setTimeout(function () {
        if (!state.db) { state.loadingBoot = true; renderApp(); }
      }, 90);
    }

    return API.Q('bootstrap', {}, { paksa: Boolean(opt.paksa) })
      .then(function (data) {
        if (tSkel) clearTimeout(tSkel);
        if (seqId !== API.seqSekarang()) return;
        state.loadingBoot = false;
        state.bootError = '';
        state.db = data;
        terapkanTemaDanFavicon(data.pengaturan);
        if (!state.ui.presensiMk && data.mataKuliah && data.mataKuliah.length) state.ui.presensiMk = data.mataKuliah[0].id_mk;
        siapkanDataRute(state.route);
        renderApp();
        if (!state.popupBackShown && data.pengaturan && data.pengaturan.popup_back && data.pengaturan.popup_back.aktif) {
          state.popupBackShown = true;
          setTimeout(function () { tampilkanPopupPengumuman(data.pengaturan.popup_back, false); }, 400);
        }
      })
      .catch(function (err) {
        if (tSkel) clearTimeout(tSkel);
        if (seqId !== API.seqSekarang()) return;
        state.loadingBoot = false;
        state.bootError = err.message || 'Gagal memuat data LMS.';
        renderApp();
      });
  }

  function muatLaporanKustom() {
    var lp = state.ui.laporan;
    lp.loading = true;
    lp.error = '';
    renderApp();
    API.Q('laporanKustom', { dari: lp.dari, sampai: lp.sampai, id_mk: lp.id_mk }, { paksa: true })
      .then(function (data) { lp.loading = false; lp.data = data; renderApp(); })
      .catch(function (err) { lp.loading = false; lp.error = err.message; renderApp(); });
  }

  function muatCrmRingkasan() {
    var cr = state.ui.crm;
    cr.loading = true;
    renderApp();
    API.Q('crmRingkasan', {}, { paksa: true })
      .then(function (data) { cr.loading = false; cr.data = data; renderApp(); })
      .catch(function (err) { cr.loading = false; toast(err.message, 'error'); renderApp(); });
  }

  function inisialisasiTombolGoogleOAuth() {
    var box = document.getElementById('google-oauth-btn');
    if (!box) return;
    var cid = (state.publik && state.publik.google_client_id) || '';
    if (!cid || typeof window.google === 'undefined' || !window.google.accounts || !window.google.accounts.id) return;
    try {
      box.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: cid,
        callback: function (resp) {
          if (!resp || !resp.credential) return;
          API.loginGoogle(resp.credential)
            .then(function (res) {
              state.db = res.sesudah;
              state.verifikasiLanding = false;
              terapkanTemaDanFavicon(state.db.pengaturan);
              pindahRute('dashboard');
              API.mulaiPollingAdaptif(function (d) { state.db = d; renderApp(); });
              toast('Masuk lewat Google sebagai ' + res.data.user.nama_lengkap, 'success');
            })
            .catch(function (err) { toast(err.message, 'error'); });
        }
      });
      window.google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', width: 320, text: 'signin_with', locale: 'id' });
    } catch (e) {}
  }

  function renderApp() {
    var root = document.getElementById('app-root');
    if (!root) return;

    // Jika dibuka dari scan QR (?verifikasi=KODE), tampilkan langsung Landing Page Verifikasi Publik (#4 & #16).
    if (state.verifikasiLanding) {
      root.innerHTML = renderVerifikasiLandingPage();
      return;
    }

    if (!state.db && !API.getToken()) {
      root.innerHTML = renderAuthPage();
      setTimeout(inisialisasiTombolGoogleOAuth, 60);
      return;
    }

    if (!state.db && state.loadingBoot) {
      root.innerHTML = '<main id="main-content" class="main-content" style="max-width:980px;margin:40px auto;">' +
        '<div class="card"><div class="skeleton-block" style="width:45%;height:26px;margin-bottom:14px;"></div>' +
        '<div class="skeleton-block" style="height:120px;margin-bottom:14px;"></div>' +
        '<div class="grid-2"><div class="skeleton-block" style="height:100px;"></div><div class="skeleton-block" style="height:100px;"></div></div></div></main>';
      return;
    }

    if (!state.db && state.bootError) {
      root.innerHTML = '<main id="main-content" class="main-content" style="max-width:560px;margin:60px auto;">' +
        '<div class="state-box">' + svg('shield') +
        '<h1>Tidak dapat memuat ruang kelas</h1><p>' + esc(state.bootError) + '</p>' +
        '<div style="display:flex;gap:8px;"><button type="button" class="btn btn-primary" data-act="retry-boot">Muat Ulang</button>' +
        '<button type="button" class="btn btn-outline" data-act="logout">Kembali ke Login</button></div></div></main>';
      return;
    }

    if (!state.db) {
      root.innerHTML = renderAuthPage();
      setTimeout(inisialisasiTombolGoogleOAuth, 60);
      return;
    }

    var u = state.db.user;
    var set = state.db.pengaturan;
    var navItems = getNavItems(u.peran);
    var tema = document.documentElement.getAttribute('data-theme') || 'light';
    var tampilRail = state.route === 'dashboard';
    var mode = API.modeAktif();
    var fotoUser = u.foto_url || IKON.avatarInisial(u.nama_lengkap, u.peran);
    var logoEl = set.logo_url
      ? '<img src="' + esc(set.logo_url) + '" width="40" height="40" alt="Logo LMS" class="brand-emblem" style="object-fit:contain;background:#fff;padding:2px;" />'
      : IKON.emblemAkademik(40);

    var belumDinilai = (state.db.pengumpulan || []).filter(function (s) {
      return s.status_penilaian === 'Menunggu Penilaian' || s.status_penilaian === 'Perlu Dinilai Ulang';
    }).length;
    var klaimMenunggu = (state.db.transaksiGift || []).filter(function (t) { return t.status_klaim === 'Menunggu_ACC'; }).length;

    var sidebarHtml = '<aside class="sidebar' + (state.drawerOpen ? ' open' : '') + '" aria-label="Navigasi utama">' +
      '<div class="brand-head">' + logoEl +
      '<div class="brand-text" style="min-width:0;"><div class="brand-title">' + esc(set.nama_lms) + '</div>' +
      '<div class="brand-sub">' + esc(set.semester_aktif + ' ' + set.tahun_akademik) + '</div></div>' +
      '<button type="button" class="sidebar-collapse-btn" data-act="toggle-sidebar-collapse" aria-label="Ciutkan atau lebarkan sidebar" title="Slider Sidebar">' + svg(state.sidebarCollapsed ? 'chevronRight' : 'chevronLeft') + '</button></div>' +
      '<nav class="nav-list">' +
      navItems.map(function (item) {
        var badge = '';
        if (u.peran === 'Admin' && item.id === 'tugas' && belumDinilai > 0) badge = '<span class="nav-badge">' + belumDinilai + '</span>';
        if (u.peran === 'Admin' && item.id === 'gift' && klaimMenunggu > 0) badge = '<span class="nav-badge">' + klaimMenunggu + '</span>';
        return '<button type="button" class="nav-link' + (state.route === item.id ? ' active' : '') + '" title="' + esc(item.label) + '" ' +
          (state.route === item.id ? 'aria-current="page" ' : '') +
          'data-act="nav" data-route="' + item.id + '">' + svg(item.icon) + '<span class="nav-label">' + esc(item.label) + '</span>' + badge + '</button>';
      }).join('') +
      '</nav>' +
      '<div class="sidebar-card-promo">' +
      '<strong>Kartu Digital Mahasiswa</strong>' +
      '<p>QR verifikasi publik scannable, Barcode Code128, serta unduh JPG & PDF.</p>' +
      '<button type="button" class="btn btn-sm btn-primary" data-act="open-digital-card">' + svg('card') + '<span>Buka Kartu Digital</span></button></div>' +
      '<div class="sidebar-foot">' +
      '<button type="button" class="user-mini-btn" data-act="nav" data-route="profil" title="Profil Saya">' +
      '<img src="' + fotoUser + '" width="38" height="38" alt="Foto ' + esc(u.nama_lengkap) + '" class="avatar" />' +
      '<div class="user-mini-meta" style="min-width:0;"><div class="user-mini-name">' + esc(u.nama_lengkap) + '</div>' +
      '<div class="user-mini-role">' + esc(u.peran) + ' | ' + esc(u.nim_nidn) + '</div></div></button>' +
      '<button type="button" class="icon-btn" data-act="logout" aria-label="Keluar dari LMS" title="Keluar">' + svg('logout') + '</button>' +
      '</div></aside>';

    var canBack = state.histIdx > 0;
    var canFwd = state.histIdx < state.histStack.length - 1;

    var topbarHtml = '<header class="topbar">' +
      '<div class="topbar-left">' +
      '<button type="button" class="icon-btn mobile-menu-btn" data-act="toggle-drawer" aria-label="Buka menu navigasi" aria-expanded="' + state.drawerOpen + '">' + svg('menu') + '</button>' +
      '<div class="history-nav hide-sm" aria-label="Navigasi riwayat menu">' +
      '<button type="button" class="icon-btn" data-act="hist-back" aria-label="Kembali ke menu sebelumnya" title="Kembali"' + (canBack ? '' : ' disabled') + '>' + svg('chevronLeft') + '</button>' +
      '<button type="button" class="icon-btn" data-act="hist-fwd" aria-label="Maju ke menu berikutnya" title="Maju / Redo"' + (canFwd ? '' : ' disabled') + '>' + svg('chevronRight') + '</button></div>' +
      '<div class="search-wrap">' + svg('search') +
      '<label for="global-search" class="sr-only">Cari materi, mata kuliah, atau tugas</label>' +
      '<input id="global-search" class="search-input" type="search" value="' + esc(state.search) + '" placeholder="Cari modul ajar, tugas, atau mata kuliah..." /></div>' +
      '</div>' +
      '<div class="topbar-actions">' +
      (u.peran === 'Mahasiswa' ? '<button type="button" class="pill-metric yellow tabular" data-act="nav" data-route="gift" title="Saldo Poin Gift">' + svg('gift') + '<span>' + Number(u.total_poin || 0) + ' Poin</span></button>' : '') +
      '<button type="button" class="icon-btn" data-act="open-verifikasi-modal" aria-label="Verifikasi Kode QR" title="Verifikasi QR">' + svg('qr') + '</button>' +
      '<button type="button" class="icon-btn" data-act="toggle-theme" aria-label="Ubah mode terang atau gelap" aria-pressed="' + (tema === 'dark') + '" title="Mode ' + (tema === 'dark' ? 'Terang' : 'Gelap') + '">' + svg(tema === 'dark' ? 'sun' : 'moon') + '</button>' +
      '<button type="button" class="icon-btn hide-sm" data-act="refresh-data" aria-label="Segarkan data" title="Segarkan data">' + svg('refresh') + '</button>' +
      '</div></header>';

    var noticeMode = mode === 'LOKAL_PRATINJAU'
      ? '<div class="notice-bar"><span>Mode Pratinjau Lokal aktif (data uji tersimpan di browser ini).</span>' +
        '<button type="button" class="btn btn-sm btn-outline" data-act="reset-demo">Reset Data Pratinjau</button></div>'
      : '';

    var bodyHtml = renderCurrentView();
    var mobileBottomItems = navItems.filter(function (i) { return i.mobile; }).slice(0, 5);
    var mobileNavHtml = '<nav class="mobile-bottom-nav" aria-label="Navigasi cepat ponsel">' +
      mobileBottomItems.map(function (it) {
        return '<button type="button" class="bnav-btn' + (state.route === it.id ? ' active' : '') + '" data-act="nav" data-route="' + it.id + '">' +
          svg(it.icon) + '<span>' + esc(it.label.split(' ')[0]) + '</span></button>';
      }).join('') + '</nav>';

    var shellCls = 'shell' + (tampilRail ? '' : ' no-rail') + (state.sidebarCollapsed ? ' sidebar-collapsed' : '');
    root.innerHTML = '<div class="' + shellCls + '">' +
      sidebarHtml +
      '<div class="center-col">' +
      topbarHtml +
      '<main id="main-content" class="main-content">' + noticeMode + bodyHtml + '</main>' +
      '<footer class="app-footer"><span>' + esc(set.judul_lengkap) + ' | NIP. ' + esc(set.nip || '199801082025051002') + '</span>' +
      '<span>&copy; 2026 Muhammad Alfin Ramadhan, M.A.</span></footer>' +
      '</div>' +
      (tampilRail ? renderRightRail() : '') +
      '</div>' + mobileNavHtml;
  }

  // Landing Page Verifikasi Publik (tampil otomatis saat QR Kartu Digital / Bukti Bimbingan / Dokumen discan #4 & #16).
  function renderVerifikasiLandingPage() {
    var h = state.verifikasiHasil;
    var pub = state.publik || {};
    var bodyCard = '';
    if (!h) {
      bodyCard = '<div class="card"><div class="skeleton-block" style="width:55%;height:24px;margin-bottom:10px;"></div><div class="skeleton-block" style="height:90px;"></div></div>';
    } else if (!h.valid) {
      bodyCard = '<div class="card" style="border-color:var(--brand-red-ink);background:var(--bg-red-tint);">' +
        '<span class="badge badge-red">TIDAK VALID</span>' +
        '<h2 style="font-size:18px;margin-top:8px;">Dokumen / Kartu Tidak Terverifikasi</h2>' +
        '<p style="margin-top:6px;">' + esc(h.pesan || 'Kode tidak ditemukan atau tanda tangan HMAC tidak sesuai.') + '</p></div>';
    } else {
      var mkHtml = Array.isArray(h.mata_kuliah) && h.mata_kuliah.length
        ? '<div style="margin-top:12px;"><div class="field-hint" style="font-weight:700;margin-bottom:6px;">Mata Kuliah Terdaftar:</div><div style="display:flex;flex-wrap:wrap;gap:6px;">' +
          h.mata_kuliah.map(function (m) { return '<span class="badge badge-blue">' + esc(m) + '</span>'; }).join('') + '</div></div>'
        : '';
      bodyCard = '<div class="card" style="border:2px solid var(--brand-green);">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">' +
        '<span class="badge badge-green">TERVERIFIKASI SAH</span><span class="mono field-hint">' + esc(state.verifikasiKode) + '</span></div>' +
        '<h2 style="font-size:19px;">' + esc(h.jenis) + '</h2>' +
        '<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-top:14px;">' +
        (h.foto_url ? '<img src="' + esc(h.foto_url) + '" width="80" height="80" alt="Foto pemilik" class="avatar-lg" />' : '') +
        '<div style="flex:1;min-width:220px;display:grid;gap:4px;font-size:14px;">' +
        '<div><strong>Nomor:</strong> <span class="mono">' + esc(h.nomor) + '</span></div>' +
        (h.pemilik ? '<div><strong>Nama / NIM:</strong> ' + esc(h.pemilik) + '</div>' : '') +
        (h.judul ? '<div><strong>Topik / Judul:</strong> ' + esc(h.judul) + '</div>' : '') +
        (h.semester ? '<div><strong>Semester:</strong> ' + esc(h.semester) + '</div>' : '') +
        (h.waktu ? '<div><strong>Waktu:</strong> ' + esc(h.waktu) + '</div>' : '') +
        (h.dosen ? '<div><strong>Dosen Pengampu:</strong> ' + esc(h.dosen) + '</div>' : '') +
        (h.keterangan ? '<div><strong>Keterangan:</strong> ' + esc(h.keterangan) + '</div>' : '') +
        (h.status ? '<div><strong>Status:</strong> <span class="badge badge-blue">' + esc(h.status) + '</span></div>' : '') +
        '</div></div>' + mkHtml + '</div>';
    }

    return '<div style="min-height:100vh;display:flex;flex-direction:column;background:var(--bg-canvas);">' +
      '<header class="topbar"><div style="display:flex;align-items:center;gap:10px;">' + IKON.emblemAkademik(36) +
      '<strong>' + esc(pub.judul_lengkap || 'LMS Muhammad Alfin Ramadhan, S.IP., M.A.') + '</strong></div>' +
      '<button type="button" class="btn btn-sm btn-primary" data-act="keluar-verifikasi">Masuk ke LMS</button></header>' +
      '<main id="main-content" class="main-content" style="max-width:760px;width:100%;margin:20px auto;">' +
      '<div><h1 class="page-title">Landing Page Verifikasi Publik</h1>' +
      '<p class="page-sub">Validasi keaslian Kartu Digital Mahasiswa, Kartu Bukti Bimbingan Skripsi, Tanda Terima Tugas, dan Dokumen Resmi.</p></div>' +
      bodyCard +
      '<form id="form-verifikasi-publik" class="card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;">' +
      '<div class="field" style="flex:1;min-width:220px;"><label for="ver-kode">Cek Kode / Token Verifikasi Lain</label>' +
      '<input id="ver-kode" class="input mono" value="' + esc(state.verifikasiKode) + '" placeholder="KDM-... / TBIM-... / TT-... / DOC-..." required /></div>' +
      '<button type="submit" class="btn btn-primary">' + svg('shield') + '<span>Verifikasi</span></button></form></main>' +
      '<footer class="app-footer" style="justify-content:center;">&copy; 2026 Muhammad Alfin Ramadhan, M.A. Seluruh hak cipta dilindungi.</footer></div>';
  }

  function renderAuthPage() {
    var mode = API.modeAktif();
    var tema = document.documentElement.getAttribute('data-theme') || 'light';
    var pub = state.publik || {};
    var bgLogin = pub.login_bg_url || '';
    var hasBg = Boolean(bgLogin);
    var bgStyle = hasBg ? (' style="background-image:url(\'' + esc(bgLogin) + '\');"') : '';
    var logoAuth = pub.logo_url
      ? '<img src="' + esc(pub.logo_url) + '" width="44" height="44" alt="Logo LMS" class="brand-emblem" style="background:#fff;padding:3px;object-fit:contain;" />'
      : IKON.emblemAkademik(44);

    var panelKanan = '';
    if (state.authTab === 'verifikasi') {
      var h = state.verifikasiHasil;
      panelKanan = '<form id="form-verifikasi-publik" style="display:flex;flex-direction:column;gap:12px;">' +
        '<div class="field"><label for="ver-kode">Kode Verifikasi QR / Token Bukti Bimbingan</label>' +
        '<input id="ver-kode" class="input mono" value="' + esc(state.verifikasiKode) + '" placeholder="KDM-... / TBIM-... / TT-... / DOC-..." required /></div>' +
        '<button type="submit" class="btn btn-primary">' + svg('shield') + '<span>Periksa Keaslian</span></button></form>' +
        (h ? '<div class="card card-compact" style="border-color:' + (h.valid ? 'var(--brand-green)' : 'var(--brand-red-ink)') + ';background:' + (h.valid ? 'var(--bg-green-tint)' : 'var(--bg-red-tint)') + ';">' +
          '<strong>' + (h.valid ? 'Terverifikasi Sah' : 'Tidak Valid') + '</strong>' +
          '<p style="font-size:13px;margin-top:4px;">' + esc(h.jenis ? (h.jenis + ' | No: ' + h.nomor + (h.pemilik ? (' | ' + h.pemilik) : '') + (h.status ? (' | ' + h.status) : '')) : h.pesan) + '</p></div>' : '');
    } else {
      var gBlock = pub.google_client_id
        ? '<div class="google-btn-wrap" id="google-oauth-btn"></div>'
        : (mode === 'LOKAL_PRATINJAU'
          ? '<button type="button" class="btn btn-outline" style="width:100%;" data-act="demo-google-login">' + svg('mail') + '<span>Masuk dengan Google OAuth (Simulasi)</span></button>'
          : '<p class="field-hint" style="text-align:center;">Login Google OAuth 2.0 aktif setelah Admin mengisi Google Client ID di Pengaturan Situs.</p>');

      panelKanan = '<form id="form-login" style="display:flex;flex-direction:column;gap:14px;">' +
        '<div class="field"><label for="login-id">Username, NIM / NIP, atau Email</label>' +
        '<input id="login-id" name="pengenal" class="input" autocomplete="username" placeholder="Masukkan username, NIM, atau email" required /></div>' +
        '<div class="field"><label for="login-pass">Sandi / PIN</label>' +
        '<input id="login-pass" name="sandi" type="password" class="input" autocomplete="current-password" placeholder="Masukkan sandi akses Anda" required /></div>' +
        '<button type="submit" class="btn btn-primary" style="width:100%;">Masuk ke Ruang Kuliah</button></form>' +
        '<div style="display:flex;align-items:center;gap:10px;color:var(--text-muted);font-size:12px;"><span style="flex:1;height:1px;background:var(--border-subtle);"></span><span>atau masuk dengan akun Google</span><span style="flex:1;height:1px;background:var(--border-subtle);"></span></div>' +
        gBlock +
        (mode === 'LOKAL_PRATINJAU'
          ? '<div style="padding-top:12px;border-top:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:8px;">' +
            '<div class="field-hint"><strong>Mode Pratinjau Lokal:</strong> Pilih peran cepat:</div>' +
            '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">' +
            '<button type="button" class="btn btn-sm btn-soft" data-act="demo-login" data-u="alfin.admin">Dosen</button>' +
            '<button type="button" class="btn btn-sm btn-outline" data-act="demo-login" data-u="nadia.mhs">Mahasiswa</button>' +
            '<button type="button" class="btn btn-sm btn-outline" data-act="demo-login" data-u="budi.ortu">Orang Tua</button></div></div>'
          : '');
    }

    return '<div class="auth-shell">' +
      '<section class="auth-aside' + (hasBg ? ' has-bg' : '') + '"' + bgStyle + ' aria-label="Informasi LMS">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;">' +
      '<div style="display:flex;align-items:center;gap:12px;">' + logoAuth +
      '<div><div style="font-weight:800;font-size:17px;">' + esc(pub.nama_lms || 'LMS Alfin') + '</div>' +
      '<div style="font-size:12.5px;color:#DBEAFE;">' + esc((pub.semester_aktif || 'Semester Ganjil') + ' ' + (pub.tahun_akademik || '2026/2027')) + '</div></div></div>' +
      '<button type="button" class="btn btn-sm btn-outline" style="background:rgba(255,255,255,0.14);color:#FFFFFF;border-color:rgba(255,255,255,0.38);" data-act="toggle-theme">' + svg(tema === 'dark' ? 'sun' : 'moon') + '<span>' + (tema === 'dark' ? 'Terang' : 'Gelap') + '</span></button></div>' +
      '<div style="display:flex;flex-direction:column;gap:14px;">' +
      '<h1>Portal Perkuliahan Muhammad Alfin Ramadhan, S.IP., M.A.</h1>' +
      '<p>Satu ruang kerja untuk modul ajar, presensi perkuliahan, rubrik nilai dan catatan privat, bukti bimbingan skripsi ber-token QR, monitoring orang tua, serta kas apresiasi poin mahasiswa.</p>' +
      '<ul class="auth-feature-list">' +
      '<li><span class="auth-dot"></span><span>Login Google OAuth 2.0 & notifikasi otomatis ke email terdaftar.</span></li>' +
      '<li><span class="auth-dot"></span><span>Kartu Digital Mahasiswa & Kartu Bukti Bimbingan ber-QR ISO scannable.</span></li>' +
      '<li><span class="auth-dot"></span><span>Kas Deposit Poin teraudit, Document Reader inline, & Laporan PDF berkop resmi.</span></li></ul></div>' +
      '<div style="font-size:12.5px;color:#BFDBFE;">' + esc(pub.institusi || 'Program Studi Ilmu Perpustakaan dan Informasi Islam') + ' | NIP. ' + esc(pub.nip || '199801082025051002') + '</div>' +
      '</section>' +
      '<main id="main-content" class="auth-main' + (hasBg ? ' has-bg' : '') + '"' + bgStyle + '>' +
      '<div></div>' +
      '<div class="auth-card">' +
      '<div class="tabs" role="tablist">' +
      '<button type="button" role="tab" aria-selected="' + (state.authTab === 'login') + '" class="tab-btn' + (state.authTab === 'login' ? ' active' : '') + '" data-act="auth-tab" data-tab="login">Masuk Akun</button>' +
      '<button type="button" role="tab" aria-selected="' + (state.authTab === 'verifikasi') + '" class="tab-btn' + (state.authTab === 'verifikasi' ? ' active' : '') + '" data-act="auth-tab" data-tab="verifikasi">Verifikasi QR</button></div>' +
      '<div><h2 style="font-size:20px;">' + (state.authTab === 'login' ? 'Masuk ke LMS' : 'Verifikasi Kode QR Resmi') + '</h2>' +
      '<p class="page-sub">' + (state.authTab === 'login' ? 'Gunakan akun Dosen, Mahasiswa, Orang Tua, atau Google OAuth.' : 'Validasi Kartu Digital Mahasiswa, Token Bukti Bimbingan, Tugas, atau Dokumen.') + '</p></div>' +
      panelKanan + '</div>' +
      '<footer class="auth-footer">&copy; 2026 Muhammad Alfin Ramadhan, M.A. Seluruh hak cipta dilindungi.</footer>' +
      '</main></div>';
  }

  function renderCurrentView() {
    var ctx = { db: state.db, ui: state.ui };
    switch (state.route) {
      case 'dashboard': return renderDashboardView();
      case 'sumber': return renderSumberBelajarView();
      case 'presensi': return renderPresensiView();
      case 'tugas': return renderTugasView();
      case 'bimbingan': return renderBimbinganView();
      case 'gift': return renderGiftView();
      case 'dokumen': return EXTRA.renderDokumenView(ctx);
      case 'laporan': return EXTRA.renderLaporanView(ctx);
      case 'notif': return EXTRA.renderNotifCrmView(ctx);
      case 'admin': return EXTRA.renderAdminView(ctx);
      case 'profil': return EXTRA.renderProfilView(ctx);
      default: return renderDashboardView();
    }
  }

  function renderDashboardView() {
    var db = state.db;
    var u = db.user;
    var set = db.pengaturan;
    var targetMhs = getTargetStudent();
    var namaDepan = String(u.nama_lengkap || '').split(' ')[0];
    var hasBannerImg = Boolean(set.banner_depan_url);
    var bannerStyle = hasBannerImg ? (' style="background-image:url(\'' + esc(set.banner_depan_url) + '\');"') : '';

    if (u.peran === 'OrangTua' && targetMhs) {
      var statAnak = hitungStatPresensi(targetMhs.id_user);
      var kumpulAnak = (db.pengumpulan || []).filter(function (k) { return k.id_mahasiswa === targetMhs.id_user; });
      var dinilaiAnak = kumpulAnak.filter(function (k) { return k.nilai_angka !== null; });
      var avgAnak = dinilaiAnak.length ? Math.round(dinilaiAnak.reduce(function (a, b) { return a + Number(b.nilai_angka); }, 0) / dinilaiAnak.length) : 0;
      var bimAnak = (db.bimbingan || []).filter(function (b) { return b.id_mahasiswa === targetMhs.id_user; });
      var waDosen = String(set.wa_dosen || '').replace(/[^0-9]/g, '').replace(/^0/, '62');

      return '<section class="hero-banner' + (hasBannerImg ? ' has-bg-img' : '') + '"' + bannerStyle + ' aria-label="Monitoring orang tua">' +
        '<div><span class="hero-eyebrow">' + svg('shield') + '<span>Portal Monitoring Orang Tua (Read-Only)</span></span>' +
        '<h1 class="hero-title">Perkembangan Studi ' + esc(targetMhs.nama_lengkap) + '</h1>' +
        '<p class="hero-sub">NIM ' + esc(targetMhs.nim_nidn) + ' | ' + esc(set.semester_aktif + ' ' + set.tahun_akademik) + '. Pantau kehadiran, ketepatan tugas, nilai akhir, dan progres bimbingan skripsi.</p>' +
        '<div class="hero-actions">' +
        '<button type="button" class="btn btn-primary" data-act="open-digital-card">' + svg('card') + '<span>Kartu Studi Anak</span></button>' +
        (waDosen ? '<a class="btn btn-green" href="https://wa.me/' + esc(waDosen) + '?text=' + encodeURIComponent('Assalamualaikum Pak Alfin, saya ' + u.nama_lengkap + ' orang tua dari ' + targetMhs.nama_lengkap + ' ingin berkonsultasi mengenai perkuliahan.') + '" target="_blank" rel="noopener noreferrer">' + svg('mail') + '<span>Hubungi Dosen via WA</span></a>' : '') +
        '</div></div>' +
        '<div class="hero-accent-box"><span class="hero-accent-label">Kehadiran Semester Ini</span><span class="hero-accent-val tabular">' + statAnak.pct + '%</span>' +
        '<span class="field-hint">' + statAnak.hadir + ' hadir dari ' + statAnak.total + ' sesi</span></div></section>' +
        '<div class="stats-grid">' +
        '<div class="stat-card"><span class="stat-label">Persentase Hadir</span><span class="stat-val blue tabular">' + statAnak.pct + '%</span></div>' +
        '<div class="stat-card"><span class="stat-label">Tugas Dikumpulkan</span><span class="stat-val green tabular">' + kumpulAnak.length + ' / ' + db.tugas.length + '</span></div>' +
        '<div class="stat-card"><span class="stat-label">Rata-rata Nilai</span><span class="stat-val tabular">' + (avgAnak || '-') + '</span></div>' +
        '<div class="stat-card"><span class="stat-label">Bimbingan Skripsi ACC</span><span class="stat-val yellow tabular">' + bimAnak.filter(function (b) { return b.status_acc === 'ACC'; }).length + ' / ' + bimAnak.length + '</span></div></div>' +
        renderMataKuliahAktifSection(getStudentCourses(targetMhs.id_user));
    }

    var isAdmin = u.peran === 'Admin';
    var q = state.search.trim().toLowerCase();
    var mhsAktif = (db.pengguna || []).filter(function (x) { return x.peran === 'Mahasiswa'; });
    var belumDinilai = (db.pengumpulan || []).filter(function (k) { return k.status_penilaian !== 'Dinilai'; });
    var tugasPending = (db.tugas || []).filter(function (t) {
      return !(db.pengumpulan || []).some(function (k) { return k.id_tugas === t.id_tugas && k.id_mahasiswa === u.id_user; });
    });

    var heroMetricLabel = isAdmin ? 'Sisa Kas Deposit Poin' : 'Saldo Poin Apresiasi';
    var kas = db.ringkasanKas || { sisa_kas_rp: 0, kurs_per_poin: 100 };
    var heroMetricVal = isAdmin ? EXTRA.formatRp(kas.sisa_kas_rp) : (Number(u.total_poin || 0) + ' Poin');
    var heroMetricHint = isAdmin ? (mhsAktif.length + ' mahasiswa | ' + belumDinilai.length + ' tugas perlu nilai') : ('Setara ' + EXTRA.formatRp(Number(u.total_poin || 0) * kas.kurs_per_poin));

    var katCounts = {
      'Modul Ajar': db.sumberBelajar.filter(function (s) { return s.kategori === 'Modul Ajar'; }).length,
      'Link Materi': db.sumberBelajar.filter(function (s) { return s.kategori === 'Link Materi'; }).length,
      'Tools': db.sumberBelajar.filter(function (s) { return s.kategori === 'Tools'; }).length,
      'Template': db.sumberBelajar.filter(function (s) { return s.kategori === 'Template'; }).length
    };

    var priorityHtml = '';
    if (isAdmin) {
      var klaimPending = db.transaksiGift.filter(function (t) { return t.status_klaim === 'Menunggu_ACC'; }).length;
      var antreanMenunggu = db.antreanBimbingan.filter(function (a) { return a.status === 'Menunggu'; }).length;
      priorityHtml = '<section class="card" aria-label="Prioritas dosen hari ini">' +
        '<div class="section-head" style="margin-bottom:12px;"><h2 style="font-size:16px;">Prioritas Dosen Hari Ini</h2>' +
        '<button type="button" class="btn btn-sm btn-outline" data-act="nav" data-route="laporan">Buka Laporan</button></div>' +
        '<div class="grid-2">' +
        '<div style="padding:14px;border-radius:14px;background:var(--bg-blue-tint);border:1px solid var(--bg-blue-soft);display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
        '<div><strong>' + belumDinilai.length + ' Pengumpulan Menunggu Nilai</strong><div class="field-hint">Beri skor rubrik dan catatan evaluasi privat.</div></div>' +
        '<button type="button" class="btn btn-sm btn-primary" data-act="nav" data-route="tugas">Nilai</button></div>' +
        '<div style="padding:14px;border-radius:14px;background:var(--bg-violet-tint);border:1px solid var(--bg-violet-soft);display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
        '<div><strong>' + antreanMenunggu + ' Antrean Bimbingan | ' + klaimPending + ' Klaim Gift</strong><div class="field-hint">Panggil giliran atau audit asal-usul poin klaim.</div></div>' +
        '<button type="button" class="btn btn-sm btn-accent" data-act="nav" data-route="gift">Tinjau</button></div></div></section>';
    } else if (tugasPending.length > 0) {
      var tPrior = tugasPending[0];
      var mkP = getCourseById(tPrior.id_mk);
      var batas = getBatasEfektif(tPrior, u.id_user);
      priorityHtml = '<section class="card" aria-label="Tugas prioritas terdekat">' +
        '<div class="section-head" style="margin-bottom:10px;"><h2 style="font-size:16px;">Lanjutkan Tugas Terdekat</h2>' +
        '<button type="button" class="btn btn-sm btn-outline" data-act="nav" data-route="tugas">Lihat Semua</button></div>' +
        '<div style="padding:16px;border-radius:14px;background:var(--bg-blue-tint);border:1px solid var(--bg-blue-soft);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">' +
        '<div><span class="badge badge-yellow">Tenggat: ' + esc(batas.tanggal) + '</span> <span class="badge badge-blue">' + esc(mkP.kode_mk) + '</span>' +
        '<h3 style="font-size:15.5px;margin-top:8px;">' + esc(tPrior.judul_tugas) + '</h3>' +
        '<p class="field-hint" style="margin-top:2px;">' + esc(tPrior.deskripsi) + '</p></div>' +
        '<button type="button" class="btn btn-primary" data-act="open-submit-tugas" data-id="' + esc(tPrior.id_tugas) + '">' + svg('upload') + '<span>Kumpulkan Sekarang</span></button></div></section>';
    }

    var daftarMk = (isAdmin ? db.mataKuliah : getStudentCourses(u.id_user)).filter(function (mk) {
      if (!q) return true;
      return (mk.kode_mk + ' ' + mk.nama_mk + ' ' + mk.deskripsi).toLowerCase().indexOf(q) > -1;
    });

    // Pintasan 4 kategori penuh warna sesuai referensi gambar & HTML (#3).
    return '<section class="hero-banner' + (hasBannerImg ? ' has-bg-img' : '') + '"' + bannerStyle + ' aria-label="Sambutan perkuliahan">' +
      '<div><span class="hero-eyebrow">' + esc(set.semester_aktif + ' ' + set.tahun_akademik) + '</span>' +
      '<h1 class="hero-title">Selamat datang, ' + esc(namaDepan) + '</h1>' +
      '<p class="hero-sub">' + (isAdmin
        ? 'Kelola perkuliahan, presensi massal, rubrik privat, bimbingan skripsi bertoken QR, dan kas apresiasi poin mahasiswa.'
        : 'Akses modul ajar dengan pembaca inline, kumpulkan tugas tepat waktu, pantau bukti bimbingan, dan tukarkan poin apresiasi.') + '</p>' +
      '<div class="hero-actions">' +
      (isAdmin
        ? '<button type="button" class="btn btn-primary" data-act="nav" data-route="presensi">' + svg('checkSquare') + '<span>Input Presensi</span></button>' +
          '<button type="button" class="btn btn-soft" data-act="nav" data-route="gift">' + svg('wallet') + '<span>Kas Deposit Poin</span></button>'
        : '<button type="button" class="btn btn-primary" data-act="nav" data-route="tugas">' + svg('clipboard') + '<span>Lihat Tugas (' + tugasPending.length + ' belum)</span></button>' +
          '<button type="button" class="btn btn-soft" data-act="open-digital-card">' + svg('card') + '<span>Kartu Digital Saya</span></button>') +
      '</div></div>' +
      '<div class="hero-accent-box"><span class="hero-accent-label">' + heroMetricLabel + '</span>' +
      '<span class="hero-accent-val tabular">' + esc(heroMetricVal) + '</span>' +
      '<span class="field-hint">' + esc(heroMetricHint) + '</span></div></section>' +
      priorityHtml +
      '<section aria-label="Pintasan sumber belajar">' +
      '<div class="section-head" style="margin-bottom:10px;"><h2 style="font-size:16px;">Pusat Sumber Belajar</h2>' +
      '<button type="button" class="btn btn-sm btn-outline" data-act="nav" data-route="sumber">Buka Semua</button></div>' +
      '<div class="grid-4">' +
      '<button type="button" class="cat-tile violet" data-act="open-sumber-kat" data-kat="Modul Ajar"><span class="cat-icon violet">' + svg('book') + '</span><span><span class="cat-name" style="display:block;">Modul Ajar</span><span class="cat-count">' + katCounts['Modul Ajar'] + ' berkas</span></span></button>' +
      '<button type="button" class="cat-tile coral" data-act="open-sumber-kat" data-kat="Link Materi"><span class="cat-icon coral">' + svg('link') + '</span><span><span class="cat-name" style="display:block;">Link Materi</span><span class="cat-count">' + katCounts['Link Materi'] + ' tautan</span></span></button>' +
      '<button type="button" class="cat-tile emerald" data-act="open-sumber-kat" data-kat="Tools"><span class="cat-icon emerald">' + svg('wrench') + '</span><span><span class="cat-name" style="display:block;">Tools & Aplikasi</span><span class="cat-count">' + katCounts['Tools'] + ' aplikasi</span></span></button>' +
      '<button type="button" class="cat-tile amber" data-act="open-sumber-kat" data-kat="Template"><span class="cat-icon amber">' + svg('file') + '</span><span><span class="cat-name" style="display:block;">Template KTI</span><span class="cat-count">' + katCounts['Template'] + ' pedoman</span></span></button>' +
      '</div></section>' +
      renderMataKuliahAktifSection(daftarMk);
  }

  function renderMataKuliahAktifSection(daftarMk) {
    return '<section aria-label="Mata kuliah aktif">' +
      '<div class="section-head" style="margin-bottom:10px;"><h2 style="font-size:16px;">Mata Kuliah Diampu Semester Ini</h2></div>' +
      (daftarMk.length === 0
        ? '<div class="state-box"><p>Tidak ada mata kuliah yang cocok dengan pencarian Anda.</p></div>'
        : '<div class="grid-2">' + daftarMk.map(function (mk, idx) {
            return '<article class="card card-compact card-interactive course-card accent-' + ((idx % 3) + 1) + '">' +
              '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">' +
              '<span class="badge badge-blue">' + esc(mk.kode_mk) + '</span>' +
              '<span class="badge badge-neutral">' + esc(mk.sks) + ' SKS | ' + esc(mk.ruang || '-') + '</span></div>' +
              '<h3 style="font-size:15.5px;margin-top:10px;">' + esc(mk.nama_mk) + '</h3>' +
              '<p class="field-hint" style="margin-top:4px;">' + esc(mk.hari_jam) + '</p>' +
              '<p style="font-size:13px;color:var(--text-sub);margin-top:6px;">' + esc(mk.deskripsi) + '</p></article>';
          }).join('') + '</div>') + '</section>';
  }

  function renderRightRail() {
    var db = state.db;
    var u = db.user;
    var targetMhs = getTargetStudent();
    var stat = targetMhs ? hitungStatPresensi(targetMhs.id_user) : { pct: 0, hadir: 0, total: 0 };
    var radius = 34;
    var keliling = 2 * Math.PI * radius;
    var offset = keliling - (Math.min(100, stat.pct) / 100) * keliling;
    var top5 = (db.papanPeringkat || []).slice(0, 5);
    var poinSaya = u.peran === 'Mahasiswa' ? Number(u.total_poin || 0) : (targetMhs ? Number(targetMhs.total_poin || 0) : 0);
    var pctVoucher = Math.min(100, Math.round((poinSaya / 250) * 100));

    return '<aside class="right-rail" aria-label="Panel ringkasan cepat">' +
      '<section class="card card-compact"><h2 style="font-size:14.5px;margin-bottom:12px;">Target Kehadiran Kuliah</h2>' +
      '<div class="ring-box"><svg class="ring-svg" viewBox="0 0 84 84" role="img" aria-label="Kehadiran ' + stat.pct + ' persen">' +
      '<circle cx="42" cy="42" r="' + radius + '" fill="none" stroke="var(--bg-subtle)" stroke-width="8"></circle>' +
      '<circle cx="42" cy="42" r="' + radius + '" fill="none" stroke="var(--brand-blue)" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + keliling.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '" transform="rotate(-90 42 42)"></circle>' +
      '<text x="42" y="46" text-anchor="middle" fill="var(--text-main)" font-size="16" font-weight="800">' + stat.pct + '%</text></svg>' +
      '<div><strong>' + stat.hadir + ' / ' + stat.total + ' Pertemuan</strong>' +
      '<p class="field-hint" style="margin-top:3px;">Minimal 75% kehadiran untuk syarat mengikuti UAS.</p></div></div></section>' +
      '<section class="card card-compact"><div class="section-head" style="margin-bottom:10px;"><h2 style="font-size:14.5px;">Papan Poin Keaktifan</h2>' +
      '<span class="badge badge-sky">Top ' + top5.length + '</span></div>' +
      (top5.length === 0 ? '<p class="field-hint">Belum ada data mahasiswa.</p>' :
        '<div style="display:flex;flex-direction:column;gap:8px;">' + top5.map(function (st, idx) {
          return '<div class="leaderboard-item' + (st.id_user === u.id_user ? ' me' : '') + '">' +
            '<span class="rank-num' + (idx === 0 ? ' top1' : '') + '">' + (idx + 1) + '</span>' +
            '<div style="min-width:0;flex:1;"><div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(st.nama_lengkap) + '</div>' +
            '<div class="field-hint mono" style="font-size:11px;">' + esc(st.nim_nidn) + '</div></div>' +
            '<strong class="tabular points-ink" style="font-size:12.5px;">' + st.total_poin + ' pt</strong></div>';
        }).join('') + '</div>') + '</section>' +
      (u.peran !== 'OrangTua' ? '<section class="gift-box-card">' +
        '<div style="display:flex;align-items:center;gap:8px;">' + svg('gift') + '<h3>Kotak Apresiasi & Voucher</h3></div>' +
        '<p>' + (u.peran === 'Admin'
          ? 'Kelola deposit kas (min Rp1 jt), kirim gift poin, dan audit klaim voucher mahasiswa.'
          : 'Saldo Anda ' + poinSaya + ' poin. Tukarkan ke Voucher Indomaret / Alfamart atau Rupiah.') + '</p>' +
        (u.peran === 'Mahasiswa' ? '<div class="progress-track"><div class="progress-fill green" style="width:' + pctVoucher + '%;"></div></div>' : '') +
        '<button type="button" class="btn btn-sm btn-accent" data-act="nav" data-route="gift">' + (u.peran === 'Admin' ? 'Kelola Gift & Kas' : 'Tukar Hadiah Poin') + '</button></section>' : '') +
      '</aside>';
  }

  // Sumber Belajar dengan Cover, Document Reader Inline (#7), & Paginasi (#14).
  function renderSumberBelajarView() {
    var db = state.db;
    var isAdmin = db.user.peran === 'Admin';
    var kat = state.ui.sumberKat;
    var mkF = state.ui.sumberMk;
    var qGlobal = state.search.trim().toLowerCase();

    var filtered = (db.sumberBelajar || []).filter(function (s) {
      if (kat !== 'Semua' && s.kategori !== kat) return false;
      if (mkF !== 'Semua' && s.id_mk !== mkF) return false;
      if (qGlobal && (s.judul + ' ' + s.deskripsi + ' ' + s.kategori).toLowerCase().indexOf(qGlobal) === -1) return false;
      return true;
    });
    var res = EXTRA.paginate(filtered, state.ui, 'sumber', function (s) { return s.judul + ' ' + s.deskripsi + ' ' + s.kategori; });
    var daftarKat = ['Semua', 'Modul Ajar', 'Link Materi', 'Tools', 'Template'];

    return '<div class="section-head">' +
      '<div><h1 class="page-title">Pusat Sumber Belajar</h1>' +
      '<p class="page-sub">Akses modul ajar, tautan materi, perangkat pendukung, serta template KTI/skripsi dengan pembaca dokumen inline.</p></div>' +
      (isAdmin ? '<button type="button" class="btn btn-primary" data-act="open-sumber-form">' + svg('plus') + '<span>Tambah Sumber Belajar</span></button>' : '') + '</div>' +
      '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">' +
      '<div class="tabs" role="tablist">' +
      daftarKat.map(function (k) {
        return '<button type="button" role="tab" aria-selected="' + (kat === k) + '" class="tab-btn' + (kat === k ? ' active' : '') + '" data-act="set-sumber-kat" data-kat="' + esc(k) + '">' + esc(k) + '</button>';
      }).join('') + '</div>' +
      '<select id="filter-sumber-mk" class="select" style="width:auto;min-width:210px;" aria-label="Filter mata kuliah">' +
      '<option value="Semua">Semua Mata Kuliah</option>' +
      db.mataKuliah.map(function (m) {
        return '<option value="' + esc(m.id_mk) + '"' + (mkF === m.id_mk ? ' selected' : '') + '>' + esc(m.kode_mk + ' - ' + m.nama_mk) + '</option>';
      }).join('') + '</select></div>' +
      EXTRA.renderToolbar('sumber', res.pg, 'Cari judul modul, tools, atau template...') +
      (res.total === 0
        ? '<div class="state-box">' + svg('book') + '<h3>Belum ada materi pada filter ini</h3><p>Ubah kategori atau kata kunci pencarian.</p></div>'
        : '<div class="grid-2">' + res.items.map(function (s) {
            var mk = getCourseById(s.id_mk);
            var bCls = s.kategori === 'Modul Ajar' ? 'badge-blue' : (s.kategori === 'Link Materi' ? 'badge-red' : (s.kategori === 'Tools' ? 'badge-green' : 'badge-yellow'));
            return '<article class="card card-compact">' +
              (s.cover_url ? '<img src="' + esc(s.cover_url) + '" width="420" height="236" alt="Sampul ' + esc(s.judul) + '" class="resource-cover" />' : '') +
              '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">' +
              '<div style="display:flex;flex-wrap:wrap;gap:6px;"><span class="badge ' + bCls + '">' + esc(s.kategori) + '</span>' +
              '<span class="badge badge-neutral">' + esc(mk.kode_mk) + '</span></div>' +
              '<span class="field-hint">' + esc(s.tanggal_upload) + '</span></div>' +
              '<h2 style="font-size:15.5px;margin-top:10px;">' + esc(s.judul) + '</h2>' +
              '<p style="font-size:13.5px;color:var(--text-sub);margin-top:5px;">' + esc(s.deskripsi) + '</p>' +
              '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-top:14px;">' +
              '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
              '<button type="button" class="btn btn-sm btn-primary" data-act="open-reader" data-id="' + esc(s.id_item) + '">' + svg('eye') + '<span>Baca Inline</span></button>' +
              '<a class="btn btn-sm btn-soft" href="' + esc(s.url_atau_file_id) + '" target="_blank" rel="noopener noreferrer">' + svg('link') + '<span>Buka Tab Baru</span></a></div>' +
              (isAdmin ? '<button type="button" class="btn btn-sm btn-danger" data-act="hapus-sumber" data-id="' + esc(s.id_item) + '">' + svg('trash') + '<span>Hapus</span></button>' : '') +
              '</div></article>';
          }).join('') + '</div>' + EXTRA.renderPagination('sumber', res));
  }

  function renderPresensiView() {
    var db = state.db;
    if (db.user.peran === 'Admin') {
      var mkId = state.ui.presensiMk || (db.mataKuliah[0] && db.mataKuliah[0].id_mk) || '';
      var pert = state.ui.presensiPertemuan;
      var tgl = state.ui.presensiTanggal;
      var relIds = db.pesertaKuliah.filter(function (p) { return p.id_mk === mkId; }).map(function (p) { return p.id_mahasiswa; });
      var students = db.pengguna.filter(function (u) {
        return u.peran === 'Mahasiswa' && (relIds.length === 0 || relIds.indexOf(u.id_user) > -1);
      });
      var resSt = EXTRA.paginate(students, state.ui, 'presensiAdmin', function (st) { return st.nama_lengkap + ' ' + st.nim_nidn; });

      return '<div class="section-head">' +
        '<div><h1 class="page-title">Presensi Perkuliahan Massal</h1>' +
        '<p class="page-sub">Catat kehadiran per pertemuan. Mahasiswa Alpha otomatis mengirim antrean notifikasi ke orang tua.</p></div>' +
        '<button type="button" class="btn btn-green" data-act="presensi-hadir-semua">' + svg('checkSquare') + '<span>Hadir Semua (1 Klik)</span></button></div>' +
        EXTRA.renderToolbar('presensiAdmin', resSt.pg, 'Cari nama atau NIM mahasiswa...') +
        '<form id="form-presensi-massal" class="card">' +
        '<div class="form-grid-3" style="margin-bottom:16px;">' +
        '<div class="field"><label for="pr-mk">Mata Kuliah</label><select id="pr-mk" class="select">' +
        db.mataKuliah.map(function (m) {
          return '<option value="' + esc(m.id_mk) + '"' + (mkId === m.id_mk ? ' selected' : '') + '>' + esc(m.kode_mk + ' - ' + m.nama_mk) + '</option>';
        }).join('') + '</select></div>' +
        '<div class="field"><label for="pr-pert">Pertemuan Ke-</label><input id="pr-pert" type="number" min="1" max="16" class="input tabular" value="' + esc(pert) + '" required /></div>' +
        '<div class="field"><label for="pr-tgl">Tanggal Kuliah</label><input id="pr-tgl" type="date" class="input" value="' + esc(tgl) + '" required /></div></div>' +
        (resSt.total === 0 ? '<div class="state-box"><p>Belum ada mahasiswa pada filter ini.</p></div>' :
          '<div class="table-wrap"><table class="table"><thead><tr><th>Mahasiswa</th><th>Status Kehadiran</th><th>Catatan</th></tr></thead><tbody>' +
          resSt.items.map(function (st) {
            var ex = db.presensi.find(function (p) { return p.id_mk === mkId && Number(p.pertemuan_ke) === Number(pert) && p.id_mahasiswa === st.id_user; });
            var cur = ex ? ex.status : 'Hadir';
            return '<tr><td><strong>' + esc(st.nama_lengkap) + '</strong><div class="field-hint mono">' + esc(st.nim_nidn) + '</div></td>' +
              '<td><select class="select presensi-status" data-uid="' + esc(st.id_user) + '">' +
              ['Hadir', 'Izin', 'Sakit', 'Alpha'].map(function (opt) { return '<option value="' + opt + '"' + (cur === opt ? ' selected' : '') + '>' + opt + '</option>'; }).join('') + '</select></td>' +
              '<td><input type="text" class="input presensi-catatan" data-uid="' + esc(st.id_user) + '" value="' + esc(ex ? ex.catatan : '') + '" placeholder="Catatan opsional" /></td></tr>';
          }).join('') + '</tbody></table></div>' + EXTRA.renderPagination('presensiAdmin', resSt) +
          '<div style="display:flex;justify-content:flex-end;margin-top:16px;"><button type="submit" class="btn btn-primary">Simpan Presensi Pertemuan ' + esc(pert) + '</button></div>') + '</form>';
    }

    var target = getTargetStudent();
    var stat = target ? hitungStatPresensi(target.id_user) : { recs: [], pct: 0, hadir: 0, izinSakit: 0, alpha: 0 };
    var resRec = EXTRA.paginate(stat.recs, state.ui, 'presensiMhs', function (r) { var mk = getCourseById(r.id_mk); return mk.kode_mk + ' ' + mk.nama_mk + ' ' + r.tanggal + ' ' + r.status; });

    return '<div class="section-head"><div><h1 class="page-title">Rekap Presensi Perkuliahan</h1>' +
      '<p class="page-sub">Riwayat kehadiran ' + esc(target ? (target.nama_lengkap + ' (' + target.nim_nidn + ')') : '') + '</p></div></div>' +
      '<div class="stats-grid">' +
      '<div class="stat-card"><span class="stat-label">Persentase Hadir</span><span class="stat-val blue tabular">' + stat.pct + '%</span></div>' +
      '<div class="stat-card"><span class="stat-label">Total Hadir</span><span class="stat-val green tabular">' + stat.hadir + '</span></div>' +
      '<div class="stat-card"><span class="stat-label">Izin / Sakit</span><span class="stat-val yellow tabular">' + stat.izinSakit + '</span></div>' +
      '<div class="stat-card"><span class="stat-label">Alpha</span><span class="stat-val red tabular">' + stat.alpha + '</span></div></div>' +
      EXTRA.renderToolbar('presensiMhs', resRec.pg, 'Cari mata kuliah, tanggal, atau status...') +
      (resRec.total === 0 ? '<div class="state-box">' + svg('checkSquare') + '<h3>Belum ada catatan presensi</h3></div>' :
        '<div class="table-wrap"><table class="table"><thead><tr><th>Mata Kuliah</th><th>Pertemuan</th><th>Tanggal</th><th>Status</th><th>Catatan</th></tr></thead><tbody>' +
        resRec.items.map(function (r) {
          var mk = getCourseById(r.id_mk);
          var bc = r.status === 'Hadir' ? 'badge-green' : (r.status === 'Alpha' ? 'badge-red' : 'badge-yellow');
          return '<tr><td><strong>' + esc(mk.kode_mk + ' - ' + mk.nama_mk) + '</strong></td><td>Pertemuan ' + esc(r.pertemuan_ke) + '</td><td class="mono">' + esc(r.tanggal) + '</td><td><span class="badge ' + bc + '">' + esc(r.status) + '</span></td><td>' + esc(r.catatan || '-') + '</td></tr>';
        }).join('') + '</tbody></table></div>' + EXTRA.renderPagination('presensiMhs', resRec));
  }

  function renderTugasView() {
    var db = state.db;
    var u = db.user;
    var isAdmin = u.peran === 'Admin';
    var isMhs = u.peran === 'Mahasiswa';
    var target = getTargetStudent();
    var tugasBelum = isMhs ? db.tugas.filter(function (t) {
      return !db.pengumpulan.some(function (k) { return k.id_tugas === t.id_tugas && k.id_mahasiswa === u.id_user; });
    }) : [];
    var resTgs = EXTRA.paginate(db.tugas, state.ui, 'tugas', function (t) {
      var mk = getCourseById(t.id_mk);
      return t.judul_tugas + ' ' + t.deskripsi + ' ' + t.kategori_nilai + ' ' + mk.kode_mk + ' ' + mk.nama_mk;
    });

    var html = '<div class="section-head">' +
      '<div><h1 class="page-title">Tugas, Rubrik & Penilaian Privat</h1>' +
      '<p class="page-sub">' + (isAdmin ? 'Kelola evaluasi, dispensasi, nilai berbasis rubrik, dan feedback privat.' : 'Kumpulkan tugas dengan tanda terima QR scannable serta baca skor rubrik & feedback privat.') + '</p></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
      (isAdmin ? '<button type="button" class="btn btn-outline" data-act="open-dispensasi-modal">Kelola Dispensasi (' + (db.dispensasi || []).length + ')</button>' +
        '<button type="button" class="btn btn-primary" data-act="open-tugas-form">' + svg('plus') + '<span>Buat Tugas & Rubrik</span></button>' : '') +
      (isMhs && tugasBelum.length > 1 ? '<button type="button" class="btn btn-soft" data-act="open-bundel-modal">' + svg('upload') + '<span>Kumpul Bundel (' + tugasBelum.length + ')</span></button>' : '') +
      '</div></div>' + EXTRA.renderToolbar('tugas', resTgs.pg, 'Cari judul tugas, kategori (UTS/UAS/Kuis), atau mata kuliah...');

    if (resTgs.total === 0) return html + '<div class="state-box">' + svg('clipboard') + '<h3>Belum ada tugas yang cocok</h3></div>';

    html += '<div style="display:flex;flex-direction:column;gap:16px;">' +
      resTgs.items.map(function (t) {
        var mk = getCourseById(t.id_mk);
        var mySub = target ? db.pengumpulan.find(function (k) { return k.id_tugas === t.id_tugas && k.id_mahasiswa === target.id_user; }) : null;
        var allSubs = db.pengumpulan.filter(function (k) { return k.id_tugas === t.id_tugas; });
        var batas = target ? getBatasEfektif(t, target.id_user) : { tanggal: t.batas_waktu, dispensasi: null };

        var subBlock = isAdmin
          ? '<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border-subtle);">' +
            '<div style="font-size:13px;font-weight:700;margin-bottom:8px;">Pengumpulan Masuk (' + allSubs.length + ')</div>' +
            (allSubs.length === 0 ? '<p class="field-hint">Belum ada mahasiswa yang mengumpulkan.</p>' :
              '<div style="display:flex;flex-direction:column;gap:8px;">' + allSubs.map(function (sub) {
                var st = getUserById(sub.id_mahasiswa) || { nama_lengkap: sub.id_mahasiswa, nim_nidn: '-' };
                var dinilai = sub.status_penilaian === 'Dinilai';
                return '<div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-canvas);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">' +
                  '<div><strong>' + esc(st.nama_lengkap) + '</strong> <span class="mono field-hint">(' + esc(st.nim_nidn) + ')</span>' +
                  '<div class="field-hint"><a href="' + esc(sub.file_jawaban_url) + '" target="_blank" rel="noopener noreferrer">' + esc(sub.nama_file) + '</a> | ' + esc(sub.waktu_kumpul) + '</div></div>' +
                  '<div style="display:flex;align-items:center;gap:8px;">' +
                  '<span class="badge ' + (dinilai ? 'badge-green' : 'badge-yellow') + '">' + (dinilai ? ('Nilai: ' + sub.nilai_angka) : esc(sub.status_penilaian)) + '</span>' +
                  '<button type="button" class="btn btn-sm btn-primary" data-act="open-nilai-modal" data-id="' + esc(sub.id_submit) + '">Nilai & Feedback</button></div></div>';
              }).join('') + '</div>') + '</div>'
          : '<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border-subtle);">' +
            (mySub
              ? '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">' +
                '<div><span class="badge badge-green">Sudah Dikumpulkan</span> <span class="field-hint">' + esc(mySub.waktu_kumpul) + ' | Resi: <strong class="mono">' + esc(mySub.no_tanda_terima || '-') + '</strong></span></div>' +
                '<div style="display:flex;align-items:center;gap:8px;"><span class="badge badge-blue">' + (mySub.status_penilaian === 'Dinilai' ? ('Skor Akhir: ' + mySub.nilai_angka + ' / 100') : 'Menunggu Penilaian') + '</span>' +
                (mySub.no_tanda_terima ? '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-resi-tugas" data-id="' + esc(mySub.id_submit) + '">' + svg('printer') + '<span>Tanda Terima QR</span></button>' : '') + '</div></div>' +
                (isMhs && mySub.feedback_privat ? '<div class="private-feedback-box"><div class="points-ink" style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px;">' + svg('lock') + '<span>Feedback Privat Dosen (Hanya Terlihat oleh Anda)</span></div><p style="font-size:13.5px;margin-top:4px;">' + esc(mySub.feedback_privat) + '</p></div>' : '')
              : '<span class="badge badge-red">Belum dikumpulkan</span>') + '</div>';

        return '<article class="card"><div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;">' +
          '<div><div style="display:flex;flex-wrap:wrap;gap:6px;"><span class="badge badge-blue">' + esc(t.kategori_nilai) + ' (' + esc(t.bobot_persen) + '%)</span>' +
          '<span class="badge badge-neutral">' + esc(mk.kode_mk + ' - ' + mk.nama_mk) + '</span>' +
          '<span class="badge badge-yellow">Batas: ' + esc(batas.tanggal) + (batas.dispensasi ? ' (Dispensasi)' : '') + '</span></div>' +
          '<h2 style="font-size:16.5px;margin-top:8px;">' + esc(t.judul_tugas) + '</h2>' +
          '<p style="font-size:13.5px;color:var(--text-sub);margin-top:4px;">' + esc(t.deskripsi) + '</p></div>' +
          '<div style="display:flex;gap:8px;flex-shrink:0;">' +
          (isMhs ? '<button type="button" class="btn btn-sm btn-primary" data-act="open-submit-tugas" data-id="' + esc(t.id_tugas) + '">' + svg('upload') + '<span>' + (mySub ? 'Perbarui' : 'Kumpulkan') + '</span></button>' : '') +
          (isAdmin ? '<button type="button" class="btn btn-sm btn-danger" data-act="hapus-tugas" data-id="' + esc(t.id_tugas) + '">Hapus</button>' : '') + '</div></div>' +
          '<div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--bg-subtle);display:flex;flex-wrap:wrap;gap:8px;align-items:center;">' +
          '<span style="font-size:12px;font-weight:700;color:var(--text-muted);">Rubrik:</span>' +
          (t.rubrik || []).map(function (r) { return '<span class="badge badge-neutral" style="background:var(--bg-surface);border:1px solid var(--border-subtle);">' + esc(r.kriteria) + ' (' + esc(r.bobot) + '%)</span>'; }).join('') + '</div>' +
          subBlock + '</article>';
      }).join('') + '</div>' + EXTRA.renderPagination('tugas', resTgs);
    return html;
  }

  // Bimbingan & Antrean dengan Kartu Bukti Bimbingan, Klasifikasi Nomor, Token Verifikasi, Foto, Lampiran Dosen (#5, #6, #14, #15).
  function renderBimbinganView() {
    var db = state.db;
    var u = db.user;
    var isAdmin = u.peran === 'Admin';
    var isMhs = u.peran === 'Mahasiswa';
    var tab = state.ui.bimbinganTab;
    var target = getTargetStudent();

    var html = '<div class="section-head">' +
      '<div><h1 class="page-title">Bimbingan Skripsi & Antrean Konsultasi</h1>' +
      '<p class="page-sub">Kartu Bukti Bimbingan bernomor klasifikasi & token QR, lampiran file/gambar dosen pembimbing, dan tiket antrean 58/80mm.</p></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
      '<button type="button" class="btn btn-outline" data-act="cetak-bimbingan-pdf">' + svg('printer') + '<span>Lembar Kendali (PDF)</span></button>' +
      (isMhs && tab === 'riwayat' ? '<button type="button" class="btn btn-primary" data-act="open-bimbingan-form">' + svg('plus') + '<span>Ajukan Log Bimbingan</span></button>' : '') +
      (isMhs && tab === 'antrean' ? '<button type="button" class="btn btn-primary" data-act="open-antrean-form">' + svg('ticket') + '<span>Ambil Tiket Antrean</span></button>' : '') +
      '</div></div>';

    html += '<div class="tabs" role="tablist">' +
      '<button type="button" role="tab" aria-selected="' + (tab === 'riwayat') + '" class="tab-btn' + (tab === 'riwayat' ? ' active' : '') + '" data-act="bim-tab" data-tab="riwayat">Riwayat & Kartu Bukti (' + db.bimbingan.length + ')</button>' +
      '<button type="button" role="tab" aria-selected="' + (tab === 'antrean') + '" class="tab-btn' + (tab === 'antrean' ? ' active' : '') + '" data-act="bim-tab" data-tab="antrean">Antrean Offline/Online (' + db.antreanBimbingan.length + ')</button></div>';

    if (tab === 'antrean') {
      var resAnt = EXTRA.paginate(db.antreanBimbingan || [], state.ui, 'antrean', function (a) {
        var st = getUserById(a.id_mahasiswa);
        return a.no_antrean + ' ' + a.topik + ' ' + a.mode + ' ' + a.status + ' ' + (st ? st.nama_lengkap : '');
      });
      html += EXTRA.renderToolbar('antrean', resAnt.pg, 'Cari nomor antrean, nama mahasiswa, topik, atau mode...');
      if (resAnt.total === 0) {
        return html + '<div class="state-box">' + svg('ticket') + '<h3>Belum ada tiket antrean bimbingan</h3>' +
          (isMhs ? '<button type="button" class="btn btn-primary" data-act="open-antrean-form">Ambil Tiket Antrean</button>' : '') + '</div>';
      }
      return html + '<div class="grid-2">' + resAnt.items.map(function (a) {
        var st = getUserById(a.id_mahasiswa) || { nama_lengkap: a.id_mahasiswa, nim_nidn: '-' };
        var bCls = a.status === 'Selesai' ? 'badge-green' : (a.status === 'Dipanggil' ? 'badge-blue' : (a.status === 'Dibatalkan' ? 'badge-red' : 'badge-yellow'));
        return '<article class="card card-compact">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
          '<div style="display:flex;align-items:center;gap:8px;"><span class="mono points-ink" style="font-size:20px;font-weight:800;">' + esc(a.no_antrean) + '</span>' +
          '<span class="badge ' + (a.mode === 'Online' ? 'badge-sky' : 'badge-neutral') + '">' + esc(a.mode) + '</span></div>' +
          '<span class="badge ' + bCls + '">' + esc(a.status) + '</span></div>' +
          '<h2 style="font-size:15px;margin-top:8px;">' + esc(a.topik) + '</h2>' +
          '<p class="field-hint" style="margin-top:4px;">' + esc(st.nama_lengkap + ' (' + st.nim_nidn + ')') + '</p>' +
          '<p style="font-size:13px;margin-top:4px;"><strong>Jadwal:</strong> ' + esc(a.tanggal + ' | ' + a.sesi_jam) + '<br/><strong>Lokasi / Tautan:</strong> ' + esc(a.lokasi_atau_tautan) + '</p>' +
          (a.lampiran_dosen_url ? '<p style="font-size:13px;margin-top:6px;">' + svg('paperclip') + ' <a href="' + esc(a.lampiran_dosen_url) + '" target="_blank" rel="noopener noreferrer"><strong>Lampiran Pembimbing: ' + esc(a.lampiran_dosen_nama || 'Buka Berkas') + '</strong></a></p>' : '') +
          '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;">' +
          '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-tiket-antrean" data-id="' + esc(a.id_antrean) + '">' + svg('printer') + '<span>Tiket 58/80mm</span></button>' +
          '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-barcode" data-judul="Antrean ' + esc(a.no_antrean) + '" data-kode="' + esc(a.id_antrean) + '" data-sub="' + esc(st.nama_lengkap) + '" data-qr="' + esc(a.kode_qr) + '">' + svg('barcode') + '<span>Code128</span></button>' +
          (isAdmin ? '<button type="button" class="btn btn-sm btn-primary" data-act="open-antrean-kelola" data-id="' + esc(a.id_antrean) + '">Kelola / Lampirkan File</button>' : '') +
          '</div></article>';
      }).join('') + '</div>' + EXTRA.renderPagination('antrean', resAnt);
    }

    var allLogs = isAdmin ? db.bimbingan : db.bimbingan.filter(function (b) { return target && b.id_mahasiswa === target.id_user; });
    var resBim = EXTRA.paginate(allLogs, state.ui, 'bimbingan', function (b) {
      var st = getUserById(b.id_mahasiswa);
      return (b.no_bukti_bimbingan || '') + ' ' + (b.token_verifikasi || '') + ' ' + b.topik_bab + ' ' + b.status_acc + ' ' + (st ? st.nama_lengkap : '');
    });
    html += EXTRA.renderToolbar('bimbingan', resBim.pg, 'Cari nomor bukti bimbingan, token, topik, atau nama...');
    if (resBim.total === 0) return html + '<div class="state-box">' + svg('cap') + '<h3>Belum ada riwayat bimbingan skripsi</h3></div>';

    return html + '<div style="display:flex;flex-direction:column;gap:14px;">' + resBim.items.map(function (b) {
      var st = getUserById(b.id_mahasiswa) || { nama_lengkap: b.id_mahasiswa, nim_nidn: '-' };
      var bc = b.status_acc === 'ACC' ? 'badge-green' : (b.status_acc === 'Revisi' ? 'badge-yellow' : 'badge-neutral');
      return '<article class="card">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">' +
        '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
        '<span class="badge ' + bc + '">' + esc(b.status_acc === 'ACC' ? 'ACC Lanjut Bab' : b.status_acc) + '</span>' +
        '<span class="badge badge-blue mono">' + esc(b.no_bukti_bimbingan || b.id_bimbingan) + '</span>' +
        '<span class="badge badge-sky">' + esc(b.metode || 'Offline') + '</span>' +
        '<span class="field-hint mono">' + esc(b.tanggal_bimbingan) + '</span>' +
        (isAdmin ? '<strong>' + esc(st.nama_lengkap) + '</strong>' : '') + '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
        '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-bukti-bim" data-id="' + esc(b.id_bimbingan) + '">' + svg('printer') + '<span>Kartu Bukti PDF</span></button>' +
        '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-barcode" data-judul="Bukti Bimbingan" data-kode="' + esc(b.no_bukti_bimbingan || b.id_bimbingan) + '" data-sub="' + esc(st.nama_lengkap) + '" data-qr="' + esc(b.token_verifikasi || '') + '">' + svg('barcode') + '<span>Code128</span></button>' +
        (isAdmin ? '<button type="button" class="btn btn-sm btn-primary" data-act="open-arahan-modal" data-id="' + esc(b.id_bimbingan) + '">Arahan & Lampiran</button>' : '') +
        '</div></div>' +
        '<h2 style="font-size:15.5px;margin-top:10px;">' + esc(b.topik_bab) + '</h2>' +
        '<div class="field-hint mono" style="margin-top:3px;">Token Verifikasi: <strong>' + esc(b.token_verifikasi || '-') + '</strong></div>' +
        '<p style="font-size:13.5px;color:var(--text-sub);margin-top:6px;"><strong>Progres Mahasiswa:</strong> ' + esc(b.catatan_mahasiswa) + '</p>' +
        (b.file_draft_url ? '<p style="font-size:13px;margin-top:4px;"><a href="' + esc(b.file_draft_url) + '" target="_blank" rel="noopener noreferrer">Buka Draf Naskah Mahasiswa</a></p>' : '') +
        '<div style="margin-top:10px;padding:12px;border-radius:10px;background:var(--bg-subtle);">' +
        '<div class="field-hint" style="font-weight:700;">Arahan Dosen Pembimbing:</div>' +
        '<p style="font-size:13.5px;margin-top:3px;">' + esc(b.arahan_dosen || 'Menunggu tanggapan dosen pembimbing.') + '</p>' +
        (b.lampiran_dosen_url ? '<p style="font-size:13px;margin-top:6px;"><a href="' + esc(b.lampiran_dosen_url) + '" target="_blank" rel="noopener noreferrer"><strong>Lampiran File/Gambar Pembimbing: ' + esc(b.lampiran_dosen_nama || 'Unduh Lampiran') + '</strong></a></p>' : '') +
        (b.foto_bimbingan_url ? '<div style="margin-top:8px;"><img src="' + esc(b.foto_bimbingan_url) + '" width="200" height="125" alt="Dokumentasi foto bimbingan" style="max-height:125px;border-radius:10px;object-fit:cover;border:1px solid var(--border-subtle);" /></div>' : '') +
        '</div></article>';
    }).join('') + '</div>' + EXTRA.renderPagination('bimbingan', resBim);
  }

  // Gift, Hadiah Bergambar, Kas Deposit Poin Min Rp1.000.000 & Audit Keamanan Asal-Usul Poin (#9, #14, #20).
  function renderGiftView() {
    var db = state.db;
    var u = db.user;
    var isAdmin = u.peran === 'Admin';
    var kas = db.ringkasanKas || { total_deposit_rp: 0, total_pencairan_rp: 0, nilai_poin_beredar_rp: 0, sisa_kas_rp: 0, kurs_per_poin: 100, min_deposit_rp: 1000000 };

    var html = '<div class="section-head">' +
      '<div><h1 class="page-title">Gift Apresiasi, Kas Deposit & Katalog Hadiah</h1>' +
      '<p class="page-sub">Nilai tukar 1 poin = ' + EXTRA.formatRp(kas.kurs_per_poin) + '. Seluruh transaksi poin terikat saldo deposit kas dan diaudit asal-usulnya sebelum pencairan.</p></div>' +
      (isAdmin
        ? '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
          '<button type="button" class="btn btn-green" data-act="open-deposit-modal">' + svg('wallet') + '<span>Deposit Kas (Min 1 Jt)</span></button>' +
          '<button type="button" class="btn btn-outline" data-act="open-hadiah-form">' + svg('plus') + '<span>Tambah Hadiah</span></button>' +
          '<button type="button" class="btn btn-accent" data-act="open-beri-gift">' + svg('gift') + '<span>Kirim Gift Poin</span></button></div>'
        : '<div class="pill-metric yellow tabular">' + svg('gift') + '<span>Saldo: ' + Number(u.total_poin || 0) + ' Poin (' + EXTRA.formatRp(Number(u.total_poin || 0) * kas.kurs_per_poin) + ')</span></div>') +
      '</div>';

    if (isAdmin) {
      html += '<div class="stats-grid">' +
        '<div class="stat-card"><span class="stat-label">Total Deposit Kas</span><span class="stat-val green tabular">' + EXTRA.formatRp(kas.total_deposit_rp) + '</span></div>' +
        '<div class="stat-card"><span class="stat-label">Poin Beredar (Setara Rp)</span><span class="stat-val blue tabular">' + EXTRA.formatRp(kas.nilai_poin_beredar_rp) + '</span></div>' +
        '<div class="stat-card"><span class="stat-label">Hadiah Sudah Dicairkan</span><span class="stat-val yellow tabular">' + EXTRA.formatRp(kas.total_pencairan_rp) + '</span></div>' +
        '<div class="stat-card"><span class="stat-label">Sisa Kas Siap Pakai</span><span class="stat-val tabular">' + EXTRA.formatRp(kas.sisa_kas_rp) + '</span></div></div>';
    }

    html += '<section aria-label="Katalog hadiah penukaran"><h2 style="font-size:15.5px;margin-bottom:10px;">Katalog Penukaran Hadiah</h2>' +
      '<div class="grid-2">' + db.katalogHadiah.map(function (h) {
        var cukup = !isAdmin && Number(u.total_poin || 0) >= Number(h.nominal_poin_dibutuhkan) && Number(h.stok) > 0;
        var thumb = h.gambar_url
          ? '<img src="' + esc(h.gambar_url) + '" width="72" height="72" alt="Gambar ' + esc(h.nama_hadiah) + '" class="gift-thumb" />'
          : '<div class="gift-thumb-placeholder" style="background:' + (h.jenis === 'Rupiah' ? '#16A34A' : '#6D28D9') + ';">' + svg(h.jenis === 'Rupiah' ? 'wallet' : 'gift') + '</div>';
        return '<article class="card card-compact"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">' +
          '<div style="display:flex;gap:12px;align-items:center;min-width:0;">' + thumb +
          '<div style="min-width:0;"><span class="badge ' + (h.jenis === 'Rupiah' ? 'badge-green' : 'badge-yellow') + '">' + esc(h.jenis) + ' | Stok ' + esc(h.stok) + '</span>' +
          '<h3 style="font-size:15px;margin-top:6px;">' + esc(h.nama_hadiah) + '</h3>' +
          '<p class="field-hint" style="margin-top:2px;">' + esc(h.keterangan) + '</p>' +
          '<div class="tabular points-ink" style="font-size:14.5px;font-weight:800;margin-top:6px;">' + esc(h.nominal_poin_dibutuhkan) + ' Poin <span class="field-hint">(' + EXTRA.formatRp(h.nilai_rupiah) + ')</span></div></div></div>' +
          (!isAdmin
            ? '<button type="button" class="btn btn-sm ' + (cukup ? 'btn-primary' : 'btn-outline') + '" data-act="open-tukar-modal" data-id="' + esc(h.id_hadiah) + '"' + (cukup ? '' : ' disabled') + '>' + (cukup ? 'Tukar' : 'Kurang') + '</button>'
            : '<button type="button" class="btn btn-sm btn-outline" data-act="open-hadiah-form" data-id="' + esc(h.id_hadiah) + '">Edit</button>') +
          '</div></article>';
      }).join('') + '</div></section>';

    var resTrx = EXTRA.paginate(db.transaksiGift || [], state.ui, 'giftTrx', function (t) {
      var st = getUserById(t.id_mahasiswa);
      return t.id_transaksi + ' ' + t.keterangan + ' ' + t.status_klaim + ' ' + (st ? st.nama_lengkap : '');
    });

    html += EXTRA.renderToolbar('giftTrx', resTrx.pg, 'Cari ID transaksi, mahasiswa, atau keterangan gift...') +
      '<section class="card"><h2 style="font-size:15.5px;margin-bottom:12px;">Riwayat Gift & Klaim Penukaran (' + resTrx.total + ')</h2>' +
      (resTrx.total === 0 ? '<p class="field-hint">Belum ada transaksi poin.</p>' :
        '<div class="table-wrap"><table class="table"><thead><tr><th>Tanggal & Keterangan</th><th>Poin & Nilai Rp</th><th>Integritas & Status</th><th>Aksi</th></tr></thead><tbody>' +
        resTrx.items.map(function (t) {
          var st = getUserById(t.id_mahasiswa) || { nama_lengkap: t.id_mahasiswa };
          var isGift = t.jenis_transaksi === 'Gift_Dosen';
          var bc = t.status_klaim === 'Selesai' ? 'badge-green' : (t.status_klaim === 'Ditolak' ? 'badge-red' : 'badge-yellow');
          return '<tr><td><strong>' + esc(t.keterangan) + '</strong><div class="field-hint">' + esc(t.tanggal) + ' | ' + esc(t.id_transaksi) + (isAdmin ? (' | ' + esc(st.nama_lengkap)) : '') + '</div></td>' +
            '<td class="tabular"><strong style="color:' + (isGift ? 'var(--brand-green-ink)' : 'var(--brand-yellow-ink)') + ';">' + (isGift ? '+' : '-') + esc(t.jumlah_poin) + ' pt</strong>' +
            '<div class="field-hint">' + EXTRA.formatRp(t.nilai_rupiah) + '</div></td>' +
            '<td><span class="badge ' + bc + '">' + esc(String(t.status_klaim).replace('_', ' ')) + '</span> ' +
            '<span class="badge ' + (t.valid_integritas !== false ? 'badge-sky' : 'badge-red') + '">' + (t.valid_integritas !== false ? 'HMAC Sah' : 'Cek Integritas') + '</span></td>' +
            '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-bukti-gift" data-id="' + esc(t.id_transaksi) + '">' + svg('printer') + '<span>Bukti</span></button>' +
            (isAdmin && t.status_klaim === 'Menunggu_ACC' ? '<button type="button" class="btn btn-sm btn-primary" data-act="open-audit-klaim" data-id="' + esc(t.id_transaksi) + '">' + svg('shield') + '<span>Tinjau Asal Poin & ACC</span></button>' : '') +
            '</div></td></tr>';
        }).join('') + '</tbody></table></div>' + EXTRA.renderPagination('giftTrx', resTrx)) + '</section>';

    if (isAdmin && db.kasDeposit && db.kasDeposit.length > 0) {
      html += '<section class="card"><h2 style="font-size:15px;margin-bottom:10px;">Buku Besar Kas Deposit & Pencairan (' + db.kasDeposit.length + ')</h2>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Nominal Rupiah</th><th>Keterangan</th></tr></thead><tbody>' +
        db.kasDeposit.slice(0, 10).map(function (k) {
          return '<tr><td class="mono">' + esc(k.tanggal) + '</td><td><span class="badge ' + (k.jenis === 'DEPOSIT' ? 'badge-green' : 'badge-yellow') + '">' + esc(k.jenis) + '</span></td>' +
            '<td class="tabular"><strong>' + EXTRA.formatRp(k.nominal_rupiah) + '</strong></td><td>' + esc(k.keterangan) + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
    }
    return html;
  }

  function bukaModalKartuDigital(studentId) {
    var db = state.db;
    var isAdmin = db.user.peran === 'Admin';
    var students = db.pengguna.filter(function (u) { return u.peran === 'Mahasiswa'; });
    var chosen = studentId ? getUserById(studentId) : (isAdmin ? students[0] : getTargetStudent());
    if (!chosen) { toast('Belum ada data mahasiswa untuk ditampilkan.', 'warning'); return; }
    state.ui.cardStudentId = chosen.id_user;
    var courses = getStudentCourses(chosen.id_user);
    var foto = chosen.foto_url || IKON.avatarInisial(chosen.nama_lengkap, 'Mahasiswa');
    var set = db.pengaturan;
    var kodeKartu = chosen.kode_qr_kartu || ('KDM-' + chosen.nim_nidn + '-LOCAL');
    var urlQr = PRINTER.buatUrlVerifikasi(kodeKartu, set.site_url);
    var logoKartu = set.kartu_logo_url || set.logo_url || '';
    var bgKartuStyle = set.kartu_bg_url ? (' style="background-image:linear-gradient(135deg,rgba(15,23,42,0.84),rgba(30,58,138,0.78)),url(\'' + esc(set.kartu_bg_url) + '\');background-size:cover;"') : '';

    var selector = isAdmin
      ? '<div class="field" style="margin-bottom:14px;"><label for="card-mhs-select">Pilih Mahasiswa</label><select id="card-mhs-select" class="select">' +
        students.map(function (s) { return '<option value="' + esc(s.id_user) + '"' + (s.id_user === chosen.id_user ? ' selected' : '') + '>' + esc(s.nama_lengkap + ' (' + s.nim_nidn + ')') + '</option>'; }).join('') + '</select></div>'
      : '';

    var body = selector +
      '<div class="id-card-visual"' + bgKartuStyle + '>' +
      '<div class="id-card-stripe"></div>' +
      '<div class="id-card-top"><div style="display:flex;align-items:center;gap:10px;">' +
      (logoKartu ? '<img src="' + esc(logoKartu) + '" width="44" height="44" alt="Logo Kartu" style="width:44px;height:44px;background:#fff;padding:3px;border-radius:8px;object-fit:contain;" />' : '') +
      '<div><div style="font-size:11.5px;font-weight:700;color:#DBEAFE;">KARTU DIGITAL MAHASISWA RESMI</div>' +
      '<div style="font-size:14.5px;font-weight:800;margin-top:2px;">' + esc(set.judul_lengkap) + '</div>' +
      '<div style="font-size:11.5px;color:#BFDBFE;">' + esc(set.semester_aktif + ' ' + set.tahun_akademik) + ' | NIP. ' + esc(set.nip) + '</div></div></div>' +
      '<div style="background:#FFFFFF;padding:5px;border-radius:10px;text-align:center;">' + QR.svg(urlQr, 92) +
      '<div style="color:#0F172A;font-size:9px;font-weight:800;margin-top:2px;">PINDAI QR</div></div></div>' +
      '<div class="id-card-body"><img src="' + foto + '" width="82" height="82" alt="Foto ' + esc(chosen.nama_lengkap) + '" class="id-card-photo" />' +
      '<div style="min-width:0;"><div style="font-size:18px;font-weight:800;">' + esc(chosen.nama_lengkap) + '</div>' +
      '<div class="mono" style="font-size:13.5px;color:#FEF08A;margin-top:3px;">NIM: ' + esc(chosen.nim_nidn) + '</div>' +
      '<div style="font-size:12.5px;color:#DBEAFE;margin-top:2px;word-break:break-all;">' + esc(chosen.email) + '</div>' +
      '<div class="mono" style="font-size:10.5px;color:#BFDBFE;margin-top:4px;">' + esc(kodeKartu) + '</div></div></div>' +
      '<div class="id-card-courses">' + courses.map(function (c) { return '<span class="id-card-chip">' + esc(c.kode_mk + ' | ' + c.nama_mk) + '</span>'; }).join('') + '</div></div>' +
      '<div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:16px;">' +
      '<button type="button" class="btn btn-sm btn-outline" data-act="cetak-barcode" data-judul="' + esc(chosen.nama_lengkap) + '" data-kode="' + esc(chosen.nim_nidn) + '" data-sub="Kartu Digital Mahasiswa" data-qr="' + esc(kodeKartu) + '">' + svg('barcode') + '<span>Label Code128</span></button>' +
      '<button type="button" class="btn btn-sm btn-outline" data-act="download-card-pdf">' + svg('printer') + '<span>Cetak PDF</span></button>' +
      '<button type="button" class="btn btn-sm btn-primary" data-act="download-card-jpg">' + svg('download') + '<span>Unduh JPG (Sesuai Layar)</span></button></div>';

    bukaModal('Kartu Digital Mahasiswa', body);
  }

  function bukaModalDocumentReader(idItem) {
    var item = (state.db.sumberBelajar || []).find(function (s) { return s.id_item === idItem; });
    if (!item) return;
    var url = String(item.url_atau_file_id || '');
    var embedUrl = url;
    var mDrive = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    var mDocs = url.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
    var mYt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
    if (mDrive) embedUrl = 'https://drive.google.com/file/d/' + mDrive[1] + '/preview';
    else if (mDocs) embedUrl = 'https://docs.google.com/' + mDocs[1] + '/d/' + mDocs[2] + '/preview';
    else if (mYt) embedUrl = 'https://www.youtube.com/embed/' + mYt[1];

    bukaModal('Document Reader: ' + item.judul,
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">' +
      '<span class="badge badge-blue">' + esc(item.kategori) + '</span>' +
      '<a class="btn btn-sm btn-soft" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + svg('link') + '<span>Buka Sumber Asli</span></a></div>' +
      '<iframe class="reader-frame" src="' + esc(embedUrl) + '" title="Pratinjau ' + esc(item.judul) + '" width="600" height="460" allow="autoplay; fullscreen"></iframe>' +
      '<p class="field-hint" style="margin-top:8px;">Jika situs tujuan membatasi embed iframe, klik tombol Buka Sumber Asli di kanan atas.</p>');
  }

  var _strukAktif = null;
  function bukaModalThermal(judul, kodeTemplate, dataVars, namaFile) {
    var tplObj = (state.db.strukTemplate || []).find(function (t) { return t.kode_template === kodeTemplate; }) || {
      lebar_mm: 58, isi_template: '[C][B]{{NAMA_LMS}}\n[===]\n[QR]{{QR_URL}}\n[C]{{KODE_QR}}'
    };
    var enriched = Object.assign({}, dataVars);
    // Pastikan direktif [QR] pada struk memuat URL verifikasi publik scannable!
    var qrUrl = PRINTER.buatUrlVerifikasi(enriched.KODE_QR || '', state.db.pengaturan.site_url);
    var isiStruk = String(tplObj.isi_template || '').replace(/\[QR\]\{\{KODE_QR\}\}/g, '[QR]' + qrUrl);
    _strukAktif = { isi: isiStruk, data: enriched, lebar: Number(tplObj.lebar_mm) === 80 ? 80 : 58, namaFile: namaFile || kodeTemplate.toLowerCase() };
    renderModalThermal(judul);
  }

  function renderModalThermal(judul) {
    var s = _strukAktif;
    var body = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
      '<span class="field-hint">Lebar kertas thermal:</span><div style="display:flex;gap:6px;">' +
      '<button type="button" class="btn btn-sm ' + (s.lebar === 58 ? 'btn-primary' : 'btn-outline') + '" data-act="thermal-width" data-w="58">58 mm</button>' +
      '<button type="button" class="btn btn-sm ' + (s.lebar === 80 ? 'btn-primary' : 'btn-outline') + '" data-act="thermal-width" data-w="80">80 mm</button></div></div>' +
      '<div class="thermal-stage">' + PRINTER.renderHtml(s.isi, s.data, s.lebar) + '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;justify-content:center;">' +
      '<button type="button" class="btn btn-sm btn-primary" data-act="thermal-print">' + svg('printer') + '<span>Cetak Browser</span></button>' +
      '<button type="button" class="btn btn-sm btn-soft" data-act="thermal-bt">Bluetooth ESC/POS</button>' +
      '<button type="button" class="btn btn-sm btn-outline" data-act="thermal-rawbt">RawBT Android</button>' +
      '<button type="button" class="btn btn-sm btn-outline" data-act="thermal-png">Unduh PNG</button>' +
      '<button type="button" class="btn btn-sm btn-green" data-act="thermal-wa">Salin Teks WA</button></div>';
    bukaModal(judul || 'Pratinjau Struk Thermal', body);
  }

  function bukaModalVerifikasiPublik() {
    bukaModal('Verifikasi Keaslian Kode QR & Token',
      '<form id="form-ver-modal" style="display:flex;flex-direction:column;gap:12px;">' +
      '<div class="field"><label for="ver-m-kode">Masukkan Kode QR / Token Bukti Bimbingan</label>' +
      '<input id="ver-m-kode" class="input mono" placeholder="KDM-... / TBIM-... / TT-... / DOC-... / ANT-..." required /></div>' +
      '<button type="submit" class="btn btn-primary">Periksa Keaslian</button></form><div id="ver-m-result" style="margin-top:12px;"></div>');
  }

  function bukaModalSumberForm() {
    bukaModal('Tambah Sumber Belajar Baru',
      '<form id="form-sumber-baru" class="form-grid">' +
      '<div class="field"><label for="sb-mk">Mata Kuliah</label><select id="sb-mk" name="id_mk" class="select">' +
      state.db.mataKuliah.map(function (m) { return '<option value="' + esc(m.id_mk) + '">' + esc(m.kode_mk + ' - ' + m.nama_mk) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="sb-kat">Kategori</label><select id="sb-kat" name="kategori" class="select">' +
      '<option value="Modul Ajar">Modul Ajar</option><option value="Link Materi">Link Materi</option><option value="Tools">Tools / Aplikasi</option><option value="Template">Template (KTI / Skripsi)</option></select></div>' +
      '<div class="field field-full"><label for="sb-judul">Judul Materi / Template</label><input id="sb-judul" name="judul" class="input" required /></div>' +
      '<div class="field field-full"><label for="sb-desc">Deskripsi Singkat</label><textarea id="sb-desc" name="deskripsi" class="textarea" required></textarea></div>' +
      '<div class="field field-full"><label for="sb-url">Tautan URL (Google Drive / Docs / YouTube / PDF)</label><input id="sb-url" name="url_atau_file_id" type="url" class="input" placeholder="https://..." required /></div>' +
      '<div class="field field-full"><label for="sb-cov">URL Gambar Sampul / Cover (opsional, rasio 16:9)</label><input id="sb-cov" name="cover_url" type="url" class="input" placeholder="https://..." /></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Simpan Sumber Belajar</button></div></form>');
  }

  function bukaModalTugasForm() {
    bukaModal('Buat Tugas & Rubrik Penilaian',
      '<form id="form-tugas-baru" class="form-grid">' +
      '<div class="field"><label for="tg-mk">Mata Kuliah</label><select id="tg-mk" name="id_mk" class="select">' +
      state.db.mataKuliah.map(function (m) { return '<option value="' + esc(m.id_mk) + '">' + esc(m.kode_mk + ' - ' + m.nama_mk) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="tg-kat">Komponen Evaluasi</label><select id="tg-kat" name="kategori_nilai" class="select"><option value="Tugas">Tugas</option><option value="Kuis">Kuis</option><option value="UTS">UTS</option><option value="UAS">UAS</option></select></div>' +
      '<div class="field field-full"><label for="tg-judul">Judul Tugas</label><input id="tg-judul" name="judul_tugas" class="input" required /></div>' +
      '<div class="field field-full"><label for="tg-desc">Instruksi Pengerjaan</label><textarea id="tg-desc" name="deskripsi" class="textarea" required></textarea></div>' +
      '<div class="field"><label for="tg-bobot">Bobot Komponen (%)</label><input id="tg-bobot" name="bobot_persen" type="number" min="5" max="100" value="20" class="input" required /></div>' +
      '<div class="field"><label for="tg-due">Batas Waktu (Due Date)</label><input id="tg-due" name="batas_waktu" type="date" class="input" required /></div>' +
      '<div class="field"><label for="tg-r1">Kriteria Rubrik 1 (60%)</label><input id="tg-r1" name="rubrik1" class="input" value="Ketepatan Analisis & Substansi" required /></div>' +
      '<div class="field"><label for="tg-r2">Kriteria Rubrik 2 (40%)</label><input id="tg-r2" name="rubrik2" class="input" value="Sistematika Penulisan & Referensi" required /></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Publikasikan Tugas</button></div></form>');
  }

  function bukaModalSubmitTugas(idTugas) {
    var t = state.db.tugas.find(function (x) { return x.id_tugas === idTugas; });
    if (!t) return;
    bukaModal('Kumpulkan Jawaban Tugas',
      '<form id="form-submit-tugas" data-id="' + esc(idTugas) + '" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div style="padding:12px;border-radius:10px;background:var(--bg-blue-tint);"><strong>' + esc(t.judul_tugas) + '</strong><div class="field-hint">Batas waktu: ' + esc(t.batas_waktu) + '</div></div>' +
      '<div class="field"><label for="sub-url">Tautan Berkas Jawaban (Google Drive / Docs)</label><input id="sub-url" name="file_jawaban_url" type="url" class="input" placeholder="https://drive.google.com/..." required /></div>' +
      '<div class="field"><label for="sub-nama">Nama Berkas</label><input id="sub-nama" name="nama_file" class="input" placeholder="NIM_Nama_Tugas1.pdf" required /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Kirim & Terbitkan Tanda Terima QR</button></div></form>');
  }

  function bukaModalBundelTugas() {
    var u = state.db.user;
    var belum = state.db.tugas.filter(function (t) { return !state.db.pengumpulan.some(function (k) { return k.id_tugas === t.id_tugas && k.id_mahasiswa === u.id_user; }); });
    bukaModal('Kumpulkan Bundel Tugas Sekaligus',
      '<form id="form-bundel-tugas" style="display:flex;flex-direction:column;gap:12px;">' +
      belum.map(function (t) {
        return '<label style="display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--border-subtle);border-radius:10px;"><input type="checkbox" name="bundel_id" value="' + esc(t.id_tugas) + '" checked /><span><strong>' + esc(t.judul_tugas) + '</strong></span></label>';
      }).join('') +
      '<div class="field"><label for="bnd-url">Tautan Folder / Berkas Jawaban</label><input id="bnd-url" name="url" type="url" class="input" required /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Kirim Bundel</button></div></form>');
  }

  function bukaModalNilaiTugas(idSubmit) {
    var sub = state.db.pengumpulan.find(function (s) { return s.id_submit === idSubmit; });
    if (!sub) return;
    var t = state.db.tugas.find(function (x) { return x.id_tugas === sub.id_tugas; }) || { judul_tugas: '-', rubrik: [] };
    var st = getUserById(sub.id_mahasiswa) || { nama_lengkap: sub.id_mahasiswa };
    var rubrik = (t.rubrik && t.rubrik.length) ? t.rubrik : [{ kriteria: 'Skor Utama', bobot: 100 }];

    bukaModal('Penilaian Rubrik: ' + st.nama_lengkap,
      '<form id="form-nilai-tugas" data-id="' + esc(idSubmit) + '" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div style="padding:12px;border-radius:10px;background:var(--bg-subtle);"><strong>' + esc(t.judul_tugas) + '</strong><div class="field-hint"><a href="' + esc(sub.file_jawaban_url) + '" target="_blank" rel="noopener noreferrer">' + esc(sub.nama_file) + '</a></div></div>' +
      rubrik.map(function (r, idx) {
        var val = (sub.detail_rubrik && sub.detail_rubrik[idx] !== undefined) ? sub.detail_rubrik[idx] : 85;
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px;border:1px solid var(--border-subtle);border-radius:10px;"><label for="rub-' + idx + '" style="font-size:13.5px;font-weight:600;">' + esc(r.kriteria) + ' (' + esc(r.bobot) + '%)</label><input id="rub-' + idx + '" type="number" min="0" max="100" value="' + esc(val) + '" data-bobot="' + esc(r.bobot) + '" class="input rubrik-skor" style="width:92px;text-align:center;" required /></div>';
      }).join('') +
      '<div class="field"><label for="nilai-fb">Feedback Privat (khusus ' + esc(st.nama_lengkap) + ')</label><textarea id="nilai-fb" name="feedback_privat" class="textarea" required>' + esc(sub.feedback_privat || '') + '</textarea></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-green">Simpan Nilai & Feedback</button></div></form>');
  }

  function bukaModalDispensasi() {
    var mhs = state.db.pengguna.filter(function (u) { return u.peran === 'Mahasiswa'; });
    var list = state.db.dispensasi || [];
    bukaModal('Kelola Dispensasi Tenggat Tugas',
      '<form id="form-dispensasi" class="form-grid" style="margin-bottom:16px;">' +
      '<div class="field"><label for="dsp-tgs">Tugas</label><select id="dsp-tgs" name="id_tugas" class="select">' + state.db.tugas.map(function (t) { return '<option value="' + esc(t.id_tugas) + '">' + esc(t.judul_tugas) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="dsp-mhs">Mahasiswa</label><select id="dsp-mhs" name="id_mahasiswa" class="select">' + mhs.map(function (m) { return '<option value="' + esc(m.id_user) + '">' + esc(m.nama_lengkap) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="dsp-tgl">Batas Waktu Baru</label><input id="dsp-tgl" name="batas_baru" type="date" class="input" required /></div>' +
      '<div class="field"><label for="dsp-al">Alasan</label><input id="dsp-al" name="alasan" class="input" required /></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary">Simpan Dispensasi</button></div></form>' +
      (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Mahasiswa</th><th>Batas Baru</th><th>Aksi</th></tr></thead><tbody>' +
        list.map(function (d) { var st = getUserById(d.id_mahasiswa) || { nama_lengkap: d.id_mahasiswa }; return '<tr><td>' + esc(st.nama_lengkap) + '</td><td class="mono">' + esc(d.batas_baru) + '</td><td><button type="button" class="btn btn-sm btn-danger" data-act="hapus-dispensasi" data-id="' + esc(d.id_dispensasi) + '">Hapus</button></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="field-hint">Belum ada dispensasi aktif.</p>'));
  }

  function bukaModalBimbinganForm() {
    state.pendingUploadDataUrl = null;
    bukaModal('Ajukan Log Bimbingan Skripsi',
      '<form id="form-bimbingan-baru" class="form-grid">' +
      '<div class="field field-full"><label for="bm-topik">Topik / Bab Bimbingan</label><input id="bm-topik" name="topik_bab" class="input" required /></div>' +
      '<div class="field"><label for="bm-metode">Metode</label><select id="bm-metode" name="metode" class="select"><option value="Offline">Offline (Tatap Muka)</option><option value="Online">Online (Daring)</option></select></div>' +
      '<div class="field"><label for="bm-url">Tautan Draf Naskah (opsional)</label><input id="bm-url" name="file_draft_url" type="url" class="input" placeholder="https://docs.google.com/..." /></div>' +
      '<div class="field field-full"><label for="bm-foto-file">Unggah Foto Dokumentasi Bimbingan (opsional, JPG/PNG)</label><input id="bm-foto-file" type="file" accept="image/*" class="input modal-file-upload" /></div>' +
      '<div class="field field-full"><label for="bm-cat">Ringkasan Progres & Pertanyaan</label><textarea id="bm-cat" name="catatan_mahasiswa" class="textarea" required></textarea></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Kirim Log & Terbitkan Nomor Bukti</button></div></form>');
  }

  function bukaModalArahanBimbingan(idBim) {
    var b = state.db.bimbingan.find(function (x) { return x.id_bimbingan === idBim; });
    if (!b) return;
    state.pendingUploadDataUrl = null;
    state.pendingUploadName = '';
    bukaModal('Arahan & Lampiran Pembimbing (' + (b.no_bukti_bimbingan || idBim) + ')',
      '<form id="form-arahan-bim" data-id="' + esc(idBim) + '" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div class="field"><label for="ar-status">Status Persetujuan</label><select id="ar-status" name="status_acc" class="select"><option value="Revisi"' + (b.status_acc === 'Revisi' ? ' selected' : '') + '>Revisi</option><option value="ACC"' + (b.status_acc === 'ACC' ? ' selected' : '') + '>ACC Lanjut Bab</option></select></div>' +
      '<div class="field"><label for="ar-teks">Arahan Pembimbing (dikirim via Email HTML ke mahasiswa & orang tua)</label><textarea id="ar-teks" name="arahan_dosen" class="textarea" required>' + esc(b.arahan_dosen || '') + '</textarea></div>' +
      '<div class="field"><label for="ar-file-url">Tautan File/Gambar Koreksi Dosen (opsional)</label><input id="ar-file-url" name="lampiran_dosen_url" type="url" class="input" value="' + esc(b.lampiran_dosen_url || '') + '" placeholder="https://drive.google.com/..." /></div>' +
      '<div class="field"><label for="ar-file-up">Atau Unggah Foto / Berkas Langsung (PDF/DOCX/JPG/PNG, maks 5MB)</label><input id="ar-file-up" type="file" accept=".pdf,.doc,.docx,image/*" class="input modal-file-upload" /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Simpan & Kirim Kartu Bukti HTML</button></div></form>');
  }

  function bukaModalKelolaAntrean(idAnt) {
    var a = state.db.antreanBimbingan.find(function (x) { return x.id_antrean === idAnt; });
    if (!a) return;
    state.pendingUploadDataUrl = null;
    state.pendingUploadName = '';
    bukaModal('Kelola Antrean ' + a.no_antrean + ' & Lampiran Pembimbing',
      '<form id="form-antrean-kelola" data-id="' + esc(idAnt) + '" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div class="field"><label for="ak-st">Status Antrean</label><select id="ak-st" name="status" class="select">' +
      ['Menunggu', 'Dipanggil', 'Selesai', 'Dibatalkan'].map(function (st) { return '<option value="' + st + '"' + (a.status === st ? ' selected' : '') + '>' + st + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="ak-lok">Ruang / Tautan Google Meet</label><input id="ak-lok" name="lokasi_atau_tautan" class="input" value="' + esc(a.lokasi_atau_tautan || '') + '" /></div>' +
      '<div class="field"><label for="ak-url">Tautan File/Gambar Lampiran Dosen (opsional)</label><input id="ak-url" name="lampiran_dosen_url" type="url" class="input" value="' + esc(a.lampiran_dosen_url || '') + '" placeholder="https://..." /></div>' +
      '<div class="field"><label for="ak-up">Atau Unggah File / Foto Bimbingan (PDF/DOCX/JPG/PNG)</label><input id="ak-up" type="file" accept=".pdf,.doc,.docx,image/*" class="input modal-file-upload" /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Simpan & Kirim Notifikasi</button></div></form>');
  }

  function bukaModalAntreanForm() {
    bukaModal('Ambil Tiket Antrean Bimbingan',
      '<form id="form-antrean-baru" class="form-grid">' +
      '<div class="field"><label for="an-tgl">Tanggal</label><input id="an-tgl" name="tanggal" type="date" class="input" value="' + new Date().toISOString().slice(0, 10) + '" required /></div>' +
      '<div class="field"><label for="an-sesi">Slot Sesi</label><select id="an-sesi" name="sesi_jam" class="select"><option value="09:00 - 09:30 WITA">09:00 - 09:30 WITA</option><option value="10:00 - 10:30 WITA">10:00 - 10:30 WITA</option><option value="13:30 - 14:00 WITA">13:30 - 14:00 WITA</option><option value="14:30 - 15:00 WITA">14:30 - 15:00 WITA</option></select></div>' +
      '<div class="field"><label for="an-mode">Mode</label><select id="an-mode" name="mode" class="select"><option value="Offline">Offline (Ruang Dosen)</option><option value="Online">Online (Google Meet / Zoom)</option></select></div>' +
      '<div class="field"><label for="an-lok">Catatan Lokasi / Tautan</label><input id="an-lok" name="lokasi_atau_tautan" class="input" placeholder="Ruang Dosen Prodi" /></div>' +
      '<div class="field field-full"><label for="an-topik">Topik Bimbingan</label><input id="an-topik" name="topik" class="input" required /></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Terbitkan Tiket Ber-QR</button></div></form>');
  }

  function bukaModalDepositKas() {
    var kas = state.db.ringkasanKas || { min_deposit_rp: 1000000, kurs_per_poin: 100 };
    bukaModal('Setor Deposit Kas Apresiasi Poin (Min. Rp1.000.000)',
      '<form id="form-deposit-kas" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div style="padding:12px;border-radius:10px;background:var(--bg-green-tint);color:var(--brand-green-ink);">' +
      '<strong>Aturan Transparansi Kas:</strong> Minimal deposit ' + EXTRA.formatRp(kas.min_deposit_rp) + ' (kurs ' + EXTRA.formatRp(kas.kurs_per_poin) + '/poin). Setiap pemberian poin & pencairan hadiah otomatis memotong kas tercatat.</div>' +
      '<div class="field"><label for="dep-nom">Nominal Deposit (Rupiah, minimal 1.000.000)</label><input id="dep-nom" name="nominal_rupiah" type="number" min="1000000" step="50000" value="1000000" class="input tabular" required /></div>' +
      '<div class="field"><label for="dep-ket">Keterangan / Sumber Dana</label><input id="dep-ket" name="keterangan" class="input" value="Deposit kas apresiasi perkuliahan" required /></div>' +
      '<div class="field"><label for="dep-bkt">Tautan Bukti Setor (opsional)</label><input id="dep-bkt" name="bukti_url" type="url" class="input" placeholder="https://..." /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-green">Catat Deposit Kas</button></div></form>');
  }

  function bukaModalAuditKlaim(idTrx) {
    var trx = state.db.transaksiGift.find(function (t) { return t.id_transaksi === idTrx; });
    if (!trx) return;
    bukaModal('Audit Keamanan & Asal-Usul Poin', '<div class="skeleton-block" style="height:100px;"></div>');
    API.Q('auditPoinMahasiswa', { id_mahasiswa: trx.id_mahasiswa }, { paksa: true })
      .then(function (au) {
        var aman = au.status_keamanan === 'VALID';
        var rowsHtml = (au.riwayat_asal_usul || []).map(function (r) {
          return '<tr><td class="mono" style="font-size:12px;">' + esc(r.tanggal) + '</td><td>' + esc(r.keterangan) + '</td>' +
            '<td class="tabular"><strong>' + (r.jenis_transaksi === 'Gift_Dosen' ? '+' : '-') + esc(r.jumlah_poin) + ' pt</strong></td>' +
            '<td><span class="badge ' + (r.valid_hmac !== false ? 'badge-green' : 'badge-red') + '">' + (r.valid_hmac !== false ? 'HMAC Valid' : 'Anomali') + '</span></td></tr>';
        }).join('');
        bukaModal('Audit Keamanan & Asal-Usul Poin: ' + au.mahasiswa.nama_lengkap,
          '<div class="card card-compact" style="margin-bottom:12px;background:' + (aman ? 'var(--bg-green-tint)' : 'var(--bg-red-tint)') + ';">' +
          '<strong>Status Integritas Transaksi: ' + esc(au.status_keamanan) + '</strong>' +
          '<div style="font-size:13px;margin-top:4px;">Total Poin Masuk: <strong>' + au.total_poin_masuk + '</strong> | Keluar: <strong>' + au.total_poin_keluar + '</strong> | Saldo Tercatat: <strong>' + au.saldo_tercatat + '</strong> (Kalkulasi: ' + au.saldo_kalkulasi + ')</div>' +
          '<div style="font-size:13px;margin-top:2px;">Klaim ini: <strong>' + esc(trx.keterangan) + '</strong> (' + esc(trx.jumlah_poin) + ' poin = <strong>' + EXTRA.formatRp(trx.nilai_rupiah) + '</strong>)</div></div>' +
          '<div class="table-wrap" style="max-height:220px;overflow-y:auto;margin-bottom:14px;"><table class="table"><thead><tr><th>Tanggal</th><th>Asal-Usul Perolehan Poin</th><th>Poin</th><th>HMAC</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' +
          '<form id="form-acc-audit" data-id="' + esc(idTrx) + '" style="display:flex;flex-direction:column;gap:10px;">' +
          '<div class="field"><label for="aud-cat">Catatan Verifikasi Dosen</label><input id="aud-cat" name="catatan_audit" class="input" value="Asal-usul poin valid dan diverifikasi dosen" required /></div>' +
          '<div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;">' +
          '<button type="button" class="btn btn-danger" data-act="proses-klaim" data-id="' + esc(idTrx) + '" data-status="Ditolak">Tolak & Kembalikan Poin</button>' +
          '<button type="submit" class="btn btn-green">ACC & Cairkan Hadiah</button></div></form>');
      })
      .catch(function (err) { tutupModal(); toast(err.message, 'error'); });
  }

  function bukaModalBeriGift() {
    var mhs = state.db.pengguna.filter(function (u) { return u.peran === 'Mahasiswa'; });
    var kas = state.db.ringkasanKas || { sisa_kas_rp: 0, kurs_per_poin: 100 };
    bukaModal('Kirim Gift Poin Apresiasi',
      '<form id="form-beri-gift" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div class="field-hint">Sisa kas deposit siap pakai: <strong>' + EXTRA.formatRp(kas.sisa_kas_rp) + '</strong> (kurs ' + EXTRA.formatRp(kas.kurs_per_poin) + '/poin).</div>' +
      '<div class="field"><label for="gf-mhs">Pilih Mahasiswa</label><select id="gf-mhs" name="id_mahasiswa" class="select">' +
      mhs.map(function (m) { return '<option value="' + esc(m.id_user) + '">' + esc(m.nama_lengkap + ' (' + m.nim_nidn + ') - Saldo ' + m.total_poin + ' pt') + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="gf-jml">Jumlah Poin</label><input id="gf-jml" name="jumlah_poin" type="number" min="10" max="5000" value="100" class="input" required /></div>' +
      '<div class="field"><label for="gf-ket">Alasan Apresiasi</label><input id="gf-ket" name="keterangan" class="input" required /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-accent">Kirim Poin Sekarang</button></div></form>');
  }

  function bukaModalHadiahForm(idHadiah) {
    var h = idHadiah ? state.db.katalogHadiah.find(function (x) { return x.id_hadiah === idHadiah; }) : null;
    bukaModal(h ? 'Edit Item Hadiah' : 'Tambah Item Hadiah Katalog',
      '<form id="form-hadiah-item" data-id="' + esc(idHadiah || '') + '" class="form-grid">' +
      '<div class="field field-full"><label for="hd-nama">Nama Hadiah</label><input id="hd-nama" name="nama_hadiah" class="input" value="' + esc(h ? h.nama_hadiah : '') + '" required /></div>' +
      '<div class="field"><label for="hd-jenis">Jenis</label><select id="hd-jenis" name="jenis" class="select"><option value="Voucher"' + (h && h.jenis === 'Voucher' ? ' selected' : '') + '>Voucher Belanja / Kuota</option><option value="Rupiah"' + (h && h.jenis === 'Rupiah' ? ' selected' : '') + '>Rupiah (Tunai / Transfer)</option></select></div>' +
      '<div class="field"><label for="hd-poin">Kebutuhan Poin</label><input id="hd-poin" name="nominal_poin_dibutuhkan" type="number" min="10" class="input" value="' + esc(h ? h.nominal_poin_dibutuhkan : 250) + '" required /></div>' +
      '<div class="field"><label for="hd-rp">Nilai Tukar (Rupiah)</label><input id="hd-rp" name="nilai_rupiah" type="number" min="1000" class="input" value="' + esc(h ? h.nilai_rupiah : 25000) + '" required /></div>' +
      '<div class="field"><label for="hd-stok">Stok</label><input id="hd-stok" name="stok" type="number" min="0" class="input" value="' + esc(h ? h.stok : 10) + '" required /></div>' +
      '<div class="field field-full"><label for="hd-img">URL Gambar Hadiah (opsional agar katalog menarik)</label><input id="hd-img" name="gambar_url" type="url" class="input" value="' + esc(h ? h.gambar_url : '') + '" placeholder="https://..." /></div>' +
      '<div class="field field-full"><label for="hd-ket">Keterangan Penyaluran</label><input id="hd-ket" name="keterangan" class="input" value="' + esc(h ? h.keterangan : '') + '" /></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Simpan Hadiah</button></div></form>');
  }

  function bukaModalTukarHadiah(idHadiah) {
    var h = state.db.katalogHadiah.find(function (x) { return x.id_hadiah === idHadiah; });
    if (!h) return;
    bukaModal('Ajukan Penukaran Hadiah',
      '<form id="form-tukar-hadiah" data-id="' + esc(idHadiah) + '" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div style="padding:12px;border-radius:10px;background:var(--bg-yellow-tint);color:var(--brand-yellow-ink);"><strong>' + esc(h.nama_hadiah) + '</strong><div>' + esc(h.nominal_poin_dibutuhkan) + ' Poin (' + EXTRA.formatRp(h.nilai_rupiah) + ')</div></div>' +
      '<div class="field"><label for="tk-cat">Catatan Penyaluran (No. WA / E-Wallet / Rekening)</label><input id="tk-cat" name="catatan_penyaluran" class="input" required /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Ajukan Penukaran</button></div></form>');
  }

  function bukaModalImporCsv() {
    bukaModal('Impor Massal Pengguna (CSV / Salin dari Excel)',
      '<form id="form-impor-csv" style="display:flex;flex-direction:column;gap:12px;">' +
      '<p class="field-hint">Format kolom: <code>username,nim_nidn,nama_lengkap,peran,email,no_hp,sandi_awal,judul_skripsi</code>. Anda bisa mengunggah file CSV atau menempel langsung baris dari Excel.</p>' +
      '<div><button type="button" class="btn btn-sm btn-outline" data-act="unduh-template-csv">' + svg('download') + '<span>Unduh Template CSV</span></button></div>' +
      '<div class="field"><label for="csv-file">Pilih File CSV</label><input id="csv-file" type="file" accept=".csv,.txt" class="input" /></div>' +
      '<div class="field"><label for="csv-text">Atau Tempel Data CSV / Excel di Sini</label><textarea id="csv-text" name="csv_text" class="textarea mono" rows="6" placeholder="username,nim_nidn,nama_lengkap,peran,email,no_hp,sandi_awal,judul_skripsi&#10;andi.mhs,230101040099,Andi Pratama,Mahasiswa,andi@mhs.ac.id,0852123456,123456,Judul Skripsi"></textarea></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Impor Sekarang</button></div></form>');
  }

  function bukaModalDeBuat(idTpl) {
    var tpls = state.db.dokumenTemplate || [];
    var chosen = (idTpl && tpls.find(function (x) { return x.id_template === idTpl; })) || tpls[0];
    if (!chosen) return;
    var skema = Array.isArray(chosen.skema_field) ? chosen.skema_field : [];
    var mhsList = state.db.pengguna.filter(function (u) { return u.peran === 'Mahasiswa'; });
    bukaModal('Terbitkan Dokumen Resmi: ' + chosen.nama_template,
      '<form id="form-de-terbit" data-tpl="' + esc(chosen.id_template) + '" class="form-grid">' +
      '<div class="field field-full"><label for="de-nama">Judul Dokumen</label><input id="de-nama" name="nama_dokumen" class="input" value="' + esc(chosen.nama_template) + '" required /></div>' +
      '<div class="field field-full"><label for="de-mhs">Pemohon</label><select id="de-mhs" name="id_pemohon" class="select"><option value="' + esc(state.db.user.id_user) + '">Umum / Arsip Dosen</option>' +
      mhsList.map(function (m) { return '<option value="' + esc(m.id_user) + '">' + esc(m.nama_lengkap + ' (' + m.nim_nidn + ')') + '</option>'; }).join('') + '</select></div>' +
      skema.map(function (f) {
        var isArea = f.tipe === 'textarea';
        return '<div class="field' + (isArea ? ' field-full' : '') + '"><label for="def-' + esc(f.key) + '">' + esc(f.label) + '</label>' +
          (isArea ? '<textarea id="def-' + esc(f.key) + '" name="f_' + esc(f.key) + '" class="textarea" required></textarea>' : '<input id="def-' + esc(f.key) + '" name="f_' + esc(f.key) + '" type="' + esc(f.tipe || 'text') + '" class="input" required />') + '</div>';
      }).join('') +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Buat Draf Ber-QR</button></div></form>');
  }

  function bukaModalDeTemplate() {
    bukaModal('Tambah Template Google Docs / Sheets / Slides',
      '<form id="form-de-tpl" class="form-grid">' +
      '<div class="field field-full"><label for="dt-nama">Nama Template</label><input id="dt-nama" name="nama_template" class="input" required /></div>' +
      '<div class="field"><label for="dt-jenis">Sumber</label><select id="dt-jenis" name="jenis_sumber" class="select"><option value="Google_Docs">Google Docs</option><option value="Google_Slides">Google Slides</option><option value="Google_Sheets">Google Sheets</option><option value="Bawaan_HTML">Bawaan HTML</option></select></div>' +
      '<div class="field"><label for="dt-kode">Kode Surat</label><input id="dt-kode" name="kode_surat" class="input mono" value="SRK" required /></div>' +
      '<div class="field field-full"><label for="dt-fid">URL / File ID Google Workspace</label><input id="dt-fid" name="file_id_template" class="input mono" /></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Simpan Template</button></div></form>');
  }

  function bukaModalDePin(idDok) {
    bukaModal('Persetujuan PIN Pejabat (Status TERBIT)',
      '<form id="form-de-pin" data-id="' + esc(idDok) + '" style="display:flex;flex-direction:column;gap:14px;">' +
      '<div class="field"><label for="de-pin-inp">PIN Persetujuan Pejabat</label><input id="de-pin-inp" name="pin_pejabat" type="password" class="input mono" required /></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-green">Sahkan & Terbitkan</button></div></form>');
  }

  function bukaModalUserForm(idUser) {
    var u = idUser ? getUserById(idUser) : null;
    var mhsList = state.db.pengguna.filter(function (x) { return x.peran === 'Mahasiswa'; });
    var enrolled = u ? state.db.pesertaKuliah.filter(function (p) { return p.id_mahasiswa === u.id_user; }).map(function (p) { return p.id_mk; }) : [];
    bukaModal(u ? 'Edit Akun Pengguna' : 'Tambah Akun Pengguna Baru',
      '<form id="form-user-crud" data-id="' + esc(idUser || '') + '" class="form-grid">' +
      '<div class="field"><label for="u-peran">Peran</label><select id="u-peran" name="peran" class="select">' + ['Mahasiswa', 'OrangTua', 'Admin'].map(function (r) { return '<option value="' + r + '"' + (u && u.peran === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="u-nim">NIM / NIP / ID Wali</label><input id="u-nim" name="nim_nidn" class="input mono" value="' + esc(u ? u.nim_nidn : '') + '" required /></div>' +
      '<div class="field field-full"><label for="u-nama">Nama Lengkap</label><input id="u-nama" name="nama_lengkap" class="input" value="' + esc(u ? u.nama_lengkap : '') + '" required /></div>' +
      '<div class="field"><label for="u-uname">Username</label><input id="u-uname" name="username" class="input mono" value="' + esc(u ? u.username : '') + '" required /></div>' +
      '<div class="field"><label for="u-sandi">' + (u ? 'Sandi Baru (opsional)' : 'Sandi Awal') + '</label><input id="u-sandi" name="sandi_baru" type="password" class="input" ' + (u ? '' : 'required ') + '/></div>' +
      '<div class="field"><label for="u-email">Email (untuk Google OAuth & Notif)</label><input id="u-email" name="email" type="email" class="input" value="' + esc(u ? u.email : '') + '" required /></div>' +
      '<div class="field"><label for="u-hp">No. HP / WA</label><input id="u-hp" name="no_hp" class="input mono" value="' + esc(u ? u.no_hp : '') + '" /></div>' +
      '<div class="field field-full"><label for="u-anak">Tautkan Anak (OrangTua)</label><select id="u-anak" name="id_mahasiswa_terkait" class="select"><option value="">Tidak ditautkan</option>' +
      mhsList.map(function (m) { return '<option value="' + esc(m.id_user) + '"' + (u && u.id_mahasiswa_terkait === m.id_user ? ' selected' : '') + '>' + esc(m.nama_lengkap + ' (' + m.nim_nidn + ')') + '</option>'; }).join('') + '</select></div>' +
      '<div class="field field-full"><span style="font-size:13px;font-weight:700;">Mata Kuliah Diambil (Kartu Digital):</span><div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:6px;">' +
      state.db.mataKuliah.map(function (mk) { return '<label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;"><input type="checkbox" name="mk_list" value="' + esc(mk.id_mk) + '"' + ((enrolled.indexOf(mk.id_mk) > -1 || !u) ? ' checked' : '') + ' /> ' + esc(mk.kode_mk) + '</label>'; }).join('') + '</div></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>');
  }

  function bukaModalMkForm(idMk) {
    var m = idMk ? getCourseById(idMk) : null;
    bukaModal(m ? 'Edit Mata Kuliah' : 'Tambah Mata Kuliah Baru',
      '<form id="form-mk-crud" data-id="' + esc(idMk || '') + '" class="form-grid">' +
      '<div class="field"><label for="mk-kode">Kode MK</label><input id="mk-kode" name="kode_mk" class="input mono" value="' + esc(m ? m.kode_mk : '') + '" required /></div>' +
      '<div class="field"><label for="mk-sks">SKS</label><input id="mk-sks" name="sks" type="number" min="1" max="6" class="input" value="' + esc(m ? m.sks : 3) + '" required /></div>' +
      '<div class="field field-full"><label for="mk-nama">Nama Mata Kuliah</label><input id="mk-nama" name="nama_mk" class="input" value="' + esc(m ? m.nama_mk : '') + '" required /></div>' +
      '<div class="field"><label for="mk-jadwal">Hari & Jam</label><input id="mk-jadwal" name="hari_jam" class="input" value="' + esc(m ? m.hari_jam : '') + '" /></div>' +
      '<div class="field"><label for="mk-ruang">Ruang</label><input id="mk-ruang" name="ruang" class="input" value="' + esc(m ? m.ruang : '') + '" /></div>' +
      '<div class="field field-full"><label for="mk-desc">Deskripsi</label><textarea id="mk-desc" name="deskripsi" class="textarea">' + esc(m ? m.deskripsi : '') + '</textarea></div>' +
      '<div class="field-full" style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Simpan</button></div></form>');
  }

  function bukaModalCrmKirim() {
    var penerima = state.db.pengguna.filter(function (u) { return u.peran !== 'Admin'; });
    bukaModal('Kirim Notifikasi Email / WhatsApp Manual',
      '<form id="form-crm-kirim" style="display:flex;flex-direction:column;gap:12px;">' +
      '<div class="field"><label for="cm-sal">Saluran</label><select id="cm-sal" name="saluran" class="select"><option value="EMAIL">Email (MailApp)</option><option value="WA">WhatsApp (Fonnte)</option><option value="KEDUANYA">Email + WhatsApp</option></select></div>' +
      '<div class="field"><label for="cm-sub">Subjek</label><input id="cm-sub" name="subjek" class="input" required /></div>' +
      '<div class="field"><label for="cm-msg">Isi Pesan</label><textarea id="cm-msg" name="pesan" class="textarea" required></textarea></div>' +
      '<div style="max-height:150px;overflow-y:auto;border:1px solid var(--border-subtle);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;">' +
      penerima.map(function (u) { return '<label style="display:flex;align-items:center;gap:8px;font-size:13px;"><input type="checkbox" name="uid_penerima" value="' + esc(u.id_user) + '" checked /> ' + esc(u.nama_lengkap + ' (' + u.peran + ')') + '</label>'; }).join('') + '</div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;"><button type="button" class="btn btn-outline" data-act="close-modal">Batal</button><button type="submit" class="btn btn-primary">Kirim Sekarang</button></div></form>');
  }

  function jalankanTulis(action, payload, pesanSukses, afterFn) {
    return API.T(action, payload, { action: 'bootstrap', payload: {} })
      .then(function (res) {
        if (res.sesudah) {
          state.db = res.sesudah;
          terapkanTemaDanFavicon(state.db.pengaturan);
        }
        if (pesanSukses) toast(pesanSukses, 'success');
        if (afterFn) afterFn(res.data);
        renderApp();
        return res;
      })
      .catch(function (err) { toast(err.message || 'Gagal menyimpan perubahan.', 'error'); });
  }

  function parseCsvRows(text) {
    var lines = String(text || '').trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return [];
    var sep = lines[0].indexOf('\t') > -1 ? '\t' : (lines[0].indexOf(';') > -1 ? ';' : ',');
    var headers = lines[0].split(sep).map(function (h) { return h.trim().toLowerCase().replace(/^"|"$/g, ''); });
    var out = [];
    for (var i = 1; i < lines.length; i++) {
      var cols = lines[i].split(sep).map(function (c) { return c.trim().replace(/^"|"$/g, ''); });
      var obj = {};
      for (var j = 0; j < headers.length; j++) obj[headers[j]] = cols[j] || '';
      out.push(obj);
    }
    return out;
  }

  // Upload berkas modal (foto/PDF) ke Google Drive jika online, atau DataURL jika pratinjau lokal.
  function siapkanUrlLampiranModal(urlManual, kategoriFolder) {
    if (!state.pendingUploadDataUrl) return Promise.resolve({ url: urlManual || '', nama: state.pendingUploadName || '' });
    if (API.modeAktif() === 'LOKAL_PRATINJAU') {
      var dUrl = state.pendingUploadDataUrl;
      var dNm = state.pendingUploadName || 'Lampiran';
      state.pendingUploadDataUrl = null;
      state.pendingUploadName = '';
      return Promise.resolve({ url: dUrl, nama: dNm });
    }
    var b64 = state.pendingUploadDataUrl;
    var nm = state.pendingUploadName || 'lampiran';
    var mime = (b64.match(/^data:([^;]+);/) || [])[1] || 'application/octet-stream';
    state.pendingUploadDataUrl = null;
    state.pendingUploadName = '';
    return API.T('unggahBerkas', { nama_file: nm, mime_type: mime, data_base64: b64, kategori_folder: kategoriFolder || 'Draft_Skripsi' })
      .then(function (r) { return { url: r.data.url, nama: r.data.nama_file }; });
  }

  document.addEventListener('click', function (e) {
    if (e.target.id === 'scroll-top-btn' || e.target.closest('#scroll-top-btn')) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    var btn = e.target.closest('[data-act]');
    if (!btn) {
      if (e.target.id === 'modal-root' || e.target.id === 'modal-close-btn' || e.target.closest('#modal-close-btn')) tutupModal();
      if (e.target.id === 'drawer-backdrop') tutupDrawer();
      return;
    }

    var act = btn.getAttribute('data-act');
    if (act === 'close-modal') { tutupModal(); return; }
    if (act === 'popup-nav') { tutupModal(); pindahRute(btn.getAttribute('data-route')); return; }
    if (act === 'keluar-verifikasi') {
      state.verifikasiLanding = false;
      try { window.history.replaceState({}, '', window.location.pathname); } catch (ex) {}
      renderApp();
      return;
    }
    if (act === 'toggle-theme') { aturTema(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); return; }
    if (act === 'toggle-drawer') { if (state.drawerOpen) tutupDrawer(); else bukaDrawer(); return; }
    if (act === 'toggle-sidebar-collapse') {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      try { localStorage.setItem('lms_alfin_sb_col', state.sidebarCollapsed ? '1' : '0'); } catch (ex) {}
      renderApp();
      return;
    }
    if (act === 'hist-back') { riwayatKembali(); return; }
    if (act === 'hist-fwd') { riwayatMaju(); return; }
    if (act === 'pg-go') {
      var k = btn.getAttribute('data-pg-key');
      if (!state.ui.pg[k]) state.ui.pg[k] = { q: '', size: 10, page: 1 };
      state.ui.pg[k].page = Math.max(1, Number(btn.getAttribute('data-page') || 1));
      renderApp();
      return;
    }
    if (act === 'auth-tab') { state.authTab = btn.getAttribute('data-tab'); renderApp(); return; }
    if (act === 'demo-login' || act === 'demo-google-login') {
      var uname = btn.getAttribute('data-u') || 'nadia.mhs';
      var call = act === 'demo-google-login' ? API.loginGoogle('demo_token') : API.login(uname, 'pratinjau');
      call.then(function (res) {
        state.db = res.sesudah;
        terapkanTemaDanFavicon(state.db.pengaturan);
        pindahRute('dashboard');
        toast('Masuk sebagai ' + res.data.user.nama_lengkap, 'success');
      });
      return;
    }
    if (act === 'reset-demo') { API.resetDemoDb(); muatBootstrap({ paksa: true }); toast('Data Pratinjau Lokal direset.', 'info'); return; }
    if (act === 'retry-boot' || act === 'refresh-data') { muatBootstrap({ paksa: true }).then(function () { toast('Data disegarkan.', 'info'); }); return; }
    if (act === 'logout') {
      API.hentiPolling();
      API.keluarSesi();
      state.db = null;
      state.ui.laporan.data = null;
      state.ui.crm.data = null;
      state.route = 'dashboard';
      state.histStack = ['dashboard'];
      state.histIdx = 0;
      tutupDrawer();
      renderApp();
      toast('Anda telah keluar dari LMS.', 'info');
      return;
    }
    if (act === 'nav') { pindahRute(btn.getAttribute('data-route')); return; }
    if (act === 'open-sumber-kat') { state.ui.sumberKat = btn.getAttribute('data-kat') || 'Semua'; pindahRute('sumber'); return; }
    if (act === 'set-sumber-kat') { state.ui.sumberKat = btn.getAttribute('data-kat'); renderApp(); return; }
    if (act === 'open-reader') { bukaModalDocumentReader(btn.getAttribute('data-id')); return; }
    if (act === 'open-digital-card') { bukaModalKartuDigital(); return; }
    if (act === 'download-card-jpg') {
      var stJ = getUserById(state.ui.cardStudentId) || getTargetStudent();
      EXPORTER.unduhKartuDigitalJPG(stJ, getStudentCourses(stJ.id_user), state.db.pengaturan);
      toast('Kartu Digital (JPG ber-QR scannable) mulai diunduh.', 'success');
      return;
    }
    if (act === 'download-card-pdf') {
      var stP = getUserById(state.ui.cardStudentId) || getTargetStudent();
      EXPORTER.cetakKartuDigitalPDF(stP, getStudentCourses(stP.id_user), state.db.pengaturan);
      return;
    }
    if (act === 'cetak-barcode') {
      EXPORTER.cetakLabelBarcode(btn.getAttribute('data-judul'), btn.getAttribute('data-kode'), btn.getAttribute('data-sub'), btn.getAttribute('data-qr'), state.db.pengaturan);
      return;
    }
    if (act === 'open-verifikasi-modal') { bukaModalVerifikasiPublik(); return; }
    if (act === 'open-sumber-form') { bukaModalSumberForm(); return; }
    if (act === 'hapus-sumber') { jalankanTulis('hapusSumberBelajar', { id_item: btn.getAttribute('data-id') }, 'Sumber belajar dihapus.'); return; }
    if (act === 'presensi-hadir-semua') { document.querySelectorAll('.presensi-status').forEach(function (sel) { sel.value = 'Hadir'; }); toast('Semua mahasiswa ditandai Hadir.', 'info'); return; }
    if (act === 'open-tugas-form') { bukaModalTugasForm(); return; }
    if (act === 'hapus-tugas') { jalankanTulis('hapusTugas', { id_tugas: btn.getAttribute('data-id') }, 'Tugas dihapus.'); return; }
    if (act === 'open-submit-tugas') { bukaModalSubmitTugas(btn.getAttribute('data-id')); return; }
    if (act === 'open-bundel-modal') { bukaModalBundelTugas(); return; }
    if (act === 'open-nilai-modal') { bukaModalNilaiTugas(btn.getAttribute('data-id')); return; }
    if (act === 'open-dispensasi-modal') { bukaModalDispensasi(); return; }
    if (act === 'hapus-dispensasi') { jalankanTulis('hapusDispensasiTugas', { id_dispensasi: btn.getAttribute('data-id') }, 'Dispensasi dihapus.', bukaModalDispensasi); return; }
    if (act === 'cetak-resi-tugas') {
      var sub = state.db.pengumpulan.find(function (s) { return s.id_submit === btn.getAttribute('data-id'); });
      if (!sub) return;
      var tgs = state.db.tugas.find(function (t) { return t.id_tugas === sub.id_tugas; }) || { judul_tugas: '-' };
      var stR = getUserById(sub.id_mahasiswa) || state.db.user;
      bukaModalThermal('Tanda Terima Pengumpulan Tugas', 'RESI_TUGAS', {
        NAMA_LMS: state.db.pengaturan.nama_lms, DOSEN_NAMA: state.db.pengaturan.nama_dosen,
        NO_TANDA_TERIMA: sub.no_tanda_terima, WAKTU_KUMPUL: sub.waktu_kumpul,
        NAMA_MAHASISWA: stR.nama_lengkap, NIM: stR.nim_nidn, JUDUL_TUGAS: tgs.judul_tugas,
        NAMA_FILE: sub.nama_file, KODE_QR: sub.kode_qr
      }, 'resi-' + sub.no_tanda_terima);
      return;
    }
    if (act === 'bim-tab') { state.ui.bimbinganTab = btn.getAttribute('data-tab'); renderApp(); return; }
    if (act === 'open-bimbingan-form') { bukaModalBimbinganForm(); return; }
    if (act === 'open-arahan-modal') { bukaModalArahanBimbingan(btn.getAttribute('data-id')); return; }
    if (act === 'open-antrean-form') { bukaModalAntreanForm(); return; }
    if (act === 'open-antrean-kelola') { bukaModalKelolaAntrean(btn.getAttribute('data-id')); return; }
    if (act === 'cetak-bukti-bim') {
      var bLog = state.db.bimbingan.find(function (x) { return x.id_bimbingan === btn.getAttribute('data-id'); });
      if (!bLog) return;
      var bSt = getUserById(bLog.id_mahasiswa) || getTargetStudent();
      EXPORTER.cetakBuktiBimbinganPDF(bLog, bSt, state.db.pengaturan);
      return;
    }
    if (act === 'cetak-tiket-antrean') {
      var ant = state.db.antreanBimbingan.find(function (a) { return a.id_antrean === btn.getAttribute('data-id'); });
      if (!ant) return;
      var stA = getUserById(ant.id_mahasiswa) || state.db.user;
      bukaModalThermal('Tiket Antrean Bimbingan Skripsi', 'TIKET_ANTREAN_BIMBINGAN', {
        NAMA_LMS: state.db.pengaturan.nama_lms, DOSEN_NAMA: state.db.pengaturan.nama_dosen,
        NO_ANTREAN: ant.no_antrean, TANGGAL: ant.tanggal, SESI_JAM: ant.sesi_jam, MODE: ant.mode,
        LOKASI: ant.lokasi_atau_tautan, NAMA_MAHASISWA: stA.nama_lengkap, NIM: stA.nim_nidn,
        TOPIK: ant.topik, KODE_QR: ant.kode_qr
      }, 'tiket-' + ant.no_antrean);
      return;
    }
    if (act === 'cetak-bimbingan-pdf') {
      var tm = getTargetStudent();
      var logs = state.db.bimbingan.filter(function (b) { return tm && b.id_mahasiswa === tm.id_user; });
      EXPORTER.cetakKartuBimbinganPDF(tm, logs, state.db.pengaturan);
      return;
    }
    if (act === 'open-deposit-modal') { bukaModalDepositKas(); return; }
    if (act === 'open-audit-klaim') { bukaModalAuditKlaim(btn.getAttribute('data-id')); return; }
    if (act === 'open-beri-gift') { bukaModalBeriGift(); return; }
    if (act === 'open-hadiah-form') { bukaModalHadiahForm(btn.getAttribute('data-id')); return; }
    if (act === 'open-tukar-modal') { bukaModalTukarHadiah(btn.getAttribute('data-id')); return; }
    if (act === 'proses-klaim') {
      jalankanTulis('prosesKlaimHadiah', { id_transaksi: btn.getAttribute('data-id'), status: btn.getAttribute('data-status') }, 'Status klaim hadiah diperbarui.', tutupModal);
      return;
    }
    if (act === 'cetak-bukti-gift') {
      var trx = state.db.transaksiGift.find(function (x) { return x.id_transaksi === btn.getAttribute('data-id'); });
      if (!trx) return;
      var stG = getUserById(trx.id_mahasiswa) || state.db.user;
      bukaModalThermal('Bukti Transaksi Gift / Hadiah', 'BUKTI_KLAIM_GIFT', {
        NAMA_LMS: state.db.pengaturan.nama_lms, ID_TRANSAKSI: trx.id_transaksi, TANGGAL: trx.tanggal,
        STATUS_KLAIM: trx.status_klaim, NAMA_MAHASISWA: stG.nama_lengkap, NIM: stG.nim_nidn,
        KETERANGAN: trx.keterangan, JUMLAH_POIN: trx.jumlah_poin, KODE_QR: trx.kode_qr
      }, 'bukti-' + trx.id_transaksi);
      return;
    }
    if (act === 'thermal-width') { _strukAktif.lebar = Number(btn.getAttribute('data-w')); renderModalThermal(); return; }
    if (act === 'thermal-print') { PRINTER.cetakBrowser(_strukAktif.isi, _strukAktif.data, _strukAktif.lebar); return; }
    if (act === 'thermal-rawbt') { PRINTER.bukaRawBt(_strukAktif.isi, _strukAktif.data, _strukAktif.lebar); return; }
    if (act === 'thermal-png') { PRINTER.unduhPng(_strukAktif.isi, _strukAktif.data, _strukAktif.lebar, _strukAktif.namaFile); toast('Struk PNG diunduh.', 'success'); return; }
    if (act === 'thermal-bt') {
      PRINTER.cetakBluetooth(_strukAktif.isi, _strukAktif.data, _strukAktif.lebar)
        .then(function () { toast('Struk dikirim ke printer Bluetooth.', 'success'); })
        .catch(function (err) { toast(err.message, 'warning'); });
      return;
    }
    if (act === 'thermal-wa') {
      var txt = PRINTER.renderTeksPolos(_strukAktif.isi, _strukAktif.data, _strukAktif.lebar);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast('Teks struk disalin untuk WhatsApp.', 'success'); });
      return;
    }
    if (act === 'open-de-buat') { bukaModalDeBuat(btn.getAttribute('data-id')); return; }
    if (act === 'open-de-tpl') { bukaModalDeTemplate(); return; }
    if (act === 'open-de-pin') { bukaModalDePin(btn.getAttribute('data-id')); return; }
    if (act === 'de-cetak') {
      var doc = state.db.dokumenResmi.find(function (d) { return d.id_dokumen === btn.getAttribute('data-id'); });
      if (doc) EXPORTER.cetakDokumenResmiPDF(doc, state.db.pengaturan);
      return;
    }
    if (act === 'de-batal') { jalankanTulis('deBatalDokumen', { id_dokumen: btn.getAttribute('data-id') }, 'Dokumen dibatalkan.'); return; }
    if (act === 'lap-preset') {
      var pr = btn.getAttribute('data-preset');
      var now = new Date();
      state.ui.laporan.sampai = now.toISOString().slice(0, 10);
      state.ui.laporan.dari = new Date(now.getTime() - (pr === '30hari' ? 30 : 180) * 86400000).toISOString().slice(0, 10);
      muatLaporanKustom();
      return;
    }
    if (act === 'lap-muat') { muatLaporanKustom(); return; }
    if (act === 'lap-excel') {
      var lapE = state.ui.laporan.data;
      if (!lapE || !lapE.baris.length) { toast('Tidak ada data laporan.', 'warning'); return; }
      EXPORTER.eksporLaporanExcel(lapE.baris, lapE.periode, state.db.pengaturan);
      toast('Berkas Excel (.xls) diunduh.', 'success');
      return;
    }
    if (act === 'lap-pdf') {
      var lapP = state.ui.laporan.data;
      if (!lapP || !lapP.baris.length) { toast('Tidak ada data laporan.', 'warning'); return; }
      EXPORTER.cetakLaporanPDF(lapP.baris, lapP.periode, state.db.pengaturan);
      return;
    }
    if (act === 'crm-tab') { state.ui.crm.tab = btn.getAttribute('data-tab'); renderApp(); return; }
    if (act === 'crm-sinkron') { API.T('crmSinkronKontak', {}).then(function () { toast('Kontak CRM disinkronkan.', 'success'); muatCrmRingkasan(); }); return; }
    if (act === 'crm-opt') {
      API.T('crmSetOptOut', { id_kontak: btn.getAttribute('data-id'), opt_out_email: btn.getAttribute('data-email') === 'true', opt_out_wa: btn.getAttribute('data-wa') === 'true' }).then(function () { toast('Opt-out diperbarui.', 'success'); muatCrmRingkasan(); });
      return;
    }
    if (act === 'crm-proses-antrean') { API.T('crmProsesAntrianSekarang', {}).then(function (r) { toast('Antrean diproses: ' + (r.data.terkirim || 0) + ' terkirim.', 'success'); muatCrmRingkasan(); }); return; }
    if (act === 'crm-uji-reminder') { API.T('ujiReminderManual', {}).then(function (r) { toast('Pengingat H-1 dijalankan (Mhs: ' + (r.data.pengingat_mahasiswa || 0) + ').', 'success'); muatCrmRingkasan(); }); return; }
    if (act === 'open-crm-kirim') { bukaModalCrmKirim(); return; }
    if (act === 'preview-struk-tpl') {
      var kodeT = btn.getAttribute('data-kode');
      bukaModalThermal('Pratinjau Template ' + kodeT, kodeT, {
        NAMA_LMS: state.db.pengaturan.nama_lms, DOSEN_NAMA: state.db.pengaturan.nama_dosen,
        NO_ANTREAN: 'B-001', TANGGAL: new Date().toISOString().slice(0, 10), SESI_JAM: '10:00 - 10:30 WITA',
        MODE: 'Offline', LOKASI: 'Ruang Dosen Prodi', NAMA_MAHASISWA: 'Nadia Putri Rahmawati', NIM: '230101040012',
        TOPIK: 'Contoh Pratinjau', NO_TANDA_TERIMA: 'TT-2026-000001', WAKTU_KUMPUL: '2026-10-01 10:15',
        JUDUL_TUGAS: 'Contoh Tugas', NAMA_FILE: 'Jawaban.pdf', ID_TRANSAKSI: 'KLM-001', STATUS_KLAIM: 'Selesai',
        KETERANGAN: 'Voucher Indomaret Rp25.000', JUMLAH_POIN: '250', KODE_QR: 'PRATINJAU-QR-001'
      }, 'pratinjau-' + kodeT);
      return;
    }
    if (act === 'admin-tab') { state.ui.adminTab = btn.getAttribute('data-tab'); renderApp(); return; }
    if (act === 'preview-popup') {
      var sc = btn.getAttribute('data-scope');
      var fPop = document.getElementById('form-popup-settings');
      var popObj = fPop ? {
        aktif: true, mode: fPop.querySelector('[name="' + sc + '_mode"]').value,
        judul: fPop.querySelector('[name="' + sc + '_judul"]').value,
        isi: fPop.querySelector('[name="' + sc + '_isi"]').value,
        gambar_url: fPop.querySelector('[name="' + sc + '_gambar_url"]').value,
        cta_label: fPop.querySelector('[name="' + sc + '_cta_label"]').value,
        cta_url: fPop.querySelector('[name="' + sc + '_cta_url"]').value
      } : state.db.pengaturan[sc === 'pf' ? 'popup_front' : 'popup_back'];
      tampilkanPopupPengumuman(popObj, true);
      return;
    }
    if (act === 'open-impor-csv') { bukaModalImporCsv(); return; }
    if (act === 'unduh-template-csv') {
      var csvSample = 'username,nim_nidn,nama_lengkap,peran,email,no_hp,sandi_awal,judul_skripsi\nandi.mhs,230101040099,Andi Pratama,Mahasiswa,andi.pratama@mahasiswa.ac.id,085212345678,123456,Analisis Literasi Digital Mahasiswa\n';
      var blob = new Blob([csvSample], { type: 'text/csv;charset=utf-8' });
      var uUrl = URL.createObjectURL(blob);
      var aCsv = document.createElement('a');
      aCsv.href = uUrl; aCsv.download = 'Template_Impor_Pengguna_LMS.csv'; aCsv.click();
      return;
    }
    if (act === 'open-user-form') { bukaModalUserForm(btn.getAttribute('data-id')); return; }
    if (act === 'hapus-user') { jalankanTulis('hapusPengguna', { id_user: btn.getAttribute('data-id') }, 'Akun pengguna dihapus.'); return; }
    if (act === 'open-mk-form') { bukaModalMkForm(btn.getAttribute('data-id')); return; }
    if (act === 'hapus-mk') { jalankanTulis('hapusMataKuliah', { id_mk: btn.getAttribute('data-id') }, 'Mata kuliah dihapus.'); return; }
    if (act === 'mig-jalankan') {
      var idLama = (document.getElementById('mig-id') && document.getElementById('mig-id').value.trim()) || state.ui.migrasi.idLama;
      if (!idLama) { toast('Masukkan URL atau ID Spreadsheet lama.', 'warning'); return; }
      API.T('migrasiJalankan', { id_spreadsheet_lama: idLama }, { action: 'bootstrap', payload: {} }).then(function (r) {
        state.ui.migrasi.idLama = idLama; state.ui.migrasi.hasil = r.data; if (r.sesudah) state.db = r.sesudah;
        toast('Delta-Sync migrasi selesai.', 'success'); renderApp();
      }).catch(function (err) { toast(err.message, 'error'); });
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.classList.contains('pg-size')) {
      var k = t.getAttribute('data-pg-key');
      if (!state.ui.pg[k]) state.ui.pg[k] = { q: '', size: 10, page: 1 };
      state.ui.pg[k].size = t.value === 'all' ? 'all' : Number(t.value);
      state.ui.pg[k].page = 1;
      renderApp();
      return;
    }
    if (t.id === 'filter-sumber-mk') { state.ui.sumberMk = t.value; renderApp(); }
    if (t.id === 'pr-mk') { state.ui.presensiMk = t.value; renderApp(); }
    if (t.id === 'pr-pert') { state.ui.presensiPertemuan = Number(t.value) || 1; renderApp(); }
    if (t.id === 'pr-tgl') { state.ui.presensiTanggal = t.value; }
    if (t.id === 'card-mhs-select') { bukaModalKartuDigital(t.value); }
    if (t.id === 'csv-file' && t.files && t.files[0]) {
      var fr = new FileReader();
      fr.onload = function (ev) { var ta = document.getElementById('csv-text'); if (ta) ta.value = ev.target.result; };
      fr.readAsText(t.files[0]);
    }
    if (t.classList.contains('modal-file-upload') && t.files && t.files[0]) {
      var fileM = t.files[0];
      if (fileM.size > 5 * 1024 * 1024) { toast('Ukuran berkas maksimal 5 MB.', 'warning'); return; }
      var rM = new FileReader();
      rM.onload = function (ev) { state.pendingUploadDataUrl = ev.target.result; state.pendingUploadName = fileM.name; toast('Berkas "' + fileM.name + '" siap diunggah.', 'info'); };
      rM.readAsDataURL(fileM);
    }
    if (t.id === 'profil-foto-file' && t.files && t.files[0]) {
      var file = t.files[0];
      if (file.size > 2 * 1024 * 1024) { toast('Ukuran foto maksimal 2 MB.', 'warning'); return; }
      var reader = new FileReader();
      reader.onload = function (ev) { state.pendingPhotoDataUrl = ev.target.result; var prev = document.getElementById('profil-foto-prev'); if (prev) prev.src = ev.target.result; };
      reader.readAsDataURL(file);
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'global-search') {
      state.search = t.value;
      var pos = t.selectionStart;
      renderApp();
      var inp = document.getElementById('global-search');
      if (inp) { inp.focus(); inp.setSelectionRange(pos, pos); }
      return;
    }
    if (t.classList.contains('pg-search')) {
      var k = t.getAttribute('data-pg-key');
      if (!state.ui.pg[k]) state.ui.pg[k] = { q: '', size: 10, page: 1 };
      state.ui.pg[k].q = t.value;
      state.ui.pg[k].page = 1;
      var p2 = t.selectionStart;
      renderApp();
      var inp2 = document.getElementById('pg-q-' + k);
      if (inp2) { inp2.focus(); inp2.setSelectionRange(p2, p2); }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { tutupModal(); tutupDrawer(); }
  });

  window.addEventListener('scroll', function () {
    var btn = document.getElementById('scroll-top-btn');
    if (!btn) return;
    if (window.scrollY > 220) btn.classList.remove('hidden');
    else btn.classList.add('hidden');
  }, { passive: true });

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || (!f.id && !f.classList.contains('form-struk-tpl'))) return;
    e.preventDefault();

    if (f.id === 'form-login') {
      var fd = new FormData(f);
      API.login(fd.get('pengenal'), fd.get('sandi'))
        .then(function (res) {
          state.db = res.sesudah;
          terapkanTemaDanFavicon(state.db.pengaturan);
          pindahRute('dashboard');
          API.warmup();
          API.mulaiPollingAdaptif(function (d) { state.db = d; renderApp(); });
          toast('Selamat datang, ' + res.data.user.nama_lengkap, 'success');
          if (state.db.pengaturan && state.db.pengaturan.popup_back && state.db.pengaturan.popup_back.aktif) {
            state.popupBackShown = true;
            setTimeout(function () { tampilkanPopupPengumuman(state.db.pengaturan.popup_back, false); }, 450);
          }
        })
        .catch(function (err) { toast(err.message, 'error'); });
      return;
    }

    if (f.id === 'form-verifikasi-publik') {
      state.verifikasiKode = document.getElementById('ver-kode').value.trim();
      API.verifikasiPublik(state.verifikasiKode).then(function (res) { state.verifikasiHasil = res; renderApp(); }).catch(function (err) { toast(err.message, 'error'); });
      return;
    }

    if (f.id === 'form-ver-modal') {
      var kode = document.getElementById('ver-m-kode').value.trim();
      API.verifikasiPublik(kode).then(function (h) {
        var box = document.getElementById('ver-m-result');
        if (!box) return;
        box.innerHTML = '<div class="card card-compact" style="background:' + (h.valid ? 'var(--bg-green-tint)' : 'var(--bg-red-tint)') + ';"><strong>' + (h.valid ? 'Terverifikasi Sah' : 'Tidak Valid') + '</strong>' +
          '<p style="font-size:13px;margin-top:4px;">' + esc(h.jenis ? (h.jenis + ' | No: ' + h.nomor + (h.pemilik ? (' | ' + h.pemilik) : '') + ' | ' + (h.status || '')) : h.pesan) + '</p></div>';
      }).catch(function (err) { toast(err.message, 'error'); });
      return;
    }

    if (f.id === 'form-sumber-baru') {
      var fs = new FormData(f);
      jalankanTulis('simpanSumberBelajar', { id_mk: fs.get('id_mk'), kategori: fs.get('kategori'), judul: fs.get('judul'), deskripsi: fs.get('deskripsi'), url_atau_file_id: fs.get('url_atau_file_id'), cover_url: fs.get('cover_url') || '' }, 'Sumber belajar ditambahkan.', tutupModal);
      return;
    }

    if (f.id === 'form-presensi-massal') {
      var recs = [];
      f.querySelectorAll('.presensi-status').forEach(function (sel) {
        var uid = sel.getAttribute('data-uid');
        var note = f.querySelector('.presensi-catatan[data-uid="' + uid + '"]');
        recs.push({ id_mahasiswa: uid, status: sel.value, catatan: note ? note.value.trim() : '' });
      });
      jalankanTulis('simpanPresensiMassal', { id_mk: document.getElementById('pr-mk').value, pertemuan_ke: Number(document.getElementById('pr-pert').value), tanggal: document.getElementById('pr-tgl').value, records: recs }, 'Presensi pertemuan berhasil disimpan.');
      return;
    }

    if (f.id === 'form-tugas-baru') {
      var ft = new FormData(f);
      jalankanTulis('simpanTugas', { id_mk: ft.get('id_mk'), kategori_nilai: ft.get('kategori_nilai'), judul_tugas: ft.get('judul_tugas'), deskripsi: ft.get('deskripsi'), bobot_persen: Number(ft.get('bobot_persen')), batas_waktu: ft.get('batas_waktu'), rubrik: [{ kriteria: ft.get('rubrik1'), bobot: 60 }, { kriteria: ft.get('rubrik2'), bobot: 40 }] }, 'Tugas & rubrik diterbitkan.', tutupModal);
      return;
    }

    if (f.id === 'form-submit-tugas') {
      var fk = new FormData(f);
      jalankanTulis('kumpulTugas', { id_tugas: f.getAttribute('data-id'), file_jawaban_url: fk.get('file_jawaban_url'), nama_file: fk.get('nama_file') }, 'Jawaban terkirim & tanda terima QR diterbitkan.', tutupModal);
      return;
    }

    if (f.id === 'form-bundel-tugas') {
      var fb = new FormData(f);
      var ids = fb.getAll('bundel_id');
      if (!ids.length) { toast('Pilih minimal satu tugas.', 'warning'); return; }
      jalankanTulis('kumpulTugasBundel', { items: ids.map(function (id) { return { id_tugas: id, file_jawaban_url: fb.get('url'), nama_file: 'Lampiran_Bundel' }; }) }, 'Bundel tugas terkirim.', tutupModal);
      return;
    }

    if (f.id === 'form-nilai-tugas') {
      var inputs = f.querySelectorAll('.rubrik-skor');
      var sum = 0; var totW = 0; var det = [];
      inputs.forEach(function (inp) { var v = Number(inp.value); var w = Number(inp.getAttribute('data-bobot')); det.push(v); sum += v * w; totW += w; });
      var akhir = totW > 0 ? Math.round(sum / totW) : 0;
      jalankanTulis('nilaiTugas', { id_submit: f.getAttribute('data-id'), nilai_angka: akhir, detail_rubrik: det, feedback_privat: document.getElementById('nilai-fb').value.trim() }, 'Nilai (' + akhir + ') & feedback privat tersimpan.', tutupModal);
      return;
    }

    if (f.id === 'form-dispensasi') {
      var fdsp = new FormData(f);
      jalankanTulis('buatDispensasiTugas', { id_tugas: fdsp.get('id_tugas'), id_mahasiswa: fdsp.get('id_mahasiswa'), batas_baru: fdsp.get('batas_baru'), alasan: fdsp.get('alasan') }, 'Dispensasi disimpan.', bukaModalDispensasi);
      return;
    }

    if (f.id === 'form-bimbingan-baru') {
      var fbm = new FormData(f);
      siapkanUrlLampiranModal('', 'Draft_Skripsi').then(function (up) {
        jalankanTulis('simpanBimbingan', { topik_bab: fbm.get('topik_bab'), metode: fbm.get('metode'), file_draft_url: fbm.get('file_draft_url'), catatan_mahasiswa: fbm.get('catatan_mahasiswa'), foto_bimbingan_url: up.url }, 'Log bimbingan & nomor bukti resmi diterbitkan.', tutupModal);
      });
      return;
    }

    if (f.id === 'form-arahan-bim') {
      var far = new FormData(f);
      siapkanUrlLampiranModal(far.get('lampiran_dosen_url'), 'Draft_Skripsi').then(function (up) {
        var isImg = up.url && (up.url.indexOf('data:image/') === 0 || /\.(jpg|jpeg|png|webp)$/i.test(up.nama || ''));
        jalankanTulis('arahanBimbingan', {
          id_bimbingan: f.getAttribute('data-id'), status_acc: far.get('status_acc'), arahan_dosen: far.get('arahan_dosen'),
          lampiran_dosen_url: up.url, lampiran_dosen_nama: up.nama || 'Lampiran_Pembimbing',
          foto_bimbingan_url: isImg ? up.url : undefined
        }, 'Arahan, lampiran & Kartu Bukti Email HTML dikirim.', tutupModal);
      });
      return;
    }

    if (f.id === 'form-antrean-kelola') {
      var fak = new FormData(f);
      siapkanUrlLampiranModal(fak.get('lampiran_dosen_url'), 'Draft_Skripsi').then(function (up) {
        jalankanTulis('stUpdateAntrean', {
          id_antrean: f.getAttribute('data-id'), status: fak.get('status'), lokasi_atau_tautan: fak.get('lokasi_atau_tautan'),
          lampiran_dosen_url: up.url, lampiran_dosen_nama: up.nama || 'Lampiran_Antrean'
        }, 'Antrean & lampiran pembimbing diperbarui.', tutupModal);
      });
      return;
    }

    if (f.id === 'form-antrean-baru') {
      var fan = new FormData(f);
      jalankanTulis('stAmbilAntrean', { tanggal: fan.get('tanggal'), sesi_jam: fan.get('sesi_jam'), mode: fan.get('mode'), lokasi_atau_tautan: fan.get('lokasi_atau_tautan'), topik: fan.get('topik') }, 'Tiket antrean bimbingan diterbitkan.', tutupModal);
      return;
    }

    if (f.id === 'form-deposit-kas') {
      var fdp = new FormData(f);
      jalankanTulis('simpanDepositPoin', { nominal_rupiah: Number(fdp.get('nominal_rupiah')), keterangan: fdp.get('keterangan'), bukti_url: fdp.get('bukti_url') }, 'Deposit kas apresiasi berhasil dicatat.', tutupModal);
      return;
    }

    if (f.id === 'form-acc-audit') {
      var fau = new FormData(f);
      jalankanTulis('prosesKlaimHadiah', { id_transaksi: f.getAttribute('data-id'), status: 'Selesai', catatan_audit: fau.get('catatan_audit') }, 'Klaim diverifikasi & dicairkan dari kas.', tutupModal);
      return;
    }

    if (f.id === 'form-beri-gift') {
      var fg = new FormData(f);
      jalankanTulis('beriGiftPoin', { id_mahasiswa: fg.get('id_mahasiswa'), jumlah_poin: Number(fg.get('jumlah_poin')), keterangan: fg.get('keterangan') }, 'Gift poin apresiasi dikirim.', tutupModal);
      return;
    }

    if (f.id === 'form-hadiah-item') {
      var fh = new FormData(f);
      jalankanTulis('simpanHadiah', { id_hadiah: f.getAttribute('data-id') || '', nama_hadiah: fh.get('nama_hadiah'), jenis: fh.get('jenis'), nominal_poin_dibutuhkan: Number(fh.get('nominal_poin_dibutuhkan')), nilai_rupiah: Number(fh.get('nilai_rupiah')), stok: Number(fh.get('stok')), gambar_url: fh.get('gambar_url') || '', keterangan: fh.get('keterangan') }, 'Katalog hadiah diperbarui.', tutupModal);
      return;
    }

    if (f.id === 'form-tukar-hadiah') {
      var ftk = new FormData(f);
      jalankanTulis('tukarHadiah', { id_hadiah: f.getAttribute('data-id'), catatan_penyaluran: ftk.get('catatan_penyaluran') }, 'Pengajuan penukaran hadiah dikirim untuk ditinjau dosen.', tutupModal);
      return;
    }

    if (f.id === 'form-impor-csv') {
      var rows = parseCsvRows(document.getElementById('csv-text').value);
      if (!rows.length) { toast('Format CSV tidak terbaca atau kosong (wajib minimal header + 1 baris).', 'warning'); return; }
      jalankanTulis('imporPenggunaMassal', { rows: rows }, 'Impor massal pengguna selesai.', tutupModal);
      return;
    }

    if (f.id === 'form-de-terbit') {
      var fde = new FormData(f);
      var fields = {};
      fde.forEach(function (val, key) { if (key.indexOf('f_') === 0) fields[key.slice(2)] = val; });
      jalankanTulis('deTerbitkanDokumen', { id_template: f.getAttribute('data-tpl'), nama_dokumen: fde.get('nama_dokumen'), id_pemohon: fde.get('id_pemohon'), fields: fields }, 'Draf dokumen resmi dibuat.', tutupModal);
      return;
    }

    if (f.id === 'form-de-tpl') {
      var fdt = new FormData(f);
      jalankanTulis('deSimpanTemplate', { nama_template: fdt.get('nama_template'), jenis_sumber: fdt.get('jenis_sumber'), kode_surat: fdt.get('kode_surat'), file_id_template: fdt.get('file_id_template'), skema_field: [{ key: 'NAMA_MAHASISWA', label: 'Nama Mahasiswa', tipe: 'text' }, { key: 'TANGGAL_TERBIT', label: 'Tanggal', tipe: 'date', modifier: 'tanggal_panjang' }] }, 'Template dokumen disimpan.', tutupModal);
      return;
    }

    if (f.id === 'form-de-pin') {
      var fpin = new FormData(f);
      jalankanTulis('deSetujuiDokumen', { id_dokumen: f.getAttribute('data-id'), pin_pejabat: fpin.get('pin_pejabat') }, 'Dokumen disahkan (TERBIT).', tutupModal);
      return;
    }

    if (f.id === 'form-filter-laporan') {
      state.ui.laporan.dari = document.getElementById('lap-dari').value;
      state.ui.laporan.sampai = document.getElementById('lap-sampai').value;
      state.ui.laporan.id_mk = document.getElementById('lap-mk').value;
      muatLaporanKustom();
      return;
    }

    if (f.id === 'form-crm-matriks') {
      var fcm = new FormData(f);
      var keys = ['bimbingan_acc', 'tugas_dinilai', 'presensi_alpha', 'reminder_h1', 'antrean_dipanggil', 'klaim_hadiah'];
      var matriks = {};
      keys.forEach(function (k) { matriks[k] = { email: Boolean(fcm.get('ev_email_' + k)), wa: Boolean(fcm.get('ev_wa_' + k)) }; });
      jalankanTulis('crmSimpanMatriks', { notif_email_aktif: Boolean(fcm.get('notif_email_aktif')), notif_wa_aktif: Boolean(fcm.get('notif_wa_aktif')), notif_matriks: matriks }, 'Matriks notifikasi diperbarui.', muatCrmRingkasan);
      return;
    }

    if (f.id === 'form-crm-kirim') {
      var fck = new FormData(f);
      API.T('crmKirimPesanManual', { saluran: fck.get('saluran'), subjek: fck.get('subjek'), pesan: fck.get('pesan'), id_user_list: fck.getAll('uid_penerima'), kirim_langsung: true }).then(function () {
        tutupModal(); toast('Pesan notifikasi dikirim.', 'success'); muatCrmRingkasan();
      }).catch(function (err) { toast(err.message, 'error'); });
      return;
    }

    if (f.classList.contains('form-struk-tpl')) {
      var fst = new FormData(f);
      jalankanTulis('stSimpanTemplate', { kode_template: f.getAttribute('data-kode'), lebar_mm: Number(fst.get('lebar_mm')), isi_template: fst.get('isi_template') }, 'Template struk diperbarui.');
      return;
    }

    if (f.id === 'form-pengaturan-situs') {
      var fset = new FormData(f);
      jalankanTulis('simpanPengaturan', {
        nama_lms: fset.get('nama_lms'), judul_lengkap: fset.get('judul_lengkap'), semester_aktif: fset.get('semester_aktif'),
        tahun_akademik: fset.get('tahun_akademik'), nama_dosen: fset.get('nama_dosen'), nip: fset.get('nip'),
        email_dosen: fset.get('email_dosen'), wa_dosen: fset.get('wa_dosen'), institusi: fset.get('institusi'),
        site_url: fset.get('site_url'), google_client_id: fset.get('google_client_id'),
        format_nomor_bimbingan: fset.get('format_nomor_bimbingan'), kurs_rupiah_per_poin: Number(fset.get('kurs_rupiah_per_poin'))
      }, 'Pengaturan identitas, NIP & OAuth disimpan.');
      return;
    }

    if (f.id === 'form-tampilan-situs') {
      var ftm = new FormData(f);
      jalankanTulis('simpanPengaturan', {
        tema_primer: ftm.get('tema_primer'), tema_aksen: ftm.get('tema_aksen'), logo_url: ftm.get('logo_url'),
        favicon_url: ftm.get('favicon_url'), banner_depan_url: ftm.get('banner_depan_url'), login_bg_url: ftm.get('login_bg_url'),
        kartu_logo_url: ftm.get('kartu_logo_url'), kartu_bg_url: ftm.get('kartu_bg_url'),
        kop_institusi: ftm.get('kop_institusi'), kop_fakultas: ftm.get('kop_fakultas'), kop_prodi: ftm.get('kop_prodi'),
        kop_alamat: ftm.get('kop_alamat'), kop_logo_url: ftm.get('kop_logo_url')
      }, 'Tema, banner, favicon & Kop Surat PDF disimpan.');
      return;
    }

    if (f.id === 'form-popup-settings') {
      var fpp = new FormData(f);
      var ambil = function (p) {
        return { aktif: Boolean(fpp.get(p + '_aktif')), mode: fpp.get(p + '_mode'), judul: fpp.get(p + '_judul'), isi: fpp.get(p + '_isi'), gambar_url: fpp.get(p + '_gambar_url'), cta_label: fpp.get(p + '_cta_label'), cta_url: fpp.get(p + '_cta_url'), sekali: true };
      };
      jalankanTulis('simpanPopup', { popup_front: ambil('pf'), popup_back: ambil('pb') }, 'Pengaturan Pop-Up Frontoffice & Backoffice disimpan.');
      return;
    }

    if (f.id === 'form-user-crud') {
      var fu = new FormData(f);
      jalankanTulis('simpanPengguna', { id_user: f.getAttribute('data-id') || '', peran: fu.get('peran'), nim_nidn: fu.get('nim_nidn'), nama_lengkap: fu.get('nama_lengkap'), username: fu.get('username'), sandi_baru: fu.get('sandi_baru'), email: fu.get('email'), no_hp: fu.get('no_hp'), id_mahasiswa_terkait: fu.get('id_mahasiswa_terkait'), id_mk_list: fu.getAll('mk_list') }, 'Data pengguna tersimpan.', tutupModal);
      return;
    }

    if (f.id === 'form-mk-crud') {
      var fmk = new FormData(f);
      jalankanTulis('simpanMataKuliah', { id_mk: f.getAttribute('data-id') || '', kode_mk: fmk.get('kode_mk'), nama_mk: fmk.get('nama_mk'), sks: Number(fmk.get('sks')), hari_jam: fmk.get('hari_jam'), ruang: fmk.get('ruang'), deskripsi: fmk.get('deskripsi') }, 'Mata kuliah tersimpan.', tutupModal);
      return;
    }

    if (f.id === 'form-migrasi') {
      var idM = document.getElementById('mig-id').value.trim();
      API.Q('migrasiPindai', { id_spreadsheet_lama: idM }, { paksa: true }).then(function (data) {
        state.ui.migrasi.idLama = idM; state.ui.migrasi.hasil = data; toast('Pindai Dry-Run selesai.', 'info'); renderApp();
      }).catch(function (err) { toast(err.message, 'error'); });
      return;
    }

    if (f.id === 'form-profil-saya') {
      var fp = new FormData(f);
      var payload = { nama_lengkap: fp.get('nama_lengkap'), email: fp.get('email'), no_hp: fp.get('no_hp'), judul_skripsi: fp.get('judul_skripsi') || '', sandi_baru: fp.get('sandi_baru') || '' };
      if (state.pendingPhotoDataUrl) { payload.foto_url = state.pendingPhotoDataUrl; state.pendingPhotoDataUrl = null; }
      jalankanTulis('perbaruiProfil', payload, 'Profil pribadi berhasil diperbarui.');
    }
  });

  function bacaKodeVerifikasiUrl() {
    try {
      var sp = new URLSearchParams(window.location.search || '');
      if (sp.get('verifikasi')) return sp.get('verifikasi').trim();
      var h = String(window.location.hash || '');
      if (h.indexOf('verifikasi') > -1) {
        var m = h.match(/(?:kode|verifikasi)=([^&]+)/);
        if (m) return decodeURIComponent(m[1]).trim();
      }
    } catch (e) {}
    return '';
  }

  function init() {
    var topBtn = document.getElementById('scroll-top-btn');
    if (topBtn) topBtn.innerHTML = svg('arrowUp');

    var kodeUrl = bacaKodeVerifikasiUrl();
    if (kodeUrl) {
      state.verifikasiLanding = true;
      state.verifikasiKode = kodeUrl;
      renderApp();
      API.publikConfig().then(function (cfg) { state.publik = cfg; terapkanTemaDanFavicon(cfg); renderApp(); }).catch(function () {});
      API.verifikasiPublik(kodeUrl).then(function (res) { state.verifikasiHasil = res; renderApp(); }).catch(function (err) {
        state.verifikasiHasil = { valid: false, pesan: err.message }; renderApp();
      });
      return;
    }

    var hashRoute = String(window.location.hash || '').replace(/^#\/?/, '').split('?')[0];
    if (hashRoute && hashRoute !== 'verifikasi') {
      state.route = hashRoute;
      state.histStack = [hashRoute];
      state.histIdx = 0;
    }

    var bootInstan = API.bacaBootInstan();
    if (bootInstan && API.getToken()) {
      state.db = bootInstan;
      terapkanTemaDanFavicon(bootInstan.pengaturan);
      renderApp();
      muatBootstrap({ paksa: false });
      API.mulaiPollingAdaptif(function (d) { state.db = d; renderApp(); });
    } else if (API.getToken()) {
      muatBootstrap({ paksa: true });
      API.mulaiPollingAdaptif(function (d) { state.db = d; renderApp(); });
    } else {
      renderApp();
      API.publikConfig().then(function (cfg) {
        state.publik = cfg;
        terapkanTemaDanFavicon(cfg);
        renderApp();
        if (!state.popupFrontShown && cfg && cfg.popup_front && cfg.popup_front.aktif) {
          state.popupFrontShown = true;
          setTimeout(function () { tampilkanPopupPengumuman(cfg.popup_front, false); }, 350);
        }
      }).catch(function () {});
    }
    API.warmup();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
