// Kelola buku & stok (F-04) — admin & pustakawan
// (diberi nama buku-admin.js agar tidak tertukar dengan buku.js milik anggota)
const state = { q: '', kategori: paramUrl('kategori') || '', status: '', page: 1 };
let opsiKategori = [];

mulai(async () => {
  $('tambah').addEventListener('click', tambah);
  $('q').addEventListener('input', tunda(() => { state.q = $('q').value.trim(); state.page = 1; muat(); }));
  $('kategori').addEventListener('change', () => { state.kategori = $('kategori').value; state.page = 1; muat(); });
  $('status').addEventListener('change', () => { state.status = $('status').value; state.page = 1; muat(); });
  isi($('daftar'), kotakMemuat(300));

  const r = await api('GET', '/kategori');
  opsiKategori = r.ok ? r.data.map((k) => [k.id_kategori, k.nama_kategori]) : [];
  opsiKategori.forEach(([id, nama]) => $('kategori').append(h('option', { value: String(id) }, nama)));
  $('kategori').value = state.kategori;
  muat();
});

async function muat() {
  const r = await api('GET', '/buku' + qs({ q: state.q, kategori_id: state.kategori, status: state.status, page: state.page, per_page: 15 }));
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat buku', r.message)); isi($('halaman')); return; }

  isi($('daftar'), tabel([
    { judul: 'Kode', isi: (b) => h('span', { class: 'sel-utama' }, b.kode_buku) },
    { judul: 'Judul', isi: (b) => [h('div', { class: 'sel-utama' }, b.judul), h('div', { class: 'sel-sub' }, b.penulis + (b.tahun_terbit ? ' · ' + b.tahun_terbit : ''))] },
    { judul: 'Kategori', isi: (b) => b.kategori ? b.kategori.nama_kategori : '-' },
    { judul: 'Rak', isi: (b) => b.lokasi_rak || '-' },
    { judul: 'Stok fisik', kelas: 'angka', isi: (b) => b.stok_fisik },
    { judul: 'Tersedia', kelas: 'angka', isi: (b) => h('span', { class: b.stok_tersedia > 0 ? 'teks-hijau tebal' : 'teks-merah tebal' }, b.stok_tersedia) },
    { judul: 'Status', isi: (b) => b.status === 'aktif' ? h('span', { class: 'badge badge-hijau' }, 'Aktif') : h('span', { class: 'badge badge-abu' }, 'Nonaktif') },
    { judul: '', kelas: 'aksi', isi: (b) => [
      h('button', { type: 'button', class: 'btn btn-garis btn-kecil', onclick: () => ubah(b) }, 'Ubah'),
      h('button', { type: 'button', class: 'btn btn-halus btn-kecil', onclick: () => ubahStatus(b) }, b.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'),
      h('button', { type: 'button', class: 'btn btn-bahaya-garis btn-kecil', onclick: () => hapus(b) }, 'Hapus'),
    ] },
  ], r.data.data, 'Buku tidak ditemukan.'));
  isi($('halaman'), pager(r.data, (ke) => { state.page = ke; muat(); }));
}

function fieldBuku(baru) {
  return [
    { nama: 'kode_buku', label: 'Kode buku', wajib: true, placeholder: 'PSI-0142', attr: { maxlength: '20' } },
    { nama: 'kategori_id', label: 'Kategori', tipe: 'select', wajib: true, opsi: [['', '— Pilih kategori —'], ...opsiKategori] },
    { nama: 'judul', label: 'Judul', wajib: true, penuh: true, attr: { maxlength: '200' } },
    { nama: 'penulis', label: 'Penulis', wajib: true, attr: { maxlength: '100' } },
    { nama: 'penerbit', label: 'Penerbit', attr: { maxlength: '100' } },
    { nama: 'tahun_terbit', label: 'Tahun terbit', tipe: 'number', attr: { min: '1901', max: String(new Date().getFullYear() + 1) } },
    { nama: 'lokasi_rak', label: 'Lokasi rak', placeholder: 'B-12', attr: { maxlength: '20' } },
    baru
      ? { nama: 'stok', label: 'Jumlah eksemplar', tipe: 'number', wajib: true, awal: 1, attr: { min: '0' } }
      : { nama: 'stok_fisik', label: 'Stok fisik', tipe: 'number', wajib: true, attr: { min: '0' }, bantuan: 'Selisihnya ikut diterapkan ke stok tersedia.' },
    { nama: 'sinopsis', label: 'Sinopsis', tipe: 'textarea', penuh: true, placeholder: 'Ringkasan singkat isi buku (tampil di detail buku anggota).', attr: { maxlength: '2000' } },
  ];
}

async function tambah() {
  if (!opsiKategori.length) { info({ judul: 'Belum ada kategori', pesan: 'Tambahkan kategori terlebih dahulu di menu Kategori.', jenis: 'info' }); return; }
  const r = await formModal({ judul: 'Tambah Buku', fields: fieldBuku(true), kelas: 'lebar', kirim: (data) => api('POST', '/buku', data) });
  if (r) muat();
}

async function ubah(b) {
  const r = await formModal({
    judul: 'Ubah Buku', deskripsi: 'Stok tersedia saat ini: ' + b.stok_tersedia + ' dari ' + b.stok_fisik + ' di rak.',
    fields: fieldBuku(false), nilai: b, kelas: 'lebar',
    kirim: (data) => api('PUT', '/buku/' + b.id_buku, data),
  });
  if (r) muat();
}

async function ubahStatus(b) {
  const aktifkan = b.status !== 'aktif';
  const ya = await konfirmasi({
    judul: (aktifkan ? 'Aktifkan' : 'Nonaktifkan') + ' "' + b.judul + '"?',
    pesan: aktifkan ? 'Buku akan tampil kembali di katalog anggota.' : 'Buku disembunyikan dari katalog dan tidak bisa diajukan.',
    teksYa: aktifkan ? 'Aktifkan' : 'Nonaktifkan', bahaya: !aktifkan,
  });
  if (!ya) return;
  const r = await api('PATCH', '/buku/' + b.id_buku + '/status', { status: aktifkan ? 'aktif' : 'nonaktif' });
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  muat();
}

async function hapus(b) {
  const ya = await konfirmasi({
    judul: 'Hapus "' + b.judul + '"?',
    pesan: 'Buku yang sudah punya riwayat transaksi tidak dihapus, melainkan dinonaktifkan (BR-09).',
    teksYa: 'Hapus', bahaya: true,
  });
  if (!ya) return;
  const r = await api('DELETE', '/buku/' + b.id_buku);
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  muat();
}
