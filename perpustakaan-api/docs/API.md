# Dokumentasi API — Sistem Informasi Perpustakaan

Dokumen ini untuk anggota tim yang mengerjakan **frontend**. Semua alamat diawali
`http://127.0.0.1:8000/api` (saat backend dijalankan dengan `php artisan serve`).

## Aturan umum

**Header setiap request**

```
Accept: application/json
Content-Type: application/json
Authorization: Bearer <token>      ← semua endpoint kecuali /login
```

**Format respons** — selalu sama:

```json
{ "status": true,  "message": "Berhasil", "data": { ... } }
{ "status": false, "message": "Alasan gagal", "errors": { "email": ["email wajib diisi."] } }
```

`errors` hanya muncul bila ada kesalahan isian form (kode 422), dikelompokkan per nama field,
jadi bisa langsung ditampilkan di bawah input yang salah.

**Kode status HTTP**

| Kode | Arti | Yang sebaiknya dilakukan frontend |
|---|---|---|
| 200 / 201 | Berhasil / data baru dibuat | Tampilkan `message` sebagai notifikasi sukses |
| 401 | Belum login / token tidak berlaku | Hapus token, arahkan ke halaman login |
| 403 | Peran tidak boleh mengakses | Sembunyikan menu itu untuk peran tersebut |
| 404 | Data tidak ditemukan | Tampilkan pesan |
| 409 | Data masih berelasi (mis. hapus kategori yang masih dipakai buku) | Tampilkan `message` |
| 422 | Validasi / aturan bisnis gagal | Tampilkan `message` dan `errors` |
| 429 | Terlalu banyak percobaan login (maks 10 per menit) | Minta pengguna menunggu |

**Daftar berhalaman.** Endpoint daftar (katalog, buku, anggota, pengguna, riwayat, denda)
mengembalikan `data` berbentuk:

```json
{ "current_page": 1, "data": [ ... ], "last_page": 3, "per_page": 10, "total": 25, ... }
```

Pakai `?page=2` untuk halaman berikutnya dan `?per_page=20` untuk mengubah jumlah per halaman (maks 100).

**Format tanggal:** `YYYY-MM-DD`, tanggal + jam: `YYYY-MM-DD HH:MM:SS` (WIB).

## Contoh pemakaian dengan `fetch`

```js
const API = 'http://127.0.0.1:8000/api';

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + (localStorage.getItem('token') || ''),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (res.status === 401) { localStorage.clear(); location.href = 'login.html'; }
  return { ok: res.ok, code: res.status, ...json };
}

// login
const r = await api('POST', '/login', { email, password });
if (r.ok) {
  localStorage.setItem('token', r.data.token);
  localStorage.setItem('peran', r.data.pengguna.peran);
  location.href = r.data.halaman_awal === 'katalog' ? 'katalog.html' : 'dashboard.html';
} else {
  alert(r.message);
}

// ajukan peminjaman (anggota)
const p = await api('POST', '/pengajuan', { buku_ids: [3, 7] });
```

---

## 1. Autentikasi (F-01, F-14)

| Method | Alamat | Akses | Body | Keterangan |
|---|---|---|---|---|
| POST | `/login` | publik | `email`, `password` | Mengembalikan `token`, `pengguna` (id, nama, email, peran, data anggota bila anggota) dan `halaman_awal` (`dashboard` / `katalog`) |
| POST | `/logout` | semua | – | Token saat ini dihapus |
| GET | `/profil` | semua | – | Data akun yang sedang login |
| PUT | `/profil/password` | semua | `password_lama`, `password_baru`, `password_baru_confirmation` | Minimal 8 karakter |

Akun awal: `admin@perpus.test` dan `pustakawan@perpus.test`, password `password123`.

## 2. Katalog & pencarian (F-10) — semua peran

| Method | Alamat | Query | Keterangan |
|---|---|---|---|
| GET | `/katalog` | `q` (judul/penulis), `kategori_id`, `tersedia=1`, `urut` (`judul` default / `terbaru`), `page` | Hanya buku aktif. Field: kode_buku, judul, penulis, `sinopsis`, penerbit, tahun_terbit, `stok_tersedia`, lokasi_rak, kategori. Bila kosong, `message` = "Buku tidak ditemukan." |
| GET | `/katalog/{id_buku}` | – | Detail satu buku |
| GET | `/kategori` | `q` | Daftar kategori (untuk dropdown filter) + `buku_count` |

Tombol "Ajukan" sebaiknya dinonaktifkan bila `stok_tersedia` = 0.

