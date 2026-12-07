// Meja Layanan (pustakawan)
//  1. Scan & Serahkan : scan QR bukti (kamera / scanner USB / ketik kode) -> cocokkan -> Serahkan (status Dipinjam)
//  2. Pinjam Langsung : anggota datang tanpa pengajuan online -> pilih anggota & buku tersedia -> Catat
// Kode pinjam SELALU diisi pustakawan (ketik / scan QR bukti anggota), tidak pernah otomatis.
// URL: meja-layanan.html#langsung membuka tab kedua.
const MAKS_BUKU = 3;
let pemindai = null;      // instance Html5Qrcode
let sedangCari = false;
const pl = { anggota: null, buku: [] };   // pilihan pinjam langsung (dideklarasikan sebelum mulai dipanggil)

mulai(() => {
  ['serahkan', 'langsung'].forEach((t) => $('tab-' + t).addEventListener('click', (e) => { e.preventDefault(); pilihTab(t); }));
  $('form-kode').addEventListener('submit', (e) => { e.preventDefault(); cariKode($('kode').value); });
  aturTombolKamera(false);
  $('tombol-kamera').addEventListener('click', () => (pemindai ? matikanKamera() : nyalakanKamera()));

  pasangPinjamLangsung();

  if (location.hash === '#langsung') pilihTab('langsung');
  else $('kode').focus();
});

function pilihTab(t) {
  ['serahkan', 'langsung'].forEach((x) => {
    $('tab-' + x).classList.toggle('aktif', x === t);
    $('tab-' + x).setAttribute('aria-selected', String(x === t));
    $('panel-' + x).hidden = x !== t;
  });
  if (t !== 'serahkan') matikanKamera();
  history.replaceState(null, '', location.pathname + '#' + t);
}

/* ================================================================ kamera */
function aturTombolKamera(nyala) {
  isi($('tombol-kamera'), ikon('kamera', 17), nyala ? 'Matikan Kamera' : 'Scan dengan Kamera');
  $('tombol-kamera').setAttribute('aria-pressed', String(nyala));
}

async function nyalakanKamera() {
  if (!window.Html5Qrcode) { toast('Pustaka scanner gagal dimuat. Periksa koneksi internet, atau ketik kode manual.', 'gagal'); return; }
  $('kamera-wadah').hidden = false;
  $('status-kamera').textContent = 'Meminta izin kamera…';
  pemindai = new Html5Qrcode('pembaca');
  aturTombolKamera(true);
  try {
    await pemindai.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } },
      (teks) => { if (!sedangCari) { matikanKamera(); $('kode').value = teks; cariKode(teks); } },
      () => {});
    $('status-kamera').textContent = 'Arahkan QR pada bukti peminjaman ke kamera.';
  } catch (err) {
    const pesan = String(err?.message || err || '');
    $('status-kamera').textContent = /Permission|NotAllowed/i.test(pesan)
      ? 'Izin kamera ditolak. Izinkan kamera di pengaturan browser, atau ketik kode manual.'
      : /NotFound|Requested device not found/i.test(pesan)
        ? 'Kamera tidak ditemukan di perangkat ini. Ketik kode manual atau pakai scanner USB.'
        : 'Kamera tidak bisa dinyalakan (' + pesan.slice(0, 80) + '). Ketik kode manual.';
    try { pemindai.clear(); } catch { /* abaikan */ }
    pemindai = null;
    aturTombolKamera(false);
  }
}

async function matikanKamera() {
  if (!pemindai) return;
  const p = pemindai;
  pemindai = null;
  aturTombolKamera(false);
  try { await p.stop(); p.clear(); } catch { /* sudah berhenti */ }
  $('kamera-wadah').hidden = true;
}

/* ============================================================ cari & serahkan */
async function cariKode(kode) {
  kode = String(kode || '').trim().toUpperCase();
  if (!kode) { $('kode').focus(); return; }
  sedangCari = true;
  setMemuat($('tombol-cari'), true);
  isi($('hasil'), kotakMemuat(220));
  const r = await api('GET', '/peminjaman/kode/' + encodeURIComponent(kode));
  setMemuat($('tombol-cari'), false);
  sedangCari = false;
  if (!r.ok) {
    isi($('hasil'), h('div', { class: 'kartu' }, kotakKosong('Kode tidak ditemukan', (r.message || '') + ' Periksa kembali kode pada bukti anggota.')));
    return;
  }
  tampilkanHasil(r.data);
}

