// Pinjaman anggota: Menunggu -> Siap Diambil (bukti QR) -> Dipinjam -> Selesai, plus Ditolak/Dibatalkan/Kedaluwarsa
const URUTAN_TAB = ['menunggu_konfirmasi', 'siap_diambil', 'dipinjam', 'selesai', 'ditolak', 'dibatalkan', 'kedaluwarsa'];
const state = {
  tab: URUTAN_TAB.includes(paramUrl('tab')) ? paramUrl('tab') : 'menunggu_konfirmasi',
  semua: [],
};
let pewaktu = null;

mulai(() => {
  isi($('daftar'), kotakMemuat(100), h('div', { style: 'height:12px' }), kotakMemuat(100));
  muat();
});

async function muat() {
  // Data milik satu anggota sedikit, jadi diambil sekaligus agar jumlah per tab bisa ditampilkan.
  const r = await api('GET', '/peminjaman?per_page=100');
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat pinjaman', r.message)); return; }
  state.semua = r.data.data;
  // buka tab yang paling perlu perhatian bila tidak diminta lewat URL
  if (!paramUrl('tab') && !state.dibuka) {
    state.dibuka = true;
    const prioritas = ['siap_diambil', 'menunggu_konfirmasi', 'dipinjam'].find((s) => state.semua.some((t) => t.status === s));
    if (prioritas) state.tab = prioritas;
  }
  renderTab();
  renderDaftar();
}

function renderTab() {
  isi($('tab'), URUTAN_TAB.map((s) => {
    const n = state.semua.filter((t) => t.status === s).length;
    const aktif = s === state.tab;
    return h('button', {
      type: 'button', role: 'tab', class: 'chip' + (aktif ? ' aktif' : ''), 'aria-selected': String(aktif),
      onclick: () => { state.tab = s; history.replaceState(null, '', '?tab=' + s); renderTab(); renderDaftar(); },
    }, STATUS[s][0], n ? h('span', { class: 'jumlah' }, n) : null);
  }));
}

function renderDaftar() {
  clearInterval(pewaktu);
  const daftar = state.semua.filter((t) => t.status === state.tab);
  if (!daftar.length) {
    const ajak = ['menunggu_konfirmasi', 'siap_diambil', 'dipinjam'].includes(state.tab)
      ? h('a', { class: 'btn btn-utama', href: 'katalog.html' }, 'Cari buku di katalog') : null;
    isi($('daftar'), kotakKosong('Belum ada transaksi', 'Tidak ada pinjaman berstatus ' + STATUS[state.tab][0].toLowerCase() + '.', ajak));
    return;
  }
  isi($('daftar'), h('div', { class: 'daftar-transaksi' }, daftar.map(kartuTransaksi)),
    state.tab === 'menunggu_konfirmasi' || state.tab === 'siap_diambil' ? panduan(state.tab) : null);
  if (state.tab === 'menunggu_konfirmasi' || state.tab === 'siap_diambil') jalankanHitungMundur();
}

function kartuTransaksi(t) {
  const buku = t.detail.map((d) => d.buku).filter(Boolean);
  const info = h('div', { class: 'transaksi-info' },
    h('span', { class: 'judul-buku' }, buku.map((b) => b.judul).join(' · ')),
    h('span', { class: 'kode' }, t.kode_pinjam + ' · ' + buku.length + ' buku'),
    barisStatus(t));

  const kartu = h('article', { class: 'transaksi' + (t.terlambat ? ' terlambat' : '') + (t.status === 'siap_diambil' ? ' siap' : '') },
    h('div', { class: 'tumpuk-cover' }, buku.slice(0, 3).map((b) => sampul(b, 'kecil-sekali'))),
    info,
    h('div', { class: 'transaksi-aksi' }, aksiTransaksi(t)));

  if (t.status === 'ditolak') {
    kartu.append(h('div', { class: 'kotak-alasan' }, t.alasan_penolakan || 'Pengajuan ditolak oleh pustakawan.'));
  }
  return kartu;
}

function barisStatus(t) {
  switch (t.status) {
    case 'menunggu_konfirmasi':
      return [
        h('span', { class: 'baris' }, 'Diajukan ' + tanggalWaktu(t.tanggal_pengajuan) + ' · menunggu pustakawan'),
        h('span', { class: 'baris' }, 'Sisa waktu konfirmasi ', h('span', { class: 'hitung-mundur', dataset: { batas: t.batas_konfirmasi } }, '--:--:--')),
      ];
    case 'siap_diambil':
      return [
        h('span', { class: 'baris' }, 'Disetujui' + (t.petugas ? ' oleh ' + t.petugas.nama : '') + ' · ambil di meja layanan lt. 1'),
        h('span', { class: 'baris tebal' }, 'Ambil sebelum ' + tanggalWaktu(t.batas_ambil) + ' · sisa ',
          h('span', { class: 'hitung-mundur', dataset: { batas: t.batas_ambil } }, '--:--:--')),
      ];
    case 'dipinjam':
      return [
        h('span', { class: 'baris' }, 'Jatuh tempo ' + tanggal(t.tanggal_jatuh_tempo),
          t.jumlah_perpanjangan > 0 ? h('span', { class: 'redam' }, ' (sudah diperpanjang)') : null),
        t.terlambat
          ? h('span', { class: 'baris teks-merah tebal' }, 'Denda ' + rupiah(t.estimasi_denda) + ' (' + t.hari_terlambat + ' hari)')
          : h('span', { class: 'kecil' }, 'Denda Rp1.000/hari/buku jika terlambat'),
      ];
    case 'selesai': {
      // (ajakan ulasan ditampilkan di tombol aksi)
      const p = t.pengembalian || {};
      return [
        h('span', { class: 'baris' }, 'Dikembalikan ' + tanggal(p.tanggal_kembali)),
        p.denda > 0
          ? h('span', { class: 'baris' }, 'Denda ' + rupiah(p.denda) + ' (' + p.jumlah_hari_terlambat + ' hari) · ',
            h('span', { class: p.status_denda === 'lunas' ? 'teks-hijau tebal' : 'teks-merah tebal' }, p.status_denda === 'lunas' ? 'Lunas' : 'Belum lunas'))
          : h('span', { class: 'kecil' }, 'Tepat waktu, tanpa denda'),
      ];
    }
    default:
      return h('span', { class: 'kecil' }, 'Diajukan ' + tanggalWaktu(t.tanggal_pengajuan));
  }
}

