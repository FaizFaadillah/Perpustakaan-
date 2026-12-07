-- =====================================================================
-- DATABASE: db_perpustakaan
-- Sistem Informasi Perpustakaan Berbasis Web (UAS Praktikum Pemrograman)
-- Sesuai ERD (7 tabel): pengguna, anggota, kategori, buku,
--                       peminjaman, detail_peminjaman, pengembalian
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
  tanggal_pinjam      DATE NULL,
  tanggal_jatuh_tempo DATE NULL,
  status              ENUM('menunggu_konfirmasi','dipinjam','selesai',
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


-- =====================================================================
-- DATA CONTOH (untuk testing). Password semua akun: password123
-- =====================================================================

INSERT INTO pengguna (nama, email, password, peran) VALUES
('Administrator',   'admin@perpus.test',      '$2b$12$6Y7t1RmGyE2Vb5CBgP0Vk.U6KSvk5FomzlI54B0yXXdCyGUsxh5Ae', 'admin'),
('Pustakawan Satu', 'pustakawan@perpus.test', '$2b$12$6Y7t1RmGyE2Vb5CBgP0Vk.U6KSvk5FomzlI54B0yXXdCyGUsxh5Ae', 'pustakawan'),
('Budi Santoso',    'budi@perpus.test',       '$2b$12$6Y7t1RmGyE2Vb5CBgP0Vk.U6KSvk5FomzlI54B0yXXdCyGUsxh5Ae', 'anggota'),
('Siti Aminah',     'siti@perpus.test',       '$2b$12$6Y7t1RmGyE2Vb5CBgP0Vk.U6KSvk5FomzlI54B0yXXdCyGUsxh5Ae', 'anggota');

INSERT INTO anggota (pengguna_id, nomor_anggota, alamat, no_hp, tanggal_daftar, status) VALUES
(3, 'AGT-0001', 'Jl. Ir. Sutami No. 36, Surakarta', '081234567890', CURDATE(), 'aktif'),
(4, 'AGT-0002', 'Jl. Slamet Riyadi No. 10, Surakarta', '081298765432', CURDATE(), 'aktif');

INSERT INTO kategori (nama_kategori) VALUES
('Pemrograman'), ('Basis Data'), ('Jaringan Komputer'), ('Novel'), ('Pendidikan');

INSERT INTO buku (kode_buku, kategori_id, judul, penulis, penerbit, tahun_terbit, stok_fisik, stok_tersedia, lokasi_rak, status) VALUES
('BK-001', 1, 'Belajar PHP dan MySQL',        'Abdul Kadir',   'Andi Publisher', 2020, 3, 3, 'A-01', 'aktif'),
('BK-002', 1, 'Dasar Pemrograman Web',        'Budi Raharjo',  'Informatika',    2019, 2, 2, 'A-02', 'aktif'),
('BK-003', 2, 'Perancangan Basis Data',       'Jogiyanto HM',  'Andi Publisher', 2018, 2, 2, 'B-01', 'aktif'),
('BK-004', 3, 'Jaringan Komputer Dasar',      'Rudi Hartono',  'Graha Ilmu',     2021, 1, 1, 'C-01', 'aktif'),
('BK-005', 4, 'Laskar Pelangi',               'Andrea Hirata', 'Bentang',        2005, 4, 4, 'D-01', 'aktif'),
('BK-006', 5, 'Strategi Pembelajaran',        'Wina Sanjaya',  'Kencana',        2016, 2, 2, 'E-01', 'aktif');

-- Contoh transaksi: Budi sedang meminjam 1 buku (BK-001), jatuh tempo 7 hari
INSERT INTO peminjaman (kode_pinjam, anggota_id, petugas_id, tanggal_pengajuan, tanggal_pinjam, tanggal_jatuh_tempo, status)
VALUES ('PJM-0001', 1, 2, NOW(), CURDATE(), DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'dipinjam');
INSERT INTO detail_peminjaman (peminjaman_id, buku_id) VALUES (1, 1);
UPDATE buku SET stok_fisik = 2, stok_tersedia = 2 WHERE id_buku = 1;  -- 3 -> 2 (sudah diserahkan)

-- Contoh pengajuan Siti yang masih menunggu (BK-003 dicadangkan)
INSERT INTO peminjaman (kode_pinjam, anggota_id, tanggal_pengajuan, status)
VALUES ('PJM-0002', 2, NOW(), 'menunggu_konfirmasi');
INSERT INTO detail_peminjaman (peminjaman_id, buku_id) VALUES (2, 3);
UPDATE buku SET stok_tersedia = 1 WHERE id_buku = 3;                    -- 2 -> 1 (reservasi)
