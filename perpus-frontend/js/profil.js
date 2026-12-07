// Profil (semua peran): identitas, statistik, kartu anggota ber-QR, aktivitas, kategori favorit; tab Keamanan.
const FIELD_PASSWORD = ['password_lama', 'password_baru', 'password_baru_confirmation'];

mulai(() => {
  isi($('panel-ringkasan'), kotakMemuat(260));
  muatProfil();
  $('form-password').addEventListener('submit', simpanPassword);
  $('password_baru').addEventListener('input', ukurKekuatan);
  $('tombol-keluar').addEventListener('click', keluarAkun);
  $('info-perangkat').textContent = (navigator.userAgentData?.platform || navigator.platform || 'Browser') + ' · sekarang';
  ['ringkasan', 'keamanan'].forEach((t) => $('tab-' + t).addEventListener('click', (e) => { e.preventDefault(); pilihTab(t); }));
  if (location.hash === '#keamanan') pilihTab('keamanan');
});

function pilihTab(t) {
  ['ringkasan', 'keamanan'].forEach((x) => {
    $('tab-' + x).classList.toggle('aktif', x === t);
    $('tab-' + x).setAttribute('aria-selected', String(x === t));
    $('panel-' + x).hidden = x !== t;
  });
  history.replaceState(null, '', '#' + t);
}

function ukurKekuatan() {
  const v = $('password_baru').value;
  const skor = [v.length >= 8, v.length >= 12, /[A-Z]/.test(v) && /[a-z]/.test(v), /\d/.test(v), /[^A-Za-z0-9]/.test(v)].filter(Boolean).length;
  const [label, warna] = !v ? ['Minimal 8 karakter dan berbeda dari password lama.', ''] : skor <= 2 ? ['Lemah', 'var(--merah)'] : skor <= 3 ? ['Cukup', 'var(--oranye)'] : ['Kuat', 'var(--hijau)'];
  $('kekuatan-isi').style.width = (v ? skor * 20 : 0) + '%';
  $('kekuatan-isi').style.background = warna;
  $('kekuatan-teks').textContent = v ? 'Kekuatan password: ' + label : label;
}

const PERAN = { anggota: 'Anggota', pustakawan: 'Pustakawan', admin: 'Administrator' };

