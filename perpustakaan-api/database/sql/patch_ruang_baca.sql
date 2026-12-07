-- =====================================================================
-- PATCH "Ruang Baca" (storyboard UI/UX) untuk db_perpustakaan yang SUDAH ada.
-- Data lama TIDAK dihapus. Aman dijalankan lebih dari sekali.
-- Cara pakai: phpMyAdmin -> pilih db_perpustakaan -> tab "SQL" -> tempel -> Go
--
-- Isi:
--   1. Kolom buku.sinopsis      (Frame 06 Detail Buku)
--   2. Tabel favorit            (Frame 11 Favorit)
--   3. Data contoh (opsional)   kategori, buku, dan 1 akun anggota untuk demo
-- =====================================================================

USE db_perpustakaan;

-- ---------------------------------------------------------------------
-- 1. SINOPSIS BUKU
--    Kolom hanya ditambahkan bila belum ada (berlaku di MySQL dan MariaDB).
-- ---------------------------------------------------------------------
SET @ada_sinopsis := (SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'buku' AND COLUMN_NAME = 'sinopsis');
SET @sql_sinopsis := IF(@ada_sinopsis = 0,
  'ALTER TABLE buku ADD COLUMN sinopsis TEXT NULL AFTER penulis',
  'SELECT 1');
PREPARE stmt FROM @sql_sinopsis;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------------------------------------------------------------------
-- 2. FAVORIT  (anggota menyimpan buku; 1 baris = 1 anggota x 1 buku)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS favorit (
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
-- 3. DATA CONTOH (opsional, untuk demo). Hapus bagian ini bila tidak perlu.
--    INSERT IGNORE: baris yang kode/nama/email-nya sudah ada dilewati.
--    Akun anggota demo: anggota@perpus.test / password123
-- ---------------------------------------------------------------------
INSERT IGNORE INTO kategori (nama_kategori) VALUES
('Fiksi'), ('Sastra'), ('Pendidikan'), ('Psikologi'), ('Teknologi'), ('Sejarah'), ('Keuangan');

INSERT IGNORE INTO buku (kode_buku, kategori_id, judul, penulis, sinopsis, penerbit, tahun_terbit, stok_fisik, stok_tersedia, lokasi_rak, status) VALUES
('PSI-0142', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Psikologi'),
 'Atomic Habits', 'James Clear',
 'Cara sederhana membangun kebiasaan baik lewat perubahan kecil setiap hari.',
 'Gramedia', 2019, 5, 5, 'B-12', 'aktif'),
('PSI-0151', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Psikologi'),
 'Dopamine Nation', 'Dr. Anna Lembke',
 'Membahas keseimbangan antara rasa senang dan rasa sakit di tengah dunia yang serba berlimpah.',
 'Gramedia', 2021, 3, 3, 'B-14', 'aktif'),
('KEU-0021', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Keuangan'),
 'The Psychology of Money', 'Morgan Housel',
 'Kumpulan kisah pendek tentang bagaimana perilaku, bukan rumus, menentukan keputusan keuangan.',
 'Bentang', 2020, 4, 4, 'C-03', 'aktif'),
('KEU-0034', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Keuangan'),
 'The Almanack of Naval Ravikant', 'Eric Jorgenson',
 'Rangkuman pemikiran Naval Ravikant tentang kekayaan dan kebahagiaan.',
 'Harriman House', 2020, 0, 0, 'D-07', 'aktif'),
('SJR-0007', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Sejarah'),
 'Sapiens', 'Yuval Noah Harari',
 'Riwayat singkat umat manusia, dari revolusi kognitif hingga revolusi ilmiah.',
 'KPG', 2017, 1, 1, 'E-01', 'aktif'),
('SAS-0019', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Sastra'),
 'Laut Bercerita', 'Leila S. Chudori',
 'Novel tentang aktivis mahasiswa yang hilang dan keluarga yang terus menunggu kepulangan mereka.',
 'KPG', 2017, 6, 6, 'A-09', 'aktif'),
('PSI-0160', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Psikologi'),
 'Filosofi Teras', 'Henry Manampiring',
 'Pengantar filsafat Stoa untuk menghadapi emosi negatif dalam kehidupan sehari-hari.',
 'Kompas', 2018, 4, 4, 'B-20', 'aktif'),
('KEU-0040', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Keuangan'),
 'Rich Dad Poor Dad', 'Robert T. Kiyosaki',
 'Pelajaran tentang uang dari dua sosok ayah dengan cara pandang yang berbeda.',
 'Gramedia', 2016, 2, 2, 'C-11', 'aktif'),
('FIK-0003', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Fiksi'),
 'Laskar Pelangi', 'Andrea Hirata',
 'Kisah sepuluh anak Belitung yang berjuang bersekolah dengan segala keterbatasan.',
 'Bentang', 2005, 4, 4, 'A-01', 'aktif'),
('TEK-0101', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Teknologi'),
 'Belajar PHP dan MySQL', 'Abdul Kadir',
 'Panduan dasar membangun aplikasi web dinamis dengan PHP dan basis data MySQL.',
 'Andi Publisher', 2020, 3, 3, 'F-02', 'aktif'),
('PEN-0012', (SELECT id_kategori FROM kategori WHERE nama_kategori = 'Pendidikan'),
 'Strategi Pembelajaran', 'Wina Sanjaya',
 'Ragam strategi pembelajaran beserta penerapannya di kelas.',
 'Kencana', 2016, 2, 2, 'G-01', 'aktif');

-- akun anggota demo (password: password123, hash sama dengan akun staf)
INSERT IGNORE INTO pengguna (nama, email, password, peran) VALUES
('Anggota Demo', 'anggota@perpus.test', '$2y$12$6Y7t1RmGyE2Vb5CBgP0Vk.U6KSvk5FomzlI54B0yXXdCyGUsxh5Ae', 'anggota');

INSERT IGNORE INTO anggota (pengguna_id, nomor_anggota, alamat, no_hp, tanggal_daftar, status)
SELECT id_pengguna, 'AGT20269001', 'Jl. Ir. Sutami 36A, Surakarta', '081234567890', CURDATE(), 'aktif'
FROM pengguna WHERE email = 'anggota@perpus.test';
