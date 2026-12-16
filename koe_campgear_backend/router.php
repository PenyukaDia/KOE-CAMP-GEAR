<?php
declare(strict_types=1);
ini_set('display_errors', '0');
date_default_timezone_set('Asia/Makassar');

// Local PC router for PHP built-in server (php -S 127.0.0.1:8000 router.php)
// shortcut: uses local SQLite instead of XAMPP MySQL so the app runs without starting MySQL/Apache; switch PDO DSN to MySQL when deploying to XAMPP.

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// Let PHP built-in server serve existing legacy .php scripts directly
if ($path !== '/' && is_file(__DIR__ . $path)) {
    return false;
}

header('Access-Control-Allow-Origin: *');
header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($method === 'OPTIONS') {
    http_response_code(200);
    exit();
}

function respond($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit();
}

function readJson(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function jwtSecret(): string {
    $file = __DIR__ . '/.jwt_secret';
    if (is_file($file)) {
        $s = trim((string)file_get_contents($file));
        if ($s !== '') return $s;
    }
    $s = bin2hex(random_bytes(32));
    @file_put_contents($file, $s);
    return $s;
}

function b64urlEncode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function b64urlDecode(string $data): string {
    $pad = strlen($data) % 4;
    if ($pad) $data .= str_repeat('=', 4 - $pad);
    return (string)base64_decode(strtr($data, '-_', '+/'));
}

function createToken(array $user): string {
    $header = b64urlEncode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload = b64urlEncode(json_encode([
        'sub'  => (int)$user['id'],
        'role' => $user['role'],
        'exp'  => time() + 86400 * 7,
    ]));
    $sig = b64urlEncode(hash_hmac('sha256', "{$header}.{$payload}", jwtSecret(), true));
    return "{$header}.{$payload}.{$sig}";
}

function authHeader(): string {
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) return (string)$_SERVER['HTTP_AUTHORIZATION'];
    if (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) return (string)$_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strtolower($k) === 'authorization') return (string)$v;
        }
    }
    return '';
}

function requireAuth(PDO $pdo, bool $adminOnly = false): array {
    $hdr = authHeader();
    if (!preg_match('/^Bearer\s+(\S+)$/i', $hdr, $m)) {
        respond(['message' => 'Token autentikasi diperlukan.'], 401);
    }
    $parts = explode('.', $m[1]);
    if (count($parts) !== 3) {
        respond(['message' => 'Token tidak valid.'], 401);
    }
    [$h, $p, $s] = $parts;
    $expected = b64urlEncode(hash_hmac('sha256', "{$h}.{$p}", jwtSecret(), true));
    if (!hash_equals($expected, $s)) {
        respond(['message' => 'Signature token tidak valid.'], 401);
    }
    $claims = json_decode(b64urlDecode($p), true);
    if (!is_array($claims) || empty($claims['sub']) || (int)($claims['exp'] ?? 0) < time()) {
        respond(['message' => 'Sesi login sudah berakhir.'], 401);
    }
    $stmt = $pdo->prepare('SELECT id, name, email, role, phone FROM users WHERE id = ?');
    $stmt->execute([(int)$claims['sub']]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$user) {
        respond(['message' => 'Pengguna tidak ditemukan.'], 401);
    }
    $user['id'] = (int)$user['id'];
    if ($adminOnly && strtolower(trim($user['role'])) !== 'admin') {
        respond(['message' => 'Akses ditolak. Khusus Admin.'], 403);
    }
    return $user;
}

function ensureColumn(PDO $pdo, string $table, string $column, string $definition): void {
    $cols = $pdo->query("PRAGMA table_info({$table})")->fetchAll();
    foreach ($cols as $c) {
        if (strcasecmp((string)$c['name'], $column) === 0) {
            return;
        }
    }
    $pdo->exec("ALTER TABLE {$table} ADD COLUMN {$column} {$definition}");
}