function tampilkanHasil(t) {
  const siap = t.status === 'siap_diambil';
  const nama = namaAnggota(t);
  const tombol = h('button', { type: 'button', class: 'btn btn-utama btn-besar', disabled: true }, ikon('centang', 17), 'Serahkan Buku');
  const ceklis = t.detail.map((d) => {
    const c = h('input', { type: 'checkbox', disabled: !siap, 'aria-label': 'Buku ' + d.buku.judul + ' sudah diambil dari rak' });
    c.addEventListener('change', () => { tombol.disabled = !semuaDicentang(); });
    return h('label', { class: 'ceklis-buku' }, c, sampul(d.buku, 'kecil-sekali'),
      h('span', null, h('strong', null, d.buku.judul), h('span', { class: 'kecil' }, d.buku.kode_buku + ' · rak ' + (d.buku.lokasi_rak || '-'))));
  });
  const semuaDicentang = () => ceklis.every((l) => l.querySelector('input').checked);

  tombol.addEventListener('click', async () => {
    setMemuat(tombol, true);
    const r = await api('POST', '/peminjaman/' + t.id_peminjaman + '/serahkan');
    setMemuat(tombol, false);
    if (!r.ok) { toast(r.message, 'gagal'); cariKode(t.kode_pinjam); return; }
    toast(r.message, 'sukses');
    tampilkanSelesai(r.data, 'Buku diserahkan');
  });

  const alasan = {
    menunggu_konfirmasi: 'Pengajuan belum disetujui. Setujui dulu di menu Pengajuan.',
    dipinjam: 'Buku sudah diserahkan sebelumnya (QR hanya berlaku sekali).',
    selesai: 'Transaksi sudah selesai.',
    ditolak: 'Pengajuan ini ditolak.',
    dibatalkan: 'Pengajuan dibatalkan oleh anggota.',
    kedaluwarsa: 'Batas waktu sudah lewat, pesanan kedaluwarsa dan buku sudah dilepas.',
  }[t.status];

  isi($('hasil'), h('article', { class: 'kartu hasil-scan' + (siap ? '' : ' tidak-valid') },
    h('div', { class: 'hasil-kepala' },
      h('strong', null, t.kode_pinjam), badgeStatus(t.status),
      siap ? h('span', { class: 'badge badge-oranye' }, ikon('jam', 12), 'Batas ambil ' + tanggalWaktu(t.batas_ambil)) : null),
    siap ? null : h('div', { class: 'kotak-alasan' }, h('strong', null, 'Bukti tidak berlaku. '), alasan || ''),
    h('div', { class: 'hasil-grid' },
      h('div', { class: 'hasil-anggota' },
        h('span', { class: 'avatar' }, inisial(nama)),
        h('div', null, h('strong', null, nama), h('span', { class: 'kecil' }, t.anggota.nomor_anggota),
          h('span', { class: 'kecil' }, 'Cocokkan dengan KTM / kartu anggota'))),
      h('div', null,
        h('p', { class: 'label-kecil' }, siap ? 'Centang buku yang sudah diambil dari rak' : 'Buku'),
        ceklis)),
    siap ? h('div', { class: 'hasil-kaki' },
      h('span', { class: 'kecil' }, 'Jatuh tempo otomatis 7 hari sejak diserahkan.'),
      tombol) : null));
}

function tampilkanSelesai(t, judul) {
  isi($('hasil'), h('article', { class: 'kartu hasil-scan selesai' },
    h('div', { class: 'hasil-kepala' }, h('span', { class: 'modal-ikon sukses', 'aria-hidden': 'true' }, '✓'),
      h('div', null, h('strong', null, judul + ' · ' + t.kode_pinjam), h('p', { class: 'kecil' }, namaAnggota(t) + ' · ' + t.detail.length + ' buku'))),
    h('dl', { class: 'daftar-info', style: 'grid-template-columns:160px 1fr' },
      h('dt', null, 'Tanggal pinjam'), h('dd', null, tanggal(t.tanggal_pinjam)),
      h('dt', null, 'Jatuh tempo'), h('dd', null, h('strong', null, tanggal(t.tanggal_jatuh_tempo))),
      h('dt', null, 'Buku'), h('dd', null, judulBuku(t).join(', '))),
    h('div', { class: 'hasil-kaki' },
      h('span', { class: 'kecil' }, 'Ingatkan anggota: denda Rp1.000 per hari per buku bila terlambat.'),
      h('button', { type: 'button', class: 'btn btn-garis', onclick: () => { $('kode').value = ''; isi($('hasil')); $('kode').focus(); } }, 'Layani berikutnya'))));
}

/* ============================================================ pinjam langsung */
function pasangPinjamLangsung() {
  $('cari-anggota').addEventListener('input', tunda(cariAnggota));
  $('cari-buku').addEventListener('input', tunda(cariBuku));
  cariAnggota();
  cariBuku();
  gambarRingkas();
}

