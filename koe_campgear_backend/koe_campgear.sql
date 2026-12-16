CREATE DATABASE IF NOT EXISTS `koe_campgear` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `koe_campgear`;

-- 1. Tabel Users (Admin & Staff)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama` VARCHAR(100) NOT NULL,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('Super Admin', 'Admin', 'Kasir') DEFAULT 'Admin',
  `no_hp` VARCHAR(20) DEFAULT '',
  `status` ENUM('Aktif', 'Nonaktif') DEFAULT 'Aktif',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Tabel Alat Outdoor
CREATE TABLE IF NOT EXISTS `alat_outdoor` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode_alat` VARCHAR(30) NOT NULL UNIQUE,
  `nama_alat` VARCHAR(120) NOT NULL,
  `kategori` VARCHAR(60) NOT NULL,
  `stok_total` INT NOT NULL DEFAULT 1,
  `stok_tersedia` INT NOT NULL DEFAULT 1,
  `harga_sewa_hari` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `kondisi` ENUM('Baik', 'Perlu Perawatan', 'Rusak') DEFAULT 'Baik',
  `foto_url` VARCHAR(255) DEFAULT '',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Tabel Transaksi Sewa
CREATE TABLE IF NOT EXISTS `transaksi_sewa` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `kode_transaksi` VARCHAR(40) NOT NULL UNIQUE,
  `nama_penyewa` VARCHAR(100) NOT NULL,
  `no_hp` VARCHAR(20) NOT NULL,
  `alat_id` INT NOT NULL,
  `jumlah` INT NOT NULL DEFAULT 1,
  `tanggal_sewa` DATE NOT NULL,
  `tanggal_kembali` DATE NOT NULL,
  `durasi_hari` INT NOT NULL DEFAULT 1,
  `total_biaya` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `status` ENUM('Booking', 'Disewa', 'Selesai', 'Batal') DEFAULT 'Booking',
  `catatan` TEXT,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_transaksi_alat` FOREIGN KEY (`alat_id`) REFERENCES `alat_outdoor`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- 4. Tabel Keuangan Kas
CREATE TABLE IF NOT EXISTS `keuangan_kas` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `tanggal` DATE NOT NULL,
  `jenis` ENUM('Pemasukan', 'Pengeluaran') NOT NULL,
  `kategori` VARCHAR(80) NOT NULL,
  `keterangan` VARCHAR(255) NOT NULL,
  `nominal` DECIMAL(12,2) NOT NULL DEFAULT 0,
  `transaksi_id` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 5. Tabel Riwayat Kontrol Stok oleh Admin
CREATE TABLE IF NOT EXISTS `log_stok` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `alat_id` INT NOT NULL,
  `admin_id` INT NOT NULL,
  `jenis_aksi` ENUM('Tambah Stok', 'Kurangi Stok', 'Stok Opname') NOT NULL,
  `jumlah_ubah` INT NOT NULL,
  `stok_sebelum` INT NOT NULL,
  `stok_sesudah` INT NOT NULL,
  `keterangan` VARCHAR(255) DEFAULT '',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_log_alat` FOREIGN KEY (`alat_id`) REFERENCES `alat_outdoor`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_log_admin` FOREIGN KEY (`admin_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- DATA AWAL (SEED DATA)
-- ============================================================================
INSERT INTO `users` (`nama`, `username`, `password`, `role`, `no_hp`, `status`) VALUES
('Rizky Baehaki', 'admin', 'admin123', 'Super Admin', '081234567890', 'Aktif'),
('Fajri Outdoor', 'fajri', 'fajri123', 'Admin', '081298765432', 'Aktif'),
('Sinta Kasir', 'sinta', 'sinta123', 'Kasir', '085233445566', 'Aktif');

