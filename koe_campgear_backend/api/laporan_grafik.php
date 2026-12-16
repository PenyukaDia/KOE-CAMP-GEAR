<?php
require_once "../config/database.php";

$bulanan = $pdo->query("
    SELECT
        DATE_FORMAT(tanggal, '%Y-%m') AS bulan,
        SUM(CASE WHEN jenis = 'Pemasukan' THEN nominal ELSE 0 END) AS pemasukan,
        SUM(CASE WHEN jenis = 'Pengeluaran' THEN nominal ELSE 0 END) AS pengeluaran
    FROM keuangan_kas
    GROUP BY DATE_FORMAT(tanggal, '%Y-%m')
    ORDER BY bulan ASC
    LIMIT 6
")->fetchAll();

$topAlat = $pdo->query("
    SELECT a.nama_alat, COALESCE(SUM(t.jumlah), 0) AS total_disewa, COALESCE(SUM(t.total_biaya), 0) AS omzet
    FROM alat_outdoor a
    LEFT JOIN transaksi_sewa t ON a.id = t.alat_id AND t.status != 'Batal'
    GROUP BY a.id
    ORDER BY total_disewa DESC, omzet DESC
    LIMIT 5
")->fetchAll();

sendResponse([
    "success" => true,
    "data"    => [
        "bulanan"  => $bulanan,
        "top_alat" => $topAlat
    ]
]);