## 3. Pengajuan oleh anggota (F-06) — peran **anggota**

| Method | Alamat | Body | Keterangan |
|---|---|---|---|
| POST | `/pengajuan` | `{ "buku_ids": [1, 2] }` | 1–3 buku. Berhasil → 201, status `menunggu_konfirmasi`, berisi `kode_pinjam` dan `batas_konfirmasi` (24 jam) |
| POST | `/peminjaman/{id}/batalkan` | – | Hanya selama status masih `menunggu_konfirmasi` (BR-12) |
| POST | `/peminjaman/{id}/perpanjang` | – | +7 hari, sekali saja, tidak boleh sudah terlambat (BR-08). Juga bisa oleh pustakawan |

### Favorit — peran **anggota** (storyboard Ruang Baca, Frame 06 & 11)

| Method | Alamat | Keterangan |
|---|---|---|
| GET | `/favorit` | Daftar buku favorit (hanya buku aktif, tidak berhalaman), terbaru disimpan di atas. Field sama dengan katalog |
| POST | `/favorit/{id_buku}` | Simpan ke Favorit (201). Aman dipanggil ulang. 404 bila buku tidak ada/nonaktif |
| DELETE | `/favorit/{id_buku}` | Hapus dari Favorit |

Favorit tidak memengaruhi stok dan tidak termasuk kuota 3 buku.

Pengajuan ditolak (422) dengan `message` yang menjelaskan alasannya bila: anggota nonaktif (BR-07),
punya denda belum lunas atau pinjaman terlambat (BR-04), total buku dipinjam + menunggu + baru lebih
dari 3 (BR-01), stok tersedia habis (BR-05), atau judul yang sama sedang dipinjam/diajukan.

## 4. Riwayat & status (F-11) — semua peran

| Method | Alamat | Query | Keterangan |
|---|---|---|---|
| GET | `/peminjaman` | `status`, `q` (kode pinjam / nama / nomor anggota), `dari`, `sampai`, `terlambat=1`, `urut=terlama`, `page` | Admin & pustakawan: semua data. Anggota: otomatis hanya miliknya |
| GET | `/peminjaman/{id}` | – | Detail satu transaksi — dipakai juga sebagai **bukti peminjaman / pengembalian** |

Nilai `status`: `menunggu_konfirmasi`, `dipinjam`, `selesai`, `ditolak`, `dibatalkan`, `kedaluwarsa`.

Setiap transaksi berisi kolom hitungan yang siap ditampilkan:

| Field | Isi |
|---|---|
| `batas_konfirmasi` | Batas waktu pustakawan mengonfirmasi (hanya untuk status menunggu) |
| `terlambat`, `hari_terlambat` | Untuk status dipinjam yang sudah lewat jatuh tempo |
| `estimasi_denda` | Denda bila dikembalikan hari ini |
| `anggota.pengguna.nama`, `anggota.nomor_anggota` | Data peminjam |
| `petugas.nama` | Pustakawan yang mengonfirmasi |
| `detail[].buku` | Daftar buku (kode, judul, penulis, lokasi rak) |
| `pengembalian` | Tanggal kembali, hari terlambat, denda, status denda (bila sudah selesai) |

Contoh pemakaian halaman pustakawan:
- Daftar Pengajuan → `GET /peminjaman?status=menunggu_konfirmasi&urut=terlama`
- Daftar Peminjaman Aktif → `GET /peminjaman?status=dipinjam`
- Yang terlambat saja → `GET /peminjaman?terlambat=1`

## 5. Konfirmasi peminjaman (F-07) — peran **pustakawan**

| Method | Alamat | Body | Keterangan |
|---|---|---|---|
| POST | `/peminjaman/{id}/setujui` | – | Buku diserahkan: status `dipinjam`, jatuh tempo = hari ini + 7, stok fisik berkurang |
| POST | `/peminjaman/{id}/tolak` | `alasan_penolakan` (wajib) | Status `ditolak`, stok tersedia dikembalikan |

Saat **setujui**, data anggota divalidasi ulang. Bila gagal, respons 422 berisi
`saran_alasan_penolakan` — frontend bisa langsung mengisikannya ke form tolak.
Pengajuan yang lewat 24 jam otomatis menjadi `kedaluwarsa` (BR-13) dan tidak bisa disetujui.

## 6. Pengembalian & denda (F-08, F-09) — peran **pustakawan**

