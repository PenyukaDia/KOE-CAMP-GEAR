<?php
require_once "../config/database.php";

$tanggal = $_GET['tanggal'] ?? date('Y-m-d');

$stmt = $pdo->prepare("
    SELECT t.*, a.nama_alat, a.kode_alat, a.kategori
    FROM transaksi_sewa t
    JOIN alat_outdoor a ON t.alat_id = a.id
    WHERE (:tgl BETWEEN t.tanggal_sewa AND t.tanggal_kembali)
      AND t.status != 'Batal'
    ORDER BY t.tanggal_sewa ASC, t.id DESC
");
$stmt->execute([':tgl' => $tanggal]);
$rows = $stmt->fetchAll();

sendResponse([
    "success" => true,
    "tanggal" => $tanggal,
    "total"   => count($rows),
    "data"    => $rows
]);