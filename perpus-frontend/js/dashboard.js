// Dashboard ringkasan (F-12) — admin & pustakawan
mulai(() => {
  const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][new Date().getDay()];
  $('tanggal-hari-ini').textContent = hari + ', ' + tanggal(hariIniISO()) + ' · Halo, ' + Sesi.nama();
  // admin tidak memproses pengajuan; arahkan ke riwayat transaksi
  if (!Sesi.pustakawan()) {
    $('tautan-pengajuan').href = 'peminjaman.html?status=menunggu_konfirmasi';
    $('tautan-pengajuan').textContent = 'Lihat di riwayat transaksi';
  }
  isi($('statistik'), Array.from({ length: 8 }, () => kotakMemuat(96)));
  muat();
});

async function muat() {
  const r = await api('GET', '/dashboard');
  if (!r.ok) { isi($('statistik'), kotakKosong('Gagal memuat dashboard', r.message)); return; }
  const d = r.data;
  const pustakawan = Sesi.pustakawan();

  const stat = (label, nilai, ket, opsi = {}) => h(opsi.href ? 'a' : 'div', {
    class: 'statistik' + (opsi.sorot ? ' sorot' : '') + (opsi.peringatan ? ' peringatan' : ''), href: opsi.href,
  }, h('span', { class: 'label-stat' }, label), h('span', { class: 'nilai' }, nilai), ket && h('span', { class: 'ket' }, ket));

  isi($('statistik'),
    stat('Pengajuan menunggu', d.peminjaman.menunggu_konfirmasi, 'Batas konfirmasi 1×24 jam',
      { sorot: true, href: pustakawan ? 'pengajuan.html' : 'peminjaman.html?status=menunggu_konfirmasi' }),
    stat('Siap diambil', d.peminjaman.siap_diambil ?? 0, 'Menunggu anggota datang ke meja', { href: Sesi.pustakawan() ? 'pengajuan.html?tab=siap_diambil' : 'peminjaman.html?status=siap_diambil' }),
    stat('Pinjaman aktif', d.peminjaman.aktif, d.buku.eksemplar_dipinjam + ' eksemplar di tangan anggota', { href: 'peminjaman.html?status=dipinjam' }),
    stat('Terlambat', d.peminjaman.terlambat, 'Lewat jatuh tempo', { peringatan: d.peminjaman.terlambat > 0, href: 'peminjaman.html?status=terlambat' }),
    stat('Jatuh tempo hari ini', d.peminjaman.jatuh_tempo_hari_ini, 'Perlu diingatkan'),
    stat('Denda belum lunas', rupiah(d.denda.belum_lunas), 'Lunas bulan ini ' + rupiah(d.denda.lunas_bulan_ini),
      { peringatan: d.denda.belum_lunas > 0, href: pustakawan ? 'denda.html' : 'laporan.html?tab=denda' }),
    stat('Judul buku aktif', d.buku.judul_aktif, d.buku.eksemplar_di_rak + ' eksemplar di rak', { href: 'buku.html' }),
    stat('Anggota aktif', d.anggota.aktif, 'dari ' + d.anggota.total + ' anggota terdaftar', { href: 'anggota.html' }));

  const daftar = d.pengajuan_terbaru;
  if (!daftar.length) {
    isi($('pengajuan'), h('div', { class: 'kartu' }, kotakKosong('Tidak ada pengajuan menunggu', 'Semua pengajuan sudah diproses.')));
    return;
  }
  isi($('pengajuan'), tabel([
    { judul: 'Kode', isi: (p) => h('span', { class: 'sel-utama' }, p.kode_pinjam) },
    { judul: 'Anggota', isi: (p) => [h('div', { class: 'sel-utama' }, p.anggota.pengguna.nama), h('div', { class: 'sel-sub' }, p.anggota.nomor_anggota)] },
    { judul: 'Buku', isi: (p) => p.detail.map((x) => x.buku.judul).join(', ') },
    { judul: 'Diajukan', isi: (p) => tanggalWaktu(p.tanggal_pengajuan) },
    { judul: 'Batas konfirmasi', isi: (p) => h('span', { class: 'teks-oranye tebal' }, tanggalWaktu(p.batas_konfirmasi)) },
    { judul: '', kelas: 'aksi', isi: () => pustakawan ? h('a', { class: 'btn btn-utama btn-kecil', href: 'pengajuan.html' }, 'Proses') : null },
  ], daftar));
}
