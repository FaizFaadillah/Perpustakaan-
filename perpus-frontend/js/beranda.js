// Frame 03 — Beranda Anggota
mulai(() => {
  $('sapaan').textContent = 'Halo, ' + Sesi.nama().split(' ')[0];
  isi($('pilihan'), kotakMemuat(180));
  isi($('terbaru'), kotakMemuat(240));

  muatStatus();
  muatPilihan();
  muatKategori();
  muatTerbaru();
});

// Kartu pengingat: yang paling penting tampil paling depan.
async function muatStatus() {
  isi($('pengingat'), kotakMemuat(96));
  const [profil, pinjam] = await Promise.all([api('GET', '/profil'), api('GET', '/peminjaman?per_page=100')]);
  if (!pinjam.ok) { isi($('pengingat'), h('p', { class: 'kecil' }, pinjam.message || 'Status pinjaman gagal dimuat.')); return; }
  const semua = pinjam.data.data;
  const aktif = profil.ok && profil.data.anggota ? profil.data.anggota.status === 'aktif' : true;
  const siap = semua.filter((t) => t.status === 'siap_diambil');
  const menunggu = semua.filter((t) => t.status === 'menunggu_konfirmasi');
  const dipinjam = semua.filter((t) => t.status === 'dipinjam')
    .sort((a, b) => keDate(a.tanggal_jatuh_tempo) - keDate(b.tanggal_jatuh_tempo));
  const jumlahBuku = (d) => d.reduce((n, t) => n + t.detail.length, 0);
  const terpakai = jumlahBuku(siap) + jumlahBuku(menunggu) + jumlahBuku(dipinjam);
  const MAKS = 3;
  const kartu = [];

  // 1. utama: siap diambil > menunggu > ajakan
  if (siap.length) {
    const t = siap[0];
    kartu.push(h('a', { class: 'ak-pg utama', href: 'bukti.html?id=' + t.id_peminjaman },
      h('span', { class: 'ak-pg-ikon' }, ikon('scan', 20)),
      h('div', null, h('strong', null, jumlahBuku(siap) + ' buku siap diambil'), h('span', null, 'Ambil sebelum ' + tanggalWaktu(t.batas_ambil) + ' · meja layanan lt. 1')),
      h('span', { class: 'btn btn-utama' }, 'Lihat Bukti')));
  } else if (menunggu.length) {
    kartu.push(h('a', { class: 'ak-pg utama', href: 'pinjaman.html?tab=menunggu_konfirmasi' },
      h('span', { class: 'ak-pg-ikon' }, ikon('jam', 20)),
      h('div', null, h('strong', null, 'Pengajuan menunggu konfirmasi'), h('span', null, menunggu[0].kode_pinjam + ' · diproses paling lambat ' + tanggalWaktu(menunggu[0].batas_konfirmasi))),
      h('span', { class: 'btn btn-utama' }, 'Lihat')));
  } else {
    kartu.push(h('a', { class: 'ak-pg utama', href: 'katalog.html' },
      h('span', { class: 'ak-pg-ikon' }, ikon('buku', 20)),
      h('div', null, h('strong', null, aktif ? 'Mau baca apa minggu ini?' : 'Keanggotaan nonaktif'), h('span', null, aktif ? 'Ajukan sampai 3 buku, ambil di meja layanan.' : 'Hubungi petugas perpustakaan untuk mengaktifkan akun.')),
      aktif ? h('span', { class: 'btn btn-utama' }, 'Buka Katalog') : null));
  }

  // 2. jatuh tempo terdekat
  if (dipinjam.length) {
    const t = dipinjam[0];
    const hari = Math.round((keDate(t.tanggal_jatuh_tempo) - keDate(hariIniISO())) / 86400000);
    const judul = t.terlambat ? 'Terlambat ' + t.hari_terlambat + ' hari' : hari === 0 ? 'Jatuh tempo hari ini' : hari === 1 ? 'Jatuh tempo besok' : 'Jatuh tempo ' + hari + ' hari lagi';
    kartu.push(h('a', { class: 'ak-pg', href: 'pinjaman.html?tab=dipinjam' },
      h('span', { class: 'ak-pg-ikon ' + (t.terlambat || hari <= 1 ? 'oranye' : '') }, ikon('jam', 20)),
      h('div', null, h('strong', { class: t.terlambat ? 'teks-merah' : '' }, judul),
        h('span', null, t.detail.map((d) => d.buku?.judul).join(', ') + (t.terlambat ? ' · denda ' + rupiah(t.estimasi_denda) : t.jumlah_perpanjangan ? '' : ' · bisa diperpanjang 1×')))));
  } else {
    kartu.push(h('a', { class: 'ak-pg', href: 'pinjaman.html' },
      h('span', { class: 'ak-pg-ikon' }, ikon('centang', 20)),
      h('div', null, h('strong', null, 'Tidak ada pinjaman'), h('span', null, 'Belum ada buku yang perlu dikembalikan.'))));
  }

  // 3. kuota
  kartu.push(h('a', { class: 'ak-pg', href: 'pinjaman.html', 'aria-label': 'Kuota ' + terpakai + ' dari ' + MAKS + ' buku terpakai' },
    h('span', { class: 'ak-pg-ikon' }, ikon('pinjaman', 20)),
    h('div', null, h('strong', null, 'Kuota ' + terpakai + ' / ' + MAKS),
      h('span', { class: 'ak-meter', 'aria-hidden': 'true' }, [0, 1, 2].map((i) => h('i', { class: i < terpakai ? '' : 'sisa' }))))));

  isi($('pengingat'), kartu);
}

