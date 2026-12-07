// Komponen buku untuk ANGGOTA, dipakai Beranda, Katalog, dan Favorit:
//  - kartu buku (Frame 04), modal detail (Frame 06)
//  - keranjang pengajuan maks. 3 buku (Frame 05) + modal gagal/berhasil (Frame 07, 08)
//  - favorit (Frame 06 & 11)

const MAKS_PENGAJUAN = 3;

/* ------------------------------------------------------------ keranjang */
// Keranjang hanya draf di browser; baru tersimpan di server saat "Ajukan Peminjaman".
const Keranjang = {
  pendengar: [],
  ambil() {
    try { return JSON.parse(localStorage.getItem('keranjang')) || []; } catch (e) { return []; }
  },
  simpan(daftar) {
    localStorage.setItem('keranjang', JSON.stringify(daftar));
    this.pendengar.forEach((fn) => fn());
  },
  ada(id) { return this.ambil().some((b) => b.id_buku === id); },
  jumlah() { return this.ambil().length; },
  hapus(id) { this.simpan(this.ambil().filter((b) => b.id_buku !== id)); },
  kosongkan() { this.simpan([]); },
  saatBerubah(fn) { this.pendengar.push(fn); },
};

/** Tambah buku ke keranjang. Mengembalikan true bila berhasil ditambahkan. */
function tambahKeKeranjang(buku) {
  if (Number(buku.stok_tersedia) <= 0) { toast('Stok buku ini sedang habis.', 'gagal'); return false; }
  if (Keranjang.ada(buku.id_buku)) { toast('Buku ini sudah ada di pengajuan.'); return false; }
  if (Keranjang.jumlah() >= MAKS_PENGAJUAN) {
    info({ judul: 'Kuota Penuh', pesan: 'Maksimal ' + MAKS_PENGAJUAN + ' buku per pengajuan. Hapus salah satu buku di panel Pengajuan terlebih dahulu.', jenis: 'gagal' });
    return false;
  }
  const { id_buku, judul, penulis, stok_tersedia } = buku;
  Keranjang.simpan([...Keranjang.ambil(), { id_buku, judul, penulis, stok_tersedia }]);
  toast('"' + judul + '" ditambahkan ke pengajuan.', 'sukses');
  return true;
}

/* -------------------------------------------------------------- favorit */
const Favorit = {
  ids: new Set(),
  siap: null,
  muat() {
    if (!this.siap) {
      this.siap = api('GET', '/favorit').then((r) => {
        this.ids = new Set(r.ok ? r.data.map((b) => b.id_buku) : []);
        return r;
      });
    }
    return this.siap;
  },
  ada(id) { return this.ids.has(id); },
  async ubah(id) {
    const simpan = !this.ada(id);
    const r = await api(simpan ? 'POST' : 'DELETE', '/favorit/' + id);
    if (r.ok) { simpan ? this.ids.add(id) : this.ids.delete(id); toast(r.message, 'sukses'); }
    else toast(r.message, 'gagal');
    return r.ok;
  },
};

/* ---------------------------------------------------------- kartu buku */
function tombolPinjam(buku) {
  const t = h('button', { type: 'button', class: 'btn btn-garis', dataset: { pinjam: buku.id_buku, stok: buku.stok_tersedia } });
  t.addEventListener('click', (e) => { e.stopPropagation(); tambahKeKeranjang(buku); });
  segarkanTombolPinjam(t);
  return t;
}
function segarkanTombolPinjam(t) {
  const id = Number(t.dataset.pinjam);
  const habis = Number(t.dataset.stok) <= 0;
  const dipilih = Keranjang.ada(id);
  t.textContent = dipilih ? 'Dipilih' : 'Pinjam';
  t.disabled = habis || dipilih;
  t.setAttribute('aria-label', (dipilih ? 'Sudah dipilih: ' : 'Pinjam ') + (t.closest('[data-judul]')?.dataset.judul || ''));
}
Keranjang.saatBerubah(() => document.querySelectorAll('[data-pinjam]').forEach(segarkanTombolPinjam));

function kartuBuku(buku) {
  const k = h('article', {
    class: 'kartu-buku', tabindex: '0', role: 'button', dataset: { judul: buku.judul },
    'aria-label': 'Lihat detail ' + buku.judul,
  },
  sampul(buku),
  h('h3', { class: 'kb-judul' }, buku.judul),
  h('p', { class: 'kb-meta' }, h('span', null, buku.penulis), h('span', null, 'Rak ' + (buku.lokasi_rak || '-')),
    Number(buku.jumlah_ulasan) > 0 ? h('span', { class: 'kb-rating', 'aria-label': 'Rating ' + angkaRating(buku.rating_rata) }, ikon('bintang', 12), angkaRating(buku.rating_rata)) : null),
  h('div', { class: 'kb-bawah' }, labelStok(buku.stok_tersedia), tombolPinjam(buku)));
  const buka = () => bukaDetailBuku(buku.id_buku);
  k.addEventListener('click', buka);
  k.addEventListener('keydown', (e) => { if (e.target === k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); buka(); } });
  return k;
}

function gridBuku(daftar) {
  return h('div', { class: 'grid-buku' }, daftar.map(kartuBuku));
}

/* ------------------------------------------- detail buku = halaman sendiri */
function urlDetailBuku(id) { return 'detail-buku.html?id=' + id; }
function bukaDetailBuku(id) { location.href = urlDetailBuku(id); }