| Method | Alamat | Body / Query | Keterangan |
|---|---|---|---|
| GET | `/peminjaman/{id}/cek-pengembalian` | – | Pratinjau sebelum konfirmasi: `rincian_denda` berisi `hari_terlambat`, `jumlah_buku`, `denda` |
| POST | `/peminjaman/{id}/kembalikan` | `bayar_denda`: `true`/`false` | Semua buku dikembalikan sekaligus (BR-14). Denda Rp0 → otomatis lunas |
| GET | `/denda` | `status_denda` (`lunas`/`belum_lunas`), `q` | Daftar transaksi berdenda (> Rp0) |
| POST | `/denda/{id_pengembalian}/lunasi` | – | Ubah status denda menjadi lunas |

Rumus: **denda = hari terlambat × jumlah buku × Rp1.000** (BR-03).

## 7. Master data — **admin & pustakawan**

### Kategori (F-03)
| Method | Alamat | Body |
|---|---|---|
| POST | `/kategori` | `nama_kategori` |
| PUT | `/kategori/{id}` | `nama_kategori` |
| DELETE | `/kategori/{id}` | – (409 bila masih dipakai buku) |

### Buku (F-04)
| Method | Alamat | Body / Query | Keterangan |
|---|---|---|---|
| GET | `/buku` | `q`, `kategori_id`, `status` | Semua buku termasuk nonaktif, lengkap dengan stok_fisik & stok_tersedia |
| GET | `/buku/{id}` | – | + `sedang_dipinjam`, `dicadangkan` |
| POST | `/buku` | `kode_buku`, `kategori_id`, `judul`, `penulis`, `sinopsis`? (maks 2000), `penerbit`?, `tahun_terbit`?, `lokasi_rak`?, `stok` | stok_fisik = stok_tersedia = `stok` |
| PUT | `/buku/{id}` | sama seperti POST, tetapi `stok_fisik` menggantikan `stok` | Selisih stok fisik ikut diterapkan ke stok tersedia |
| DELETE | `/buku/{id}` | – | Bila sudah punya riwayat transaksi → **dinonaktifkan**, bukan dihapus (BR-09) |
| PATCH | `/buku/{id}/status` | `status`: `aktif`/`nonaktif` | Aktifkan kembali / nonaktifkan |

### Anggota (F-05)
| Method | Alamat | Body / Query | Keterangan |
|---|---|---|---|
| GET | `/anggota` | `q` (nama/email/nomor), `status` | |
| GET | `/anggota/{id}` | – | + `ringkasan` (pinjaman aktif, pengajuan menunggu, total transaksi, denda belum lunas) |
| POST | `/anggota` | `nama`, `email`, `password`, `nomor_anggota`?, `alamat`?, `no_hp`?, `tanggal_daftar`?, `status`? | Membuat akun login + data anggota sekaligus. Nomor kosong → otomatis `AGT20260001` |
| PUT | `/anggota/{id}` | `nama`, `email`, `nomor_anggota`, `status`, `alamat`?, `no_hp`?, `password`? | Kirim **seluruh** isian form. Password dikosongkan = tidak diganti |
| DELETE | `/anggota/{id}` | – | 409 bila sudah pernah meminjam (ubah status menjadi nonaktif) |

## 8. Pengguna (F-02) — khusus **admin**

| Method | Alamat | Body | Keterangan |
|---|---|---|---|
| GET | `/pengguna` | `q`, `peran` | Semua akun |
| GET | `/pengguna/{id}` | – | |
| POST | `/pengguna` | `nama`, `email`, `password`, `peran` (`admin`/`pustakawan`) | Akun anggota dibuat lewat `/anggota` |
| PUT | `/pengguna/{id}` | `nama`, `email`, `peran`, `password`? | |
| DELETE | `/pengguna/{id}` | – | Tidak bisa menghapus diri sendiri atau pustakawan yang sudah memproses transaksi |

## 9. Dashboard & laporan (F-12, F-13)

| Method | Alamat | Akses | Query | Isi |
|---|---|---|---|---|
| GET | `/dashboard` | admin, pustakawan | – | Jumlah judul & eksemplar, anggota, pengajuan menunggu, pinjaman aktif & terlambat, denda belum lunas, 5 pengajuan terlama |
| GET | `/laporan/peminjaman` | admin, pustakawan | `dari`, `sampai`, `status` | Ringkasan per status + daftar lengkap |
| GET | `/laporan/denda` | admin, pustakawan | `dari`, `sampai`, `status_denda` | Total lunas / belum lunas + daftar |
| GET | `/laporan/stok` | **admin** | `kategori_id`, `status` | Stok fisik, tersedia, dicadangkan, dipinjam per buku |
| GET | `/laporan/buku-terpopuler` | **admin** | `dari`, `sampai`, `limit` | Buku paling sering dipinjam |

