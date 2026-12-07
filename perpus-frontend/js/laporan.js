// Laporan (F-13). Peminjaman & denda: admin + pustakawan. Stok & terpopuler: khusus admin.
const awalBulan = hariIniISO().slice(0, 8) + '01';
const akhirBulan = (() => { const d = new Date(); const a = new Date(d.getFullYear(), d.getMonth() + 1, 0); return hariIniISO().slice(0, 8) + String(a.getDate()).padStart(2, '0'); })();

const LAPORAN = {
  peminjaman: {
    judul: 'Laporan Peminjaman',
    filter: [
      { nama: 'dari', label: 'Dari', tipe: 'date', awal: awalBulan },
      { nama: 'sampai', label: 'Sampai', tipe: 'date', awal: akhirBulan },
      { nama: 'status', label: 'Status', tipe: 'select', opsi: [['', 'Semua status'], ...Object.entries(STATUS).map(([k, v]) => [k, v[0]])] },
    ],
    render: renderPeminjaman,
  },
  denda: {
    judul: 'Laporan Denda',
    filter: [
      { nama: 'dari', label: 'Dari', tipe: 'date', awal: awalBulan },
      { nama: 'sampai', label: 'Sampai', tipe: 'date', awal: akhirBulan },
      { nama: 'status_denda', label: 'Status denda', tipe: 'select', opsi: [['', 'Semua'], ['belum_lunas', 'Belum lunas'], ['lunas', 'Lunas']] },
    ],
    render: renderDenda,
  },
  stok: {
    judul: 'Laporan Stok Buku', admin: true, alamat: '/laporan/stok',
    filter: [
      { nama: 'kategori_id', label: 'Kategori', tipe: 'select', opsi: [['', 'Semua kategori']] },
      { nama: 'status', label: 'Status', tipe: 'select', opsi: [['', 'Semua'], ['aktif', 'Aktif'], ['nonaktif', 'Nonaktif']] },
    ],
    render: renderStok,
  },
  terpopuler: {
    judul: 'Buku Terpopuler', admin: true, alamat: '/laporan/buku-terpopuler',
    filter: [
      { nama: 'dari', label: 'Dari', tipe: 'date', awal: awalBulan },
      { nama: 'sampai', label: 'Sampai', tipe: 'date', awal: akhirBulan },
      { nama: 'limit', label: 'Jumlah', tipe: 'select', opsi: [['10', '10 teratas'], ['20', '20 teratas'], ['50', '50 teratas']] },
    ],
    render: renderTerpopuler,
  },
};
const tersedia = Object.keys(LAPORAN).filter((k) => !LAPORAN[k].admin || Sesi.admin());
let tabAktif = tersedia.includes(paramUrl('tab')) ? paramUrl('tab') : 'peminjaman';
let nomorMuat = 0; // penanda permintaan terakhir (harus dideklarasikan sebelum mulai dipanggil)

mulai(async () => {
  $('cetak').addEventListener('click', () => window.print());
  $('filter').addEventListener('change', muat);
  $('filter').addEventListener('submit', (e) => { e.preventDefault(); muat(); });
  if (Sesi.admin()) {
    const r = await api('GET', '/kategori');
    if (r.ok) LAPORAN.stok.filter[0].opsi.push(...r.data.map((k) => [k.id_kategori, k.nama_kategori]));
  }
  gantiTab(tabAktif);
});

function gantiTab(kunci) {
  tabAktif = kunci;
  history.replaceState(null, '', '?tab=' + kunci);
  isi($('tab'), tersedia.map((k) => h('button', {
    type: 'button', role: 'tab', class: 'chip' + (k === kunci ? ' aktif' : ''), 'aria-selected': String(k === kunci),
    onclick: () => gantiTab(k),
  }, LAPORAN[k].judul.replace('Laporan ', ''))));

  isi($('filter'), LAPORAN[kunci].filter.map((f) => {
    const id = 'filter-' + f.nama;
    const input = f.tipe === 'select'
      ? h('select', { id, name: f.nama, class: 'input' }, f.opsi.map(([v, l]) => h('option', { value: String(v) }, l)))
      : h('input', { id, name: f.nama, type: f.tipe, class: 'input', value: f.awal || '' });
    return [h('label', { class: 'kecil', for: id }, f.label), input];
  }));
  muat();
}

