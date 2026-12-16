<?php
// Self-check for router.php against a running local server (e.g. php test_api.php http://127.0.0.1:8099)
$base = rtrim($argv[1] ?? 'http://127.0.0.1:8099', '/');

function req(string $method, string $url, ?array $body = null, ?string $token = null): array {
    $headers = ["Content-Type: application/json"];
    if ($token) $headers[] = "Authorization: Bearer {$token}";
    $opts = [
        'http' => [
            'method'        => $method,
            'header'        => implode("\r\n", $headers) . "\r\n",
            'ignore_errors' => true,
        ],
    ];
    if ($body !== null) {
        $opts['http']['content'] = json_encode($body);
    }
    $raw = file_get_contents($url, false, stream_context_create($opts));
    preg_match('#HTTP/\S+\s+(\d+)#', $http_response_header[0] ?? '', $m);
    return [(int)($m[1] ?? 0), json_decode((string)$raw, true)];
}

function check(bool $cond, string $msg): void {
    if (!$cond) {
        fwrite(STDERR, "FAIL: {$msg}\n");
        exit(1);
    }
}

[$c, $d] = req('GET', "{$base}/api/health");
check($c === 200 && ($d['success'] ?? false) === true, "health check ({$c})");

[$c, $d] = req('POST', "{$base}/api/auth/login", ['email' => 'admin@koe.com', 'password' => 'admin123']);
check($c === 200 && !empty($d['token']) && ($d['user']['role'] ?? '') === 'admin', "admin login ({$c})");
$adminToken = $d['token'];

[$c, $d] = req('POST', "{$base}/api/auth/register", [
    'name' => 'Test User', 'email' => 'test@koe.com', 'password' => 'pass123', 'phone' => '0811111111'
]);
check($c === 201, "register user ({$c})");

[$c, $d] = req('POST', "{$base}/api/auth/login", ['email' => 'test@koe.com', 'password' => 'pass123']);
check($c === 200 && !empty($d['token']) && ($d['user']['role'] ?? '') === 'user', "user login ({$c})");
$userToken = $d['token'];

[$c, $cats] = req('GET', "{$base}/api/categories");
check($c === 200 && is_array($cats) && count($cats) >= 6, "get categories ({$c})");

[$c, $prods] = req('GET', "{$base}/api/products");
check($c === 200 && is_array($prods) && count($prods) >= 8, "get products ({$c})");
$p1 = $prods[count($prods) - 1];
$initialStock = $p1['stock'];

// Trust boundary: normal user cannot create category or view all bookings
[$c] = req('POST', "{$base}/api/categories", ['name' => 'Hack'], $userToken);
check($c === 403, "user blocked from admin create category ({$c})");
[$c] = req('GET', "{$base}/api/bookings", null, $userToken);
check($c === 403, "user blocked from admin list bookings ({$c})");

// User creates booking -> stock decrements
[$c, $b] = req('POST', "{$base}/api/bookings", [
    'start_date' => '2026-12-10',
    'end_date'   => '2026-12-12',
    'notes'      => 'Test booking',
    'items'      => [['product_id' => $p1['id'], 'quantity' => 2]],
], $userToken);
check($c === 201 && !empty($b['id']), "create booking ({$c})");
$bookingId = $b['id'];

[$c, $my] = req('GET', "{$base}/api/bookings/my", null, $userToken);
check($c === 200 && count($my) === 1 && count($my[0]['items']) === 1, "get my bookings ({$c})");

[$c, $all] = req('GET', "{$base}/api/bookings", null, $adminToken);
check($c === 200 && count($all) >= 2, "admin get all bookings ({$c})");

// Admin cancels booking -> stock restored
[$c] = req('PUT', "{$base}/api/bookings/{$bookingId}/status", ['status' => 'Dibatalkan'], $adminToken);
check($c === 200, "admin cancel booking ({$c})");

[$c, $prodsAfter] = req('GET', "{$base}/api/products");
$p1After = array_values(array_filter($prodsAfter, fn($x) => $x['id'] === $p1['id']))[0];
check($p1After['stock'] === $initialStock, "stock restored after cancel ({$p1After['stock']} vs {$initialStock})");