// Tidak ada endpoint khusus "pilihan": ambil buku yang tersedia lalu
// putar urutannya per minggu agar pilihan berganti setiap minggu.
async function muatPilihan() {
  const r = await api('GET', '/katalog?tersedia=1&per_page=30');
  if (!r.ok || !r.data.data.length) {
    isi($('pilihan'), kotakKosong('Belum ada pilihan', r.ok ? 'Koleksi buku belum tersedia.' : r.message));
    return;
  }
  const daftar = r.data.data;
  const minggu = Math.floor(Date.now() / (7 * 24 * 3600 * 1000));
  const pilih = [0, 1, 2].map((i) => daftar[(minggu * 3 + i) % daftar.length])
    .filter((b, i, a) => a.findIndex((x) => x.id_buku === b.id_buku) === i);

  const [utama, ...lain] = pilih;
  const kartuUtama = h('article', { class: 'pilihan-utama', tabindex: '0', role: 'button', 'aria-label': 'Lihat detail ' + utama.judul },
    sampul(utama, 'sedang'),
    h('div', null,
      h('h3', null, utama.judul),
      h('p', null, utama.penulis),
      labelStok(utama.stok_tersedia)));
  const kecil = lain.map((b) => h('article', { class: 'pilihan-kecil', tabindex: '0', role: 'button', 'aria-label': 'Lihat detail ' + b.judul, dataset: { id: b.id_buku } }, sampul(b, 'sedang')));
  kartuUtama.dataset.id = utama.id_buku;

  isi($('pilihan'), kartuUtama, kecil);
  $('pilihan').querySelectorAll('[data-id]').forEach((k) => {
    const buka = () => bukaDetailBuku(Number(k.dataset.id));
    k.addEventListener('click', buka);
    k.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); buka(); } });
  });
}

async function muatKategori() {
  const r = await api('GET', '/kategori');
  const daftar = r.ok ? r.data.filter((k) => k.buku_count > 0) : [];
  if (!daftar.length) { isi($('kategori'), h('p', { class: 'kecil' }, 'Belum ada kategori.')); return; }
  isi($('kategori'), daftar.slice(0, 8).map((k, i) =>
    h('a', { class: 'tk' + (i % 4), href: 'katalog.html?kategori=' + k.id_kategori },
      h('span', null, k.nama_kategori, h('small', null, k.buku_count + ' buku')))));
}

async function muatTerbaru() {
  const r = await api('GET', '/katalog?urut=terbaru&per_page=6');
  if (!r.ok) { isi($('terbaru'), kotakKosong('Gagal memuat', r.message)); return; }
  isi($('terbaru'), r.data.data.length ? gridBuku(r.data.data) : kotakKosong('Belum ada buku', 'Koleksi akan tampil di sini.'));
}

// stok bisa berubah setelah pengajuan dibuat dari modal detail
document.addEventListener('pengajuan-berhasil', () => { muatStatus(); muatTerbaru(); });
