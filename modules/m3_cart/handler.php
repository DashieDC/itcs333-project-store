<?php
declare(strict_types=1);

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// rest looks like "/5" for /api/cart/5, so pull the number out
$line_id = null;
if (preg_match('#^/(\d+)$#', $rest, $m)) {
    $line_id = (int) $m[1];
}

if ($method === 'GET') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    $user_id = (int) $_SESSION['user_id'];
    $pdo = db();
    $stmt = $pdo->prepare("
        SELECT c.id, c.product_id, c.qty, p.price AS unit_price, (c.qty * p.price) AS subtotal
        FROM cart_items c
        JOIN products p ON c.product_id = p.id
        WHERE c.user_id = ?
        ORDER BY c.id
    ");
    $stmt->execute([$user_id]);
    $cart_items = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // db gives back strings so cast them to numbers
    $data = [];
    $total = 0.0;
    foreach ($cart_items as $item) {
        $data[] = [
            'id' => (int) $item['id'],
            'product_id' => (int) $item['product_id'],
            'qty' => (int) $item['qty'],
            'unit_price' => (float) $item['unit_price'],
            'subtotal' => (float) $item['subtotal'],
        ];
        $total += (float) $item['subtotal'];
    }
    send_json(200, ['data' => $data, 'total' => round($total, 2)]);

} elseif ($method === 'POST') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    $input = json_decode(file_get_contents('php://input'), true);
    $product_id = (int) ($input['product_id'] ?? 0);
    $qty = (int) ($input['qty'] ?? 1);
    if (!$product_id || $qty < 1) {
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
    }
    $user_id = (int) $_SESSION['user_id'];
    $pdo = db();
    $stmt = $pdo->prepare("SELECT price FROM products WHERE id = ?");
    $stmt->execute([$product_id]);
    $product = $stmt->fetch();
    if (!$product) {
        send_error(404, 'PRODUCT_NOT_FOUND');
    }
    $price = (float) $product['price'];

    // if the product is already in the cart add to its qty, otherwise make a new line
    $stmt = $pdo->prepare("SELECT id, qty FROM cart_items WHERE user_id = ? AND product_id = ?");
    $stmt->execute([$user_id, $product_id]);
    $existing = $stmt->fetch();

    if ($existing) {
        $cart_item_id = (int) $existing['id'];
        $qty = (int) $existing['qty'] + $qty;
        $stmt = $pdo->prepare("UPDATE cart_items SET qty = ? WHERE id = ?");
        $stmt->execute([$qty, $cart_item_id]);
    } else {
        $cart_item_id = db_insert_and_get_id($pdo, 'cart_items', [
            'user_id' => $user_id,
            'product_id' => $product_id,
            'qty' => $qty,
        ]);
    }

    send_json(201, [
        'id' => $cart_item_id,
        'product_id' => $product_id,
        'qty' => $qty,
        'unit_price' => $price,
        'subtotal' => round($qty * $price, 2),
    ]);

} elseif ($method === 'PATCH') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    if (!$line_id) {
        send_error(404, 'NOT_FOUND');
    }
    $input = json_decode(file_get_contents('php://input'), true);
    $qty = isset($input['qty']) ? (int) $input['qty'] : null;
    if ($qty === null || $qty < 1) {
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
    }
    $user_id = (int) $_SESSION['user_id'];
    $pdo = db();
    $stmt = $pdo->prepare("SELECT c.id, c.product_id, p.price FROM cart_items c JOIN products p ON c.product_id = p.id WHERE c.id = ? AND c.user_id = ?");
    $stmt->execute([$line_id, $user_id]);
    $item = $stmt->fetch();
    if (!$item) {
        send_error(404, 'NOT_FOUND');
    }
    $stmt = $pdo->prepare("UPDATE cart_items SET qty = ? WHERE id = ? AND user_id = ?");
    $stmt->execute([$qty, $line_id, $user_id]);
    send_json(200, [
        'id' => $line_id,
        'product_id' => (int) $item['product_id'],
        'qty' => $qty,
        'unit_price' => (float) $item['price'],
        'subtotal' => round($qty * (float) $item['price'], 2),
    ]);

} elseif ($method === 'DELETE') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    if (!$line_id) {
        send_error(404, 'NOT_FOUND');
    }
    $user_id = (int) $_SESSION['user_id'];
    $pdo = db();
    $stmt = $pdo->prepare("SELECT id FROM cart_items WHERE id = ? AND user_id = ?");
    $stmt->execute([$line_id, $user_id]);
    $item = $stmt->fetch();
    if (!$item) {
        send_error(404, 'NOT_FOUND');
    }
    $stmt = $pdo->prepare("DELETE FROM cart_items WHERE id = ? AND user_id = ?");
    $stmt->execute([$line_id, $user_id]);
    send_json(200, ['deleted' => true]);
} else {
    send_error(405, 'METHOD_NOT_ALLOWED');
}