function reqMultipart(string $url, array $fields, ?array $file, ?string $token = null): array {
    $boundary = '----KoeTestBoundary' . bin2hex(random_bytes(6));
    $body = '';
    foreach ($fields as $k => $v) {
        $body .= "--{$boundary}\r\n";
        $body .= "Content-Disposition: form-data; name=\"{$k}\"\r\n\r\n{$v}\r\n";
    }
    if ($file !== null) {
        $body .= "--{$boundary}\r\n";
        $body .= "Content-Disposition: form-data; name=\"{$file['field']}\"; filename=\"{$file['name']}\"\r\n";
        $body .= "Content-Type: {$file['mime']}\r\n\r\n";
        $body .= $file['data'] . "\r\n";
    }
    $body .= "--{$boundary}--\r\n";

    $headers = ["Content-Type: multipart/form-data; boundary={$boundary}"];
    if ($token) $headers[] = "Authorization: Bearer {$token}";
    $opts = [
        'http' => [
            'method'        => 'POST',
            'header'        => implode("\r\n", $headers) . "\r\n",
            'content'       => $body,
            'ignore_errors' => true,
        ],
    ];
    $raw = file_get_contents($url, false, stream_context_create($opts));
    preg_match('#HTTP/\S+\s+(\d+)#', $http_response_header[0] ?? '', $m);
    return [(int)($m[1] ?? 0), json_decode((string)$raw, true)];
}

// Admin CRUD category
[$c, $newCat] = req('POST', "{$base}/api/categories", ['name' => 'Hammock', 'description' => 'Santai'], $adminToken);
check($c === 201 && !empty($newCat['id']), "admin create category ({$c})");
[$c] = req('PUT', "{$base}/api/categories/{$newCat['id']}", ['name' => 'Hammock Pro', 'description' => 'Updated'], $adminToken);
check($c === 200, "admin update category ({$c})");

// Trust boundary: normal user cannot create/edit/delete product
[$c] = reqMultipart("{$base}/api/products", ['name' => 'Hack', 'price_per_day' => '1000', 'stock' => '1'], null, $userToken);
check($c === 403, "user blocked from creating product ({$c})");

// 1x1 valid PNG bytes
$tinyPng = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');

// Reject invalid file format
[$c] = reqMultipart(
    "{$base}/api/products",
    ['category_id' => $newCat['id'], 'name' => 'Bad File', 'price_per_day' => '10000', 'stock' => '2'],
    ['field' => 'image', 'name' => 'hack.txt', 'mime' => 'text/plain', 'data' => 'not an image'],
    $adminToken
);
check($c === 400, "reject invalid file format ({$c})");

// Reject file > 10MB (real PNG header padded past 10MB)
[$c] = reqMultipart(
    "{$base}/api/products",
    ['category_id' => $newCat['id'], 'name' => 'Too Big', 'price_per_day' => '10000', 'stock' => '2'],
    ['field' => 'image', 'name' => 'big.png', 'mime' => 'image/png', 'data' => $tinyPng . str_repeat('0', 10 * 1024 * 1024 + 100)],
    $adminToken
);
check($c === 400, "reject >10MB image ({$c})");

// Allow >5MB image (e.g. 6MB) on upload/edit
[$c, $bigOk] = reqMultipart(
    "{$base}/api/products",
    ['category_id' => $newCat['id'], 'name' => '6MB Photo OK', 'price_per_day' => '15000', 'stock' => '2'],
    ['field' => 'image', 'name' => '6mb.png', 'mime' => 'image/png', 'data' => $tinyPng . str_repeat('0', 6 * 1024 * 1024)],
    $adminToken
);
check($c === 201 && !empty($bigOk['id']), "allow 6MB (>5MB) image upload ({$c})");
req('DELETE', "{$base}/api/products/{$bigOk['id']}", null, $adminToken);

