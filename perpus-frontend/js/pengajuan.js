// Konfirmasi pengajuan (F-07) — pustakawan: setujui (-> siap diambil) / tolak.
// Tab "Siap Diambil" menampilkan buku yang sudah disetujui dan menunggu diambil di meja layanan.
const state = { page: 1, q: '', tab: paramUrl('tab') === 'siap_diambil' ? 'siap_diambil' : 'menunggu_konfirmasi' };
let pewaktu = null;

mulai(() => {
  $('q').addEventListener('input', tunda(() => { state.q = $('q').value.trim(); state.page = 1; muat(); }));
  renderTab();
  isi($('daftar'), kotakMemuat(120));
  muat();
});

async function renderTab() {
  const [a, b] = await Promise.all(['menunggu_konfirmasi', 'siap_diambil'].map((s) => api('GET', '/peminjaman' + qs({ status: s, per_page: 1 }))));
  const jumlah = { menunggu_konfirmasi: a.ok ? a.data.total : 0, siap_diambil: b.ok ? b.data.total : 0 };
  isi($('tab'), [['menunggu_konfirmasi', 'Menunggu'], ['siap_diambil', 'Siap Diambil']].map(([k, l]) => h('button', {
    type: 'button', role: 'tab', class: 'chip' + (k === state.tab ? ' aktif' : ''), 'aria-selected': String(k === state.tab),
    onclick: () => { state.tab = k; state.page = 1; history.replaceState(null, '', '?tab=' + k); renderTab(); muat(); },
  }, l, jumlah[k] ? h('span', { class: 'jumlah' }, jumlah[k]) : null)));
}

async function muat() {
  const r = await api('GET', '/peminjaman' + qs({ status: state.tab, urut: 'terlama', q: state.q, page: state.page, per_page: 10 }));
  clearInterval(pewaktu);
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat pengajuan', r.message)); return; }

  const daftar = r.data.data;
  isi($('daftar'), daftar.length
    ? daftar.map(state.tab === 'siap_diambil' ? kartuSiap : kartu)
    : h('div', { class: 'kartu' }, kotakKosong(state.q ? 'Tidak ditemukan' : state.tab === 'siap_diambil' ? 'Tidak ada buku menunggu diambil' : 'Tidak ada pengajuan menunggu',
      state.q ? 'Coba kata kunci lain.' : state.tab === 'siap_diambil' ? 'Buku yang sudah disetujui akan tampil di sini sampai diambil.' : 'Semua pengajuan sudah diproses.')));
  isi($('halaman'), pager(r.data, (ke) => { state.page = ke; muat(); }));
  jalankanHitungMundur();
}

function kartu(t) {
  const proses = (fn) => async (e) => {
    const tombol = e.currentTarget;
    setMemuat(tombol, true);
    const berubah = await fn(t);
    setMemuat(tombol, false);
    if (berubah) { muat(); renderTab(); }
  };
  return h('article', { class: 'kartu kartu-pengajuan' },
    h('div', null,
      h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' },
        h('strong', { style: 'font-size:15px' }, t.kode_pinjam),
        h('span', { class: 'badge badge-oranye' }, ikon('jam', 12), 'Sisa ', h('span', { dataset: { batas: t.batas_konfirmasi } }, '--:--:--'))),
      h('p', { style: 'margin-top:4px' }, h('strong', null, namaAnggota(t)), h('span', { class: 'redam' }, ' · ' + t.anggota.nomor_anggota + ' · diajukan ' + tanggalWaktu(t.tanggal_pengajuan))),
      h('ul', { class: 'daftar-buku-mini' }, t.detail.map((d) => h('li', null, d.buku.judul + ' ', h('span', { class: 'redam' }, '(' + d.buku.kode_buku + ', rak ' + (d.buku.lokasi_rak || '-') + ')'))))),
    h('div', { class: 'kepala-aksi' },
      h('button', { type: 'button', class: 'btn btn-teks', onclick: () => modalDetailTransaksi(t.id_peminjaman) }, 'Detail'),
      h('button', { type: 'button', class: 'btn btn-bahaya-garis', onclick: proses((x) => tolakPengajuan(x)) }, 'Tolak'),
      h('button', { type: 'button', class: 'btn btn-utama', onclick: proses(setujuiPengajuan) }, 'Setujui')));
}

function kartuSiap(t) {
  return h('article', { class: 'kartu kartu-pengajuan siap' },
    h('div', null,
      h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' },
        h('strong', { style: 'font-size:17px' }, t.kode_pinjam),
        h('span', { class: 'badge badge-hijau' }, ikon('jam', 12), 'Ambil sebelum ', h('span', { dataset: { batas: t.batas_ambil } }, '--:--:--'))),
      h('p', { class: 'kecil', style: 'margin-top:4px' }, 'Penyerahan di Meja Layanan: minta anggota menunjukkan bukti QR, lalu scan atau ketik kodenya.'),
      h('p', { style: 'margin-top:4px' }, h('strong', null, namaAnggota(t)), h('span', { class: 'redam' }, ' · ' + t.anggota.nomor_anggota + ' · disetujui ' + (t.petugas ? 'oleh ' + t.petugas.nama : ''))),
      h('ul', { class: 'daftar-buku-mini' }, t.detail.map((d) => h('li', null, d.buku.judul + ' ', h('span', { class: 'redam' }, '(rak ' + (d.buku.lokasi_rak || '-') + ')'))))),
    h('div', { class: 'kepala-aksi' },
      h('button', { type: 'button', class: 'btn btn-teks', onclick: () => modalDetailTransaksi(t.id_peminjaman) }, 'Detail'),
      h('a', { class: 'btn btn-utama', href: 'meja-layanan.html', title: 'Minta anggota menunjukkan bukti QR, lalu scan atau ketik kodenya' }, ikon('scan', 15), 'Buka Meja Layanan')));
}

function jalankanHitungMundur() {
  const perbarui = () => {
    let habis = false;
    document.querySelectorAll('[data-batas]').forEach((el) => {
      const sisa = keDate(el.dataset.batas) - Date.now();
      el.textContent = durasi(sisa);
      if (sisa <= 0) habis = true;
    });
    if (habis) { clearInterval(pewaktu); setTimeout(muat, 1500); }
  };
  perbarui();
  pewaktu = setInterval(perbarui, 1000);
}
