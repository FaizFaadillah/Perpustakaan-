// Sidebar Ruang Baca untuk semua halaman setelah login.
// Pakai di HTML:
//   <body data-halaman="katalog" data-akses="anggota">
//     <div class="app"><aside id="sidebar" class="sidebar"></aside><main id="konten" class="konten">...</main></div>
// data-akses: anggota | petugas (admin+pustakawan) | pustakawan | admin | semua

const MENU = {
  anggota: [
    { kunci: 'beranda', href: 'beranda.html', teks: 'Beranda', ikon: 'rumah' },
    { kunci: 'katalog', href: 'katalog.html', teks: 'Katalog', ikon: 'katalog' },
    { kunci: 'pinjaman', href: 'pinjaman.html', teks: 'Pinjaman', ikon: 'pinjaman' },
    { kunci: 'favorit', href: 'favorit.html', teks: 'Favorit', ikon: 'hati' },
    { kunci: 'profil', href: 'profil.html', teks: 'Profil', ikon: 'pengguna' },
  ],
  pustakawan: [
    { kunci: 'dashboard', href: 'dashboard.html', teks: 'Dashboard', ikon: 'dashboard' },
    { bagian: 'Transaksi' },
    { kunci: 'pengajuan', href: 'pengajuan.html', teks: 'Pengajuan', ikon: 'masuk', lencana: 'pengajuan' },
    { kunci: 'meja-layanan', href: 'meja-layanan.html', teks: 'Meja Layanan', ikon: 'scan' },
    { kunci: 'peminjaman', href: 'peminjaman.html', teks: 'Peminjaman', ikon: 'pinjaman' },
    { kunci: 'denda', href: 'denda.html', teks: 'Denda', ikon: 'uang' },
    { bagian: 'Data master' },
    { kunci: 'buku', href: 'buku.html', teks: 'Buku', ikon: 'buku' },
    { kunci: 'kategori', href: 'kategori.html', teks: 'Kategori', ikon: 'tag' },
    { kunci: 'anggota', href: 'anggota.html', teks: 'Anggota', ikon: 'orang' },
    { bagian: 'Lainnya' },
    { kunci: 'laporan', href: 'laporan.html', teks: 'Laporan', ikon: 'grafik' },
    { kunci: 'profil', href: 'profil.html', teks: 'Profil', ikon: 'pengguna' },
  ],
  admin: [
    { kunci: 'dashboard', href: 'dashboard.html', teks: 'Dashboard', ikon: 'dashboard' },
    { bagian: 'Transaksi' },
    { kunci: 'peminjaman', href: 'peminjaman.html', teks: 'Riwayat Transaksi', ikon: 'pinjaman' },
    { bagian: 'Data master' },
    { kunci: 'buku', href: 'buku.html', teks: 'Buku', ikon: 'buku' },
    { kunci: 'kategori', href: 'kategori.html', teks: 'Kategori', ikon: 'tag' },
    { kunci: 'anggota', href: 'anggota.html', teks: 'Anggota', ikon: 'orang' },
    { kunci: 'pengguna', href: 'pengguna.html', teks: 'Pengguna', ikon: 'kunci' },
    { bagian: 'Lainnya' },
    { kunci: 'laporan', href: 'laporan.html', teks: 'Laporan', ikon: 'grafik' },
    { kunci: 'profil', href: 'profil.html', teks: 'Profil', ikon: 'pengguna' },
  ],
};

// Script halaman memanggil mulai(fn); fn hanya dijalankan bila pengguna boleh membuka halaman ini.
let layoutSiap = false;
function mulai(fn) { if (layoutSiap) fn(); }

function bolehAkses(akses, peran) {
  if (!akses || akses === 'semua') return true;
  if (akses === 'petugas') return peran === 'admin' || peran === 'pustakawan';
  return akses === peran;
}

function merek() {
  return h('a', { class: 'merek', href: Sesi.halamanAwal() }, ikon('buku', 20), 'Ruang Baca');
}

// Frame 13: konfirmasi sebelum sesi diakhiri
async function keluarAkun() {
  const ya = await konfirmasi({ judul: 'Keluar dari akun?', teksYa: 'Keluar' });
  if (!ya) return;
  await api('POST', '/logout');
  Sesi.hapus();
  location.href = 'login.html';
}

