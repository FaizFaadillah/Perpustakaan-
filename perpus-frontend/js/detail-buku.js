// Halaman Detail Buku (tata letak "buku terbuka"): kartu katalog, sinopsis, stok,
// rating & ulasan (hanya yang pernah meminjam), dan rak buku serupa.
// URL: detail-buku.html?id=<id_buku>   (#ulasan langsung menggulir ke ulasan)
const idBuku = Number(paramUrl('id'));
const LABEL_BINTANG = ['', 'Kurang', 'Biasa', 'Cukup bagus', 'Bagus', 'Luar biasa'];

mulai(async () => {
  $('aksi-kepala').append(tombolKeranjang());
  if (!idBuku) { tampilkanGagal('Buku tidak ditemukan.'); return; }
  isi($('detail'), kotakMemuat(420));

  const [r] = await Promise.all([api('GET', '/katalog/' + idBuku), Favorit.muat()]);
  if (!r.ok) { tampilkanGagal(r.message || 'Buku tidak ditemukan.'); return; }
  const b = r.data;
  document.title = b.judul + ' — Ruang Baca';
  $('remah-judul').textContent = b.judul;
  if (b.kategori) {
    $('remah-kategori').textContent = b.kategori.nama_kategori;
    $('remah-kategori').href = 'katalog.html?kategori=' + b.kategori.id_kategori;
  }

  const wadahUlasan = h('section', { class: 'bagian-ulasan', id: 'ulasan', 'aria-labelledby': 'judul-ulasan' });
  isi($('detail'),
    bukuTerbuka(b),
    wadahUlasan,
    b.serupa && b.serupa.length ? h('section', { class: 'bagian', 'aria-labelledby': 'judul-serupa' },
      h('div', { class: 'bagian-kepala' }, h('h2', { id: 'judul-serupa' }, 'Buku serupa'),
        b.kategori ? h('a', { href: 'katalog.html?kategori=' + b.kategori.id_kategori }, 'Lihat semua ' + b.kategori.nama_kategori) : null),
      h('div', { class: 'grid-buku serupa' }, b.serupa.slice(0, 4).map(kartuBuku))) : null);

  await muatUlasan(wadahUlasan);
  if (location.hash === '#ulasan') wadahUlasan.scrollIntoView({ block: 'start' });
});

function tampilkanGagal(pesan) {
  $('remah-judul').textContent = 'Tidak ditemukan';
  isi($('detail'), kotakKosong('Buku tidak ditemukan', pesan, h('a', { class: 'btn btn-utama', href: 'katalog.html' }, 'Kembali ke Katalog')));
}

