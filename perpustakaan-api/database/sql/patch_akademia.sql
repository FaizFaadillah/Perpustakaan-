-- =====================================================================
-- PATCH "Akademia" untuk db_perpustakaan yang SUDAH ada.
-- Data lama TIDAK dihapus. Aman dijalankan lebih dari sekali.
-- Cara pakai: phpMyAdmin / HeidiSQL -> pilih db_perpustakaan -> tab "SQL" -> tempel -> Go
--
-- Isi:
--   1. Status baru 'siap_diambil' + kolom batas_ambil & diserahkan_pada
--      (disetujui online -> anggota dapat bukti QR -> buku diserahkan di meja)
--   2. Tabel ulasan     (rating & komentar buku)
--   3. Tabel notifikasi (pemberitahuan untuk pengguna)
-- =====================================================================

USE db_perpustakaan;

-- ---------------------------------------------------------------------
-- 1. STATUS SIAP DIAMBIL
-- ---------------------------------------------------------------------
ALTER TABLE peminjaman MODIFY status
  ENUM('menunggu_konfirmasi','siap_diambil','dipinjam','selesai','ditolak','dibatalkan','kedaluwarsa')
  NOT NULL DEFAULT 'menunggu_konfirmasi';

SET @ada := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'peminjaman' AND COLUMN_NAME = 'batas_ambil');
SET @sql := IF(@ada = 0,
  'ALTER TABLE peminjaman ADD COLUMN batas_ambil DATETIME NULL COMMENT ''batas anggota mengambil buku (siap_diambil)'' AFTER tanggal_pengajuan',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ada := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'peminjaman' AND COLUMN_NAME = 'diserahkan_pada');
SET @sql := IF(@ada = 0,
  'ALTER TABLE peminjaman ADD COLUMN diserahkan_pada DATETIME NULL COMMENT ''waktu buku diserahkan di meja layanan'' AFTER batas_ambil',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- 2. ULASAN  (1 anggota x 1 buku; hanya yang pernah meminjam & mengembalikan)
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
-- 3. NOTIFIKASI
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
