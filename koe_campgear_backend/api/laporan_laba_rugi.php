<?php
require_once "../config/database.php";

$bulan = $_GET['bulan'] ?? 'ALL';

if ($bulan !== 'ALL' && preg_match('/^\d{4}-\d{2}$/', $bulan)) {
    $stmtIn = $pdo->prepare("SELECT kategori, SUM(nominal) AS total FROM keuangan_kas WHERE jenis='Pemasukan' AND DATE_FORMAT(tanggal, '%Y-%m') = ? GROUP BY kategori");
    $stmtIn->execute([$bulan]);
    $stmtOut = $pdo->prepare("SELECT kategori, SUM(nominal) AS total FROM keuangan_kas WHERE jenis='Pengeluaran' AND DATE_FORMAT(tanggal, '%Y-%m') = ? GROUP BY kategori");
    $stmtOut->execute([$bulan]);
} else {
    $stmtIn  = $pdo->query("SELECT kategori, SUM(nominal) AS total FROM keuangan_kas WHERE jenis='Pemasukan' GROUP BY kategori");
    $stmtOut = $pdo->query("SELECT kategori, SUM(nominal) AS total FROM keuangan_kas WHERE jenis='Pengeluaran' GROUP BY kategori");
}

$pendapatan = $stmtIn->fetchAll();
$beban      = $stmtOut->fetchAll();

$totalPendapatan = array_reduce($pendapatan, fn($c, $r) => $c + (float)$r['total'], 0.0);
$totalBeban      = array_reduce($beban, fn($c, $r) => $c + (float)$r['total'], 0.0);
$labaBersih      = $totalPendapatan - $totalBeban;
$margin          = $totalPendapatan > 0 ? round(($labaBersih / $totalPendapatan) * 100, 1) : 0;

sendResponse([
    "success" => true,
    "periode" => $bulan,
    "data"    => [
        "pendapatan_detail" => $pendapatan,
        "beban_detail"      => $beban,
        "total_pendapatan"  => $totalPendapatan,
        "total_beban"       => $totalBeban,
        "laba_bersih"       => $labaBersih,
        "margin_persen"     => $margin
    ]
]);