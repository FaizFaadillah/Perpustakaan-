// Aksi transaksi untuk petugas, dipakai pengajuan.js & peminjaman.js.
// Setiap fungsi aksi mengembalikan true bila data berubah (halaman perlu dimuat ulang).

function namaAnggota(t) { return t.anggota && t.anggota.pengguna ? t.anggota.pengguna.nama : '-'; }
function judulBuku(t) { return t.detail.map((d) => d.buku ? d.buku.judul : '-'); }

/** Modal detail = bukti peminjaman / pengembalian (GET /peminjaman/{id}). */
async function modalDetailTransaksi(id) {
  const r = await api('GET', '/peminjaman/' + id);
  if (!r.ok) { toast(r.message, 'gagal'); return; }
  const t = r.data, p = t.pengembalian;
  const baris = (label, nilai) => [h('dt', null, label), h('dd', null, nilai || '-')];

  await bukaModal(() => [
    h('h2', null, 'Transaksi ' + t.kode_pinjam),
    h('div', { style: 'margin:6px 0 16px' }, badgeStatus(t.status), t.terlambat ? [' ', h('span', { class: 'badge badge-merah' }, 'Terlambat ' + t.hari_terlambat + ' hari')] : null),
    h('dl', { class: 'daftar-info', style: 'grid-template-columns:150px 1fr' },
      baris('Anggota', namaAnggota(t) + ' (' + t.anggota.nomor_anggota + ')'),
      baris('Diajukan', tanggalWaktu(t.tanggal_pengajuan)),
      t.batas_konfirmasi && baris('Batas konfirmasi', tanggalWaktu(t.batas_konfirmasi)),
      t.status === 'siap_diambil' && baris('Batas ambil', tanggalWaktu(t.batas_ambil)),
      t.diserahkan_pada && baris('Diserahkan', tanggalWaktu(t.diserahkan_pada)),
      t.tanggal_pinjam && baris('Tanggal pinjam', tanggal(t.tanggal_pinjam)),
      t.tanggal_jatuh_tempo && baris('Jatuh tempo', tanggal(t.tanggal_jatuh_tempo) + (t.jumlah_perpanjangan ? ' (diperpanjang)' : '')),
      t.petugas && baris('Petugas', t.petugas.nama),
      t.alasan_penolakan && baris('Alasan penolakan', h('span', { class: 'teks-merah' }, t.alasan_penolakan)),
      t.estimasi_denda > 0 && baris('Estimasi denda', h('span', { class: 'teks-merah' }, rupiah(t.estimasi_denda))),
      p && baris('Dikembalikan', tanggal(p.tanggal_kembali)),
      p && baris('Denda', rupiah(p.denda) + (p.denda > 0 ? ' · ' + (p.status_denda === 'lunas' ? 'Lunas' : 'Belum lunas') : ''))),
    h('h3', { style: 'font-size:16px;margin:18px 0 8px' }, 'Buku (' + t.detail.length + ')'),
    tabel([
      { judul: 'Kode', isi: (d) => d.buku.kode_buku },
      { judul: 'Judul', isi: (d) => [h('div', { class: 'sel-utama' }, d.buku.judul), h('div', { class: 'sel-sub' }, d.buku.penulis)] },
      { judul: 'Rak', isi: (d) => d.buku.lokasi_rak || '-' },
    ], t.detail),
  ], { kelas: 'lebar' });
}

async function setujuiPengajuan(t) {
  const ya = await konfirmasi({
    judul: 'Setujui pengajuan ' + t.kode_pinjam + '?',
    pesan: namaAnggota(t) + ' akan mendapat notifikasi dan bukti QR. Sisihkan ' + t.detail.length
      + ' buku di meja layanan; anggota wajib mengambilnya dalam 1×24 jam. Jatuh tempo dihitung saat buku diserahkan.',
    teksYa: 'Setujui',
  });
  if (!ya) return false;
  const r = await api('POST', '/peminjaman/' + t.id_peminjaman + '/setujui');
  if (r.ok) { toast(r.message, 'sukses'); return true; }
  // Validasi ulang gagal (BR-04/BR-07): langsung tawarkan form tolak berisi saran alasan
  if (r.saran_alasan_penolakan) {
    await info({ judul: 'Tidak dapat disetujui', pesan: r.message, jenis: 'gagal', teksTombol: 'Lanjut ke Tolak' });
    return tolakPengajuan(t, r.saran_alasan_penolakan);
  }
  toast(r.message, 'gagal');
  return true; // status bisa saja sudah berubah (mis. kedaluwarsa)
}