/* ------------------------------------------------------------ buku terbuka */
function bukuTerbuka(b) {
  const habis = b.stok_tersedia <= 0;
  const info = [['Kode buku', b.kode_buku], ['Kategori', b.kategori ? b.kategori.nama_kategori : '-'], ['Penerbit', b.penerbit || '-'],
    ['Tahun terbit', b.tahun_terbit || '-'], ['Lokasi rak', b.lokasi_rak || '-']];

  const tTambah = h('button', { type: 'button', class: 'btn btn-utama btn-besar' });
  const aturTambah = () => {
    const dipilih = Keranjang.ada(b.id_buku);
    isi(tTambah, ikon('tas', 17), habis ? 'Stok habis' : dipilih ? 'Sudah di Pengajuan' : 'Tambah ke Pengajuan');
    tTambah.disabled = habis || dipilih;
  };
  aturTambah();
  Keranjang.saatBerubah(aturTambah);
  tTambah.addEventListener('click', () => { if (tambahKeKeranjang(b)) bukaKeranjang(); });

  const tFav = h('button', { type: 'button', class: 'btn btn-garis btn-besar', 'aria-pressed': 'false' });
  const aturFav = () => {
    const ada = Favorit.ada(b.id_buku);
    isi(tFav, ikon('hati', 17), ada ? 'Tersimpan di Favorit' : 'Simpan ke Favorit');
    tFav.setAttribute('aria-pressed', String(ada));
    tFav.querySelector('svg').setAttribute('fill', ada ? 'currentColor' : 'none');
  };
  aturFav();
  tFav.addEventListener('click', async () => { setMemuat(tFav, true); await Favorit.ubah(b.id_buku); setMemuat(tFav, false); aturFav(); });

  const jumlahUlasan = Number(b.jumlah_ulasan || 0);
  const paragraf = String(b.sinopsis || 'Sinopsis belum tersedia untuk buku ini.').split(/\n+/).filter(Boolean);

  return h('article', { class: 'dtv-buku' },
    h('div', { class: 'dtv-hal kiri' },
      sampul(b, 'besar'),
      h('div', null,
        h('p', { class: 'dtv-label' }, '— Kartu Katalog —'),
        h('dl', { class: 'info-buku' }, info.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, String(v))))))),
    h('div', { class: 'dtv-hal kanan' },
      h('h1', null, b.judul),
      h('p', { class: 'penulis' }, 'oleh ' + b.penulis),
      h('a', { class: 'rating-singkat', href: '#ulasan' },
        bintang(b.rating_rata, 16),
        jumlahUlasan ? [h('strong', null, angkaRating(b.rating_rata)), h('span', { class: 'kecil' }, '(' + jumlahUlasan + ' ulasan)')]
          : h('span', { class: 'kecil' }, 'Belum ada ulasan')),
      h('p', { class: 'dtv-ornamen', 'aria-hidden': 'true' }, '❦'),
      h('div', { class: 'dtv-teks' }, paragraf.map((p) => h('p', null, p))),
      h('div', { class: 'kotak-stok' },
        h('span', { class: 'stok-angka' + (habis ? ' habis' : '') }, String(b.stok_tersedia)),
        h('div', null, h('strong', null, habis ? 'Sedang dipinjam semua' : 'Eksemplar tersedia'),
          h('span', { class: 'kecil' }, habis ? 'Simpan ke Favorit dan cek lagi nanti.' : 'Ambil di rak ' + (b.lokasi_rak || '-') + ' setelah disetujui.'))),
      h('div', { class: 'aksi-buku' }, tTambah, tFav)));
}

/* ------------------------------------------------------------ rating & ulasan */
async function muatUlasan(wadah) {
  const r = await api('GET', '/katalog/' + idBuku + '/ulasan');
  if (!r.ok) { isi(wadah, h('p', { class: 'kecil' }, 'Ulasan gagal dimuat.')); return; }
  const u = r.data;
  const maks = Math.max(1, ...Object.values(u.sebaran));

  const ringkas = h('div', { class: 'kartu rating-ringkas' },
    h('div', { class: 'rating-angka-wadah' },
      h('span', { class: 'rating-angka' }, u.jumlah ? angkaRating(u.rata_rata) : '–'),
      bintang(u.rata_rata, 16), h('span', { class: 'kecil' }, u.jumlah + ' ulasan')),
    h('div', { class: 'rating-sebaran' }, [5, 4, 3, 2, 1].map((n) => h('div', { class: 'bar-rating' },
      h('span', null, n), ikon('bintang', 11),
      h('span', { class: 'jalur', role: 'img', 'aria-label': u.sebaran[n] + ' ulasan bintang ' + n },
        h('span', { class: 'isi', style: 'width:' + Math.round((u.sebaran[n] / maks) * 100) + '%' })),
      h('span', { class: 'kecil' }, u.sebaran[n])))));

  const daftar = u.daftar.length
    ? h('div', { class: 'daftar-ulasan' }, u.daftar.map((x) => h('article', { class: 'ulasan-item' },
      h('span', { class: 'avatar' }, inisial(x.nama)),
      h('div', null,
        h('div', { class: 'ulasan-kepala' }, h('strong', null, x.nama),
          h('span', { class: 'badge badge-hijau' }, ikon('centang', 11), 'Pernah meminjam'),
          h('span', { class: 'kecil' }, tanggal(x.diubah_pada || x.dibuat_pada) + (x.diubah_pada ? ' · diubah' : ''))),
        bintang(x.bintang, 13),
        x.komentar ? h('p', null, x.komentar) : null))))
    : h('p', { class: 'ulasan-kosong' }, 'Belum ada ulasan. Jadilah yang pertama setelah meminjam buku ini.');

  const catatan = h('p', { class: 'ak-info' }, ikon('info', 15),
    h('span', null, 'Hanya anggota yang pernah meminjam & mengembalikan buku ini yang bisa memberi ulasan.'));

  isi(wadah,
    h('div', { class: 'bagian-kepala' }, h('h2', { id: 'judul-ulasan' }, 'Rating & Ulasan')),
    h('div', { class: 'ulasan-grid' },
      h('div', null, ringkas, u.boleh_ulas ? null : catatan),
      h('div', null, u.boleh_ulas ? formUlasan(u.ulasan_saya, wadah) : null, daftar)));
}

