// Frame 11 — Favorit
mulai(() => {
  $('aksi-kepala').append(tombolKeranjang());
  isi($('daftar'), kotakMemuat(260));
  muat();
  // buku yang di-unfavorit dari modal detail langsung hilang dari daftar
  document.addEventListener('favorit-berubah', muat);
  document.addEventListener('pengajuan-berhasil', muat);
});

async function muat() {
  Favorit.siap = null; // paksa ambil ulang dari server
  const r = await Favorit.muat();
  if (!r.ok) { isi($('daftar'), kotakKosong('Gagal memuat favorit', r.message)); return; }
  isi($('daftar'), r.data.length
    ? gridBuku(r.data)
    : kotakKosong('Belum ada buku favorit', 'Buka detail buku di katalog, lalu tekan "Simpan ke Favorit".',
      h('a', { class: 'btn btn-utama', href: 'katalog.html' }, 'Jelajahi katalog')));
}