async function tolakPengajuan(t, saran = '') {
  const r = await formModal({
    judul: 'Tolak pengajuan ' + t.kode_pinjam,
    deskripsi: 'Alasan akan terlihat oleh anggota di halaman Pinjaman.',
    teksSimpan: 'Tolak Pengajuan',
    kelas: '',
    nilai: { alasan_penolakan: saran },
    fields: [{ nama: 'alasan_penolakan', label: 'Alasan penolakan', tipe: 'textarea', wajib: true, penuh: true, placeholder: 'Contoh: Buku sedang dalam perbaikan dan belum dapat dipinjam.', attr: { maxlength: '255' } }],
    kirim: (data) => api('POST', '/peminjaman/' + t.id_peminjaman + '/tolak', data),
  });
  return !!r;
}

async function perpanjangPinjaman(t) {
  const ya = await konfirmasi({
    judul: 'Perpanjang ' + t.kode_pinjam + '?',
    pesan: 'Jatuh tempo ' + tanggal(t.tanggal_jatuh_tempo) + ' akan bertambah 7 hari. Hanya bisa satu kali.',
    teksYa: 'Perpanjang +7 hari',
  });
  if (!ya) return false;
  const r = await api('POST', '/peminjaman/' + t.id_peminjaman + '/perpanjang');
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  return r.ok;
}

/** Pengembalian (F-08/F-09): pratinjau denda lalu konfirmasi. */
async function kembalikanPinjaman(t) {
  const cek = await api('GET', '/peminjaman/' + t.id_peminjaman + '/cek-pengembalian');
  if (!cek.ok) { toast(cek.message, 'gagal'); return true; }
  const rd = cek.data.rincian_denda;
  const adaDenda = rd.denda > 0;

  const hasil = await bukaModal((tutup) => {
    const bayar = h('input', { type: 'checkbox', id: 'bayar-denda' });
    const tombol = h('button', { type: 'button', class: 'btn btn-utama' }, 'Konfirmasi Pengembalian');
    tombol.addEventListener('click', async () => {
      setMemuat(tombol, true);
      const r = await api('POST', '/peminjaman/' + t.id_peminjaman + '/kembalikan', { bayar_denda: bayar.checked });
      setMemuat(tombol, false);
      toast(r.message, r.ok ? 'sukses' : 'gagal');
      tutup(true);
    });
    const baris = (label, nilai) => [h('dt', null, label), h('dd', null, nilai)];
    return [
      h('h2', null, 'Pengembalian ' + t.kode_pinjam),
      h('p', null, 'Semua buku dalam transaksi ini dikembalikan sekaligus.'),
      h('ul', { class: 'daftar-buku-mini', style: 'margin:12px 0' }, judulBuku(t).map((j) => h('li', null, j))),
      h('dl', { class: 'daftar-info', style: 'grid-template-columns:150px 1fr' },
        baris('Anggota', namaAnggota(t)),
        baris('Jatuh tempo', tanggal(rd.tanggal_jatuh_tempo)),
        baris('Tanggal kembali', tanggal(rd.tanggal_kembali)),
        baris('Hari terlambat', rd.hari_terlambat + ' hari'),
        baris('Jumlah buku', rd.jumlah_buku + ' buku'),
        baris('Denda', h('span', { class: adaDenda ? 'teks-merah' : 'teks-hijau' },
          adaDenda ? rupiah(rd.denda) + ' (' + rd.hari_terlambat + ' × ' + rd.jumlah_buku + ' × ' + rupiah(rd.denda_per_hari_per_buku) + ')' : 'Tidak ada denda'))),
      adaDenda && h('label', { for: 'bayar-denda', class: 'alert alert-biru', style: 'display:flex;gap:8px;align-items:center;margin-top:16px;cursor:pointer' },
        bayar, 'Denda dibayar tunai sekarang (bila tidak dicentang, tercatat belum lunas)'),
      h('div', { class: 'modal-aksi' },
        h('button', { type: 'button', class: 'btn btn-garis', onclick: () => tutup(false) }, 'Batal'),
        tombol),
    ];
  }, { kelas: 'sedang' });
  return !!hasil;
}
