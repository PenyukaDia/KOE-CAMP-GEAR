<?php
require_once "../config/database.php";

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $search = trim($_GET['search'] ?? '');
    if ($search !== '') {
        $stmt = $pdo->prepare("SELECT * FROM alat_outdoor WHERE nama_alat LIKE ? OR kategori LIKE ? OR kode_alat LIKE ? ORDER BY id DESC");
        $q = "%{$search}%";
        $stmt->execute([$q, $q, $q]);
    } else {
        $stmt = $pdo->query("SELECT * FROM alat_outdoor ORDER BY id DESC");
    }
    sendResponse(["success" => true, "data" => $stmt->fetchAll()]);
}

if ($method === 'POST') {
    $in           = getJsonInput();
    $kode         = trim($in['kode_alat'] ?? ('ALT-' . rand(100, 999)));
    $nama         = trim($in['nama_alat'] ?? '');
    $kategori     = trim($in['kategori'] ?? 'Umum');
    $stokTotal    = max(1, (int)($in['stok_total'] ?? 1));
    $stokTersedia = isset($in['stok_tersedia']) ? (int)$in['stok_tersedia'] : $stokTotal;
    $harga        = (float)($in['harga_sewa_hari'] ?? 0);
    $kondisi      = $in['kondisi'] ?? 'Baik';
    $foto         = trim($in['foto_url'] ?? 'https://picsum.photos/id/1018/300/300');

    if (!$nama) {
        sendResponse(["success" => false, "message" => "Nama alat wajib diisi"], 400);
    }

    $stmt = $pdo->prepare("
        INSERT INTO alat_outdoor (kode_alat, nama_alat, kategori, stok_total, stok_tersedia, harga_sewa_hari, kondisi, foto_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ");
    $stmt->execute([$kode, $nama, $kategori, $stokTotal, $stokTersedia, $harga, $kondisi, $foto]);
    sendResponse(["success" => true, "message" => "Alat berhasil ditambahkan", "id" => $pdo->lastInsertId()], 201);
}

if ($method === 'PUT') {
    $in = getJsonInput();
    $id = (int)($in['id'] ?? 0);
    if (!$id) {
        sendResponse(["success" => false, "message" => "ID alat diperlukan"], 400);
    }

    $stmt = $pdo->prepare("
        UPDATE alat_outdoor
        SET nama_alat=?, kategori=?, stok_total=?, stok_tersedia=?, harga_sewa_hari=?, kondisi=?, foto_url=?
        WHERE id=?
    ");
    $stmt->execute([
        $in['nama_alat'],
        $in['kategori'],
        (int)$in['stok_total'],
        (int)$in['stok_tersedia'],
        (float)$in['harga_sewa_hari'],
        $in['kondisi'] ?? 'Baik',
        $in['foto_url'] ?? '',
        $id
    ]);
    sendResponse(["success" => true, "message" => "Data alat diperbarui"]);
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        sendResponse(["success" => false, "message" => "ID alat diperlukan"], 400);
    }
    try {
        $stmt = $pdo->prepare("DELETE FROM alat_outdoor WHERE id = ?");
        $stmt->execute([$id]);
        sendResponse(["success" => true, "message" => "Alat berhasil dihapus"]);
    } catch (PDOException $e) {
        sendResponse(["success" => false, "message" => "Alat tidak bisa dihapus karena masih terkait transaksi"], 409);
    }
}