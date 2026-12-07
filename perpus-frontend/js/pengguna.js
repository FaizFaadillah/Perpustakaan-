// Kelola pengguna / akun staf (F-02) — khusus admin
const state = { q: '', peran: '', page: 1 };
const OPSI_PERAN = [['pustakawan', 'Pustakawan'], ['admin', 'Admin']];
const WARNA_PERAN = { admin: 'navy', pustakawan: 'biru', anggota: 'abu' };

mulai(() => {
  $('tambah').addEventListener('click', tambah);
  $('q').addEventListener('input', tunda(() => { state.q = $('q').value.trim(); state.page = 1; muat(); }));
  $('peran').addEventListener('change', () => { state.peran = $('peran').value; state.page = 1; muat(); });
  isi($('daftar'), kotakMemuat(240));
  muat();
});

async function muat() {
  const r = await api('GET', '/pengguna' + qs({ q: state.q, peran: state.peran, page: state.page, per_page: 15 }));
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat pengguna', r.message)); isi($('halaman')); return; }
  const saya = Sesi.nama();

  isi($('daftar'), tabel([
    { judul: 'Nama', isi: (p) => h('span', { class: 'sel-utama' }, p.nama) },
    { judul: 'Email', isi: (p) => p.email },
    { judul: 'Peran', isi: (p) => h('span', { class: 'badge badge-' + WARNA_PERAN[p.peran] }, p.peran.charAt(0).toUpperCase() + p.peran.slice(1)) },
    { judul: '', kelas: 'aksi', isi: (p) => p.peran === 'anggota'
      ? h('a', { class: 'btn btn-teks btn-kecil', href: 'anggota.html' }, 'Kelola di menu Anggota')
      : [
        h('button', { type: 'button', class: 'btn btn-garis btn-kecil', onclick: () => ubah(p) }, 'Ubah'),
        h('button', { type: 'button', class: 'btn btn-bahaya-garis btn-kecil', onclick: () => hapus(p), title: p.nama === saya ? 'Akun Anda sendiri' : null }, 'Hapus'),
      ] },
  ], r.data.data, 'Pengguna tidak ditemukan.'));
  isi($('halaman'), pager(r.data, (ke) => { state.page = ke; muat(); }));
}

async function tambah() {
  const r = await formModal({
    judul: 'Tambah Pengguna',
    fields: [
      { nama: 'nama', label: 'Nama', wajib: true, penuh: true, attr: { maxlength: '100' } },
      { nama: 'email', label: 'Email', tipe: 'email', wajib: true, penuh: true },
      { nama: 'password', label: 'Password', tipe: 'password', wajib: true, bantuan: 'Minimal 8 karakter.', autocomplete: 'new-password' },
      { nama: 'peran', label: 'Peran', tipe: 'select', wajib: true, opsi: OPSI_PERAN },
    ],
    kirim: (data) => api('POST', '/pengguna', data),
  });
  if (r) muat();
}

async function ubah(p) {
  const r = await formModal({
    judul: 'Ubah Pengguna',
    nilai: { ...p, password: '' },
    fields: [
      { nama: 'nama', label: 'Nama', wajib: true, penuh: true, attr: { maxlength: '100' } },
      { nama: 'email', label: 'Email', tipe: 'email', wajib: true, penuh: true },
      { nama: 'password', label: 'Password baru', tipe: 'password', bantuan: 'Kosongkan bila tidak diganti.', autocomplete: 'new-password' },
      { nama: 'peran', label: 'Peran', tipe: 'select', wajib: true, opsi: OPSI_PERAN },
    ],
    kirim: (data) => api('PUT', '/pengguna/' + p.id_pengguna, data),
  });
  if (r) {
    if (p.nama === Sesi.nama() && r.data) localStorage.setItem('nama', r.data.nama);
    muat();
  }
}

async function hapus(p) {
  const ya = await konfirmasi({
    judul: 'Hapus pengguna ' + p.nama + '?',
    pesan: 'Pustakawan yang sudah pernah memproses transaksi tidak dapat dihapus.',
    teksYa: 'Hapus', bahaya: true,
  });
  if (!ya) return;
  const r = await api('DELETE', '/pengguna/' + p.id_pengguna);
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  muat();
}