/* -------------------------------------------- drawer keranjang (Frame 05) */
let drawerKeranjang = null;
let renderDrawer = null;
Keranjang.saatBerubah(() => { if (renderDrawer) renderDrawer(); });

function bukaKeranjang() {
  if (drawerKeranjang) return;
  const d = h('dialog', { class: 'drawer', 'aria-labelledby': 'judul-keranjang' });
  const daftar = h('div', { class: 'drawer-isi' });
  const tAjukan = h('button', { type: 'button', class: 'btn btn-utama btn-besar btn-blok' }, 'Ajukan Peminjaman');

  const render = () => {
    const items = Keranjang.ambil();
    isi(daftar,
      items.map((b) => h('div', { class: 'item-keranjang' },
        sampul(b, 'kecil-sekali'),
        h('div', null, h('strong', null, b.judul), h('span', null, b.penulis)),
        h('button', { type: 'button', 'aria-label': 'Hapus ' + b.judul + ' dari pengajuan', onclick: () => Keranjang.hapus(b.id_buku) }, '×'))),
      Array.from({ length: MAKS_PENGAJUAN - items.length }, () => h('div', { class: 'slot-kosong' }, 'Slot kosong — pilih buku dari katalog')));
    tAjukan.disabled = items.length === 0;
  };

  tAjukan.addEventListener('click', async () => {
    const ids = Keranjang.ambil().map((b) => b.id_buku);
    setMemuat(tAjukan, true);
    const r = await api('POST', '/pengajuan', { buku_ids: ids });
    setMemuat(tAjukan, false);
    if (!r.ok) { modalGagalPengajuan(r.message); return; }
    Keranjang.kosongkan();
    d.close();
    document.dispatchEvent(new CustomEvent('pengajuan-berhasil'));
    modalPengajuanBerhasil(r.data);
  });

  d.append(
    h('div', { class: 'drawer-kepala' },
      h('button', { class: 'modal-tutup', type: 'button', 'aria-label': 'Tutup panel', onclick: () => d.close() }, ikon('x', 18)),
      h('h2', { id: 'judul-keranjang' }, 'Pengajuan'),
      h('p', { class: 'kecil' }, 'Maksimal ' + MAKS_PENGAJUAN + ' buku per pengajuan.')),
    daftar,
    h('div', { class: 'drawer-kaki' },
      h('p', { class: 'kecil' }, 'Pustakawan memproses pengajuan dalam 1×24 jam. Lewat dari itu, pengajuan menjadi kedaluwarsa.'),
      tAjukan));
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { d.remove(); drawerKeranjang = null; renderDrawer = null; });
  document.body.append(d);
  drawerKeranjang = d;
  renderDrawer = render;
  render();
  d.showModal();
}

/** Tombol "Pengajuan (n)" di kanan atas halaman (Frame 04). */
function tombolKeranjang() {
  const t = h('button', { type: 'button', class: 'btn btn-garis', onclick: bukaKeranjang });
  const render = () => isi(t, ikon('tas', 15), 'Pengajuan (' + Keranjang.jumlah() + ')');
  render();
  Keranjang.saatBerubah(render);
  return t;
}

/* ------------------------------------- modal gagal & berhasil (Frame 07, 08) */
function modalGagalPengajuan(pesan) {
  const p = (pesan || '').toLowerCase();
  let judul = 'Pengajuan Gagal', teks = pesan, detail = null;
  if (p.includes('tidak aktif')) {
    judul = 'Akun Tidak Aktif'; teks = 'Akun Anda tidak aktif. Silakan hubungi petugas perpustakaan.';
  } else if (p.includes('denda')) {
    judul = 'Denda Belum Lunas'; teks = 'Anda masih memiliki denda. Silakan lunasi terlebih dahulu.'; detail = pesan;
  } else if (p.includes('terlambat')) {
    judul = 'Ada Pinjaman Terlambat'; teks = 'Kembalikan buku yang terlambat terlebih dahulu sebelum mengajukan lagi.';
  } else if (p.includes('batas peminjaman') || p.includes('maksimal')) {
    judul = 'Kuota Penuh'; teks = 'Anda sudah mencapai kuota peminjaman ' + MAKS_PENGAJUAN + ' buku.'; detail = pesan;
  }
  return info({ judul, pesan: teks, jenis: 'gagal', detail });
}

function modalPengajuanBerhasil(p) {
  return bukaModal((tutup) => [
    h('div', { class: 'modal-ikon sukses', 'aria-hidden': 'true' }, '✓'),
    h('h2', null, 'Pengajuan Berhasil'),
    h('p', { class: 'kecil', style: 'margin-top:10px' }, 'Kode Pengajuan'),
    h('p', { class: 'kode-besar' }, p.kode_pinjam),
    h('p', null, 'Pustakawan akan memproses dalam 1×24 jam. Tunjukkan kode ini ke pustakawan sebelum ' + tanggalWaktu(p.batas_konfirmasi) + '.'),
    h('div', { class: 'modal-aksi kiri' },
      h('a', { class: 'btn btn-utama', href: 'pinjaman.html?tab=menunggu_konfirmasi' }, 'Lihat Pinjaman'),
      h('button', { type: 'button', class: 'btn btn-garis', onclick: () => tutup() }, 'Tutup')),
  ]);
}