function formUlasan(milikku, wadah) {
  let nilai = milikku ? milikku.bintang : 0;
  const label = h('span', { class: 'kecil', 'aria-live': 'polite' });
  const tombol = [1, 2, 3, 4, 5].map((i) => h('button', {
    type: 'button', class: 'bintang-pilih', 'aria-label': i + ' bintang', onclick: () => { nilai = i; gambar(); },
  }, ikon('bintang', 28)));
  const gambar = () => {
    tombol.forEach((t, i) => {
      const s = t.querySelector('svg');
      s.setAttribute('fill', i < nilai ? 'currentColor' : 'none');
      s.classList.toggle('bintang-kosong', i >= nilai);
      t.setAttribute('aria-pressed', String(i < nilai));
    });
    label.textContent = nilai ? LABEL_BINTANG[nilai] : 'Pilih bintang';
  };
  gambar();

  const komentar = h('textarea', { rows: 3, maxlength: 500, placeholder: 'Ceritakan pendapatmu tentang buku ini (opsional)', 'aria-label': 'Komentar' }, milikku?.komentar || '');
  const pesan = h('p', { class: 'pesan-galat', 'aria-live': 'polite' });
  const kirim = h('button', { type: 'submit', class: 'btn btn-utama' }, milikku ? 'Perbarui Ulasan' : 'Kirim Ulasan');
  const hapus = milikku ? h('button', {
    type: 'button', class: 'btn btn-teks',
    onclick: async () => {
      if (!(await konfirmasi({ judul: 'Hapus ulasanmu?', teksYa: 'Hapus', bahaya: true }))) return;
      const r = await api('DELETE', '/katalog/' + idBuku + '/ulasan');
      toast(r.message || 'Ulasan dihapus.', r.ok ? 'sukses' : 'gagal');
      if (r.ok) muatUlasan(wadah);
    },
  }, 'Hapus') : null;

  return h('form', {
    class: 'form-ulasan',
    onsubmit: async (e) => {
      e.preventDefault();
      if (!nilai) { pesan.textContent = 'Pilih jumlah bintang terlebih dahulu.'; return; }
      pesan.textContent = '';
      setMemuat(kirim, true);
      const r = await api('POST', '/katalog/' + idBuku + '/ulasan', { bintang: nilai, komentar: komentar.value.trim() || null });
      setMemuat(kirim, false);
      if (!r.ok) { pesan.textContent = r.message || 'Ulasan gagal disimpan.'; return; }
      toast(r.message, 'sukses');
      muatUlasan(wadah);
    },
  },
  h('div', { class: 'form-ulasan-kepala' }, h('strong', null, milikku ? 'Ulasanmu' : 'Tulis ulasanmu'),
    h('span', { class: 'badge badge-hijau' }, ikon('centang', 11), 'Kamu pernah meminjam buku ini')),
  h('div', { class: 'pilih-bintang', role: 'group', 'aria-label': 'Pilih rating' }, tombol, label),
  komentar, pesan,
  h('div', { class: 'form-ulasan-kaki' }, h('span', { class: 'kecil' }, 'Maksimal 500 karakter.'), h('span', { class: 'kepala-aksi' }, hapus, kirim)));
}