// Create product with valid PNG upload
[$c, $created] = reqMultipart(
    "{$base}/api/products",
    ['category_id' => $newCat['id'], 'name' => 'Hammock Ultralight', 'description' => 'Nyaman', 'price_per_day' => '25000', 'stock' => '4'],
    ['field' => 'image', 'name' => 'hammock.png', 'mime' => 'image/png', 'data' => $tinyPng],
    $adminToken
);
check($c === 201 && !empty($created['id']) && strpos($created['image_url'] ?? '', '/uploads/produk/') === 0, "create product with upload ({$c})");
$prodId = $created['id'];
$img1Path = __DIR__ . $created['image_url'];
check(is_file($img1Path), "uploaded image file exists on disk");

// Verify uploaded image is served over HTTP
$imgRaw = @file_get_contents("{$base}{$created['image_url']}");
check($imgRaw === $tinyPng, "uploaded image served via HTTP");

// Edit details only (keep old photo intact)
[$c, $upd1] = reqMultipart(
    "{$base}/api/products/{$prodId}",
    ['category_id' => $newCat['id'], 'name' => 'Hammock Pro Updated', 'description' => 'Edit teks saja', 'price_per_day' => '30000', 'stock' => '6'],
    null,
    $adminToken
);
check($c === 200 && ($upd1['image_url'] ?? '') === $created['image_url'] && is_file($img1Path), "edit without photo preserves old file");

// Edit and replace photo (old file deleted, new file saved)
[$c, $upd2] = reqMultipart(
    "{$base}/api/products/{$prodId}",
    ['category_id' => $newCat['id'], 'name' => 'Hammock Pro Updated', 'description' => 'Foto baru', 'price_per_day' => '30000', 'stock' => '6'],
    ['field' => 'image', 'name' => 'hammock2.png', 'mime' => 'image/png', 'data' => $tinyPng],
    $adminToken
);
check($c === 200 && !empty($upd2['image_url']) && $upd2['image_url'] !== $created['image_url'], "replace photo returns new url");
$img2Path = __DIR__ . $upd2['image_url'];
clearstatcache(true);
check(!is_file($img1Path) && is_file($img2Path), "old photo deleted and new photo saved");

// Delete product deletes photo from disk
[$c] = req('DELETE', "{$base}/api/products/{$prodId}", null, $adminToken);
clearstatcache(true);
check($c === 200 && !is_file($img2Path), "delete product removes photo from disk");

[$c] = req('DELETE', "{$base}/api/categories/{$newCat['id']}", null, $adminToken);
check($c === 200, "admin delete category ({$c})");

// === 4 NEW FEATURES TESTS ===

// 1. Product Variants: create product with variants M/L, book variant L, check overlap availability
[$c, $varProd] = reqMultipart(
    "{$base}/api/products",
    [
        'name'          => 'Jaket Test Varian',
        'price_per_day' => '40000',
        'stock'         => '0',
        'variants'      => json_encode([['label' => 'M', 'stock' => 2], ['label' => 'L', 'stock' => 3]]),
    ],
    null,
    $adminToken
);
check($c === 201 && !empty($varProd['id']), "create product with variants ({$c})");

[$c, $prodsList] = req('GET', "{$base}/api/products");
$vp = array_values(array_filter($prodsList, fn($x) => $x['id'] === $varProd['id']))[0] ?? null;
check($vp && count($vp['variants']) === 2 && $vp['stock'] === 5, "variants hydrated and total stock summed");
$varL = $vp['variants'][1];

// 2. Booking rules & DP status
[$c, $rules] = req('GET', "{$base}/api/booking-rules");
check($c === 200 && ($rules['dp_percent'] ?? 0) === 50 && count($rules['time_slots'] ?? []) > 0, "get booking rules ({$c})");

[$c, $vb] = req('POST', "{$base}/api/bookings", [
    'start_date'  => '2026-12-20',
    'end_date'    => '2026-12-22',
    'pickup_time' => '08:00',
    'items'       => [['product_id' => $vp['id'], 'variant_id' => $varL['id'], 'quantity' => 2]],
], $userToken);
check($c === 201 && $vb['status'] === 'Menunggu Pembayaran' && (int)$vb['dp_amount'] === 80000, "booking starts in Menunggu Pembayaran with 50% DP ({$c})");

