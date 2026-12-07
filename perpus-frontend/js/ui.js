// Komponen & helper tampilan yang dipakai bersama semua halaman setelah login.
// Urutan muat: api.js -> ui.js -> layout.js -> (buku.js) -> script halaman.

const $ = (id) => document.getElementById(id);
const paramUrl = (nama) => new URLSearchParams(location.search).get(nama);

/**
 * Membuat elemen. Contoh:
 *   h('button', { class: 'btn btn-utama', onclick: simpan }, 'Simpan')
 * Nilai null/false pada props atau anak diabaikan.
 */
function h(tag, props, ...anak) {
  const e = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(e.dataset, v);
      else if (typeof v !== 'string' && k in e) e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
  }
  tempel(e, anak);
  return e;
}
function tempel(induk, anak) {
  [anak].flat(Infinity).forEach((c) => {
    if (c == null || c === false) return;
    induk.append(c instanceof Node ? c : String(c));
  });
  return induk;
}
function isi(induk, ...anak) { induk.replaceChildren(); return tempel(induk, anak); }

function tunda(fn, ms = 350) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/* ------------------------------------------------------------------ ikon */
const IKON = {
  buku: '<path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/>',
  rumah: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  katalog: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  pinjaman: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  hati: '<path d="M12 20s-7.5-4.6-9.3-9.2C1.4 7.4 3.6 4 7 4c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8C19.5 15.4 12 20 12 20z"/>',
  pengguna: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  keluar: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5"/><path d="M5 12h11"/>',
  cari: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  mata: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  mataTutup: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  tas: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  dashboard: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  masuk: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
  putar: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  uang: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  orang: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.4c1.9.9 3 2.9 3 5.6"/>',
  kunci: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 9.2-9.2M17 6l3 3M14.5 8.5l2 2"/>',
  grafik: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  cetak: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pensil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  sampah: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  centang: '<path d="M5 12.5 10 17 19 7"/>',
  bintang: '<path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/>',
  lonceng: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8.5 3 8.5H3S6 15 6 8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/>',
  kamera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  perisai: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  panah: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  kiri: '<path d="M15 6l-6 6 6 6"/>',
  unduh: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
};
function ikon(nama, ukuran = 16) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', ukuran);
  svg.setAttribute('height', ukuran);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = IKON[nama] || '';
  return svg;
}

/* ---------------------------------------------------------------- format */
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

