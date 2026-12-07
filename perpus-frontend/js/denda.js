// Daftar & pelunasan denda (F-09, alur 5.7) — pustakawan
const TAB = [['belum_lunas', 'Belum lunas'], ['lunas', 'Lunas'], ['', 'Semua']];
const state = { status: 'belum_lunas', q: '', page: 1 };

mulai(() => {
  renderTab();
  $('q').addEventListener('input', tunda(() => { state.q = $('q').value.trim(); state.page = 1; muat(); }));
  isi($('daftar'), kotakMemuat(220));
  muat();
});

function renderTab() {
  isi($('tab'), TAB.map(([k, label]) => h('button', {
    type: 'button', class: 'chip' + (k === state.status ? ' aktif' : ''), 'aria-pressed': String(k === state.status),
    onclick: () => { state.status = k; state.page = 1; renderTab(); muat(); },
  }, label)));
}

async function muat() {
  const r = await api('GET', '/denda' + qs({ status_denda: state.status, q: state.q, page: state.page, per_page: 15 }));
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat denda', r.message)); isi($('halaman')); return; }
  $('total').textContent = r.message; // "Total denda belum lunas: Rp..."
  $('total').hidden = false;

  isi($('daftar'), tabel([
    { judul: 'Kode pinjam', isi: (d) => h('span', { class: 'sel-utama' }, d.peminjaman.kode_pinjam) },
    { judul: 'Anggota', isi: (d) => [h('div', { class: 'sel-utama' }, d.peminjaman.anggota.pengguna.nama), h('div', { class: 'sel-sub' }, d.peminjaman.anggota.nomor_anggota)] },
    { judul: 'Jatuh tempo', isi: (d) => tanggal(d.peminjaman.tanggal_jatuh_tempo) },
    { judul: 'Dikembalikan', isi: (d) => tanggal(d.tanggal_kembali) },
    { judul: 'Terlambat', kelas: 'angka', isi: (d) => d.jumlah_hari_terlambat + ' hari' },
    { judul: 'Denda', kelas: 'angka', isi: (d) => h('span', { class: 'tebal' }, rupiah(d.denda)) },
    { judul: 'Status', isi: (d) => d.status_denda === 'lunas' ? h('span', { class: 'badge badge-hijau' }, 'Lunas') : h('span', { class: 'badge badge-merah' }, 'Belum lunas') },
    { judul: '', kelas: 'aksi', isi: (d) => d.status_denda === 'belum_lunas'
      ? h('button', { type: 'button', class: 'btn btn-utama btn-kecil', onclick: (e) => lunasi(d, e.currentTarget) }, 'Lunasi') : null },
  ], r.data.data, state.status === 'belum_lunas' ? 'Tidak ada denda yang belum lunas.' : 'Belum ada data denda.'));
  isi($('halaman'), pager(r.data, (ke) => { state.page = ke; muat(); }));
}

async function lunasi(d, tombol) {
  const ya = await konfirmasi({
    judul: 'Tandai denda lunas?',
    pesan: 'Denda ' + rupiah(d.denda) + ' atas nama ' + d.peminjaman.anggota.pengguna.nama + ' (' + d.peminjaman.kode_pinjam + ') sudah dibayar.',
    teksYa: 'Ya, Lunas',
  });
  if (!ya) return;
  setMemuat(tombol, true);
  const r = await api('POST', '/denda/' + d.id_pengembalian + '/lunasi');
  setMemuat(tombol, false);
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  muat();
}