// Check overlap on 2026-12-20 08:00 shows variant L remaining = 1
[$c, $schedVar] = req('GET', "{$base}/api/schedule?date=2026-12-20&product_id={$vp['id']}&variant_id={$varL['id']}");
$slot08 = array_values(array_filter($schedVar['slot_status'] ?? [], fn($s) => $s['time'] === '08:00'))[0] ?? null;
check($c === 200 && $slot08 && $slot08['available_qty'] === 1, "variant L schedule slot shows remaining 1");

// Upload DP proof transitions to Menunggu Konfirmasi
[$c, $dpRes] = reqMultipart(
    "{$base}/api/bookings/{$vb['id']}/pay-dp",
    [],
    ['field' => 'proof', 'name' => 'bukti.png', 'mime' => 'image/png', 'data' => $tinyPng],
    $userToken
);
check($c === 200 && $dpRes['status'] === 'Menunggu Konfirmasi' && strpos($dpRes['payment_proof_url'] ?? '', '/uploads/dp/') === 0, "upload DP proof ({$c})");
if (!empty($dpRes['payment_proof_url']) && is_file(__DIR__ . $dpRes['payment_proof_url'])) {
    @unlink(__DIR__ . $dpRes['payment_proof_url']);
}

// 3. Bundles & exact shortage detection
[$c, $bunProd] = reqMultipart(
    "{$base}/api/products",
    ['name' => 'Matras Test Paket', 'price_per_day' => '10000', 'stock' => '5'],
    null,
    $adminToken
);
check($c === 201, "create matras for bundle test");

[$c, $bunCreated] = reqMultipart(
    "{$base}/api/bundles",
    [
        'name'          => 'Paket Test Berempat',
        'price_per_day' => '90000',
        'items'         => json_encode([['product_id' => $bunProd['id'], 'quantity' => 4]]),
    ],
    null,
    $adminToken
);
check($c === 201 && !empty($bunCreated['id']), "create bundle ({$c})");

// Book 2 Matras on 2026-12-25 08:00 -> remaining 3 Matras, so Paket Test Berempat (needs 4) is short by 1!
[$c, $mb] = req('POST', "{$base}/api/bookings", [
    'start_date'  => '2026-12-25',
    'end_date'    => '2026-12-26',
    'pickup_time' => '08:00',
    'items'       => [['product_id' => $bunProd['id'], 'quantity' => 2]],
], $userToken);
check($c === 201, "book 2 matras on 2026-12-25");

[$c, $schedBun] = req('GET', "{$base}/api/schedule?date=2026-12-25&bundle_id={$bunCreated['id']}");
$bSlot08 = array_values(array_filter($schedBun['slot_status'] ?? [], fn($s) => $s['time'] === '08:00'))[0] ?? null;
check(
    $c === 200 && $bSlot08 && $bSlot08['available'] === false && ($bSlot08['shortages'][0]['missing'] ?? 0) === 1,
    "bundle schedule reports exact shortage of 1 Matras"
);

// Attempting to book the bundle on 2026-12-25 fails with 400 naming Matras
[$c, $failBun] = req('POST', "{$base}/api/bookings", [
    'start_date'  => '2026-12-25',
    'end_date'    => '2026-12-26',
    'pickup_time' => '08:00',
    'items'       => [['bundle_id' => $bunCreated['id'], 'quantity' => 1]],
], $userToken);
check($c === 400 && strpos($failBun['message'] ?? '', 'Matras Test Paket') !== false, "booking short bundle rejected with item name ({$c})");

// 4. Auto-expire overdue DP releases stock back for bundle!
$dbFile = getenv('KOE_DB_PATH') ?: (__DIR__ . '/koe_campgear.sqlite');
$pdoTest = new PDO('sqlite:' . $dbFile);
$pdoTest->prepare('UPDATE bookings SET payment_deadline = "2020-01-01 00:00:00" WHERE id = ?')->execute([$mb['id']]);
unset($pdoTest);