function aksiTransaksi(t) {
  if (t.status === 'menunggu_konfirmasi') {
    return h('button', { type: 'button', class: 'btn btn-garis', onclick: (e) => batalkan(t, e.currentTarget) }, 'Batalkan Pengajuan');
  }
  if (t.status === 'siap_diambil') {
    return h('a', { class: 'btn btn-utama', href: 'bukti.html?id=' + t.id_peminjaman }, ikon('scan', 16), 'Lihat Bukti');
  }
  if (t.status === 'selesai') {
    const b = t.detail[0]?.buku;
    return b ? h('a', { class: 'btn btn-teks', href: 'detail-buku.html?id=' + b.id_buku + '#ulasan' }, ikon('bintang', 15), 'Beri ulasan') : badgeStatus(t.status);
  }
  if (t.status === 'dipinjam') {
    if (t.jumlah_perpanjangan > 0) return h('button', { type: 'button', class: 'btn btn-garis', disabled: true }, 'Sudah diperpanjang');
    if (t.terlambat) return h('button', { type: 'button', class: 'btn btn-garis', disabled: true, title: 'Pinjaman terlambat tidak dapat diperpanjang' }, 'Tidak bisa diperpanjang');
    return h('button', { type: 'button', class: 'btn btn-garis', onclick: (e) => perpanjang(t, e.currentTarget) }, 'Perpanjang +7 hari');
  }
  return badgeStatus(t.status);
}

// pelacak langkah + catatan di bawah daftar
function panduan(tab) {
  const aktif = tab === 'menunggu_konfirmasi' ? 0 : 2;
  const langkah = ['Diajukan', 'Disetujui', 'Siap Diambil', 'Dipinjam', 'Dikembalikan'];
  return h('div', { class: 'kartu ak-catatan' },
    h('ol', { class: 'ak-pelacak', 'aria-label': 'Tahapan peminjaman' }, langkah.map((s, i) =>
      h('li', { class: i < aktif ? 'selesai' : i === aktif ? 'aktif' : '', 'aria-current': i === aktif ? 'step' : null },
        h('span', null, i < aktif ? ikon('centang', 13) : String(i + 1)), s))),
    h('p', { class: 'kecil' }, tab === 'menunggu_konfirmasi'
      ? 'Buku sudah dipesankan untukmu. Jika tidak diproses dalam 1×24 jam, pengajuan otomatis kedaluwarsa dan buku dilepas.'
      : 'Tunjukkan bukti QR ke pustakawan di meja layanan. Jika tidak diambil sebelum batas waktu, pesanan otomatis dibatalkan.'));
}

function jalankanHitungMundur() {
  const perbarui = () => {
    let habis = false;
    document.querySelectorAll('[data-batas]').forEach((el) => {
      const sisa = keDate(el.dataset.batas) - Date.now();
      el.textContent = durasi(sisa);
      if (sisa <= 0) habis = true;
    });
    // Lewat 24 jam: server otomatis mengubah status menjadi kedaluwarsa
    if (habis) { clearInterval(pewaktu); setTimeout(muat, 1500); }
  };
  perbarui();
  pewaktu = setInterval(perbarui, 1000);
}

async function batalkan(t, tombol) {
  const ya = await konfirmasi({
    judul: 'Batalkan pengajuan?',
    pesan: 'Pengajuan ' + t.kode_pinjam + ' akan berstatus Dibatalkan dan buku dilepas untuk anggota lain.',
    teksYa: 'Batalkan Pengajuan', teksBatal: 'Kembali', bahaya: true,
  });
  if (!ya) return;
  setMemuat(tombol, true);
  const r = await api('POST', '/peminjaman/' + t.id_peminjaman + '/batalkan');
  setMemuat(tombol, false);
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  muat();
}

async function perpanjang(t, tombol) {
  const ya = await konfirmasi({
    judul: 'Perpanjang peminjaman?',
    pesan: 'Jatuh tempo ' + t.kode_pinjam + ' bertambah 7 hari. Perpanjangan hanya bisa dilakukan satu kali.',
    teksYa: 'Perpanjang +7 hari',
  });
  if (!ya) return;
  setMemuat(tombol, true);
  const r = await api('POST', '/peminjaman/' + t.id_peminjaman + '/perpanjang');
  setMemuat(tombol, false);
  toast(r.message, r.ok ? 'sukses' : 'gagal');
  muat();
}