Periode default laporan adalah bulan berjalan. Data laporan tidak berhalaman supaya bisa langsung
dicetak; untuk tombol **Cetak** cukup pakai `window.print()` dengan CSS `@media print`.

## 10. Fitur Akademia: siap diambil, meja layanan, ulasan, notifikasi

Jalankan dulu `database/sql/patch_akademia.sql` (aman diulang) untuk database lama.

**Alur status baru:** `menunggu_konfirmasi` → **`siap_diambil`** → `dipinjam` → `selesai`.
`siap_diambil` yang tidak diambil sebelum `batas_ambil` (24 jam) otomatis menjadi `kedaluwarsa` dan stoknya dilepas.

| Method & path | Peran | Keterangan |
|---|---|---|
| `POST /peminjaman/{id}/setujui` | pustakawan | Sekarang mengubah status menjadi `siap_diambil` + `batas_ambil`; anggota dapat notifikasi & bukti QR. Stok fisik belum berkurang. |
| `GET /peminjaman/kode/{kode}` | pustakawan | Cari transaksi dari hasil scan QR / ketik kode (huruf besar-kecil bebas). 404 bila tidak ada. |
| `POST /peminjaman/{id}/serahkan` | pustakawan | Buku diserahkan: status `dipinjam`, `tanggal_pinjam` hari ini, jatuh tempo +7 hari, `stok_fisik` −1. Hanya untuk `siap_diambil` (QR sekali pakai). |
| `POST /peminjaman-langsung` `{anggota_id, buku_ids}` | pustakawan | Anggota datang langsung. Aturan sama dengan pengajuan; langsung `dipinjam`, stok tersedia & fisik −1. |
| `GET /katalog/{buku}/ulasan` | semua | `{rata_rata, jumlah, sebaran{5..1}, daftar[], boleh_ulas, ulasan_saya}` |
| `POST /katalog/{buku}/ulasan` `{bintang 1–5, komentar?}` | anggota | Simpan/ubah ulasan. 403 bila belum pernah meminjam & mengembalikan buku tersebut. |
| `DELETE /katalog/{buku}/ulasan` | anggota | Hapus ulasan sendiri. |
| `GET /notifikasi` | semua | `{belum_dibaca, daftar[]}` (30 terbaru). Sekaligus membuat pengingat jatuh tempo/terlambat untuk anggota. |
| `POST /notifikasi/{id}/baca` · `POST /notifikasi/baca-semua` | semua | Tandai dibaca. |

Jenis notifikasi: `siap`, `ditolak`, `kedaluwarsa`, `jatuh_tempo` (H-1 & hari H), `terlambat`, `denda` (saat kena denda + pengingat harian selama belum lunas), `lunas` (denda dibayar), `ulasan`, `info`. Pengingat dibuat saat anggota membuka aplikasi (tanpa cron), maks. 1× per hari.

Tambahan pada respons lama:
- `GET /katalog` & `GET /katalog/{id}`: `rating_rata`, `jumlah_ulasan`; detail juga `serupa` (≤6 buku kategori sama).
- `GET /profil` (anggota): `ringkasan` berisi `buku_dibaca, sedang_dipinjam, siap_diambil, menunggu, selesai, ulasan, favorit, denda_belum_lunas, kategori_favorit[], aktivitas[]`.
- `GET /dashboard`: `peminjaman.siap_diambil`. Laporan stok: `dicadangkan` = menunggu + siap diambil.
- Kuota 3 buku (BR-01) menghitung menunggu + siap diambil + dipinjam.

## Ringkasan hak akses per menu

| Menu | Admin | Pustakawan | Anggota |
|---|:-:|:-:|:-:|
| Katalog, riwayat, profil, ubah password | ✓ | ✓ | ✓ (riwayat pribadi) |
| Dashboard, kategori, buku, anggota, laporan peminjaman & denda | ✓ | ✓ | |
| Pengguna, laporan stok & terpopuler | ✓ | | |
| Setujui/tolak, meja layanan (scan & serahkan, pinjam langsung), pengembalian, denda | | ✓ | |
| Ajukan & batalkan pengajuan, favorit, bukti QR, rating & ulasan | | | ✓ |
| Notifikasi | ✓ | ✓ | ✓ |
| Perpanjang | | ✓ | ✓ |
