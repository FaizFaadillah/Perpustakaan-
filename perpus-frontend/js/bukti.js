// Bukti Peminjaman: kartu pinjam gaya perpustakaan klasik dengan QR berisi kode pinjam.
// Ditunjukkan anggota di meja layanan; pustakawan memindai QR lalu menyerahkan buku.
// URL: bukti.html?id=<id_peminjaman>
let pewaktuBukti = null;

mulai(async () => {
  const id = Number(paramUrl('id'));
  isi($('bukti'), kotakMemuat(420));
  const r = id ? await api('GET', '/peminjaman/' + id) : { ok: false, message: 'Bukti tidak ditemukan.' };
  if (!r.ok) {
    isi($('bukti'), kotakKosong('Bukti tidak ditemukan', r.message, h('a', { class: 'btn btn-utama', href: 'pinjaman.html' }, 'Kembali ke Pinjaman')));
    return;
  }
  gambarBukti(r.data);
});

function gambarBukti(t) {
  const buku = t.detail.map((d) => d.buku).filter(Boolean);
  const siap = t.status === 'siap_diambil';
  const nama = t.anggota?.pengguna?.nama || Sesi.nama();
  const baris = (label, nilai, kelas = '') => h('div', { class: 'kp-baris ' + kelas }, h('span', null, label), h('em', null, nilai));

  const peringatan = siap ? null : h('div', { class: 'ak-info bukti-tidak-berlaku', role: 'status' }, ikon('info', 16),
    h('span', null, h('strong', null, 'Bukti tidak berlaku. '), 'Status transaksi ini ' + (STATUS[t.status]?.[0] || t.status).toLowerCase() + '.'));

  isi($('bukti'),
    peringatan,
    h('article', { class: 'kartu-pinjam' + (siap ? '' : ' tidak-berlaku'), 'aria-label': 'Kartu pinjam ' + t.kode_pinjam },
      h('header', { class: 'kp-kepala' },
        h('span', null, 'Ruang Baca'),
        h('strong', null, 'Kartu Pinjam'),
        h('span', null, 'No. ' + t.kode_pinjam)),
      h('div', { class: 'kp-badan' },
        h('div', null,
          baris('Peminjam', nama),
          baris('No. anggota', t.anggota?.nomor_anggota || '-'),
          ...buku.map((b, i) => baris('Buku ' + (i + 1), b.judul + ' — rak ' + (b.lokasi_rak || '-'))),
          baris('Disetujui oleh', t.petugas?.nama || '-'),
          baris('Ambil sebelum', t.batas_ambil ? tanggalWaktu(t.batas_ambil) : '-'),
          baris('Diserahkan', t.diserahkan_pada ? tanggalWaktu(t.diserahkan_pada) : '', t.diserahkan_pada ? '' : 'kp-belum')),
        h('div', { class: 'kp-samping' },
          qrKode(t.kode_pinjam, 168),
          h('strong', { class: 'kp-kode' }, t.kode_pinjam),
          siap ? h('span', { class: 'kp-sisa' }, ikon('jam', 14), 'Sisa ', h('span', { class: 'hitung-mundur', dataset: { batas: t.batas_ambil } }, '--:--:--'))
            : badgeStatus(t.status),
          h('span', { class: 'kp-stempel' }, siap ? 'DISETUJUI' : (STATUS[t.status]?.[0] || '').toUpperCase()))),
      h('p', { class: 'kp-kaki' }, 'Tunjukkan kartu ini di meja layanan lt. 1 · QR hanya berlaku satu kali · bawa KTM')),
    h('div', { class: 'aksi-bukti no-print' },
      h('a', { class: 'btn btn-garis', href: 'pinjaman.html?tab=' + t.status }, ikon('kiri', 16), 'Kembali'),
      h('button', { type: 'button', class: 'btn btn-utama', onclick: () => window.print() }, ikon('cetak', 16), 'Cetak / Simpan PDF')));

  if (siap) {
    const perbarui = () => {
      const el = document.querySelector('[data-batas]');
      const sisa = keDate(el.dataset.batas) - Date.now();
      el.textContent = durasi(sisa);
      if (sisa <= 0) { clearInterval(pewaktuBukti); setTimeout(() => location.reload(), 1500); }
    };
    perbarui();
    pewaktuBukti = setInterval(perbarui, 1000);
  }
}
