-- =====================================================================
-- DATABASE: db_perpustakaan
-- Sistem Informasi Perpustakaan Berbasis Web (UAS Praktikum Pemrograman)
-- Sesuai ERD (7 tabel): pengguna, anggota, kategori, buku,
--                       peminjaman, detail_peminjaman, pengembalian
-- VERSI BERSIH: tanpa data contoh (hanya 2 akun staf untuk login pertama)
-- VERSI LARAVEL: + tabel personal_access_tokens (token login Sanctum)
--               + buku.sinopsis dan tabel favorit (storyboard "Ruang Baca")
--               Data contoh buku & akun anggota demo: jalankan patch_ruang_baca.sql
--               + hash password diubah dari $2b$ ke $2y$ agar diterima Laravel
-- Cara pakai: phpMyAdmin -> tab "Import" -> pilih file ini -> Go
-- =====================================================================

DROP DATABASE IF EXISTS db_perpustakaan;
CREATE DATABASE db_perpustakaan
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_general_ci;
USE db_perpustakaan;

-- ---------------------------------------------------------------------
-- 1. PENGGUNA  (akun login: admin, pustakawan, anggota)
--    Nama hanya disimpan di sini agar tidak dobel dengan tabel anggota
-- ---------------------------------------------------------------------
CREATE TABLE pengguna (
  id_pengguna INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nama        VARCHAR(100) NOT NULL,
  email       VARCHAR(100) NOT NULL,
  password    VARCHAR(255) NOT NULL COMMENT 'hash dari password_hash(), bukan teks asli',
  peran       ENUM('admin','pustakawan','anggota') NOT NULL,
  PRIMARY KEY (id_pengguna),
  UNIQUE KEY uq_pengguna_email (email)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. ANGGOTA  (relasi 1:1 dengan pengguna)
-- ---------------------------------------------------------------------
CREATE TABLE anggota (
  id_anggota     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  pengguna_id    INT UNSIGNED NOT NULL,
  nomor_anggota  VARCHAR(20)  NOT NULL,
  alamat         TEXT,
  no_hp          VARCHAR(15),
  tanggal_daftar DATE NOT NULL,
  status         ENUM('aktif','nonaktif') NOT NULL DEFAULT 'aktif',
  PRIMARY KEY (id_anggota),
  UNIQUE KEY uq_anggota_pengguna (pengguna_id),   -- menjamin relasi 1:1
  UNIQUE KEY uq_anggota_nomor (nomor_anggota),
  CONSTRAINT fk_anggota_pengguna FOREIGN KEY (pengguna_id)
    REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. KATEGORI
-- ---------------------------------------------------------------------
CREATE TABLE kategori (
  id_kategori   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nama_kategori VARCHAR(100) NOT NULL,
  PRIMARY KEY (id_kategori),
  UNIQUE KEY uq_kategori_nama (nama_kategori)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. BUKU  (stok dua tingkat: stok_fisik & stok_tersedia)
--    status 'nonaktif' dipakai untuk "hapus" buku yang punya riwayat (BR-09)
-- ---------------------------------------------------------------------
CREATE TABLE buku (
  id_buku       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kode_buku     VARCHAR(20)  NOT NULL,
  kategori_id   INT UNSIGNED NOT NULL,
  judul         VARCHAR(200) NOT NULL,
  penulis       VARCHAR(100) NOT NULL,
  sinopsis      TEXT NULL COMMENT 'ringkasan isi, tampil di detail buku',
  penerbit      VARCHAR(100),
  tahun_terbit  YEAR,
  stok_fisik    INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'buku yang benar-benar ada di rak',
  stok_tersedia INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'buku yang masih bisa diajukan',
  lokasi_rak    VARCHAR(20),
  status        ENUM('aktif','nonaktif') NOT NULL DEFAULT 'aktif',
  PRIMARY KEY (id_buku),
  UNIQUE KEY uq_buku_kode (kode_buku),
  KEY idx_buku_judul (judul),
  KEY idx_buku_penulis (penulis),
  CONSTRAINT fk_buku_kategori FOREIGN KEY (kategori_id)
    REFERENCES kategori (id_kategori)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_stok CHECK (stok_tersedia <= stok_fisik)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. PEMINJAMAN  (1 transaksi = 1 pengajuan, bisa berisi 1-3 buku)
--    petugas_id boleh NULL selama status masih 'menunggu_konfirmasi'
--    tanggal_pengajuan bertipe DATETIME (dipakai cek kedaluwarsa 24 jam)
-- ---------------------------------------------------------------------
CREATE TABLE peminjaman (
  id_peminjaman       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  kode_pinjam         VARCHAR(20)  NOT NULL COMMENT 'kode pengajuan yang diterima anggota',
  anggota_id          INT UNSIGNED NOT NULL,
  petugas_id          INT UNSIGNED NULL,
  tanggal_pengajuan   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  batas_ambil         DATETIME NULL COMMENT 'batas anggota mengambil buku (siap_diambil)',
  diserahkan_pada     DATETIME NULL COMMENT 'waktu buku diserahkan di meja layanan',
  tanggal_pinjam      DATE NULL,
  tanggal_jatuh_tempo DATE NULL,
  status              ENUM('menunggu_konfirmasi','siap_diambil','dipinjam','selesai',
                           'ditolak','dibatalkan','kedaluwarsa')
                      NOT NULL DEFAULT 'menunggu_konfirmasi',
  alasan_penolakan    VARCHAR(255) NULL,
  jumlah_perpanjangan TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id_peminjaman),
  UNIQUE KEY uq_peminjaman_kode (kode_pinjam),
  KEY idx_peminjaman_status (status, tanggal_pengajuan),
  CONSTRAINT fk_peminjaman_anggota FOREIGN KEY (anggota_id)
    REFERENCES anggota (id_anggota)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_peminjaman_petugas FOREIGN KEY (petugas_id)
    REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_perpanjangan CHECK (jumlah_perpanjangan <= 1)  -- BR-08: maks 1x
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. DETAIL_PEMINJAMAN  (buku apa saja dalam satu transaksi)
--    Maksimal 3 buku per anggota -> dicek di PHP (BR-01)
-- ---------------------------------------------------------------------
CREATE TABLE detail_peminjaman (
  id_detail     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  peminjaman_id INT UNSIGNED NOT NULL,
  buku_id       INT UNSIGNED NOT NULL,
  PRIMARY KEY (id_detail),
  UNIQUE KEY uq_detail (peminjaman_id, buku_id),  -- buku yang sama tidak dobel dalam 1 transaksi
  CONSTRAINT fk_detail_peminjaman FOREIGN KEY (peminjaman_id)
    REFERENCES peminjaman (id_peminjaman)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_detail_buku FOREIGN KEY (buku_id)
    REFERENCES buku (id_buku)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. PENGEMBALIAN  (relasi 1:1 dengan peminjaman, dikembalikan sekaligus)
--    denda = jumlah_hari_terlambat x jumlah buku x Rp1.000
--    denda Rp0 -> status_denda langsung 'lunas'
-- ---------------------------------------------------------------------
CREATE TABLE pengembalian (
  id_pengembalian      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  peminjaman_id        INT UNSIGNED NOT NULL,
  tanggal_kembali      DATE NOT NULL,
  jumlah_hari_terlambat INT UNSIGNED NOT NULL DEFAULT 0,
  denda                INT UNSIGNED NOT NULL DEFAULT 0,
  status_denda         ENUM('lunas','belum_lunas') NOT NULL DEFAULT 'lunas',
  PRIMARY KEY (id_pengembalian),
  UNIQUE KEY uq_pengembalian_peminjaman (peminjaman_id),  -- menjamin relasi 1:1
  CONSTRAINT fk_pengembalian_peminjaman FOREIGN KEY (peminjaman_id)
    REFERENCES peminjaman (id_peminjaman)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;


-- ---------------------------------------------------------------------
-- 8. FAVORIT  (anggota menyimpan buku; tambahan storyboard "Ruang Baca")
-- ---------------------------------------------------------------------
CREATE TABLE favorit (
  anggota_id  INT UNSIGNED NOT NULL,
  buku_id     INT UNSIGNED NOT NULL,
  dibuat_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (anggota_id, buku_id),
  KEY idx_favorit_buku (buku_id),
  CONSTRAINT fk_favorit_anggota FOREIGN KEY (anggota_id)
    REFERENCES anggota (id_anggota)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_favorit_buku FOREIGN KEY (buku_id)
    REFERENCES buku (id_buku)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;


-- ---------------------------------------------------------------------
-- 8b. ULASAN  (1 anggota x 1 buku; hanya yang pernah meminjam & mengembalikan)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ulasan (
  id_ulasan   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  anggota_id  INT UNSIGNED NOT NULL,
  buku_id     INT UNSIGNED NOT NULL,
  bintang     TINYINT UNSIGNED NOT NULL,
  komentar    VARCHAR(500) NULL,
  dibuat_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  diubah_pada DATETIME NULL,
  PRIMARY KEY (id_ulasan),
  UNIQUE KEY uq_ulasan (anggota_id, buku_id),
  KEY idx_ulasan_buku (buku_id),
  CONSTRAINT fk_ulasan_anggota FOREIGN KEY (anggota_id)
    REFERENCES anggota (id_anggota) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_ulasan_buku FOREIGN KEY (buku_id)
    REFERENCES buku (id_buku) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_bintang CHECK (bintang BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8c. NOTIFIKASI
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifikasi (
  id_notifikasi INT UNSIGNED NOT NULL AUTO_INCREMENT,
  pengguna_id   INT UNSIGNED NOT NULL,
  jenis         VARCHAR(30)  NOT NULL COMMENT 'siap | ditolak | kedaluwarsa | jatuh_tempo | terlambat | denda | lunas | ulasan | info',
  judul         VARCHAR(120) NOT NULL,
  pesan         VARCHAR(255) NOT NULL,
  tautan        VARCHAR(255) NULL,
  kunci         VARCHAR(60)  NULL COMMENT 'pencegah notifikasi dobel, mis. jt-12-2026-12-06',
  dibaca        TINYINT(1)   NOT NULL DEFAULT 0,
  dibuat_pada   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_notifikasi),
  UNIQUE KEY uq_notifikasi_kunci (pengguna_id, kunci),
  KEY idx_notifikasi_baca (pengguna_id, dibaca),
  CONSTRAINT fk_notifikasi_pengguna FOREIGN KEY (pengguna_id)
    REFERENCES pengguna (id_pengguna) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;


-- ---------------------------------------------------------------------
-- 9. PERSONAL_ACCESS_TOKENS  (tabel teknis Laravel Sanctum, bukan bagian ERD)
--    Menyimpan token login API. Dibuat di sini agar tidak perlu migrate.
-- ---------------------------------------------------------------------
CREATE TABLE personal_access_tokens (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tokenable_type VARCHAR(255) NOT NULL,
  tokenable_id   BIGINT UNSIGNED NOT NULL,
  name           TEXT NOT NULL,
  token          VARCHAR(64) NOT NULL,
  abilities      TEXT NULL,
  last_used_at   TIMESTAMP NULL DEFAULT NULL,
  expires_at     TIMESTAMP NULL DEFAULT NULL,
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY personal_access_tokens_token_unique (token),
  KEY personal_access_tokens_tokenable_type_tokenable_id_index (tokenable_type, tokenable_id),
  KEY personal_access_tokens_expires_at_index (expires_at)
) ENGINE=InnoDB;


-- =====================================================================
-- DATA AWAL (minimal agar bisa login). Password kedua akun: password123
-- Segera ganti password setelah login pertama.
-- =====================================================================

INSERT INTO pengguna (nama, email, password, peran) VALUES
('Administrator',   'admin@perpus.test',      '$2y$12$6Y7t1RmGyE2Vb5CBgP0Vk.U6KSvk5FomzlI54B0yXXdCyGUsxh5Ae', 'admin'),
('Pustakawan Satu', 'pustakawan@perpus.test', '$2y$12$6Y7t1RmGyE2Vb5CBgP0Vk.U6KSvk5FomzlI54B0yXXdCyGUsxh5Ae', 'pustakawan');
