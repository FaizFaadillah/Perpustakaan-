// Frame 04 Katalog · 05 Keranjang · 06 Detail (modal) · 07 Gagal · 08 Berhasil
// Parameter URL yang didukung: ?q=  ?kategori=<id>  ?urut=terbaru|judul  ?buku=<id> (langsung buka detail)
const state = {
  page: 1,
  q: paramUrl('q') || '',
  kategori: paramUrl('kategori') || '',
  urut: paramUrl('urut') === 'judul' ? 'judul' : 'terbaru',
  tersedia: false,
};
let nomorMuat = 0; // penanda permintaan terakhir (dideklarasikan sebelum mulai dipanggil)

mulai(() => {
  $('aksi-kepala').append(tombolKeranjang());
  $('q').value = state.q;
  $('urut').value = state.urut;

  $('q').addEventListener('input', tunda(() => { state.q = $('q').value.trim(); state.page = 1; muatKatalog(); }));
  $('urut').addEventListener('change', () => { state.urut = $('urut').value; state.page = 1; muatKatalog(); });
  $('tersedia').addEventListener('change', (e) => { state.tersedia = e.target.checked; state.page = 1; muatKatalog(); });
  document.addEventListener('pengajuan-berhasil', muatKatalog);

  muatKategori();
  muatKatalog();
  if (paramUrl('buku')) bukaDetailBuku(Number(paramUrl('buku')));
});

async function muatKategori() {
  const r = await api('GET', '/kategori');
  const daftar = [{ id_kategori: '', nama_kategori: 'Semua' }, ...(r.ok ? r.data.filter((k) => k.buku_count > 0) : [])];
  isi($('chip'), daftar.map((k) => h('button', {
    type: 'button', class: 'chip', dataset: { id: String(k.id_kategori) },
    onclick: () => { state.kategori = String(k.id_kategori); state.page = 1; tandaiChip(); muatKatalog(); },
  }, k.nama_kategori)));
  tandaiChip();
}

function tandaiChip() {
  $('chip').querySelectorAll('.chip').forEach((c) => {
    const aktif = c.dataset.id === state.kategori;
    c.classList.toggle('aktif', aktif);
    c.setAttribute('aria-pressed', String(aktif));
  });
}

async function muatKatalog() {
  const nomor = ++nomorMuat; // abaikan respons lama bila pengguna mengetik cepat
  if (!$('daftar').firstChild) isi($('daftar'), kotakMemuat(260));
  const r = await api('GET', '/katalog' + qs({
    page: state.page, per_page: 18, q: state.q, kategori_id: state.kategori,
    urut: state.urut, tersedia: state.tersedia ? 1 : '',
  }));
  if (nomor !== nomorMuat) return;

  if (!r.ok) {
    isi($('daftar'), kotakKosong('Katalog gagal dimuat', r.message));
    isi($('halaman'));
    $('info-hasil').textContent = '';
    return;
  }

  const { data, total } = r.data;
  $('info-hasil').textContent = total ? total + ' buku ditemukan' : '';
  isi($('daftar'), data.length
    ? gridBuku(data)
    : kotakKosong('Buku tidak ditemukan', 'Coba kata kunci lain atau pilih kategori "Semua".'));
  isi($('halaman'), pager(r.data, (ke) => { state.page = ke; muatKatalog(); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
}
