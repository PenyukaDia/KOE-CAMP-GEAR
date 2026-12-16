<?php
require_once "../config/database.php";

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $alatId = (int)($_GET['alat_id'] ?? 0);
    if ($alatId > 0) {
        $stmt = $pdo->prepare("
            SELECT l.*, a.nama_alat, u.nama AS nama_admin
            FROM log_stok l
            JOIN alat_outdoor a ON l.alat_id = a.id
            JOIN users u ON l.admin_id = u.id
            WHERE l.alat_id = ?
            ORDER BY l.created_at DESC
            LIMIT 30
        ");
        $stmt->execute([$alatId]);
    } else {
        $stmt = $pdo->query("
            SELECT l.*, a.nama_alat, u.nama AS nama_admin
            FROM log_stok l
            JOIN alat_outdoor a ON l.alat_id = a.id
            JOIN users u ON l.admin_id = u.id
            ORDER BY l.created_at DESC
            LIMIT 50
        ");
    }
    sendResponse(["success" => true, "data" => $stmt->fetchAll()]);
}

if ($method === 'POST') {
    $in         = getJsonInput();
    $alatId     = (int)($in['alat_id'] ?? 0);
    $adminId    = (int)($in['admin_id'] ?? 1);
    $jenisAksi  = $in['jenis_aksi'] ?? 'Tambah Stok';
    $jumlah     = (int)($in['jumlah'] ?? 0);
    $keterangan = trim($in['keterangan'] ?? '');

    if (!$alatId || $jumlah < 0) {
        sendResponse(["success" => false, "message" => "ID alat dan jumlah valid wajib diisi"], 400);
    }

    $stmt = $pdo->prepare("SELECT * FROM alat_outdoor WHERE id = ?");
    $stmt->execute([$alatId]);
    $alat = $stmt->fetch();

    if (!$alat) {
        sendResponse(["success" => false, "message" => "Alat tidak ditemukan"], 404);
    }

    $stokTotalLama    = (int)$alat['stok_total'];
    $stokTersediaLama = (int)$alat['stok_tersedia'];

    if ($jenisAksi === 'Tambah Stok') {
        $stokTotalBaru    = $stokTotalLama + $jumlah;
        $stokTersediaBaru = $stokTersediaLama + $jumlah;
    } elseif ($jenisAksi === 'Kurangi Stok') {
        $stokTotalBaru    = max(0, $stokTotalLama - $jumlah);
        $stokTersediaBaru = max(0, $stokTersediaLama - $jumlah);
    } else {
        $stokTersediaBaru = $jumlah;
        $stokTotalBaru    = max($stokTotalLama, $jumlah);
    }

    $pdo->beginTransaction();
    try {
        $upd = $pdo->prepare("UPDATE alat_outdoor SET stok_total = ?, stok_tersedia = ? WHERE id = ?");
        $upd->execute([$stokTotalBaru, $stokTersediaBaru, $alatId]);

        $log = $pdo->prepare("
            INSERT INTO log_stok (alat_id, admin_id, jenis_aksi, jumlah_ubah, stok_sebelum, stok_sesudah, keterangan)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ");
        $log->execute([$alatId, $adminId, $jenisAksi, $jumlah, $stokTersediaLama, $stokTersediaBaru, $keterangan]);

        $pdo->commit();
        sendResponse([
            "success"       => true,
            "message"       => "Stok {$alat['nama_alat']} berhasil diperbarui",
            "stok_total"    => $stokTotalBaru,
            "stok_tersedia" => $stokTersediaBaru
        ]);
    } catch (Exception $e) {
        $pdo->rollBack();
        sendResponse(["success" => false, "message" => $e->getMessage()], 500);
    }
}