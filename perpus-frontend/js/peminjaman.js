// Daftar peminjaman (F-11) + pengembalian (F-08) & perpanjangan oleh pustakawan.
// Admin hanya melihat (sesuai matriks hak akses).
const TAB = [
  ['', 'Semua'], ['siap_diambil', 'Siap Diambil'], ['dipinjam', 'Dipinjam'], ['terlambat', 'Terlambat'], ['menunggu_konfirmasi', 'Menunggu'],
  ['selesai', 'Selesai'], ['ditolak', 'Ditolak'], ['dibatalkan', 'Dibatalkan'], ['kedaluwarsa', 'Kedaluwarsa'],
];
const state = {
  status: TAB.some(([k]) => k === paramUrl('status')) ? paramUrl('status') : (Sesi.pustakawan() ? 'dipinjam' : ''),
  q: paramUrl('q') || '', dari: '', sampai: '', page: 1,
};

mulai(() => {
  if (Sesi.admin()) {
    $('judul').textContent = 'Riwayat Transaksi';
    $('sub').textContent = 'Seluruh transaksi peminjaman. Konfirmasi dan pengembalian dilakukan oleh pustakawan.';
  }
  renderTab();
  $('q').value = state.q;
  $('q').addEventListener('input', tunda(() => { state.q = $('q').value.trim(); state.page = 1; muat(); }));
  ['dari', 'sampai'].forEach((k) => $(k).addEventListener('change', () => { state[k] = $(k).value; state.page = 1; muat(); }));
  isi($('daftar'), kotakMemuat(260));
  muat();
});

function renderTab() {
  isi($('tab'), TAB.map(([k, label]) => h('button', {
    type: 'button', class: 'chip' + (k === state.status ? ' aktif' : ''), 'aria-pressed': String(k === state.status),
    onclick: () => { state.status = k; state.page = 1; renderTab(); muat(); },
  }, label)));
}

async function muat() {
  const filter = state.status === 'terlambat' ? { terlambat: 1 } : { status: state.status };
  const r = await api('GET', '/peminjaman' + qs({ ...filter, q: state.q, dari: state.dari, sampai: state.sampai, page: state.page, per_page: 15 }));
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat data', r.message)); isi($('halaman')); return; }

  const pustakawan = Sesi.pustakawan();
  const jalankan = (fn, t) => async (e) => {
    const tombol = e.currentTarget;
    setMemuat(tombol, true);
    const berubah = await fn(t);
    setMemuat(tombol, false);
    if (berubah) muat();
  };

  isi($('daftar'), tabel([
    { judul: 'Kode', isi: (t) => [h('div', { class: 'sel-utama' }, t.kode_pinjam), h('div', { class: 'sel-sub' }, tanggalWaktu(t.tanggal_pengajuan))] },
    { judul: 'Anggota', isi: (t) => [h('div', { class: 'sel-utama' }, namaAnggota(t)), h('div', { class: 'sel-sub' }, t.anggota.nomor_anggota)] },
    { judul: 'Buku', isi: (t) => h('ul', { class: 'daftar-buku-mini', style: 'margin:0' }, judulBuku(t).map((j) => h('li', null, j))) },
    { judul: 'Jatuh tempo', isi: (t) => t.tanggal_jatuh_tempo
      ? [h('div', null, tanggal(t.tanggal_jatuh_tempo)), t.terlambat ? h('div', { class: 'sel-sub teks-merah tebal' }, t.hari_terlambat + ' hari · ' + rupiah(t.estimasi_denda)) : null]
      : h('span', { class: 'redam' }, '-') },
    { judul: 'Status', isi: (t) => t.terlambat ? h('span', { class: 'badge badge-merah' }, 'Terlambat') : badgeStatus(t.status) },
    { judul: '', kelas: 'aksi', isi: (t) => [
      h('button', { type: 'button', class: 'btn btn-teks btn-kecil', onclick: () => modalDetailTransaksi(t.id_peminjaman) }, 'Detail'),
      pustakawan && t.status === 'dipinjam' && !t.terlambat && t.jumlah_perpanjangan === 0
        && h('button', { type: 'button', class: 'btn btn-garis btn-kecil', onclick: jalankan(perpanjangPinjaman, t) }, 'Perpanjang'),
      pustakawan && t.status === 'dipinjam'
        && h('button', { type: 'button', class: 'btn btn-utama btn-kecil', onclick: jalankan(kembalikanPinjaman, t) }, 'Kembalikan'),
      pustakawan && t.status === 'menunggu_konfirmasi'
        && h('a', { class: 'btn btn-utama btn-kecil', href: 'pengajuan.html' }, 'Proses'),
      pustakawan && t.status === 'siap_diambil'
        && h('a', { class: 'btn btn-utama btn-kecil', href: 'meja-layanan.html', title: 'Scan atau ketik kode dari bukti anggota' }, 'Serahkan'),
    ] },
  ], r.data.data, 'Tidak ada transaksi pada filter ini.'));
  isi($('halaman'), pager(r.data, (ke) => { state.page = ke; muat(); }));
}
