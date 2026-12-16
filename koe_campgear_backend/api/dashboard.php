<?php
require_once "../config/database.php";

$totalAlat     = (int)$pdo->query("SELECT COALESCE(SUM(stok_total), 0) FROM alat_outdoor")->fetchColumn();
$alatTersedia  = (int)$pdo->query("SELECT COALESCE(SUM(stok_tersedia), 0) FROM alat_outdoor")->fetchColumn();
$jenisAlat     = (int)$pdo->query("SELECT COUNT(*) FROM alat_outdoor")->fetchColumn();
$sewaAktif     = (int)$pdo->query("SELECT COUNT(*) FROM transaksi_sewa WHERE status IN ('Booking', 'Disewa')")->fetchColumn();
$jadwalHariIni = (int)$pdo->query("SELECT COUNT(*) FROM transaksi_sewa WHERE CURDATE() BETWEEN tanggal_sewa AND tanggal_kembali AND status != 'Batal'")->fetchColumn();

$pemasukan   = (float)$pdo->query("SELECT COALESCE(SUM(nominal), 0) FROM keuangan_kas WHERE jenis = 'Pemasukan'")->fetchColumn();
$pengeluaran = (float)$pdo->query("SELECT COALESCE(SUM(nominal), 0) FROM keuangan_kas WHERE jenis = 'Pengeluaran'")->fetchColumn();
$saldoKas    = $pemasukan - $pengeluaran;

$recentTrx = $pdo->query("
    SELECT t.*, a.nama_alat
    FROM transaksi_sewa t
    JOIN alat_outdoor a ON t.alat_id = a.id
    ORDER BY t.created_at DESC
    LIMIT 5
")->fetchAll();

sendResponse([
    "success" => true,
    "data"    => [
        "total_unit_alat"   => $totalAlat,
        "unit_tersedia"     => $alatTersedia,
        "jenis_alat"        => $jenisAlat,
        "sewa_aktif"        => $sewaAktif,
        "jadwal_hari_ini"   => $jadwalHariIni,
        "total_pemasukan"   => $pemasukan,
        "total_pengeluaran" => $pengeluaran,
        "saldo_kas"         => $saldoKas,
        "transaksi_terbaru" => $recentTrx
    ]
]);