function initDb(): PDO {
    $dbPath = getenv('KOE_DB_PATH') ?: (__DIR__ . '/koe_campgear.sqlite');
    $pdo = new PDO('sqlite:' . $dbPath);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON');

    $pdo->exec('
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT "user",
            phone TEXT DEFAULT "",
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            description TEXT DEFAULT ""
        );
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category_id INTEGER,
            name TEXT NOT NULL,
            description TEXT DEFAULT "",
            price_per_day REAL NOT NULL DEFAULT 0,
            stock INTEGER NOT NULL DEFAULT 0,
            image_url TEXT DEFAULT "",
            FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
        );
        CREATE TABLE IF NOT EXISTS product_variants (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            label TEXT NOT NULL,
            stock INTEGER NOT NULL DEFAULT 0,
            price_override REAL NULL,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS bundles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT DEFAULT "",
            price_per_day REAL NOT NULL DEFAULT 0,
            image_url TEXT DEFAULT "",
            is_active INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS bundle_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            bundle_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            quantity INTEGER NOT NULL DEFAULT 1,
            FOREIGN KEY (bundle_id) REFERENCES bundles(id) ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS booking_rules (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            slot_interval_hours INTEGER NOT NULL DEFAULT 1,
            min_lead_hours INTEGER NOT NULL DEFAULT 2,
            max_advance_days INTEGER NOT NULL DEFAULT 90,
            dp_percent INTEGER NOT NULL DEFAULT 50,
            dp_deadline_minutes INTEGER NOT NULL DEFAULT 60,
            require_approval_without_dp INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            pickup_time TEXT DEFAULT "08:00",
            total_price REAL NOT NULL DEFAULT 0,
            dp_amount REAL NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT "Menunggu Konfirmasi",
            payment_deadline TEXT NULL,
            payment_proof_url TEXT DEFAULT "",
            paid_at TEXT NULL,
            notes TEXT DEFAULT "",
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS booking_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            booking_id INTEGER NOT NULL,
            product_id INTEGER,
            variant_id INTEGER NULL,
            variant_label TEXT DEFAULT "",
            bundle_id INTEGER NULL,
            product_name TEXT NOT NULL,
            quantity INTEGER NOT NULL,
            price_per_day REAL NOT NULL,
            FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
            FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
        );
    ');

    // Safe migrations for existing SQLite files created before these 4 features
    ensureColumn($pdo, 'bookings', 'pickup_time', 'TEXT DEFAULT "08:00"');
    ensureColumn($pdo, 'bookings', 'dp_amount', 'REAL NOT NULL DEFAULT 0');
    ensureColumn($pdo, 'bookings', 'payment_deadline', 'TEXT NULL');
    ensureColumn($pdo, 'bookings', 'payment_proof_url', 'TEXT DEFAULT ""');
    ensureColumn($pdo, 'bookings', 'paid_at', 'TEXT NULL');
    ensureColumn($pdo, 'bookings', 'metode_pembayaran', 'TEXT DEFAULT "Cash"');
    ensureColumn($pdo, 'bookings', 'bukti_bayar', 'TEXT DEFAULT ""');
    ensureColumn($pdo, 'bookings', 'status_pembayaran', 'TEXT DEFAULT "Belum Lunas"');
    ensureColumn($pdo, 'bookings', 'cash_paid', 'REAL NULL');
    ensureColumn($pdo, 'booking_rules', 'qris_image_url', 'TEXT DEFAULT ""');
    ensureColumn($pdo, 'booking_items', 'variant_id', 'INTEGER NULL');
    ensureColumn($pdo, 'booking_items', 'variant_label', 'TEXT DEFAULT ""');
    ensureColumn($pdo, 'booking_items', 'bundle_id', 'INTEGER NULL');

    if ((int)$pdo->query('SELECT COUNT(*) FROM booking_rules WHERE id = 1')->fetchColumn() === 0) {
        $pdo->exec('INSERT INTO booking_rules (id, slot_interval_hours, min_lead_hours, max_advance_days, dp_percent, dp_deadline_minutes, require_approval_without_dp) VALUES (1, 1, 2, 90, 50, 60, 0)');
    }

    if ((int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn() === 0) {
        $insUser = $pdo->prepare('INSERT INTO users (name, email, password, role, phone) VALUES (?, ?, ?, ?, ?)');
        $insUser->execute(['Admin KOE', 'admin@koe.com', password_hash('admin123', PASSWORD_BCRYPT), 'admin', '081234567890']);
        $insUser->execute(['Fajri Outdoor', 'user@koe.com', password_hash('user123', PASSWORD_BCRYPT), 'user', '081298765432']);

        $cats = [
            ['Tenda', 'Tenda dome & flysheet tahan hujan'],
            ['Tas & Carrier', 'Carrier gunung berbagai kapasitas'],
            ['Tidur', 'Sleeping bag dan matras camping'],
            ['Masak', 'Kompor portable dan peralatan masak outdoor'],
            ['Penerangan', 'Headlamp dan lampu tenda'],
            ['Furnitur', 'Kursi dan meja lipat outdoor'],
            ['Pakaian', 'Jaket gunung dan perlengkapan apparel'],
        ];
        $insCat = $pdo->prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
        $catIds = [];
        foreach ($cats as [$cName, $cDesc]) {
            $insCat->execute([$cName, $cDesc]);
            $catIds[$cName] = (int)$pdo->lastInsertId();
        }

        $products = [
            ['Tenda', 'Tenda Dome Kapasitas 4P', 'Tenda double layer anti air untuk 4 orang.', 45000, 7, 'https://picsum.photos/id/1018/400/300'],
            ['Tas & Carrier', 'Carrier Eiger 60L', 'Carrier ergonomis lengkap dengan rain cover.', 35000, 6, 'https://picsum.photos/id/1015/400/300'],
            ['Tidur', 'Sleeping Bag Polar', 'Sleeping bag hangat untuk suhu dingin pegunungan.', 15000, 12, 'https://picsum.photos/id/1016/400/300'],
            ['Masak', 'Kompor Portable + Nesting', 'Paket kompor lipat dan nesting aluminium.', 25000, 10, 'https://picsum.photos/id/1039/400/300'],
            ['Tidur', 'Matras Spons Camping', 'Matras gulung ringan anti lembab.', 10000, 18, 'https://picsum.photos/id/1043/400/300'],
            ['Penerangan', 'Headlamp LED Rechargeable', 'Headlamp terang tahan air dengan baterai cas.', 12000, 13, 'https://picsum.photos/id/1050/400/300'],
            ['Tenda', 'Flysheet Waterproof 3x4m', 'Pelindung hujan serbaguna ukuran 3x4 meter.', 20000, 5, 'https://picsum.photos/id/1036/400/300'],
            ['Furnitur', 'Kursi Lipat Outdoor', 'Kursi lipat kokoh dan ringkas dibawa.', 18000, 9, 'https://picsum.photos/id/1047/400/300'],
        ];
        $insProd = $pdo->prepare('INSERT INTO products (category_id, name, description, price_per_day, stock, image_url) VALUES (?, ?, ?, ?, ?, ?)');
        foreach ($products as [$cName, $pName, $pDesc, $price, $stock, $img]) {
            $insProd->execute([$catIds[$cName], $pName, $pDesc, $price, $stock, $img]);
        }

        $today = date('Y-m-d');
        $inTwoDays = date('Y-m-d', strtotime('+2 days'));
        $pdo->prepare('INSERT INTO bookings (user_id, start_date, end_date, pickup_time, total_price, dp_amount, status, notes) VALUES (2, ?, ?, "08:00", 180000, 90000, "Sedang Disewa", "Ambil pagi jam 08.00")')
            ->execute([$today, $inTwoDays]);
        $bId = (int)$pdo->lastInsertId();
        $pdo->prepare('INSERT INTO booking_items (booking_id, product_id, product_name, quantity, price_per_day) VALUES (?, 1, "Tenda Dome Kapasitas 4P", 2, 45000)')
            ->execute([$bId]);
    }

    // Seed sample product variants and bundles once if empty (even on upgraded DBs)
    if ((int)$pdo->query('SELECT COUNT(*) FROM product_variants')->fetchColumn() === 0) {
        $catId = $pdo->query("SELECT id FROM categories WHERE name = 'Pakaian' LIMIT 1")->fetchColumn();
        if (!$catId) {
            $pdo->prepare('INSERT INTO categories (name, description) VALUES (?, ?)')->execute(['Pakaian', 'Jaket gunung dan perlengkapan apparel']);
            $catId = (int)$pdo->lastInsertId();
        }
        $jacketId = $pdo->query("SELECT id FROM products WHERE name = 'Jaket Gunung Windproof' LIMIT 1")->fetchColumn();
        if (!$jacketId) {
            $pdo->prepare('INSERT INTO products (category_id, name, description, price_per_day, stock, image_url) VALUES (?, ?, ?, ?, ?, ?)')
                ->execute([(int)$catId, 'Jaket Gunung Windproof', 'Jaket gunung tahan angin & hujan ringan. Pilih ukuran terlebih dahulu.', 40000, 9, 'https://picsum.photos/id/1005/400/300']);
            $jacketId = (int)$pdo->lastInsertId();
        }
        $insVar = $pdo->prepare('INSERT INTO product_variants (product_id, label, stock, price_override) VALUES (?, ?, ?, NULL)');
        foreach ([['M', 3], ['L', 4], ['XL', 2]] as [$lbl, $st]) {
            $insVar->execute([$jacketId, $lbl, $st]);
        }
    }

    if ((int)$pdo->query('SELECT COUNT(*) FROM bundles')->fetchColumn() === 0) {
        $findProd = fn(string $like) => $pdo->query("SELECT id FROM products WHERE name LIKE " . $pdo->quote($like) . " LIMIT 1")->fetchColumn();
        $tendaId = $findProd('%Tenda%');
        $matrasId = $findProd('%Matras%');
        $komporId = $findProd('%Kompor%');
        if ($tendaId && $matrasId && $komporId) {
            $insB = $pdo->prepare('INSERT INTO bundles (name, description, price_per_day, image_url, is_active) VALUES (?, ?, ?, ?, 1)');
            $insBI = $pdo->prepare('INSERT INTO bundle_items (bundle_id, product_id, quantity) VALUES (?, ?, ?)');

            $insB->execute(['Paket Camping Berdua', 'Cocok untuk 2 orang: 1x Tenda Dome, 2x Matras Spons, 1x Kompor Portable + Nesting.', 75000, 'https://picsum.photos/id/1018/400/300']);
            $b1 = (int)$pdo->lastInsertId();
            $insBI->execute([$b1, (int)$tendaId, 1]);
            $insBI->execute([$b1, (int)$matrasId, 2]);
            $insBI->execute([$b1, (int)$komporId, 1]);

            $insB->execute(['Paket Camping Berempat', 'Cocok untuk rombongan 4 orang: 1x Tenda Dome 4P, 4x Matras Spons, 1x Kompor Portable + Nesting.', 95000, 'https://picsum.photos/id/1015/400/300']);
            $b2 = (int)$pdo->lastInsertId();
            $insBI->execute([$b2, (int)$tendaId, 1]);
            $insBI->execute([$b2, (int)$matrasId, 4]);
            $insBI->execute([$b2, (int)$komporId, 1]);
        }
    }

    return $pdo;
}

function expireOverdueBookings(PDO $pdo): void {
    $now = date('Y-m-d H:i:s');
    $stmt = $pdo->prepare('UPDATE bookings SET status = "Kedaluwarsa" WHERE status = "Menunggu Pembayaran" AND payment_deadline IS NOT NULL AND payment_deadline < ?');
    $stmt->execute([$now]);
}

function getBookingRules(PDO $pdo): array {
    $r = $pdo->query('SELECT * FROM booking_rules WHERE id = 1')->fetch();
    return [
        'slot_interval_hours'        => max(1, (int)($r['slot_interval_hours'] ?? 1)),
        'min_lead_hours'             => max(0, (int)($r['min_lead_hours'] ?? 2)),
        'max_advance_days'           => max(1, (int)($r['max_advance_days'] ?? 90)),
        'dp_percent'                 => max(1, min(100, (int)($r['dp_percent'] ?? 50))),
        'dp_deadline_minutes'        => max(1, (int)($r['dp_deadline_minutes'] ?? 60)),
        'require_approval_without_dp'=> !empty($r['require_approval_without_dp']),
        'qris_image_url'             => (string)($r['qris_image_url'] ?? ''),
    ];
}

function buildTimeSlots(int $intervalHours): array {
    $slots = [];
    for ($h = 7; $h <= 20; $h += max(1, $intervalHours)) {
        $slots[] = sprintf('%02d:00', $h);
    }
    return $slots;
}

function bookingWindow(string $startDate, string $endDate, string $pickupTime = '08:00'): array {
    $time = preg_match('/^\d{2}:\d{2}$/', $pickupTime) ? $pickupTime : '08:00';
    $startAt = "{$startDate} {$time}:00";
    $endAt = ($endDate <= $startDate) ? "{$endDate} 23:59:59" : "{$endDate} {$time}:00";
    $sTs = strtotime($startDate);
    $eTs = strtotime($endDate);
    $days = ($sTs && $eTs && $eTs >= $sTs) ? max(1, (int)ceil(($eTs - $sTs) / 86400)) : 1;
    return [$startAt, $endAt, $days, $time];
}

function getBookedUsage(PDO $pdo, string $startAt, string $endAt): array {
    $stmt = $pdo->prepare('
        SELECT bi.product_id, bi.variant_id, bi.bundle_id, bi.quantity
        FROM booking_items bi
        JOIN bookings b ON bi.booking_id = b.id
        WHERE b.status IN ("Menunggu Pembayaran", "Menunggu Konfirmasi", "Sedang Disewa")
          AND (b.start_date || " " || COALESCE(NULLIF(b.pickup_time, ""), "08:00") || ":00") < ?
          AND (CASE WHEN b.end_date <= b.start_date THEN b.end_date || " 23:59:59" ELSE b.end_date || " " || COALESCE(NULLIF(b.pickup_time, ""), "08:00") || ":00" END) > ?
    ');
    $stmt->execute([$endAt, $startAt]);
    $rows = $stmt->fetchAll();

    $bundleItemsMap = [];
    $bundleStmt = $pdo->query('SELECT bundle_id, product_id, quantity FROM bundle_items');
    foreach ($bundleStmt->fetchAll() as $bi) {
        $bundleItemsMap[(int)$bi['bundle_id']][] = [(int)$bi['product_id'], (int)$bi['quantity']];
    }

    $prodUsage = [];
    $varUsage = [];
    foreach ($rows as $row) {
        $qty = (int)$row['quantity'];
        if (!empty($row['bundle_id'])) {
            $bId = (int)$row['bundle_id'];
            foreach ($bundleItemsMap[$bId] ?? [] as [$pId, $bQty]) {
                $prodUsage[$pId] = ($prodUsage[$pId] ?? 0) + ($qty * $bQty);
            }
        } elseif (!empty($row['product_id'])) {
            $pId = (int)$row['product_id'];
            $prodUsage[$pId] = ($prodUsage[$pId] ?? 0) + $qty;
            if (!empty($row['variant_id'])) {
                $vId = (int)$row['variant_id'];
                $varUsage[$vId] = ($varUsage[$vId] ?? 0) + $qty;
            }
        }
    }
    return ['products' => $prodUsage, 'variants' => $varUsage];
}

function hydrateProductsWithAvailability(PDO $pdo, array $rows, array $usage): array {
    if (!$rows) return [];
    $pIds = array_map(fn($r) => (int)$r['id'], $rows);
    $ph = implode(',', array_fill(0, count($pIds), '?'));
    $vStmt = $pdo->prepare("SELECT id, product_id, label, stock, price_override FROM product_variants WHERE product_id IN ({$ph}) ORDER BY id ASC");
    $vStmt->execute($pIds);
    $varsByProd = [];
    foreach ($vStmt->fetchAll() as $v) {
        $vId = (int)$v['id'];
        $pId = (int)$v['product_id'];
        $total = (int)$v['stock'];
        $avail = max(0, $total - ($usage['variants'][$vId] ?? 0));
        $varsByProd[$pId][] = [
            'id'              => $vId,
            'product_id'      => $pId,
            'label'           => $v['label'],
            'stock'           => $total,
            'available_stock' => $avail,
            'price_override'  => $v['price_override'] !== null ? (float)$v['price_override'] : null,
        ];
    }

    foreach ($rows as &$r) {
        $pId = (int)$r['id'];
        $r['id'] = $pId;
        $r['category_id'] = $r['category_id'] !== null ? (int)$r['category_id'] : null;
        $r['price_per_day'] = (float)$r['price_per_day'];
        $r['stock'] = (int)$r['stock'];
        $r['variants'] = $varsByProd[$pId] ?? [];
        if ($r['variants']) {
            $r['available_stock'] = array_sum(array_map(fn($v) => $v['available_stock'], $r['variants']));
        } else {
            $r['available_stock'] = max(0, $r['stock'] - ($usage['products'][$pId] ?? 0));
        }
    }
    return $rows;
}

function hydrateBundlesWithAvailability(PDO $pdo, array $bundles, array $usage): array {
    if (!$bundles) return [];
    $bIds = array_map(fn($b) => (int)$b['id'], $bundles);
    $ph = implode(',', array_fill(0, count($bIds), '?'));
    $stmt = $pdo->prepare("
        SELECT bi.id, bi.bundle_id, bi.product_id, bi.quantity, p.name AS product_name, p.stock AS total_stock
        FROM bundle_items bi
        JOIN products p ON bi.product_id = p.id
        WHERE bi.bundle_id IN ({$ph})
        ORDER BY bi.id ASC
    ");
    $stmt->execute($bIds);
    $itemsByBundle = [];
    foreach ($stmt->fetchAll() as $it) {
        $bId = (int)$it['bundle_id'];
        $pId = (int)$it['product_id'];
        $needed = max(1, (int)$it['quantity']);
        $total = (int)$it['total_stock'];
        $avail = max(0, $total - ($usage['products'][$pId] ?? 0));
        $itemsByBundle[$bId][] = [
            'id'              => (int)$it['id'],
            'product_id'      => $pId,
            'product_name'    => $it['product_name'],
            'quantity'        => $needed,
            'total_stock'     => $total,
            'available_stock' => $avail,
            'possible_qty'    => (int)floor($avail / $needed),
        ];
    }

    foreach ($bundles as &$b) {
        $bId = (int)$b['id'];
        $b['id'] = $bId;
        $b['price_per_day'] = (float)$b['price_per_day'];
        $b['is_active'] = (int)$b['is_active'];
        $items = $itemsByBundle[$bId] ?? [];
        $b['items'] = $items;
        if (!$items) {
            $b['available_qty'] = 0;
            $b['shortages'] = [];
            continue;
        }
        $minQty = PHP_INT_MAX;
        $shortages = [];
        foreach ($items as $it) {
            $minQty = min($minQty, $it['possible_qty']);
            if ($it['available_stock'] < $it['quantity']) {
                $shortages[] = [
                    'product_id'   => $it['product_id'],
                    'product_name' => $it['product_name'],
                    'needed'       => $it['quantity'],
                    'available'    => $it['available_stock'],
                    'missing'      => $it['quantity'] - $it['available_stock'],
                ];
            }
        }
        $b['available_qty'] = $minQty === PHP_INT_MAX ? 0 : $minQty;
        $b['shortages'] = $shortages;
    }
    return $bundles;
}

function hydrateBookings(PDO $pdo, array $rows): array {
    if (!$rows) return [];
    $ids = array_map(fn($r) => (int)$r['id'], $rows);
    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    $stmt = $pdo->prepare("SELECT id, booking_id, product_id, variant_id, variant_label, bundle_id, product_name, quantity, price_per_day FROM booking_items WHERE booking_id IN ({$placeholders}) ORDER BY id ASC");
    $stmt->execute($ids);
    $byBooking = [];
    foreach ($stmt->fetchAll() as $item) {
        $bId = (int)$item['booking_id'];
        $byBooking[$bId][] = [
            'id'            => (int)$item['id'],
            'product_id'    => $item['product_id'] !== null ? (int)$item['product_id'] : null,
            'variant_id'    => $item['variant_id'] !== null ? (int)$item['variant_id'] : null,
            'variant_label' => $item['variant_label'] ?? '',
            'bundle_id'     => $item['bundle_id'] !== null ? (int)$item['bundle_id'] : null,
            'product_name'  => $item['product_name'],
            'quantity'      => (int)$item['quantity'],
            'price_per_day' => (float)$item['price_per_day'],
        ];
    }
    return array_map(function ($r) use ($byBooking) {
        $id = (int)$r['id'];
        $r['id'] = $id;
        $r['user_id'] = (int)$r['user_id'];
        $r['total_price'] = (float)$r['total_price'];
        $r['dp_amount'] = (float)($r['dp_amount'] ?? 0);
        $r['pickup_time'] = $r['pickup_time'] ?? '08:00';
        $r['metode_pembayaran'] = $r['metode_pembayaran'] ?? 'Cash';
        $r['bukti_bayar'] = ($r['bukti_bayar'] ?? '') ?: ($r['payment_proof_url'] ?? '');
        $r['payment_proof_url'] = $r['bukti_bayar'];
        $r['status_pembayaran'] = $r['status_pembayaran'] ?? 'Belum Lunas';
        $r['cash_paid'] = isset($r['cash_paid']) && $r['cash_paid'] !== null ? (float)$r['cash_paid'] : null;
        $r['payment_deadline_iso'] = !empty($r['payment_deadline']) ? date('c', strtotime((string)$r['payment_deadline'])) : null;
        $endAtStr = ($r['end_date'] <= $r['start_date'])
            ? "{$r['end_date']} 23:59:59"
            : "{$r['end_date']} {$r['pickup_time']}:00";
        $r['end_at_iso'] = date('c', strtotime($endAtStr));
        $r['items'] = $byBooking[$id] ?? [];
        return $r;
    }, $rows);
}

try {
    $pdo = initDb();
    expireOverdueBookings($pdo);
} catch (Throwable $e) {
    respond(['message' => 'Gagal inisialisasi database: ' . $e->getMessage()], 500);
}

$route = rtrim($path, '/') ?: '/';

// Health check
if ($method === 'GET' && ($route === '/' || $route === '/api' || $route === '/api/health')) {
    respond(['success' => true, 'app' => 'KOE.CAMPGEAR API', 'mode' => 'PC Local (SQLite)']);
}

// Auth: Login
if ($method === 'POST' && $route === '/api/auth/login') {
    $in = readJson();
    $email = strtolower(trim((string)($in['email'] ?? '')));
    $password = (string)($in['password'] ?? '');
    if ($email === '' || $password === '') {
        respond(['message' => 'Email dan password wajib diisi.'], 400);
    }
    $stmt = $pdo->prepare('SELECT id, name, email, password, role, phone FROM users WHERE LOWER(email) = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();
    if (!$user || !password_verify($password, $user['password'])) {
        respond(['message' => 'Email atau password salah.'], 401);
    }
    unset($user['password']);
    $user['id'] = (int)$user['id'];
    respond(['token' => createToken($user), 'user' => $user]);
}

// Auth: Register
if ($method === 'POST' && $route === '/api/auth/register') {
    $in = readJson();
    $name = trim((string)($in['name'] ?? ''));
    $email = strtolower(trim((string)($in['email'] ?? '')));
    $password = (string)($in['password'] ?? '');
    $phone = trim((string)($in['phone'] ?? ''));
    if ($name === '' || $email === '' || $password === '') {
        respond(['message' => 'Nama, email, dan password wajib diisi.'], 400);
    }
    if (strlen($password) < 4) {
        respond(['message' => 'Password minimal 4 karakter.'], 400);
    }
    try {
        $stmt = $pdo->prepare('INSERT INTO users (name, email, password, role, phone) VALUES (?, ?, ?, "user", ?)');
        $stmt->execute([$name, $email, password_hash($password, PASSWORD_BCRYPT), $phone]);
        respond([
            'message' => 'Registrasi berhasil.',
            'user' => [
                'id'    => (int)$pdo->lastInsertId(),
                'name'  => $name,
                'email' => $email,
                'role'  => 'user',
                'phone' => $phone,
            ],
        ], 201);
    } catch (PDOException $e) {
        respond(['message' => 'Email sudah terdaftar.'], 409);
    }
}

// Categories: List
if ($method === 'GET' && $route === '/api/categories') {
    $rows = $pdo->query('SELECT id, name, description FROM categories ORDER BY id ASC')->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
    }
    respond($rows);
}

// Categories: Create
if ($method === 'POST' && $route === '/api/categories') {
    requireAuth($pdo, true);
    $in = readJson();
    $name = trim((string)($in['name'] ?? ''));
    $desc = trim((string)($in['description'] ?? ''));
    if ($name === '') {
        respond(['message' => 'Nama kategori wajib diisi.'], 400);
    }
    try {
        $stmt = $pdo->prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
        $stmt->execute([$name, $desc]);
        respond(['id' => (int)$pdo->lastInsertId(), 'name' => $name, 'description' => $desc], 201);
    } catch (PDOException $e) {
        respond(['message' => 'Kategori sudah ada.'], 409);
    }
}

// Categories: Update / Delete
if (preg_match('#^/api/categories/(\d+)$#', $route, $m)) {
    requireAuth($pdo, true);
    $id = (int)$m[1];
    if ($method === 'PUT') {
        $in = readJson();
        $name = trim((string)($in['name'] ?? ''));
        $desc = trim((string)($in['description'] ?? ''));
        if ($name === '') {
            respond(['message' => 'Nama kategori wajib diisi.'], 400);
        }
        try {
            $stmt = $pdo->prepare('UPDATE categories SET name = ?, description = ? WHERE id = ?');
            $stmt->execute([$name, $desc, $id]);
            respond(['id' => $id, 'name' => $name, 'description' => $desc]);
        } catch (PDOException $e) {
            respond(['message' => 'Nama kategori sudah digunakan.'], 409);
        }
    }
    if ($method === 'DELETE') {
        $stmt = $pdo->prepare('DELETE FROM categories WHERE id = ?');
        $stmt->execute([$id]);
        respond(['message' => 'Kategori dihapus.']);
    }
}

// Booking Rules: Get & Update
if ($route === '/api/booking-rules') {
    if ($method === 'GET') {
        $rules = getBookingRules($pdo);
        $rules['time_slots'] = buildTimeSlots($rules['slot_interval_hours']);
        respond($rules);
    }
    if ($method === 'PUT') {
        requireAuth($pdo, true);
        $in = readJson();
        $interval = max(1, min(6, (int)($in['slot_interval_hours'] ?? 1)));
        $minLead = max(0, min(72, (int)($in['min_lead_hours'] ?? 2)));
        $maxDays = max(1, min(365, (int)($in['max_advance_days'] ?? 90)));
        $dpPct = max(1, min(100, (int)($in['dp_percent'] ?? 50)));
        $dpMins = max(1, min(1440, (int)($in['dp_deadline_minutes'] ?? 60)));
        $noDp = !empty($in['require_approval_without_dp']) ? 1 : 0;

        $stmt = $pdo->prepare('
            UPDATE booking_rules
            SET slot_interval_hours = ?, min_lead_hours = ?, max_advance_days = ?,
                dp_percent = ?, dp_deadline_minutes = ?, require_approval_without_dp = ?
            WHERE id = 1
        ');
        $stmt->execute([$interval, $minLead, $maxDays, $dpPct, $dpMins, $noDp]);
        $rules = getBookingRules($pdo);
        $rules['time_slots'] = buildTimeSlots($rules['slot_interval_hours']);
        respond(['message' => 'Aturan booking diperbarui.', 'rules' => $rules]);
    }
}

// Booking Rules: Upload / Replace QRIS image (Admin)
if ($method === 'POST' && $route === '/api/booking-rules/qris') {
    requireAuth($pdo, true);
    $newPath = handleProductImageUpload('qris', 'qris');
    if (!$newPath) {
        respond(['message' => 'File gambar QRIS wajib dipilih.'], 400);
    }
    $oldPath = (string)$pdo->query('SELECT qris_image_url FROM booking_rules WHERE id = 1')->fetchColumn();
    $pdo->prepare('UPDATE booking_rules SET qris_image_url = ? WHERE id = 1')->execute([$newPath]);
    if ($oldPath && $oldPath !== $newPath) {
        deleteLocalProductImage($oldPath);
    }
    respond(['message' => 'Gambar QRIS berhasil diperbarui.', 'qris_image_url' => $newPath]);
}

// Products: List (includes variants & date/slot availability)
if ($method === 'GET' && $route === '/api/products') {
    $where = [];
    $params = [];
    if (!empty($_GET['category_id'])) {
        $where[] = 'p.category_id = ?';
        $params[] = (int)$_GET['category_id'];
    }
    $search = trim((string)($_GET['search'] ?? ''));
    if ($search !== '') {
        $where[] = '(p.name LIKE ? OR p.description LIKE ? OR c.name LIKE ?)';
        $q = "%{$search}%";
        array_push($params, $q, $q, $q);
    }
    $sql = 'SELECT p.id, p.category_id, c.name AS category_name, p.name, p.description, p.price_per_day, p.stock, p.image_url
            FROM products p LEFT JOIN categories c ON p.category_id = c.id';
    if ($where) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY p.id DESC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $sDate = trim((string)($_GET['start_date'] ?? date('Y-m-d')));
    $eDate = trim((string)($_GET['end_date'] ?? $sDate));
    $pTime = trim((string)($_GET['pickup_time'] ?? '08:00'));
    [$startAt, $endAt] = bookingWindow($sDate, $eDate, $pTime);
    $usage = getBookedUsage($pdo, $startAt, $endAt);

    respond(hydrateProductsWithAvailability($pdo, $rows, $usage));
}

// Products helpers: upload validation, variant sync & safe cleanup inside uploads/produk/
function productUploadDir(string $sub = 'produk'): string {
    $dir = __DIR__ . '/uploads/' . $sub;
    if (!is_dir($dir)) {
        mkdir($dir, 0777, true);
    }
    return $dir;
}

function deleteLocalProductImage(?string $imageUrl): void {
    if (!$imageUrl || strpos($imageUrl, '/uploads/') !== 0) {
        return;
    }
    $sub = strpos($imageUrl, '/uploads/dp/') === 0
        ? 'dp'
        : (strpos($imageUrl, '/uploads/qris/') === 0
            ? 'qris'
            : (strpos($imageUrl, '/uploads/produk/') === 0 ? 'produk' : ''));
    if ($sub === '') return;
    $filename = basename($imageUrl);
    if ($filename === '' || $filename === '.' || $filename === '..') {
        return;
    }
    $fullPath = productUploadDir($sub) . '/' . $filename;
    if (is_file($fullPath)) {
        @unlink($fullPath);
    }
}

function handleProductImageUpload(string $field = 'image', string $sub = 'produk'): ?string {
    if (!isset($_FILES[$field]) || $_FILES[$field]['error'] === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    $file = $_FILES[$field];
    if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
        respond(['message' => 'Ukuran foto maksimal 10MB.'], 400);
    }
    if ($file['error'] !== UPLOAD_ERR_OK) {
        respond(['message' => 'Gagal mengunggah file foto.'], 400);
    }
    if ((int)$file['size'] > 10 * 1024 * 1024) {
        respond(['message' => 'Ukuran foto maksimal 10MB.'], 400);
    }

    $mimeMap = [
        'image/jpeg' => 'jpg',
        'image/jpg'  => 'jpg',
        'image/png'  => 'png',
        'image/webp' => 'webp',
    ];
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = $finfo ? strtolower((string)finfo_file($finfo, $file['tmp_name'])) : '';
    if ($finfo) finfo_close($finfo);

    $origExt = strtolower(pathinfo((string)$file['name'], PATHINFO_EXTENSION));
    $allowedExts = ['jpg', 'jpeg', 'png', 'webp'];
    if (!isset($mimeMap[$mime]) || !in_array($origExt, $allowedExts, true)) {
        respond(['message' => 'Format foto harus JPG, JPEG, PNG, atau WEBP.'], 400);
    }

    $ext = $mimeMap[$mime];
    $uniqueName = $sub . '_' . time() . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
    $dest = productUploadDir($sub) . '/' . $uniqueName;

    $moved = is_uploaded_file($file['tmp_name'])
        ? move_uploaded_file($file['tmp_name'], $dest)
        : false;
    if (!$moved) {
        respond(['message' => 'Gagal menyimpan file foto ke server.'], 500);
    }
    return '/uploads/' . $sub . '/' . $uniqueName;
}

function readProductPayload(): array {
    $ct = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
    if (strpos($ct, 'multipart/form-data') !== false) {
        return $_POST;
    }
    return readJson();
}

function syncProductVariants(PDO $pdo, int $productId, $variantsRaw): void {
    $variants = is_string($variantsRaw) ? json_decode($variantsRaw, true) : $variantsRaw;
    if (!is_array($variants)) {
        return;
    }
    $clean = [];
    foreach ($variants as $v) {
        if (!is_array($v)) continue;
        $label = trim((string)($v['label'] ?? ''));
        if ($label === '') continue;
        $clean[] = [
            'id'             => !empty($v['id']) ? (int)$v['id'] : null,
            'label'          => $label,
            'stock'          => max(0, (int)($v['stock'] ?? 0)),
            'price_override' => (isset($v['price_override']) && $v['price_override'] !== '' && $v['price_override'] !== null)
                ? (float)$v['price_override'] : null,
        ];
    }

    $existingIds = $pdo->prepare('SELECT id FROM product_variants WHERE product_id = ?');
    $existingIds->execute([$productId]);
    $validExisting = array_map('intval', $existingIds->fetchAll(PDO::FETCH_COLUMN));

    $keptIds = [];
    $upd = $pdo->prepare('UPDATE product_variants SET label = ?, stock = ?, price_override = ? WHERE id = ? AND product_id = ?');
    $ins = $pdo->prepare('INSERT INTO product_variants (product_id, label, stock, price_override) VALUES (?, ?, ?, ?)');
    foreach ($clean as $v) {
        if ($v['id'] && in_array($v['id'], $validExisting, true)) {
            $upd->execute([$v['label'], $v['stock'], $v['price_override'], $v['id'], $productId]);
            $keptIds[] = $v['id'];
        } else {
            $ins->execute([$productId, $v['label'], $v['stock'], $v['price_override']]);
            $keptIds[] = (int)$pdo->lastInsertId();
        }
    }

    foreach ($validExisting as $oldId) {
        if (!in_array($oldId, $keptIds, true)) {
            $pdo->prepare('DELETE FROM product_variants WHERE id = ?')->execute([$oldId]);
        }
    }

    if ($clean) {
        $totalStock = array_sum(array_map(fn($v) => $v['stock'], $clean));
        $pdo->prepare('UPDATE products SET stock = ? WHERE id = ?')->execute([$totalStock, $productId]);
    }
}

// Products: Create (supports multipart/form-data and JSON)
if ($method === 'POST' && $route === '/api/products') {
    requireAuth($pdo, true);
    $in = readProductPayload();
    $name = trim((string)($in['name'] ?? ''));
    $price = (float)($in['price_per_day'] ?? -1);
    $stock = (int)($in['stock'] ?? 0);
    if ($name === '' || $price < 0 || $stock < 0) {
        respond(['message' => 'Nama barang, harga sewa, dan stok valid wajib diisi.'], 400);
    }
    $catId = !empty($in['category_id']) ? (int)$in['category_id'] : null;
    $desc = trim((string)($in['description'] ?? ''));
    $uploadedPath = handleProductImageUpload('image');
    $img = $uploadedPath ?? trim((string)($in['image_url'] ?? ''));

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('INSERT INTO products (category_id, name, description, price_per_day, stock, image_url) VALUES (?, ?, ?, ?, ?, ?)');
        $stmt->execute([$catId, $name, $desc, $price, $stock, $img]);
        $prodId = (int)$pdo->lastInsertId();
        if (array_key_exists('variants', $in)) {
            syncProductVariants($pdo, $prodId, $in['variants']);
        }
        $pdo->commit();
        respond([
            'id'        => $prodId,
            'image_url' => $img,
            'message'   => 'Barang berhasil ditambahkan.',
        ], 201);
    } catch (Throwable $e) {
        $pdo->rollBack();
        if ($uploadedPath) deleteLocalProductImage($uploadedPath);
        respond(['message' => 'Gagal menyimpan barang: ' . $e->getMessage()], 500);
    }
}

// Products: Update (POST for multipart upload or PUT for JSON) / Delete
if (preg_match('#^/api/products/(\d+)$#', $route, $m)) {
    requireAuth($pdo, true);
    $id = (int)$m[1];

    $existingStmt = $pdo->prepare('SELECT id, image_url FROM products WHERE id = ?');
    $existingStmt->execute([$id]);
    $existing = $existingStmt->fetch();
    if (!$existing) {
        respond(['message' => 'Barang tidak ditemukan.'], 404);
    }

    if ($method === 'PUT' || $method === 'POST') {
        $in = readProductPayload();
        $name = trim((string)($in['name'] ?? ''));
        $price = (float)($in['price_per_day'] ?? -1);
        $stock = (int)($in['stock'] ?? 0);
        if ($name === '' || $price < 0 || $stock < 0) {
            respond(['message' => 'Nama barang, harga sewa, dan stok valid wajib diisi.'], 400);
        }
        $catId = !empty($in['category_id']) ? (int)$in['category_id'] : null;
        $desc = trim((string)($in['description'] ?? ''));

        $uploadedPath = $method === 'POST' ? handleProductImageUpload('image') : null;
        $oldImageUrl = (string)($existing['image_url'] ?? '');
        if ($uploadedPath !== null) {
            $newImageUrl = $uploadedPath;
        } elseif (array_key_exists('image_url', $in) && trim((string)$in['image_url']) !== '') {
            $newImageUrl = trim((string)$in['image_url']);
        } else {
            $newImageUrl = $oldImageUrl;
        }

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('UPDATE products SET category_id = ?, name = ?, description = ?, price_per_day = ?, stock = ?, image_url = ? WHERE id = ?');
            $stmt->execute([$catId, $name, $desc, $price, $stock, $newImageUrl, $id]);
            if (array_key_exists('variants', $in)) {
                syncProductVariants($pdo, $id, $in['variants']);
            }
            $pdo->commit();
            if ($uploadedPath !== null && $oldImageUrl !== $newImageUrl) {
                deleteLocalProductImage($oldImageUrl);
            }
            respond(['message' => 'Barang berhasil diperbarui.', 'image_url' => $newImageUrl]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            if ($uploadedPath) deleteLocalProductImage($uploadedPath);
            respond(['message' => 'Gagal memperbarui barang: ' . $e->getMessage()], 500);
        }
    }

    if ($method === 'DELETE') {
        $stmt = $pdo->prepare('DELETE FROM products WHERE id = ?');
        $stmt->execute([$id]);
        deleteLocalProductImage($existing['image_url'] ?? null);
        respond(['message' => 'Barang dan fotonya berhasil dihapus.']);
    }
}

// Bundles: List
if ($method === 'GET' && $route === '/api/bundles') {
    $showAll = !empty($_GET['all']);
    $sql = $showAll
        ? 'SELECT * FROM bundles ORDER BY id DESC'
        : 'SELECT * FROM bundles WHERE is_active = 1 ORDER BY id DESC';
    $bundles = $pdo->query($sql)->fetchAll();

    $sDate = trim((string)($_GET['start_date'] ?? date('Y-m-d')));
    $eDate = trim((string)($_GET['end_date'] ?? $sDate));
    $pTime = trim((string)($_GET['pickup_time'] ?? '08:00'));
    [$startAt, $endAt] = bookingWindow($sDate, $eDate, $pTime);
    $usage = getBookedUsage($pdo, $startAt, $endAt);

    respond(hydrateBundlesWithAvailability($pdo, $bundles, $usage));
}

// Bundles: Create (Admin)
if ($method === 'POST' && $route === '/api/bundles') {
    requireAuth($pdo, true);
    $in = readProductPayload();
    $name = trim((string)($in['name'] ?? ''));
    $price = (float)($in['price_per_day'] ?? -1);
    $desc = trim((string)($in['description'] ?? ''));
    $itemsRaw = $in['items'] ?? [];
    $items = is_string($itemsRaw) ? json_decode($itemsRaw, true) : $itemsRaw;
    if ($name === '' || $price < 0 || !is_array($items) || count($items) === 0) {
        respond(['message' => 'Nama paket, harga sewa, dan minimal 1 alat penyusun wajib diisi.'], 400);
    }

    $uploadedPath = handleProductImageUpload('image');
    $img = $uploadedPath ?? trim((string)($in['image_url'] ?? ''));
    $isActive = isset($in['is_active']) ? ((int)$in['is_active'] ? 1 : 0) : 1;

    $pdo->beginTransaction();
    try {
        $pdo->prepare('INSERT INTO bundles (name, description, price_per_day, image_url, is_active) VALUES (?, ?, ?, ?, ?)')
            ->execute([$name, $desc, $price, $img, $isActive]);
        $bundleId = (int)$pdo->lastInsertId();
        $insItem = $pdo->prepare('INSERT INTO bundle_items (bundle_id, product_id, quantity) VALUES (?, ?, ?)');
        foreach ($items as $it) {
            $pId = (int)($it['product_id'] ?? 0);
            $qty = max(1, (int)($it['quantity'] ?? 1));
            if ($pId > 0) $insItem->execute([$bundleId, $pId, $qty]);
        }
        $pdo->commit();
        respond(['id' => $bundleId, 'image_url' => $img, 'message' => 'Paket berhasil ditambahkan.'], 201);
    } catch (Throwable $e) {
        $pdo->rollBack();
        if ($uploadedPath) deleteLocalProductImage($uploadedPath);
        respond(['message' => 'Gagal menyimpan paket: ' . $e->getMessage()], 500);
    }
}

// Bundles: Update / Delete (Admin)
if (preg_match('#^/api/bundles/(\d+)$#', $route, $m)) {
    requireAuth($pdo, true);
    $id = (int)$m[1];
    $existingStmt = $pdo->prepare('SELECT * FROM bundles WHERE id = ?');
    $existingStmt->execute([$id]);
    $existing = $existingStmt->fetch();
    if (!$existing) {
        respond(['message' => 'Paket tidak ditemukan.'], 404);
    }

    if ($method === 'PUT' || $method === 'POST') {
        $in = readProductPayload();
        $name = trim((string)($in['name'] ?? ''));
        $price = (float)($in['price_per_day'] ?? -1);
        $desc = trim((string)($in['description'] ?? ''));
        $itemsRaw = $in['items'] ?? [];
        $items = is_string($itemsRaw) ? json_decode($itemsRaw, true) : $itemsRaw;
        if ($name === '' || $price < 0 || !is_array($items) || count($items) === 0) {
            respond(['message' => 'Nama paket, harga sewa, dan minimal 1 alat penyusun wajib diisi.'], 400);
        }

        $uploadedPath = $method === 'POST' ? handleProductImageUpload('image') : null;
        $oldImg = (string)($existing['image_url'] ?? '');
        $newImg = $uploadedPath ?? (trim((string)($in['image_url'] ?? '')) ?: $oldImg);
        $isActive = isset($in['is_active']) ? ((int)$in['is_active'] ? 1 : 0) : (int)$existing['is_active'];

        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE bundles SET name = ?, description = ?, price_per_day = ?, image_url = ?, is_active = ? WHERE id = ?')
                ->execute([$name, $desc, $price, $newImg, $isActive, $id]);
            $pdo->prepare('DELETE FROM bundle_items WHERE bundle_id = ?')->execute([$id]);
            $insItem = $pdo->prepare('INSERT INTO bundle_items (bundle_id, product_id, quantity) VALUES (?, ?, ?)');
            foreach ($items as $it) {
                $pId = (int)($it['product_id'] ?? 0);
                $qty = max(1, (int)($it['quantity'] ?? 1));
                if ($pId > 0) $insItem->execute([$id, $pId, $qty]);
            }
            $pdo->commit();
            if ($uploadedPath !== null && $oldImg !== $newImg) {
                deleteLocalProductImage($oldImg);
            }
            respond(['message' => 'Paket berhasil diperbarui.', 'image_url' => $newImg]);
        } catch (Throwable $e) {
            $pdo->rollBack();
            if ($uploadedPath) deleteLocalProductImage($uploadedPath);
            respond(['message' => 'Gagal memperbarui paket: ' . $e->getMessage()], 500);
        }
    }

    if ($method === 'DELETE') {
        $pdo->prepare('DELETE FROM bundles WHERE id = ?')->execute([$id]);
        deleteLocalProductImage($existing['image_url'] ?? null);
        respond(['message' => 'Paket berhasil dihapus.']);
    }
}

// Schedule & Item Shortage Inspector
if ($method === 'GET' && $route === '/api/schedule') {
    $rules = getBookingRules($pdo);
    $slots = buildTimeSlots($rules['slot_interval_hours']);
    $date = trim((string)($_GET['date'] ?? date('Y-m-d')));
    $endDate = trim((string)($_GET['end_date'] ?? $date));
    $pickupTime = trim((string)($_GET['pickup_time'] ?? ($slots[0] ?? '08:00')));
    if (!strtotime($date)) respond(['message' => 'Tanggal tidak valid.'], 400);
    if (!strtotime($endDate) || $endDate < $date) $endDate = $date;

    [$startAt, $endAt] = bookingWindow($date, $endDate, $pickupTime);
    $usage = getBookedUsage($pdo, $startAt, $endAt);

    $prodRows = $pdo->query('SELECT p.id, p.category_id, c.name AS category_name, p.name, p.description, p.price_per_day, p.stock, p.image_url FROM products p LEFT JOIN categories c ON p.category_id = c.id ORDER BY p.name ASC')->fetchAll();
    $products = hydrateProductsWithAvailability($pdo, $prodRows, $usage);

    $bundleRows = $pdo->query('SELECT * FROM bundles WHERE is_active = 1 ORDER BY id DESC')->fetchAll();
    $bundles = hydrateBundlesWithAvailability($pdo, $bundleRows, $usage);

    $slotStatuses = [];
    $targetBundleId = !empty($_GET['bundle_id']) ? (int)$_GET['bundle_id'] : 0;
    $targetProductId = !empty($_GET['product_id']) ? (int)$_GET['product_id'] : 0;
    $targetVariantId = !empty($_GET['variant_id']) ? (int)$_GET['variant_id'] : 0;

    if ($targetBundleId > 0 || $targetProductId > 0) {
        foreach ($slots as $slot) {
            [$sAt, $eAt] = bookingWindow($date, $endDate, $slot);
            $sUsage = getBookedUsage($pdo, $sAt, $eAt);
            if ($targetBundleId > 0) {
                $bMatch = array_values(array_filter($bundleRows, fn($b) => (int)$b['id'] === $targetBundleId));
                $hydrated = hydrateBundlesWithAvailability($pdo, $bMatch, $sUsage);
                $b = $hydrated[0] ?? null;
                $avail = $b ? $b['available_qty'] > 0 : false;
                $shortages = $b['shortages'] ?? [];
                $reason = !$avail && $shortages
                    ? ('Penuh mulai ' . $slot . ': ' . implode(', ', array_map(fn($s) => "{$s['product_name']} kurang {$s['missing']} (tersisa {$s['available']}/{$s['needed']})", $shortages)))
                    : ($avail ? 'Tersedia' : 'Tidak tersedia');
                $slotStatuses[] = ['time' => $slot, 'available' => $avail, 'available_qty' => $b['available_qty'] ?? 0, 'reason' => $reason, 'shortages' => $shortages];
            } else {
                $pMatch = array_values(array_filter($prodRows, fn($p) => (int)$p['id'] === $targetProductId));
                $hydrated = hydrateProductsWithAvailability($pdo, $pMatch, $sUsage);
                $p = $hydrated[0] ?? null;
                $qty = 0;
                if ($p) {
                    if ($targetVariantId > 0) {
                        $vMatch = array_values(array_filter($p['variants'], fn($v) => $v['id'] === $targetVariantId));
                        $qty = $vMatch[0]['available_stock'] ?? 0;
                    } else {
                        $qty = $p['available_stock'];
                    }
                }
                $slotStatuses[] = [
                    'time' => $slot,
                    'available' => $qty > 0,
                    'available_qty' => $qty,
                    'reason' => $qty > 0 ? "Tersedia ({$qty} unit)" : "Penuh mulai {$slot}",
                    'shortages' => [],
                ];
            }
        }
    }

    respond([
        'date'        => $date,
        'end_date'    => $endDate,
        'pickup_time' => $pickupTime,
        'rules'       => $rules,
        'time_slots'  => $slots,
        'products'    => $products,
        'bundles'     => $bundles,
        'slot_status' => $slotStatuses,
    ]);
}

// Bookings: My history
if ($method === 'GET' && $route === '/api/bookings/my') {
    $user = requireAuth($pdo);
    $stmt = $pdo->prepare('SELECT id, user_id, start_date, end_date, pickup_time, total_price, dp_amount, status, payment_deadline, payment_proof_url, paid_at, metode_pembayaran, bukti_bayar, status_pembayaran, cash_paid, notes, created_at FROM bookings WHERE user_id = ? ORDER BY id DESC');
    $stmt->execute([$user['id']]);
    respond(hydrateBookings($pdo, $stmt->fetchAll()));
}

// Bookings: List all (Admin)
if ($method === 'GET' && $route === '/api/bookings') {
    requireAuth($pdo, true);
    $rows = $pdo->query('
        SELECT b.id, b.user_id, u.name AS user_name, u.phone AS user_phone,
               b.start_date, b.end_date, b.pickup_time, b.total_price, b.dp_amount,
               b.status, b.payment_deadline, b.payment_proof_url, b.paid_at,
               b.metode_pembayaran, b.bukti_bayar, b.status_pembayaran, b.cash_paid,
               b.notes, b.created_at
        FROM bookings b
        JOIN users u ON b.user_id = u.id
        ORDER BY b.id DESC
    ')->fetchAll();
    respond(hydrateBookings($pdo, $rows));
}

// Bookings: Create (supports JSON & multipart/form-data for Cash/QRIS + proof upload)
if ($method === 'POST' && $route === '/api/bookings') {
    $user = requireAuth($pdo);
    $in = readProductPayload();
    $start = trim((string)($in['start_date'] ?? ''));
    $end = trim((string)($in['end_date'] ?? ''));
    $pickupTime = trim((string)($in['pickup_time'] ?? '08:00'));
    $notes = trim((string)($in['notes'] ?? ''));
    $rawMethod = trim((string)($in['metode_pembayaran'] ?? 'QRIS'));
    $payMethod = strcasecmp($rawMethod, 'Cash') === 0 ? 'Cash' : 'QRIS';
    $cashPaid = isset($in['cash_paid']) && $in['cash_paid'] !== '' ? (float)$in['cash_paid'] : null;

    $itemsRaw = $in['items'] ?? [];
    $items = is_string($itemsRaw) ? json_decode($itemsRaw, true) : $itemsRaw;

    $sTs = strtotime($start);
    $eTs = strtotime($end);
    if (!$sTs || !$eTs || $eTs < $sTs) {
        respond(['message' => 'Tanggal sewa tidak valid.'], 400);
    }
    if (!is_array($items) || count($items) === 0) {
        respond(['message' => 'Keranjang tidak boleh kosong.'], 400);
    }

    $rules = getBookingRules($pdo);
    [$startAt, $endAt, $days, $cleanTime] = bookingWindow($start, $end, $pickupTime);

    $startAtTs = strtotime($startAt);
    $maxEndTs = strtotime('+' . $rules['max_advance_days'] . ' days');
    if ($startAtTs > $maxEndTs) {
        respond(['message' => "Booking maksimal {$rules['max_advance_days']} hari ke depan."], 400);
    }

    $pdo->beginTransaction();
    try {
        $usage = getBookedUsage($pdo, $startAt, $endAt);
        $neededProd = [];
        $neededVar = [];
        $prodMeta = [];
        $varMeta = [];
        $resolved = [];
        $totalPerDay = 0.0;

        $getProd = $pdo->prepare('SELECT id, name, price_per_day, stock FROM products WHERE id = ?');
        $getVar = $pdo->prepare('SELECT id, product_id, label, stock, price_override FROM product_variants WHERE id = ?');
        $getBundle = $pdo->prepare('SELECT id, name, price_per_day, is_active FROM bundles WHERE id = ?');
        $getBundleItems = $pdo->prepare('SELECT bi.product_id, bi.quantity, p.name, p.stock FROM bundle_items bi JOIN products p ON bi.product_id = p.id WHERE bi.bundle_id = ?');

        foreach ($items as $it) {
            $qty = (int)($it['quantity'] ?? 0);
            $bundleId = !empty($it['bundle_id']) ? (int)$it['bundle_id'] : 0;
            $pId = !empty($it['product_id']) ? (int)$it['product_id'] : 0;
            $vId = !empty($it['variant_id']) ? (int)$it['variant_id'] : 0;
            if ($qty <= 0 || ($bundleId <= 0 && $pId <= 0)) {
                throw new RuntimeException('Item pesanan tidak valid.');
            }

            if ($bundleId > 0) {
                $getBundle->execute([$bundleId]);
                $bundle = $getBundle->fetch();
                if (!$bundle || !(int)$bundle['is_active']) {
                    throw new RuntimeException("Paket #{$bundleId} tidak ditemukan.");
                }
                $getBundleItems->execute([$bundleId]);
                $bItems = $getBundleItems->fetchAll();
                if (!$bItems) {
                    throw new RuntimeException("Paket {$bundle['name']} tidak memiliki komponen alat.");
                }
                foreach ($bItems as $bi) {
                    $cpId = (int)$bi['product_id'];
                    $neededProd[$cpId] = ($neededProd[$cpId] ?? 0) + ($qty * (int)$bi['quantity']);
                    $prodMeta[$cpId] = ['name' => $bi['name'], 'stock' => (int)$bi['stock']];
                }
                $price = (float)$bundle['price_per_day'];
                $totalPerDay += $price * $qty;
                $resolved[] = [null, null, '', $bundleId, $bundle['name'], $qty, $price];
            } else {
                $getProd->execute([$pId]);
                $prod = $getProd->fetch();
                if (!$prod) {
                    throw new RuntimeException("Produk #{$pId} tidak ditemukan.");
                }
                $prodMeta[$pId] = ['name' => $prod['name'], 'stock' => (int)$prod['stock']];
                $neededProd[$pId] = ($neededProd[$pId] ?? 0) + $qty;

                $varLabel = '';
                $price = (float)$prod['price_per_day'];
                if ($vId > 0) {
                    $getVar->execute([$vId]);
                    $var = $getVar->fetch();
                    if (!$var || (int)$var['product_id'] !== $pId) {
                        throw new RuntimeException("Varian untuk {$prod['name']} tidak valid.");
                    }
                    $varLabel = $var['label'];
                    if ($var['price_override'] !== null) {
                        $price = (float)$var['price_override'];
                    }
                    $varMeta[$vId] = ['name' => "{$prod['name']} ({$varLabel})", 'stock' => (int)$var['stock']];
                    $neededVar[$vId] = ($neededVar[$vId] ?? 0) + $qty;
                }
                $totalPerDay += $price * $qty;
                $displayName = $varLabel !== '' ? "{$prod['name']} ({$varLabel})" : $prod['name'];
                $resolved[] = [$pId, $vId ?: null, $varLabel, null, $displayName, $qty, $price];
            }
        }

        // Check shortages across all required variants and products
        $shortages = [];
        foreach ($neededVar as $vId => $need) {
            $avail = max(0, $varMeta[$vId]['stock'] - ($usage['variants'][$vId] ?? 0));
            if ($avail < $need) {
                $shortages[] = [
                    'name'      => $varMeta[$vId]['name'],
                    'needed'    => $need,
                    'available' => $avail,
                    'missing'   => $need - $avail,
                ];
            }
        }
        foreach ($neededProd as $pId => $need) {
            $avail = max(0, $prodMeta[$pId]['stock'] - ($usage['products'][$pId] ?? 0));
            if ($avail < $need) {
                $shortages[] = [
                    'name'      => $prodMeta[$pId]['name'],
                    'needed'    => $need,
                    'available' => $avail,
                    'missing'   => $need - $avail,
                ];
            }
        }

        if ($shortages) {
            $pdo->rollBack();
            $summary = implode('; ', array_map(fn($s) => "{$s['name']} kurang {$s['missing']} (tersisa {$s['available']}, butuh {$s['needed']})", $shortages));
            respond([
                'message'   => "Stok tidak cukup pada {$start} {$cleanTime}: {$summary}.",
                'shortages' => $shortages,
            ], 400);
        }

        $totalPrice = $totalPerDay * $days;
        $dpAmount = round($totalPrice * ($rules['dp_percent'] / 100));
        $proofPath = ($payMethod === 'QRIS') ? handleProductImageUpload('proof', 'dp') : null;
        $paidAt = $proofPath ? date('Y-m-d H:i:s') : null;

        if ($payMethod === 'Cash') {
            $status = 'Menunggu Pembayaran Tunai';
            $payStatus = 'Belum Lunas';
            $deadline = null;
        } elseif ($proofPath !== null) {
            $status = 'Menunggu Konfirmasi';
            $payStatus = 'Menunggu Verifikasi';
            $deadline = null;
        } elseif ($rules['require_approval_without_dp']) {
            $status = 'Menunggu Konfirmasi';
            $payStatus = 'Belum Lunas';
            $deadline = null;
        } else {
            $status = 'Menunggu Pembayaran';
            $payStatus = 'Belum Lunas';
            $deadline = date('Y-m-d H:i:s', time() + ($rules['dp_deadline_minutes'] * 60));
        }

        $insB = $pdo->prepare('INSERT INTO bookings (user_id, start_date, end_date, pickup_time, total_price, dp_amount, status, payment_deadline, payment_proof_url, paid_at, metode_pembayaran, bukti_bayar, status_pembayaran, cash_paid, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $insB->execute([
            $user['id'], $start, $end, $cleanTime, $totalPrice, $dpAmount,
            $status, $deadline, $proofPath ?? '', $paidAt,
            $payMethod, $proofPath ?? '', $payStatus, $cashPaid, $notes,
        ]);
        $bookingId = (int)$pdo->lastInsertId();

        $insItem = $pdo->prepare('INSERT INTO booking_items (booking_id, product_id, variant_id, variant_label, bundle_id, product_name, quantity, price_per_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        foreach ($resolved as [$pId, $vId, $vLbl, $bId, $pName, $qty, $price]) {
            $insItem->execute([$bookingId, $pId, $vId, $vLbl, $bId, $pName, $qty, $price]);
        }

        $pdo->commit();
        $msg = $payMethod === 'Cash'
            ? 'Pesanan dibuat! Silakan bayar tunai saat pengambilan alat di kasir.'
            : ($proofPath
                ? 'Bukti pembayaran QRIS diterima! Menunggu verifikasi Admin.'
                : ($status === 'Menunggu Pembayaran'
                    ? "Pesanan dibuat! Bayar DP Rp " . number_format($dpAmount, 0, ',', '.') . " sebelum {$deadline}."
                    : 'Pesanan berhasil dibuat dan menunggu konfirmasi Admin.'));

        respond([
            'id'                => $bookingId,
            'total_price'       => $totalPrice,
            'dp_amount'         => $dpAmount,
            'status'            => $status,
            'metode_pembayaran' => $payMethod,
            'status_pembayaran' => $payStatus,
            'bukti_bayar'       => $proofPath ?? '',
            'payment_deadline'  => $deadline,
            'message'           => $msg,
        ], 201);
    } catch (Throwable $e) {
        $pdo->rollBack();
        if (!empty($proofPath)) deleteLocalProductImage($proofPath);
        respond(['message' => $e->getMessage()], 400);
    }
}

// Bookings: Pay / Upload DP proof (User owner or Admin)
if ($method === 'POST' && preg_match('#^/api/bookings/(\d+)/pay-dp$#', $route, $m)) {
    $user = requireAuth($pdo);
    $id = (int)$m[1];
    $stmt = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
    $stmt->execute([$id]);
    $booking = $stmt->fetch();
    if (!$booking) {
        respond(['message' => 'Pesanan tidak ditemukan.'], 404);
    }
    if ((int)$booking['user_id'] !== $user['id'] && strtolower(trim($user['role'])) !== 'admin') {
        respond(['message' => 'Akses ditolak.'], 403);
    }
    if ($booking['status'] === 'Kedaluwarsa') {
        respond(['message' => 'Booking sudah kedaluwarsa karena melewati batas waktu DP. Silakan booking ulang.'], 400);
    }
    if (!in_array($booking['status'], ['Menunggu Pembayaran', 'Menunggu Pembayaran Tunai'], true)) {
        respond(['message' => "Pesanan berstatus {$booking['status']}, tidak memerlukan pembayaran DP."], 400);
    }

    $proofPath = handleProductImageUpload('proof', 'dp');
    $now = date('Y-m-d H:i:s');
    $finalProof = $proofPath ?: ($booking['bukti_bayar'] ?: $booking['payment_proof_url']);
    $pdo->prepare('UPDATE bookings SET status = "Menunggu Konfirmasi", metode_pembayaran = "QRIS", payment_proof_url = ?, bukti_bayar = ?, status_pembayaran = "Menunggu Verifikasi", paid_at = ? WHERE id = ?')
        ->execute([$finalProof, $finalProof, $now, $id]);

    respond([
        'message'           => 'Bukti QRIS diterima. Menunggu verifikasi Admin.',
        'status'            => 'Menunggu Konfirmasi',
        'status_pembayaran' => 'Menunggu Verifikasi',
        'payment_proof_url' => $finalProof,
        'bukti_bayar'       => $finalProof,
    ]);
}

// Bookings: Admin verifies / marks payment as Lunas
if ($method === 'PUT' && preg_match('#^/api/bookings/(\d+)/verify-payment$#', $route, $m)) {
    requireAuth($pdo, true);
    $id = (int)$m[1];
    $stmt = $pdo->prepare('SELECT id, status FROM bookings WHERE id = ?');
    $stmt->execute([$id]);
    $booking = $stmt->fetch();
    if (!$booking) {
        respond(['message' => 'Pesanan tidak ditemukan.'], 404);
    }
    $nextOrderStatus = in_array($booking['status'], ['Menunggu Pembayaran', 'Menunggu Pembayaran Tunai'], true)
        ? 'Menunggu Konfirmasi'
        : $booking['status'];
    $now = date('Y-m-d H:i:s');
    $pdo->prepare('UPDATE bookings SET status_pembayaran = "Lunas", status = ?, paid_at = COALESCE(paid_at, ?) WHERE id = ?')
        ->execute([$nextOrderStatus, $now, $id]);
    respond([
        'message'           => 'Pembayaran ditandai Lunas.',
        'status_pembayaran' => 'Lunas',
        'status'            => $nextOrderStatus,
    ]);
}

// Bookings: User cancels own pending booking
if ($method === 'POST' && preg_match('#^/api/bookings/(\d+)/cancel$#', $route, $m)) {
    $user = requireAuth($pdo);
    $id = (int)$m[1];
    $stmt = $pdo->prepare('SELECT id, user_id, status FROM bookings WHERE id = ?');
    $stmt->execute([$id]);
    $booking = $stmt->fetch();
    if (!$booking) {
        respond(['message' => 'Pesanan tidak ditemukan.'], 404);
    }
    if ((int)$booking['user_id'] !== $user['id'] && strtolower(trim($user['role'])) !== 'admin') {
        respond(['message' => 'Akses ditolak.'], 403);
    }
    if (!in_array($booking['status'], ['Menunggu Pembayaran', 'Menunggu Pembayaran Tunai', 'Menunggu Konfirmasi'], true)) {
        respond(['message' => "Pesanan berstatus {$booking['status']} tidak dapat dibatalkan."], 400);
    }
    $pdo->prepare('UPDATE bookings SET status = "Dibatalkan" WHERE id = ?')->execute([$id]);
    respond(['message' => 'Pesanan berhasil dibatalkan dan unit kembali tersedia.']);
}

// Bookings: Update status (Admin)
if ($method === 'PUT' && preg_match('#^/api/bookings/(\d+)/status$#', $route, $m)) {
    requireAuth($pdo, true);
    $id = (int)$m[1];
    $in = readJson();
    $newStatus = trim((string)($in['status'] ?? ''));
    $allowed = ['Menunggu Pembayaran', 'Menunggu Pembayaran Tunai', 'Menunggu Konfirmasi', 'Sedang Disewa', 'Selesai', 'Dibatalkan', 'Kedaluwarsa'];
    if (!in_array($newStatus, $allowed, true)) {
        respond(['message' => 'Status tidak valid.'], 400);
    }

    $stmt = $pdo->prepare('SELECT id, status FROM bookings WHERE id = ?');
    $stmt->execute([$id]);
    $booking = $stmt->fetch();
    if (!$booking) {
        respond(['message' => 'Pesanan tidak ditemukan.'], 404);
    }

    $pdo->prepare('UPDATE bookings SET status = ? WHERE id = ?')->execute([$newStatus, $id]);
    respond(['message' => "Status diubah ke {$newStatus}."]);
}

respond(['message' => "Endpoint tidak ditemukan: {$method} {$route}"], 404);