async function cariAnggota() {
  const q = $('cari-anggota').value.trim();
  if (!$('daftar-anggota').children.length) isi($('daftar-anggota'), kotakMemuat(56));
  const r = await api('GET', '/anggota' + qs({ q, status: 'aktif', per_page: 5 }));
  if (!r.ok) { isi($('daftar-anggota'), h('p', { class: 'kecil' }, r.message)); return; }
  isi($('daftar-anggota'), r.data.data.length ? r.data.data.map((a) => h('button', {
    type: 'button', class: 'pl-item' + (pl.anggota?.id_anggota === a.id_anggota ? ' dipilih' : ''),
    onclick: () => { pl.anggota = a; cariAnggota(); gambarRingkas(); },
  }, h('span', { class: 'avatar' }, inisial(a.pengguna.nama)),
    h('span', null, h('strong', null, a.pengguna.nama), h('span', { class: 'kecil' }, a.nomor_anggota)),
    pl.anggota?.id_anggota === a.id_anggota ? ikon('centang', 18) : null)) : h('p', { class: 'kecil' }, 'Anggota aktif tidak ditemukan.'));
}

async function cariBuku() {
  const q = $('cari-buku').value.trim();
  if (!$('daftar-buku').children.length) isi($('daftar-buku'), kotakMemuat(56));
  const r = await api('GET', '/katalog' + qs({ q, tersedia: 1, per_page: 6, urut: 'judul' }));
  if (!r.ok) { isi($('daftar-buku'), h('p', { class: 'kecil' }, r.message)); return; }
  isi($('daftar-buku'), r.data.data.length ? r.data.data.map((b) => {
    const dipilih = pl.buku.some((x) => x.id_buku === b.id_buku);
    return h('button', {
      type: 'button', class: 'pl-item' + (dipilih ? ' dipilih' : ''), disabled: !dipilih && pl.buku.length >= MAKS_BUKU,
      onclick: () => {
        pl.buku = dipilih ? pl.buku.filter((x) => x.id_buku !== b.id_buku) : [...pl.buku, b];
        cariBuku(); gambarRingkas();
      },
    }, sampul(b, 'kecil-sekali'),
      h('span', null, h('strong', null, b.judul), h('span', { class: 'kecil' }, b.penulis + ' · rak ' + (b.lokasi_rak || '-') + ' · tersedia ' + b.stok_tersedia)),
      dipilih ? ikon('centang', 18) : ikon('plus', 18));
  }) : h('p', { class: 'kecil' }, 'Tidak ada buku tersedia dengan kata kunci ini.'));
}

function gambarRingkas() {
  const siap = pl.anggota && pl.buku.length;
  const tombol = h('button', { type: 'button', class: 'btn btn-utama btn-besar btn-blok', disabled: !siap }, 'Catat Peminjaman');
  const pesan = h('div', { class: 'kotak-alasan', hidden: true, role: 'alert' });
  tombol.addEventListener('click', async () => {
    setMemuat(tombol, true);
    const r = await api('POST', '/peminjaman-langsung', { anggota_id: pl.anggota.id_anggota, buku_ids: pl.buku.map((b) => b.id_buku) });
    setMemuat(tombol, false);
    if (!r.ok) {
      pesan.textContent = r.errors ? Object.values(r.errors).flat().join(' ') : r.message;
      pesan.hidden = false;
      return;
    }
    toast(r.message, 'sukses');
    pl.anggota = null; pl.buku = [];
    cariAnggota(); cariBuku(); gambarRingkas();
    pilihTab('serahkan');
    tampilkanSelesai(r.data, 'Peminjaman langsung dicatat');
  });

  isi($('ringkas'),
    h('p', { class: 'label-kecil' }, 'Anggota'),
    pl.anggota
      ? h('div', { class: 'pilihan-anggota' }, h('span', { class: 'avatar' }, inisial(pl.anggota.pengguna.nama)),
        h('div', null, h('strong', null, pl.anggota.pengguna.nama), h('span', { class: 'kecil' }, pl.anggota.nomor_anggota)))
      : h('p', { class: 'kecil' }, 'Belum dipilih.'),
    h('p', { class: 'label-kecil', style: 'margin-top:14px' }, 'Buku (' + pl.buku.length + '/' + MAKS_BUKU + ')'),
    pl.buku.length
      ? h('ul', { class: 'daftar-buku-mini' }, pl.buku.map((b) => h('li', null, b.judul + ' ', h('span', { class: 'redam' }, '(rak ' + (b.lokasi_rak || '-') + ')'))))
      : h('p', { class: 'kecil' }, 'Belum ada buku.'),
    h('div', { class: 'cek-aturan', style: 'margin:14px 0' },
      h('span', null, ikon('centang', 13), 'Akun aktif'), h('span', null, ikon('centang', 13), 'Tanpa denda'),
      h('span', null, ikon('centang', 13), 'Kuota ≤ 3 buku'), h('span', null, ikon('centang', 13), 'Stok tersedia')),
    h('p', { class: 'kecil', style: 'margin-bottom:12px' }, 'Aturan di atas diperiksa server saat dicatat. Buku yang dipesan online tidak bisa dipinjam langsung.'),
    pesan, tombol);
}
