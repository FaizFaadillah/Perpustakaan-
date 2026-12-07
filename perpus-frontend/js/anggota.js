// Kelola anggota (F-05) — admin & pustakawan
const state = { q: '', status: '', page: 1 };

mulai(() => {
  $('tambah').addEventListener('click', tambah);
  $('q').addEventListener('input', tunda(() => { state.q = $('q').value.trim(); state.page = 1; muat(); }));
  $('status').addEventListener('change', () => { state.status = $('status').value; state.page = 1; muat(); });
  isi($('daftar'), kotakMemuat(300));
  muat();
});

async function muat() {
  const r = await api('GET', '/anggota' + qs({ q: state.q, status: state.status, page: state.page, per_page: 15 }));
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat anggota', r.message)); isi($('halaman')); return; }

  isi($('daftar'), tabel([
    { judul: 'Nomor', isi: (a) => h('span', { class: 'sel-utama' }, a.nomor_anggota) },
    { judul: 'Nama', isi: (a) => [h('div', { class: 'sel-utama' }, a.pengguna.nama), h('div', { class: 'sel-sub' }, a.pengguna.email)] },
    { judul: 'No. HP', isi: (a) => a.no_hp || '-' },
    { judul: 'Terdaftar', isi: (a) => tanggal(a.tanggal_daftar) },
    { judul: 'Status', isi: (a) => a.status === 'aktif' ? h('span', { class: 'badge badge-hijau' }, 'Aktif') : h('span', { class: 'badge badge-abu' }, 'Nonaktif') },
    { judul: '', kelas: 'aksi', isi: (a) => [
      h('button', { type: 'button', class: 'btn btn-teks btn-kecil', onclick: () => detail(a) }, 'Detail'),
      h('button', { type: 'button', class: 'btn btn-garis btn-kecil', onclick: () => ubah(a) }, 'Ubah'),
      h('button', { type: 'button', class: 'btn btn-bahaya-garis btn-kecil', onclick: () => hapus(a) }, 'Hapus'),
    ] },
  ], r.data.data, 'Anggota tidak ditemukan.'));
  isi($('halaman'), pager(r.data, (ke) => { state.page = ke; muat(); }));
}

const OPSI_STATUS = [['aktif', 'Aktif'], ['nonaktif', 'Nonaktif']];

async function tambah() {
  const r = await formModal({
    judul: 'Tambah Anggota', kelas: 'lebar',
    fields: [
      { nama: 'nama', label: 'Nama lengkap', wajib: true, attr: { maxlength: '100' } },
      { nama: 'email', label: 'Email', tipe: 'email', wajib: true },
      { nama: 'password', label: 'Password awal', tipe: 'password', wajib: true, bantuan: 'Minimal 8 karakter. Sampaikan ke anggota.', autocomplete: 'new-password' },
      { nama: 'nomor_anggota', label: 'Nomor anggota', bantuan: 'Kosongkan untuk dibuat otomatis (AGT2026xxxx).', attr: { maxlength: '20' } },
      { nama: 'no_hp', label: 'No. HP', tipe: 'tel', attr: { maxlength: '15' } },
      { nama: 'tanggal_daftar', label: 'Tanggal daftar', tipe: 'date', awal: hariIniISO() },
      { nama: 'alamat', label: 'Alamat', tipe: 'textarea', penuh: true },
      { nama: 'status', label: 'Status', tipe: 'select', opsi: OPSI_STATUS, awal: 'aktif' },
    ],
    kirim: (data) => api('POST', '/anggota', data),
  });
  if (r) muat();
}

async function ubah(a) {
  const r = await formModal({
    judul: 'Ubah Anggota', kelas: 'lebar',
    nilai: { ...a, nama: a.pengguna.nama, email: a.pengguna.email, password: '' },
    fields: [
      { nama: 'nama', label: 'Nama lengkap', wajib: true, attr: { maxlength: '100' } },
      { nama: 'email', label: 'Email', tipe: 'email', wajib: true },
      { nama: 'nomor_anggota', label: 'Nomor anggota', wajib: true, attr: { maxlength: '20' } },
      { nama: 'no_hp', label: 'No. HP', tipe: 'tel', attr: { maxlength: '15' } },
      { nama: 'status', label: 'Status', tipe: 'select', opsi: OPSI_STATUS, bantuan: 'Anggota nonaktif tidak dapat mengajukan peminjaman.' },
      { nama: 'password', label: 'Password baru', tipe: 'password', bantuan: 'Kosongkan bila tidak diganti.', autocomplete: 'new-password' },
      { nama: 'alamat', label: 'Alamat', tipe: 'textarea', penuh: true },
    ],
    kirim: (data) => api('PUT', '/anggota/' + a.id_anggota, data),
  });
  if (r) muat();
}

async function detail(a) {
  const r = await api('GET', '/anggota/' + a.id_anggota);
  if (!r.ok) { toast(r.message, 'gagal'); return; }
  const d = r.data, s = d.ringkasan;
  const stat = (label, nilai, peringatan) => h('div', { class: 'statistik' + (peringatan ? ' peringatan' : '') },
    h('span', { class: 'label-stat' }, label), h('span', { class: 'nilai', style: 'font-size:24px' }, nilai));
  await bukaModal(() => [
    h('h2', null, d.pengguna.nama),
    h('p', null, d.nomor_anggota + ' · ' + d.pengguna.email),
    h('div', { class: 'ringkasan-laporan', style: 'margin-top:16px' },
      stat('Pinjaman aktif', s.pinjaman_aktif),
      stat('Pengajuan menunggu', s.pengajuan_menunggu),
      stat('Total transaksi', s.total_transaksi),
      stat('Denda belum lunas', rupiah(s.denda_belum_lunas), s.denda_belum_lunas > 0)),
    h('dl', { class: 'daftar-info', style: 'grid-template-columns:130px 1fr' },
      h('dt', null, 'No. HP'), h('dd', null, d.no_hp || '-'),
      h('dt', null, 'Alamat'), h('dd', null, d.alamat || '-'),
      h('dt', null, 'Terdaftar'), h('dd', null, tanggal(d.tanggal_daftar)),
      h('dt', null, 'Status'), h('dd', null, d.status === 'aktif' ? 'Aktif' : 'Nonaktif')),
    h('div', { class: 'modal-aksi kiri' },
      h('a', { class: 'btn btn-garis', href: 'peminjaman.html?status=&q=' + encodeURIComponent(d.nomor_anggota) }, 'Lihat transaksi')),
  ], { kelas: 'sedang' });
}

async function hapus(a) {
  const ya = await konfirmasi({
    judul: 'Hapus anggota ' + a.pengguna.nama + '?',
    pesan: 'Akun login anggota ikut terhapus. Anggota yang sudah pernah meminjam tidak dapat dihapus — ubah statusnya menjadi nonaktif.',
    teksYa: 'Hapus', bahaya: true,
  });
  if (!ya) return;
  const r = await api('DELETE', '/anggota/' + a.id_anggota);
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  muat();
}
