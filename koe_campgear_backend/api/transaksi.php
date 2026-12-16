<?php
require_once "../config/database.php";

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $status = $_GET['status'] ?? '';
    if ($status !== '' && $status !== 'Semua') {
        $stmt = $pdo->prepare("
            SELECT t.*, a.nama_alat, a.harga_sewa_hari
            FROM transaksi_sewa t
            JOIN alat_outdoor a ON t.alat_id = a.id
            WHERE t.status = ?
            ORDER BY t.id DESC
        ");
        $stmt->execute([$status]);
    } else {
        $stmt = $pdo->query("
            SELECT t.*, a.nama_alat, a.harga_sewa_hari
            FROM transaksi_sewa t
            JOIN alat_outdoor a ON t.alat_id = a.id
            ORDER BY t.id DESC
        ");
    }
    sendResponse(["success" => true, "data" => $stmt->fetchAll()]);
}

if ($method === 'POST') {
    $in         = getJsonInput();
    $nama       = trim($in['nama_penyewa'] ?? '');
    $noHp       = trim($in['no_hp'] ?? '');
    $alatId     = (int)($in['alat_id'] ?? 0);
    $jumlah     = max(1, (int)($in['jumlah'] ?? 1));
    $tglSewa    = $in['tanggal_sewa'] ?? date('Y-m-d');
    $durasi     = max(1, (int)($in['durasi_hari'] ?? 1));
    $tglKembali = $in['tanggal_kembali'] ?? date('Y-m-d', strtotime("{$tglSewa} +{$durasi} days"));
    $status     = $in['status'] ?? 'Booking';
    $catatan    = trim($in['catatan'] ?? '');

    if (!$nama || !$alatId) {
        sendResponse(["success" => false, "message" => "Nama penyewa dan alat wajib diisi"], 400);
    }

    $alat = $pdo->prepare("SELECT * FROM alat_outdoor WHERE id = ?");
    $alat->execute([$alatId]);
    $rowAlat = $alat->fetch();

    if (!$rowAlat) {
        sendResponse(["success" => false, "message" => "Alat tidak ditemukan"], 404);
    }
    if ((int)$rowAlat['stok_tersedia'] < $jumlah) {
        sendResponse(["success" => false, "message" => "Stok tersedia tidak mencukupi (sisa: {$rowAlat['stok_tersedia']})"], 400);
    }

    $totalBiaya = (float)$rowAlat['harga_sewa_hari'] * $jumlah * $durasi;
    $kodeTrx    = 'TRX-' . date('Ymd') . '-' . rand(100, 999);

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare("
            INSERT INTO transaksi_sewa
            (kode_transaksi, nama_penyewa, no_hp, alat_id, jumlah, tanggal_sewa, tanggal_kembali, durasi_hari, total_biaya, status, catatan)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$kodeTrx, $nama, $noHp, $alatId, $jumlah, $tglSewa, $tglKembali, $durasi, $totalBiaya, $status, $catatan]);
        $trxId = $pdo->lastInsertId();

        if ($status === 'Booking' || $status === 'Disewa') {
            $upd = $pdo->prepare("UPDATE alat_outdoor SET stok_tersedia = GREATEST(0, stok_tersedia - ?) WHERE id = ?");
            $upd->execute([$jumlah, $alatId]);
        }

        if ($status === 'Disewa' || $status === 'Selesai') {
            $kas = $pdo->prepare("
                INSERT INTO keuangan_kas (tanggal, jenis, kategori, keterangan, nominal, transaksi_id)
                VALUES (?, 'Pemasukan', 'Sewa Alat', ?, ?, ?)
            ");
            $kas->execute([date('Y-m-d'), "Pembayaran {$kodeTrx} ({$nama})", $totalBiaya, $trxId]);
        }

        $pdo->commit();
        sendResponse([
            "success"        => true,
            "message"        => "Transaksi berhasil dibuat",
            "kode_transaksi" => $kodeTrx,
            "total_biaya"    => $totalBiaya
        ], 201);
    } catch (Exception $e) {
        $pdo->rollBack();
        sendResponse(["success" => false, "message" => $e->getMessage()], 500);
    }
}

if ($method === 'PUT') {
    $in        = getJsonInput();
    $id        = (int)($in['id'] ?? 0);
    $newStatus = $in['status'] ?? '';

    if (!$id || !$newStatus) {
        sendResponse(["success" => false, "message" => "ID dan status diperlukan"], 400);
    }

    $stmt = $pdo->prepare("SELECT * FROM transaksi_sewa WHERE id = ?");
    $stmt->execute([$id]);
    $trx = $stmt->fetch();

    if (!$trx) {
        sendResponse(["success" => false, "message" => "Transaksi tidak ditemukan"], 404);
    }

    $oldStatus = $trx['status'];
    $pdo->beginTransaction();
    try {
        $upd = $pdo->prepare("UPDATE transaksi_sewa SET status = ? WHERE id = ?");
        $upd->execute([$newStatus, $id]);

        if (in_array($oldStatus, ['Booking', 'Disewa']) && in_array($newStatus, ['Selesai', 'Batal'])) {
            $st = $pdo->prepare("UPDATE alat_outdoor SET stok_tersedia = LEAST(stok_total, stok_tersedia + ?) WHERE id = ?");
            $st->execute([$trx['jumlah'], $trx['alat_id']]);
        }

        if ($newStatus === 'Selesai') {
            $cek = $pdo->prepare("SELECT COUNT(*) FROM keuangan_kas WHERE transaksi_id = ?");
            $cek->execute([$id]);
            if ((int)$cek->fetchColumn() === 0) {
                $kas = $pdo->prepare("
                    INSERT INTO keuangan_kas (tanggal, jenis, kategori, keterangan, nominal, transaksi_id)
                    VALUES (?, 'Pemasukan', 'Sewa Alat', ?, ?, ?)
                ");
                $kas->execute([date('Y-m-d'), "Pelunasan {$trx['kode_transaksi']} ({$trx['nama_penyewa']})", $trx['total_biaya'], $id]);
            }
        }

        $pdo->commit();
        sendResponse(["success" => true, "message" => "Status transaksi diperbarui ke {$newStatus}"]);
    } catch (Exception $e) {
        $pdo->rollBack();
        sendResponse(["success" => false, "message" => $e->getMessage()], 500);
    }
}