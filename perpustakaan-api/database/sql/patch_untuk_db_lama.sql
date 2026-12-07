-- =====================================================================
-- PATCH untuk db_perpustakaan yang SUDAH terlanjur di-import dari
-- db_perpustakaan_bersih.sql dan sudah berisi data (tidak menghapus data).
-- Cara pakai: phpMyAdmin -> pilih db_perpustakaan -> tab "SQL" -> tempel -> Go
-- Jika database masih kosong, cukup import db_perpustakaan_laravel.sql saja.
-- =====================================================================

USE db_perpustakaan;

-- 1. Laravel hanya menerima hash bcrypt berawalan $2y$ (file asli memakai $2b$).
--    Hash-nya identik secara matematis, hanya awalannya yang diganti.
UPDATE pengguna
SET password = CONCAT('$2y$', SUBSTRING(password, 5))
WHERE password LIKE '$2b$%';

-- 2. Tabel token login (Laravel Sanctum). Bukan bagian ERD.
CREATE TABLE IF NOT EXISTS personal_access_tokens (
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