[$c, $schedBunAfter] = req('GET', "{$base}/api/schedule?date=2026-12-25&bundle_id={$bunCreated['id']}");
$bSlot08After = array_values(array_filter($schedBunAfter['slot_status'] ?? [], fn($s) => $s['time'] === '08:00'))[0] ?? null;
check($c === 200 && $bSlot08After && $bSlot08After['available'] === true, "auto-expire overdue DP booking releases bundle stock");

[$c, $myAfterExpire] = req('GET', "{$base}/api/bookings/my", null, $userToken);
$expiredRow = array_values(array_filter($myAfterExpire, fn($x) => $x['id'] === $mb['id']))[0] ?? null;
check($expiredRow && $expiredRow['status'] === 'Kedaluwarsa', "expired booking marked Kedaluwarsa");

// Cleanup test bundle & products
req('DELETE', "{$base}/api/bundles/{$bunCreated['id']}", null, $adminToken);
req('DELETE', "{$base}/api/products/{$bunProd['id']}", null, $adminToken);
req('DELETE', "{$base}/api/products/{$varProd['id']}", null, $adminToken);

// 5. Cash & QRIS Payment Flow + Admin QRIS Upload + Verify Payment
[$c, $qrisUp] = reqMultipart(
    "{$base}/api/booking-rules/qris",
    [],
    ['field' => 'qris', 'name' => 'qris.png', 'mime' => 'image/png', 'data' => $tinyPng],
    $adminToken
);
check($c === 200 && strpos($qrisUp['qris_image_url'] ?? '', '/uploads/qris/') === 0, "admin upload QRIS image ({$c})");
if (!empty($qrisUp['qris_image_url']) && is_file(__DIR__ . $qrisUp['qris_image_url'])) {
    @unlink(__DIR__ . $qrisUp['qris_image_url']);
}

[$c, $cashBook] = req('POST', "{$base}/api/bookings", [
    'start_date'        => '2026-12-27',
    'end_date'          => '2026-12-28',
    'pickup_time'       => '08:00',
    'metode_pembayaran' => 'Cash',
    'cash_paid'         => 50000,
    'items'             => [['product_id' => $p1['id'], 'quantity' => 1]],
], $userToken);
check(
    $c === 201 && $cashBook['metode_pembayaran'] === 'Cash' && $cashBook['status'] === 'Menunggu Pembayaran Tunai' && $cashBook['status_pembayaran'] === 'Belum Lunas',
    "cash booking creates Menunggu Pembayaran Tunai ({$c})"
);

[$c, $qrisBook] = reqMultipart(
    "{$base}/api/bookings",
    [
        'start_date'        => '2026-12-29',
        'end_date'          => '2026-12-30',
        'pickup_time'       => '09:00',
        'metode_pembayaran' => 'QRIS',
        'items'             => json_encode([['product_id' => $p1['id'], 'quantity' => 1]]),
    ],
    ['field' => 'proof', 'name' => 'qris_proof.png', 'mime' => 'image/png', 'data' => $tinyPng],
    $userToken
);
check(
    $c === 201 && $qrisBook['metode_pembayaran'] === 'QRIS' && $qrisBook['status_pembayaran'] === 'Menunggu Verifikasi' && strpos($qrisBook['bukti_bayar'] ?? '', '/uploads/dp/') === 0,
    "QRIS booking with proof sets Menunggu Verifikasi ({$c})"
);
if (!empty($qrisBook['bukti_bayar']) && is_file(__DIR__ . $qrisBook['bukti_bayar'])) {
    @unlink(__DIR__ . $qrisBook['bukti_bayar']);
}

[$c, $verRes] = req('PUT', "{$base}/api/bookings/{$qrisBook['id']}/verify-payment", [], $adminToken);
check($c === 200 && ($verRes['status_pembayaran'] ?? '') === 'Lunas', "admin verify payment marks Lunas ({$c})");

echo "ALL API SELF-TESTS PASSED\n";