// '2026-11-28' atau '2026-11-28 10:15:00' -> Date (waktu lokal, tanpa geser zona)
function keDate(s) {
  if (!s) return null;
  const [t, w = '00:00:00'] = String(s).replace('T', ' ').split(' ');
  const [y, m, d] = t.split('-').map(Number);
  const [jj, mm, dd] = w.split(':').map(Number);
  return new Date(y, m - 1, d, jj || 0, mm || 0, dd || 0);
}
function tanggal(s) {
  const d = keDate(s);
  return d ? d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear() : '-';
}
function tanggalWaktu(s) {
  const d = keDate(s);
  if (!d) return '-';
  const dua = (n) => String(n).padStart(2, '0');
  return d.getDate() + ' ' + BULAN[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear() + ', ' + dua(d.getHours()) + '.' + dua(d.getMinutes());
}
function hariIniISO() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function rupiah(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
function durasi(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const dua = (n) => String(n).padStart(2, '0');
  return dua(Math.floor(t / 3600)) + ':' + dua(Math.floor((t % 3600) / 60)) + ':' + dua(t % 60);
}

/* ---------------------------------------------------- status & sampul */
const STATUS = {
  menunggu_konfirmasi: ['Menunggu Konfirmasi', 'oranye'],
  siap_diambil: ['Siap Diambil', 'hijau'],
  dipinjam: ['Dipinjam', 'biru'],
  selesai: ['Selesai', 'hijau'],
  ditolak: ['Ditolak', 'merah'],
  dibatalkan: ['Dibatalkan', 'abu'],
  kedaluwarsa: ['Kedaluwarsa', 'abu'],
};
function badgeStatus(status) {
  const [label, warna] = STATUS[status] || [status, 'abu'];
  return h('span', { class: 'badge badge-' + warna }, label);
}

// bintang rating 0–5 (dibulatkan); ukuran ikon dalam px
function bintang(nilai, ukuran = 15) {
  nilai = Number(nilai || 0);
  return h('span', { class: 'bintang', role: 'img', 'aria-label': 'Rating ' + nilai.toFixed(1).replace('.', ',') + ' dari 5' }, [1, 2, 3, 4, 5].map((i) => {
    const s = ikon('bintang', ukuran);
    if (i <= Math.round(nilai)) s.setAttribute('fill', 'currentColor'); else s.classList.add('bintang-kosong');
    return s;
  }));
}
function angkaRating(n) { return Number(n || 0).toFixed(1).replace('.', ','); }

// QR code (pustaka qrcodejs dari cdnjs). Bila pustaka gagal dimuat, kode tetap tampil sebagai teks.
function qrKode(teks, ukuran = 160) {
  const w = h('div', { class: 'qr', role: 'img', 'aria-label': 'QR code ' + teks });
  if (window.QRCode) new QRCode(w, { text: teks, width: ukuran, height: ukuran, colorDark: '#1c1917', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
  else w.append(h('div', { class: 'qr-cadangan', style: 'width:' + ukuran + 'px;height:' + ukuran + 'px' }, teks));
  return w;
}
function inisial(nama) { return String(nama || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((k) => k[0].toUpperCase()).join(''); }

function sampul(buku, ukuran = '') {
  return h('div', { class: 'cover cv' + (Number(buku.id_buku || 0) % 8) + (ukuran ? ' ' + ukuran : ''), 'aria-hidden': 'true' },
    h('span', { class: 'cv-judul' }, buku.judul || ''),
    h('span', { class: 'cv-penulis' }, buku.penulis || ''));
}

function labelStok(n) {
  n = Number(n || 0);
  if (n <= 0) return h('span', { class: 'stok stok-habis' }, 'Stok 0');
  if (n === 1) return h('span', { class: 'stok stok-tipis' }, 'Tersisa 1');
  return h('span', { class: 'stok stok-ada' }, 'Tersedia (' + n + ')');
}

/* ---------------------------------------------------------------- toast */
function toast(pesan, jenis = 'info') {
  let w = document.querySelector('.toast-wadah');
  if (!w) { w = h('div', { class: 'toast-wadah', role: 'status', 'aria-live': 'polite' }); document.body.append(w); }
  const t = h('div', { class: 'toast ' + jenis }, pesan);
  w.append(t);
  setTimeout(() => t.remove(), 4200);
}

function setMemuat(tombol, memuat) {
  if (!tombol) return;
  tombol.disabled = memuat;
  tombol.classList.toggle('memuat', memuat);
}

/* ---------------------------------------------------------------- modal */
/**
 * Membuka <dialog class="modal">. `bangun(tutup)` mengembalikan isi modal.
 * Promise selesai dengan nilai yang diberikan ke tutup(nilai) (undefined bila ditutup/Esc).
 */
function bukaModal(bangun, { kelas = '', bisaTutup = true } = {}) {
  return new Promise((resolve) => {
    const d = h('dialog', { class: 'modal ' + kelas });
    let nilai;
    const tutup = (v) => { nilai = v; if (d.open) d.close(); };
    const wadah = h('div', { class: 'modal-isi' });
    if (bisaTutup) {
      wadah.append(h('button', { class: 'modal-tutup', type: 'button', 'aria-label': 'Tutup', onclick: () => tutup() }, ikon('x', 18)));
    } else {
      d.addEventListener('cancel', (e) => e.preventDefault());
    }
    tempel(wadah, bangun(tutup));
    d.append(wadah);
    d.addEventListener('close', () => { d.remove(); resolve(nilai); });
    if (bisaTutup) d.addEventListener('click', (e) => { if (e.target === d) tutup(); });
    document.body.append(d);
    d.showModal();
  });
}

function konfirmasi({ judul, pesan, teksYa = 'Ya', teksBatal = 'Batal', bahaya = false }) {
  return bukaModal((tutup) => [
    h('h2', null, judul),
    pesan && h('p', null, pesan),
    h('div', { class: 'modal-aksi rata' },
      h('button', { class: 'btn btn-garis', type: 'button', onclick: () => tutup(false) }, teksBatal),
      h('button', { class: 'btn ' + (bahaya ? 'btn-bahaya' : 'btn-utama'), type: 'button', onclick: () => tutup(true) }, teksYa)),
  ]).then((v) => v === true);
}

function info({ judul, pesan, jenis = 'info', teksTombol = 'Mengerti', detail }) {
  const simbol = { gagal: '✕', sukses: '✓', info: 'i' }[jenis];
  return bukaModal((tutup) => [
    h('div', { class: 'modal-ikon ' + jenis, 'aria-hidden': 'true' }, simbol),
    h('h2', null, judul),
    pesan && h('p', null, pesan),
    detail && h('p', { class: 'modal-detail' }, detail),
    h('div', { class: 'modal-aksi kiri' }, h('button', { class: 'btn btn-utama', type: 'button', onclick: () => tutup() }, teksTombol)),
  ]);
}

/**
 * Modal formulir generik untuk tambah/ubah data.
 * fields: [{ nama, label, tipe, opsi:[[nilai,label]], wajib, placeholder, bantuan, penuh, attr }]
 * kirim(data) harus mengembalikan hasil api(). Error 422 ditampilkan per field.
 */
function formModal({ judul, deskripsi, fields, nilai = {}, teksSimpan = 'Simpan', kirim, kelas = 'sedang' }) {
  return bukaModal((tutup) => {
    const pesan = h('div', { class: 'alert alert-merah', role: 'alert', hidden: true });
    const errorEl = {};
    const inputEl = {};

    const grid = h('div', { class: 'grid-form' }, fields.map((f) => {
      const id = 'f-' + f.nama;
      const v = nilai[f.nama] ?? f.awal ?? '';
      let input;
      if (f.tipe === 'textarea') {
        input = h('textarea', { id, name: f.nama, placeholder: f.placeholder, rows: 4 }, v);
      } else if (f.tipe === 'select') {
        input = h('select', { id, name: f.nama }, (f.opsi || []).map(([ov, ol]) => h('option', { value: String(ov), selected: String(ov) === String(v) }, ol)));
      } else if (f.tipe === 'checkbox') {
        input = h('input', { id, name: f.nama, type: 'checkbox', checked: !!v });
      } else {
        input = h('input', { id, name: f.nama, type: f.tipe || 'text', value: String(v), placeholder: f.placeholder, autocomplete: f.autocomplete || 'off' });
      }
      Object.entries(f.attr || {}).forEach(([k, a]) => input.setAttribute(k, a));
      inputEl[f.nama] = input;
      errorEl[f.nama] = h('p', { class: 'field-error', id: id + '-err' });
      input.setAttribute('aria-describedby', id + '-err');

      if (f.tipe === 'checkbox') {
        return h('div', { class: 'field' + (f.penuh ? ' penuh' : '') },
          h('label', { for: id, style: 'display:flex;gap:8px;align-items:center;font-weight:600' }, input, f.label),
          f.bantuan && h('p', { class: 'field-bantuan' }, f.bantuan), errorEl[f.nama]);
      }
      return h('div', { class: 'field' + (f.penuh ? ' penuh' : '') },
        h('label', { for: id, class: f.wajib ? 'wajib' : '' }, f.label),
        input,
        f.bantuan && h('p', { class: 'field-bantuan' }, f.bantuan),
        errorEl[f.nama]);
    }));

    const simpan = h('button', { class: 'btn btn-utama', type: 'submit' }, teksSimpan);
    const form = h('form', { novalidate: true }, pesan, grid,
      h('div', { class: 'modal-aksi' },
        h('button', { class: 'btn btn-garis', type: 'button', onclick: () => tutup() }, 'Batal'),
        simpan));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      pesan.hidden = true;
      Object.values(errorEl).forEach((p) => (p.textContent = ''));
      Object.values(inputEl).forEach((i) => i.removeAttribute('aria-invalid'));

      const data = {};
      fields.forEach((f) => {
        const i = inputEl[f.nama];
        data[f.nama] = f.tipe === 'checkbox' ? i.checked : i.value.trim();
      });

      setMemuat(simpan, true);
      const r = await kirim(data);
      setMemuat(simpan, false);
      if (r.ok) { toast(r.message || 'Tersimpan.', 'sukses'); tutup(r); return; }

      let adaField = false;
      if (r.errors) {
        Object.entries(r.errors).forEach(([k, daftar]) => {
          const nama = k.split('.')[0];
          if (errorEl[nama]) { errorEl[nama].textContent = daftar[0]; inputEl[nama].setAttribute('aria-invalid', 'true'); adaField = true; }
        });
      }
      if (!adaField || !r.errors) { pesan.textContent = r.message; pesan.hidden = false; }
      const salah = form.querySelector('[aria-invalid="true"]');
      if (salah) salah.focus();
    });

    setTimeout(() => { const pertama = form.querySelector('input:not([type=checkbox]),select,textarea'); if (pertama) pertama.focus(); }, 30);
    return [h('h2', null, judul), deskripsi && h('p', null, deskripsi), h('div', { style: 'height:14px' }), form];
  }, { kelas });
}

/* -------------------------------------------------------- tabel & halaman */
/**
 * kolom: [{ judul, kelas, isi: (baris) => Node|string }]
 */
function tabel(kolom, baris, teksKosong = 'Belum ada data.') {
  return h('div', { class: 'tabel-wadah' },
    h('table', { class: 'tabel' },
      h('thead', null, h('tr', null, kolom.map((k) => h('th', { class: k.kelas || '' }, k.judul)))),
      h('tbody', null, baris.length
        ? baris.map((b) => h('tr', null, kolom.map((k) => h('td', { class: k.kelas || '' }, k.isi(b)))))
        : h('tr', { class: 'baris-kosong' }, h('td', { colspan: kolom.length }, teksKosong)))));
}

/** Navigasi halaman untuk respons paginate Laravel. */
function pager(meta, keHalaman) {
  if (!meta || !meta.total) return h('div');
  const hal = meta.current_page, akhir = meta.last_page;
  const tombol = (teks, ke, opsi = {}) => h('button', {
    type: 'button', class: opsi.aktif ? 'aktif' : '', disabled: !!opsi.mati,
    'aria-label': opsi.label, 'aria-current': opsi.aktif ? 'page' : null,
    onclick: () => keHalaman(ke),
  }, teks);

  const nomor = [];
  for (let i = 1; i <= akhir; i++) {
    if (i === 1 || i === akhir || Math.abs(i - hal) <= 1) nomor.push(i);
    else if (nomor[nomor.length - 1] !== '…') nomor.push('…');
  }
  return h('div', { class: 'pager' },
    h('span', { class: 'kecil' }, 'Menampilkan ' + meta.from + '–' + meta.to + ' dari ' + meta.total),
    akhir > 1 && h('div', { class: 'pager-tombol' },
      tombol('←', hal - 1, { mati: hal === 1, label: 'Halaman sebelumnya' }),
      nomor.map((n) => (n === '…' ? h('span', { class: 'kecil', style: 'align-self:center' }, '…') : tombol(n, n, { aktif: n === hal }))),
      tombol('→', hal + 1, { mati: hal === akhir, label: 'Halaman berikutnya' })));
}

function kotakKosong(judul, pesan, aksi) {
  return h('div', { class: 'kosong' }, h('h3', null, judul), pesan && h('p', null, pesan), aksi);
}
function kotakMemuat(tinggi = 120) {
  return h('div', { class: 'skeleton', style: 'height:' + tinggi + 'px', 'aria-label': 'Memuat' });
}
