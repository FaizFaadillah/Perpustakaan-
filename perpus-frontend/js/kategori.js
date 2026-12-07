// Kelola kategori (F-03) — admin & pustakawan
const state = { q: '' };
const FIELD = [{ nama: 'nama_kategori', label: 'Nama kategori', wajib: true, penuh: true, attr: { maxlength: '100' } }];

mulai(() => {
  $('tambah').addEventListener('click', tambah);
  $('q').addEventListener('input', tunda(() => { state.q = $('q').value.trim(); muat(); }));
  isi($('daftar'), kotakMemuat(200));
  muat();
});

async function muat() {
  const r = await api('GET', '/kategori' + qs({ q: state.q }));
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat kategori', r.message)); return; }
  isi($('daftar'), tabel([
    { judul: 'Nama kategori', isi: (k) => h('span', { class: 'sel-utama' }, k.nama_kategori) },
    { judul: 'Jumlah buku', kelas: 'angka', isi: (k) => k.buku_count },
    { judul: '', kelas: 'aksi', isi: (k) => [
      h('a', { class: 'btn btn-teks btn-kecil', href: 'buku.html?kategori=' + k.id_kategori }, 'Lihat buku'),
      h('button', { type: 'button', class: 'btn btn-garis btn-kecil', onclick: () => ubah(k) }, 'Ubah'),
      h('button', { type: 'button', class: 'btn btn-bahaya-garis btn-kecil', disabled: k.buku_count > 0, title: k.buku_count > 0 ? 'Masih dipakai ' + k.buku_count + ' buku' : null, onclick: () => hapus(k) }, 'Hapus'),
    ] },
  ], r.data, state.q ? 'Kategori tidak ditemukan.' : 'Belum ada kategori.'));
}

async function tambah() {
  const r = await formModal({ judul: 'Tambah Kategori', fields: FIELD, kelas: '', kirim: (data) => api('POST', '/kategori', data) });
  if (r) muat();
}

async function ubah(k) {
  const r = await formModal({ judul: 'Ubah Kategori', fields: FIELD, nilai: k, kelas: '', kirim: (data) => api('PUT', '/kategori/' + k.id_kategori, data) });
  if (r) muat();
}

async function hapus(k) {
  const ya = await konfirmasi({ judul: 'Hapus kategori "' + k.nama_kategori + '"?', pesan: 'Tindakan ini tidak dapat dibatalkan.', teksYa: 'Hapus', bahaya: true });
  if (!ya) return;
  const r = await api('DELETE', '/kategori/' + k.id_kategori);
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  muat();
}