INSERT INTO `alat_outdoor` (`kode_alat`, `nama_alat`, `kategori`, `stok_total`, `stok_tersedia`, `harga_sewa_hari`, `kondisi`, `foto_url`) VALUES
('ALT-001', 'Tenda Dome Kapasitas 4P', 'Tenda', 10, 7, 45000, 'Baik', 'https://picsum.photos/id/1018/300/300'),
('ALT-002', 'Carrier Eiger 60L', 'Tas & Carrier', 8, 6, 35000, 'Baik', 'https://picsum.photos/id/1015/300/300'),
('ALT-003', 'Sleeping Bag Polar', 'Tidur', 15, 12, 15000, 'Baik', 'https://picsum.photos/id/1016/300/300'),
('ALT-004', 'Kompor Portable + Nesting', 'Masak', 12, 10, 25000, 'Baik', 'https://picsum.photos/id/1039/300/300'),
('ALT-005', 'Matras Spons Camping', 'Tidur', 20, 18, 10000, 'Baik', 'https://picsum.photos/id/1043/300/300'),
('ALT-006', 'Headlamp LED Rechargeable', 'Penerangan', 14, 13, 12000, 'Baik', 'https://picsum.photos/id/1050/300/300'),
('ALT-007', 'Flysheet Waterproof 3x4m', 'Tenda', 6, 5, 20000, 'Perlu Perawatan', 'https://picsum.photos/id/1036/300/300'),
('ALT-008', 'Kursi Lipat Outdoor', 'Furnitur', 10, 9, 18000, 'Baik', 'https://picsum.photos/id/1047/300/300');

INSERT INTO `transaksi_sewa` (`kode_transaksi`, `nama_penyewa`, `no_hp`, `alat_id`, `jumlah`, `tanggal_sewa`, `tanggal_kembali`, `durasi_hari`, `total_biaya`, `status`, `catatan`) VALUES
('TRX-20261201-01', 'Andi Pratama', '081345678901', 1, 2, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 2 DAY), 2, 180000, 'Disewa', 'Ambil pagi jam 08.00'),
('TRX-20261201-02', 'Budi Santoso', '082198761234', 2, 1, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 3 DAY), 3, 105000, 'Booking', 'DP Rp 50.000'),
('TRX-20261202-03', 'Citra Lestari', '085211223344', 3, 3, DATE_SUB(CURDATE(), INTERVAL 2 DAY), CURDATE(), 2, 90000, 'Selesai', 'Kembali lengkap & bersih'),
('TRX-20261202-04', 'Deni Kurniawan', '081244556677', 4, 2, DATE_ADD(CURDATE(), INTERVAL 1 DAY), DATE_ADD(CURDATE(), INTERVAL 3 DAY), 2, 100000, 'Booking', 'Untuk trip Gunung Mutis');

INSERT INTO `keuangan_kas` (`tanggal`, `jenis`, `kategori`, `keterangan`, `nominal`, `transaksi_id`) VALUES
(DATE_SUB(CURDATE(), INTERVAL 90 DAY), 'Pemasukan', 'Sewa Alat', 'Rekap Sewa Bulan September', 1850000, NULL),
(DATE_SUB(CURDATE(), INTERVAL 85 DAY), 'Pengeluaran', 'Perawatan Alat', 'Cuci tenda & jahit resleting', 420000, NULL),
(DATE_SUB(CURDATE(), INTERVAL 60 DAY), 'Pemasukan', 'Sewa Alat', 'Rekap Sewa Bulan Oktober', 2450000, NULL),
(DATE_SUB(CURDATE(), INTERVAL 55 DAY), 'Pengeluaran', 'Operasional', 'Listrik, air, dan gas kaleng stok', 650000, NULL),
(DATE_SUB(CURDATE(), INTERVAL 30 DAY), 'Pemasukan', 'Sewa Alat', 'Rekap Sewa Bulan November', 2980000, NULL),
(DATE_SUB(CURDATE(), INTERVAL 25 DAY), 'Pengeluaran', 'Pembelian Stok', 'Tambah 2 unit matras & pasak tenda', 780000, NULL),
(CURDATE(), 'Pemasukan', 'Sewa Alat', 'Pembayaran TRX-20261201-01 (Andi Pratama)', 180000, 1),
(CURDATE(), 'Pemasukan', 'Sewa Alat', 'Pelunasan TRX-20261202-03 (Citra Lestari)', 90000, 3),
(CURDATE(), 'Pengeluaran', 'Perawatan Alat', 'Sabun khusus tenda & waterproof spray', 125000, NULL);