// ---- notifikasi (lonceng di sidebar)
const JENIS_NOTIF = { siap: ['scan', 'hijau'], ditolak: ['x', 'merah'], kedaluwarsa: ['jam', 'merah'], jatuh_tempo: ['jam', 'oranye'], terlambat: ['jam', 'merah'], denda: ['uang', 'merah'], lunas: ['centang', 'hijau'], ulasan: ['bintang', 'biru'], info: ['info', 'biru'] };
function pasangNotifikasi(tombol) {
  let panel = null;
  let data = { belum_dibaca: 0, daftar: [] };
  const angka = h('span', { class: 'lonceng-angka', hidden: true });
  tombol.append(angka);
  const segarkan = () => api('GET', '/notifikasi').then((r) => {
    if (!r.ok) return;
    data = r.data;
    angka.hidden = !data.belum_dibaca;
    angka.textContent = data.belum_dibaca > 9 ? '9+' : data.belum_dibaca;
    tombol.setAttribute('aria-label', 'Notifikasi, ' + data.belum_dibaca + ' belum dibaca');
    if (panel) gambar();
  });
  const tutup = () => { panel?.remove(); panel = null; tombol.setAttribute('aria-expanded', 'false'); };
  const gambar = () => {
    const daftar = data.daftar.length
      ? data.daftar.map((n) => {
        const [ik, warna] = JENIS_NOTIF[n.jenis] || JENIS_NOTIF.info;
        return h('a', {
          class: 'notif-item' + (n.dibaca ? '' : ' baru'), href: n.tautan || '#',
          onclick: async (e) => { if (!n.dibaca) { e.preventDefault(); await api('POST', '/notifikasi/' + n.id_notifikasi + '/baca'); location.href = n.tautan || location.href; } },
        }, h('span', { class: 'notif-ikon ' + warna }, ikon(ik, 16)),
          h('span', null, h('strong', null, n.judul), h('span', { class: 'notif-teks' }, n.pesan), h('span', { class: 'kecil' }, tanggalWaktu(n.dibuat_pada))),
          n.dibaca ? h('span') : h('span', { class: 'titik-baru', 'aria-label': 'belum dibaca' }));
      })
      : [h('p', { class: 'notif-kosong' }, 'Belum ada notifikasi.')];
    isi(panel,
      h('div', { class: 'panel-notif-kepala' }, h('strong', null, 'Notifikasi'),
        data.belum_dibaca ? h('button', { type: 'button', class: 'btn btn-teks btn-kecil', onclick: async () => { await api('POST', '/notifikasi/baca-semua'); segarkan(); } }, 'Tandai semua dibaca') : null),
      h('div', { class: 'panel-notif-isi' }, daftar));
  };
  tombol.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panel) { tutup(); return; }
    panel = h('div', { class: 'panel-notif', role: 'dialog', 'aria-label': 'Notifikasi' });
    panel.addEventListener('click', (ev) => ev.stopPropagation());
    document.body.append(panel);
    tombol.setAttribute('aria-expanded', 'true');
    gambar();
    segarkan();
  });
  document.addEventListener('click', tutup);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutup(); });
  segarkan();
}

(function pasangLayout() {
  if (!Sesi.ada()) { location.replace('login.html'); return; }
  const peran = Sesi.peran();
  if (!bolehAkses(document.body.dataset.akses, peran)) { location.replace(Sesi.halamanAwal()); return; }
  layoutSiap = true;

  const aktif = document.body.dataset.halaman;
  const sb = $('sidebar');
  const nav = h('nav', { class: 'sb-menu', 'aria-label': 'Menu utama' });
  (MENU[peran] || []).forEach((m) => {
    if (m.bagian) { nav.append(h('p', { class: 'sb-bagian' }, m.bagian)); return; }
    nav.append(h('a', {
      href: m.href, class: m.kunci === aktif ? 'aktif' : '', 'aria-current': m.kunci === aktif ? 'page' : null,
      dataset: { lencana: m.lencana || '' },
    }, ikon(m.ikon), m.teks));
  });
  nav.append(h('button', { type: 'button', onclick: keluarAkun }, ikon('keluar'), 'Keluar'));

  const lonceng = h('button', { type: 'button', class: 'lonceng', 'aria-label': 'Notifikasi', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }, ikon('lonceng', 18));
  isi(sb, merek(),
    h('div', { class: 'sb-pengguna dengan-lonceng' }, h('strong', null, Sesi.nama()), h('span', null, peran), lonceng),
    nav);
  pasangNotifikasi(lonceng);

  // ---- menu untuk layar kecil (hamburger)
  const app = document.querySelector('.app');
  const tombolMenu = h('button', { type: 'button', 'aria-label': 'Buka menu', 'aria-expanded': 'false' }, ikon('menu', 22));
  const tirai = h('div', { class: 'tirai', hidden: true });
  const setBuka = (buka) => {
    sb.classList.toggle('buka', buka);
    tirai.hidden = !buka;
    tombolMenu.setAttribute('aria-expanded', String(buka));
  };
  tombolMenu.addEventListener('click', () => setBuka(!sb.classList.contains('buka')));
  tirai.addEventListener('click', () => setBuka(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setBuka(false); });
  app.prepend(h('header', { class: 'topbar-hp' }, merek(), tombolMenu));
  app.append(tirai);

  // ---- angka pengajuan menunggu di menu pustakawan
  const lencana = nav.querySelector('[data-lencana="pengajuan"]');
  if (lencana) {
    api('GET', '/peminjaman?status=menunggu_konfirmasi&per_page=1').then((r) => {
      const n = r.ok ? r.data.total : 0;
      if (n > 0) lencana.append(h('span', { class: 'lencana-angka', 'aria-label': n + ' menunggu' }, n));
    });
  }
})();
