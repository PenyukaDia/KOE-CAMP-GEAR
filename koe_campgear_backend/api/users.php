<?php
require_once "../config/database.php";

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $rows = $pdo->query("SELECT id, nama, username, role, no_hp, status, created_at FROM users ORDER BY id ASC")->fetchAll();
    sendResponse(["success" => true, "data" => $rows]);
}

// POST: Hanya Pelanggan yang boleh mendaftar akun baru
if ($method === 'POST') {
    $in       = getJsonInput();
    $nama     = trim($in['nama'] ?? '');
    $username = trim($in['username'] ?? '');
    $password = trim($in['password'] ?? '');
    $noHp     = trim($in['no_hp'] ?? '');

    if (!$nama || !$username || !$password) {
        sendResponse(["success" => false, "message" => "Nama, username, dan password wajib diisi"], 400);
    }

    // Paksa role selalu 'Pelanggan' agar tidak ada Admin kedua
    $role   = 'Pelanggan';
    $status = 'Aktif';

    try {
        $stmt = $pdo->prepare("INSERT INTO users (nama, username, password, role, no_hp, status) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->execute([$nama, $username, $password, $role, $noHp, $status]);
        sendResponse([
            "success" => true,
            "message" => "Pendaftaran akun pelanggan berhasil",
            "id"      => $pdo->lastInsertId()
        ], 201);
    } catch (PDOException $e) {
        sendResponse(["success" => false, "message" => "Username sudah digunakan, pilih username lain"], 409);
    }
}

// PUT: Edit profil/password Admin tunggal atau ubah status Pelanggan
if ($method === 'PUT') {
    $in       = getJsonInput();
    $id       = (int)($in['id'] ?? 0);
    $nama     = trim($in['nama'] ?? '');
    $noHp     = trim($in['no_hp'] ?? '');
    $status   = $in['status'] ?? 'Aktif';
    $password = trim($in['password'] ?? '');

    if (!$id || !$nama) {
        sendResponse(["success" => false, "message" => "ID dan nama wajib diisi"], 400);
    }

    // Pastikan Admin utama (id = 1) selalu Aktif
    if ($id === 1) {
        $status = 'Aktif';
    }

    if ($password !== '') {
        $stmt = $pdo->prepare("UPDATE users SET nama = ?, no_hp = ?, status = ?, password = ? WHERE id = ?");
        $stmt->execute([$nama, $noHp, $status, $password, $id]);
    } else {
        $stmt = $pdo->prepare("UPDATE users SET nama = ?, no_hp = ?, status = ? WHERE id = ?");
        $stmt->execute([$nama, $noHp, $status, $id]);
    }

    sendResponse(["success" => true, "message" => "Data akun berhasil diperbarui"]);
}

// DELETE: Hanya akun Pelanggan yang boleh dihapus, Admin (id = 1) terkunci
if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        sendResponse(["success" => false, "message" => "ID user diperlukan"], 400);
    }
    if ($id === 1) {
        sendResponse(["success" => false, "message" => "Akun Admin utama tidak dapat dihapus"], 403);
    }
    $stmt = $pdo->prepare("DELETE FROM users WHERE id = ? AND role = 'Pelanggan'");
    $stmt->execute([$id]);
    sendResponse(["success" => true, "message" => "Akun pelanggan berhasil dihapus"]);
}