async function muatProfil() {
  const r = await api('GET', '/profil');
  if (!r.ok) { isi($('panel-ringkasan'), kotakKosong('Gagal memuat profil', r.message)); return; }
  const p = r.data, a = p.anggota;
  const aktif = !a || a.status === 'aktif';

  isi($('pf-kepala'),
    h('div', { class: 'pf-sampul', 'aria-hidden': 'true' }),
    h('div', { class: 'pf-identitas' },
      h('span', { class: 'pf-avatar', 'aria-hidden': 'true' }, inisial(p.nama)),
      h('div', null,
        h('h2', null, p.nama),
        h('p', null, [PERAN[p.peran] || p.peran, a ? a.nomor_anggota : null, p.email].filter(Boolean).join(' · ')),
        h('p', null, h('span', { class: 'badge ' + (aktif ? 'badge-hijau' : 'badge-merah') }, aktif ? 'Aktif' : 'Nonaktif'),
          a ? h('span', { class: 'kecil' }, '  Anggota sejak ' + tanggal(a.tanggal_daftar)) : null))));

  const baris = (label, nilai) => h('div', null, h('dt', null, label), h('dd', null, nilai || '-'));
  const dataDiri = h('section', { class: 'kartu' }, h('h2', { class: 'kartu-judul' }, 'Data diri'),
    h('dl', { class: 'daftar-profil' },
      a ? baris('Nomor anggota', a.nomor_anggota) : null,
      baris('Nama', p.nama), baris('Email', p.email),
      a ? baris('No. HP', a.no_hp) : baris('Peran', PERAN[p.peran]),
      a ? baris('Alamat', a.alamat) : null),
    h('p', { class: 'kecil', style: 'margin-top:10px' }, 'Perubahan data diri dilakukan oleh petugas perpustakaan.'));

  if (!a || !p.ringkasan) { isi($('panel-ringkasan'), dataDiri); return; }

  const rk = p.ringkasan;
  const stat = [['Buku dibaca', rk.buku_dibaca, 'sepanjang waktu'], ['Sedang dipinjam', rk.sedang_dipinjam, 'transaksi'], ['Siap diambil', rk.siap_diambil, 'di meja layanan'],
    ['Ulasan ditulis', rk.ulasan, 'buku'], ['Denda', rupiah(rk.denda_belum_lunas), rk.denda_belum_lunas ? 'belum lunas' : 'tidak ada']];
  const maksKat = Math.max(1, ...rk.kategori_favorit.map((k) => k.jumlah));

  isi($('panel-ringkasan'),
    h('div', { class: 'pf-statistik' }, stat.map(([l, n, k], i) => h('div', { class: 'statistik' + (i === 4 && rk.denda_belum_lunas ? ' peringatan' : '') },
      h('span', { class: 'label-stat' }, l), h('span', { class: 'nilai' }, String(n)), h('span', { class: 'ket' }, k)))),
    h('div', { class: 'pf-grid' },
      h('div', { class: 'pf-samping' },
        h('section', { class: 'kartu' }, h('h2', { class: 'kartu-judul' }, 'Aktivitas terakhir'),
          rk.aktivitas.length
            ? h('ol', { class: 'garis-waktu' }, rk.aktivitas.map((x) => {
              const [label, warna] = STATUS[x.status] || [x.status, 'abu'];
              return h('li', null, h('span', { class: 'notif-ikon ' + ({ hijau: 'hijau', oranye: 'oranye', merah: 'merah' }[warna] || 'biru') }, ikon(x.status === 'siap_diambil' ? 'scan' : 'pinjaman', 15)),
                h('div', null, h('strong', null, label + ' · ' + x.kode_pinjam), h('span', { class: 'kecil' }, x.buku), h('span', { class: 'kecil' }, tanggalWaktu(x.tanggal))));
            }))
            : h('p', { class: 'kecil' }, 'Belum ada aktivitas peminjaman.')),
        dataDiri),
      h('aside', { class: 'pf-samping' },
        h('section', { class: 'kartu-anggota', 'aria-label': 'Kartu anggota digital' },
          h('div', { class: 'ka-atas' }, h('span', { class: 'merek' }, ikon('buku', 16), 'Ruang Baca'), h('span', null, 'KARTU ANGGOTA')),
          h('div', { class: 'ka-isi' },
            h('div', null, h('span', { class: 'kecil' }, 'Nama'), h('strong', null, p.nama), h('span', { class: 'kecil' }, a.nomor_anggota)),
            h('div', { class: 'ka-kanan' }, h('span', { class: 'kecil' }, 'Anggota sejak'), h('strong', null, tanggal(a.tanggal_daftar))))),
        h('section', { class: 'kartu' }, h('h2', { class: 'kartu-judul' }, 'Kategori favorit'),
          rk.kategori_favorit.length
            ? rk.kategori_favorit.map((k) => h('div', { class: 'bar-kategori' }, h('span', null, k.nama_kategori),
              h('span', { class: 'jalur' }, h('span', { class: 'isi', style: 'width:' + Math.round((k.jumlah / maksKat) * 100) + '%' })), h('span', { class: 'kecil' }, k.jumlah + '×')))
            : h('p', { class: 'kecil' }, 'Muncul setelah kamu meminjam buku.')))));
}

async function simpanPassword(e) {
  e.preventDefault();
  $('pesan').hidden = true;
  FIELD_PASSWORD.forEach((f) => { $('err-' + f).textContent = ''; $(f).removeAttribute('aria-invalid'); });

  const data = Object.fromEntries(FIELD_PASSWORD.map((f) => [f, $(f).value]));
  let kosong = false;
  FIELD_PASSWORD.forEach((f) => { if (!data[f]) { $('err-' + f).textContent = 'Wajib diisi.'; $(f).setAttribute('aria-invalid', 'true'); kosong = true; } });
  if (!kosong && data.password_baru !== data.password_baru_confirmation) {
    $('err-password_baru_confirmation').textContent = 'Konfirmasi password tidak sama.';
    $('password_baru_confirmation').setAttribute('aria-invalid', 'true');
    kosong = true;
  }
  if (kosong) { $('form-password').querySelector('[aria-invalid="true"]').focus(); return; }

  setMemuat($('simpan'), true);
  const r = await api('PUT', '/profil/password', data);
  setMemuat($('simpan'), false);

  if (r.ok) {
    $('form-password').reset();
    toast(r.message || 'Password berhasil diubah.', 'sukses');
    return;
  }
  if (r.errors) {
    Object.entries(r.errors).forEach(([f, pesan]) => {
      if ($('err-' + f)) { $('err-' + f).textContent = pesan[0]; $(f).setAttribute('aria-invalid', 'true'); }
    });
    const salah = $('form-password').querySelector('[aria-invalid="true"]');
    if (salah) salah.focus();
  } else {
    $('pesan').textContent = r.message;
    $('pesan').hidden = false;
  }
}
