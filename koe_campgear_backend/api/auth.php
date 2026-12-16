<?php
require_once "../config/database.php";

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendResponse(["success" => false, "message" => "Method not allowed"], 405);
}

$input    = getJsonInput();
$username = trim($input['username'] ?? '');
$password = trim($input['password'] ?? '');

if (!$username || !$password) {
    sendResponse(["success" => false, "message" => "Username dan password wajib diisi"], 400);
}

$stmt = $pdo->prepare("SELECT id, nama, username, role, no_hp, status, password FROM users WHERE username = ? LIMIT 1");
$stmt->execute([$username]);
$user = $stmt->fetch();

if (!$user || ($user['password'] !== $password && !password_verify($password, $user['password']))) {
    sendResponse(["success" => false, "message" => "Username atau password salah"], 401);
}

if ($user['status'] !== 'Aktif') {
    sendResponse(["success" => false, "message" => "Akun Anda sedang nonaktif"], 403);
}

unset($user['password']);
sendResponse([
    "success" => true,
    "message" => "Login berhasil",
    "data"    => $user
]);