async function muat() {
  const nomor = ++nomorMuat;
  const lap = LAPORAN[tabAktif];
  const data = Object.fromEntries(new FormData($('filter')));
  isi($('ringkasan'));
  isi($('isi-laporan'), kotakMemuat(260));

  const r = await api('GET', (lap.alamat || '/laporan/' + tabAktif) + qs(data));
  if (nomor !== nomorMuat) return;
  if (!r.ok) {
    isi($('isi-laporan'), kotakKosong('Laporan gagal dimuat', r.errors ? Object.values(r.errors)[0][0] : r.message));
    return;
  }

  const periode = r.data.periode
    ? 'Periode ' + tanggal(r.data.periode.dari) + ' – ' + tanggal(r.data.periode.sampai)
    : 'Per ' + tanggalWaktu(r.data.tanggal_cetak);
  isi($('judul-cetak'), h('h1', null, lap.judul + ' — Ruang Baca'),
    h('p', null, periode + ' · Dicetak ' + new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' }) + ' oleh ' + Sesi.nama()));
  lap.render(r.data, periode);
}

const kotakStat = (label, nilai, ket) => h('div', { class: 'statistik' },
  h('span', { class: 'label-stat' }, label), h('span', { class: 'nilai', style: 'font-size:24px' }, nilai), ket && h('span', { class: 'ket' }, ket));

function renderPeminjaman(d, periode) {
  const s = d.ringkasan;
  isi($('ringkasan'), h('p', { class: 'kecil no-print', style: 'margin-bottom:10px' }, periode),
    h('div', { class: 'ringkasan-laporan' },
      kotakStat('Total transaksi', s.total_transaksi),
      kotakStat('Total buku', s.total_buku),
      Object.entries(s.per_status).map(([k, n]) => kotakStat(STATUS[k][0], n))));
  isi($('isi-laporan'), tabel([
    { judul: 'No', kelas: 'angka', isi: (t) => d.daftar.indexOf(t) + 1 },
    { judul: 'Kode', isi: (t) => h('span', { class: 'sel-utama' }, t.kode_pinjam) },
    { judul: 'Diajukan', isi: (t) => tanggalWaktu(t.tanggal_pengajuan) },
    { judul: 'Anggota', isi: (t) => [h('div', null, t.anggota.pengguna.nama), h('div', { class: 'sel-sub' }, t.anggota.nomor_anggota)] },
    { judul: 'Buku', isi: (t) => t.detail.map((x) => x.buku.judul).join(', ') },
    { judul: 'Jatuh tempo', isi: (t) => t.tanggal_jatuh_tempo ? tanggal(t.tanggal_jatuh_tempo) : '-' },
    { judul: 'Petugas', isi: (t) => t.petugas ? t.petugas.nama : '-' },
    { judul: 'Status', isi: (t) => badgeStatus(t.status) },
  ], d.daftar, 'Tidak ada transaksi pada periode ini.'));
}

function renderDenda(d, periode) {
  const s = d.ringkasan;
  isi($('ringkasan'), h('p', { class: 'kecil no-print', style: 'margin-bottom:10px' }, periode),
    h('div', { class: 'ringkasan-laporan' },
      kotakStat('Transaksi berdenda', s.jumlah_transaksi_berdenda),
      kotakStat('Total denda', rupiah(s.total_denda)),
      kotakStat('Sudah lunas', rupiah(s.total_lunas)),
      kotakStat('Belum lunas', rupiah(s.total_belum_lunas))));
  isi($('isi-laporan'), tabel([
    { judul: 'No', kelas: 'angka', isi: (p) => d.daftar.indexOf(p) + 1 },
    { judul: 'Kode', isi: (p) => h('span', { class: 'sel-utama' }, p.peminjaman.kode_pinjam) },
    { judul: 'Anggota', isi: (p) => [h('div', null, p.peminjaman.anggota.pengguna.nama), h('div', { class: 'sel-sub' }, p.peminjaman.anggota.nomor_anggota)] },
    { judul: 'Buku', isi: (p) => p.peminjaman.detail.map((x) => x.buku.judul).join(', ') },
    { judul: 'Dikembalikan', isi: (p) => tanggal(p.tanggal_kembali) },
    { judul: 'Terlambat', kelas: 'angka', isi: (p) => p.jumlah_hari_terlambat + ' hari' },
    { judul: 'Denda', kelas: 'angka', isi: (p) => rupiah(p.denda) },
    { judul: 'Status', isi: (p) => p.status_denda === 'lunas' ? h('span', { class: 'badge badge-hijau' }, 'Lunas') : h('span', { class: 'badge badge-merah' }, 'Belum lunas') },
  ], d.daftar, 'Tidak ada denda pada periode ini.'));
}

function renderStok(d) {
  const s = d.ringkasan;
  isi($('ringkasan'), h('div', { class: 'ringkasan-laporan' },
    kotakStat('Jumlah judul', s.jumlah_judul),
    kotakStat('Total eksemplar', s.total_eksemplar),
    kotakStat('Di rak', s.di_rak),
    kotakStat('Bisa diajukan', s.tersedia_untuk_diajukan),
    kotakStat('Sedang dipinjam', s.sedang_dipinjam),
    kotakStat('Stok habis', s.stok_habis, 'judul')));
  isi($('isi-laporan'), tabel([
    { judul: 'Kode', isi: (b) => h('span', { class: 'sel-utama' }, b.kode_buku) },
    { judul: 'Judul', isi: (b) => [h('div', null, b.judul), h('div', { class: 'sel-sub' }, b.penulis)] },
    { judul: 'Kategori', isi: (b) => b.kategori ? b.kategori.nama_kategori : '-' },
    { judul: 'Total', kelas: 'angka', isi: (b) => b.total_eksemplar },
    { judul: 'Di rak', kelas: 'angka', isi: (b) => b.stok_fisik },
    { judul: 'Tersedia', kelas: 'angka', isi: (b) => h('span', { class: b.stok_tersedia ? '' : 'teks-merah tebal' }, b.stok_tersedia) },
    { judul: 'Dicadangkan', kelas: 'angka', isi: (b) => b.dicadangkan },
    { judul: 'Dipinjam', kelas: 'angka', isi: (b) => b.sedang_dipinjam },
    { judul: 'Status', isi: (b) => b.status === 'aktif' ? 'Aktif' : 'Nonaktif' },
  ], d.daftar, 'Tidak ada buku.'));
}

function renderTerpopuler(d, periode) {
  isi($('ringkasan'), h('p', { class: 'kecil no-print', style: 'margin-bottom:10px' }, periode + ' · dihitung dari buku yang benar-benar diserahkan'));
  isi($('isi-laporan'), tabel([
    { judul: 'Peringkat', kelas: 'angka', isi: (b) => h('span', { class: 'tebal' }, '#' + (d.daftar.indexOf(b) + 1)) },
    { judul: 'Kode', isi: (b) => b.kode_buku },
    { judul: 'Judul', isi: (b) => [h('div', { class: 'sel-utama' }, b.judul), h('div', { class: 'sel-sub' }, b.penulis)] },
    { judul: 'Kategori', isi: (b) => b.kategori ? b.kategori.nama_kategori : '-' },
    { judul: 'Dipinjam', kelas: 'angka', isi: (b) => h('span', { class: 'tebal' }, b.jumlah_dipinjam + '×') },
  ], d.daftar, 'Belum ada buku yang dipinjam pada periode ini.'));
}
