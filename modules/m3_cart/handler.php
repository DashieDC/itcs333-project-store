<?php
declare(strict_types=1);

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    $user_id = $_SESSION['user_id'];
    $pdo = db();
    $stmt = $pdo->prepare("
        SELECT c.id, c.product_id, c.qty, p.price AS unit_price, (c.qty * p.price) AS subtotal
        FROM cart_items c
        JOIN products p ON c.product_id = p.id
        WHERE c.user_id = ?
    ");
    $stmt->execute([$user_id]);
    $cart_items = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $total = 0;
    foreach ($cart_items as $item) {
        $total += $item['subtotal'];
    }
    send_json(['data' => $cart_items, 'total' => $total]);

} elseif ($method === 'POST') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    $input = json_decode(file_get_contents('php://input'), true);
    $product_id = $input['product_id'] ?? null;
    $qty = $input['qty'] ?? 1;
    if (!$product_id || $qty < 1) {
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
    }
    $user_id = $_SESSION['user_id'];
    $pdo = db();
    $stmt = $pdo->prepare("SELECT price FROM products WHERE id = ?");
    $stmt->execute([$product_id]);
    $product = $stmt->fetch();
    if (!$product) {
        send_error(404, 'PRODUCT_NOT_FOUND');
    }
    $stmt = $pdo->prepare("
        INSERT INTO cart_items (user_id, product_id, qty)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE qty = qty + VALUES(qty)
    ");
    $stmt->execute([$user_id, $product_id, $qty]);
    $stmt = $pdo->prepare("SELECT id FROM cart_items WHERE user_id = ? AND product_id = ?");
    $stmt->execute([$user_id, $product_id]);
    $cart_item_id = $stmt->fetchColumn();
    send_json(['id' => $cart_item_id, 'product_id' => $product_id, 'qty' => $qty, 'unit_price' => $product['price'], 'subtotal' => $qty * $product['price']], 201);

} elseif ($method === 'PATCH') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    if (!$rest) {
        send_error(404, 'NOT_FOUND');
    }
    $input = json_decode(file_get_contents('php://input'), true);
    $qty = $input['qty'] ?? null;
    if ($qty === null || $qty < 1) {
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
    }
    $user_id = $_SESSION['user_id'];
    $pdo = db();
    $stmt = $pdo->prepare("SELECT c.id, c.product_id, p.price FROM cart_items c JOIN products p ON c.product_id = p.id WHERE c.id = ? AND c.user_id = ?");
    $stmt->execute([$rest, $user_id]);
    $item = $stmt->fetch();
    if (!$item) {
        send_error(404, 'NOT_FOUND');
    }
    $stmt = $pdo->prepare("UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?");
    $stmt->execute([$qty, $rest, $user_id]);
    send_json([
        'id' => (int)$rest,
        'product_id' => (int)$item['product_id'],
        'qty' => (int)$qty,
        'unit_price' => (float)$item['price'],
        'subtotal' => (float)($qty * $item['price'])
    ]);

} elseif ($method === 'DELETE') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    if (!$rest) {
        send_error(404, 'NOT_FOUND');
    }
    $user_id = $_SESSION['user_id'];
    $pdo = db();
    $stmt = $pdo->prepare("SELECT id FROM cart_items WHERE id = ? AND user_id = ?");
    $stmt->execute([$rest, $user_id]);
    $item = $stmt->fetch();
    if (!$item) {
        send_error(404, 'NOT_FOUND');
    }
    $stmt = $pdo->prepare("DELETE FROM cart_items WHERE id = ? AND user_id = ?");
    $stmt->execute([$rest, $user_id]);
    send_json(['deleted' => true]);
} else {
    send_error(405, 'METHOD_NOT_ALLOWED');
}