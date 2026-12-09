<?php
declare(strict_types=1);

// m4_orders - checkout, order history and order details
// POST /api/orders       -> checkout
// GET  /api/orders       -> my orders
// GET  /api/orders/{id}  -> one order + items

// rest is whatever comes after /api/orders (e.g. "" or "/10")
$rest   = rtrim($GLOBALS['__route']['rest'] ?? '', '/');
$method = http_method();
$pdo    = db();


// .....................HELPERS........................

// gets the logged in user's id, or 401 if not logged in
function orders_current_user_id(): int
{
    if (empty($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    return (int) $_SESSION['user_id'];
}

function orders_is_admin(PDO $pdo, int $userId): bool
{
    $stmt = $pdo->prepare('SELECT is_admin FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    $user = $stmt->fetch();

    return $user && (int) $user['is_admin'] === 1;
}

// loads an order with its items, returns null if it doesn't exist
function orders_load(PDO $pdo, int $orderId): ?array
{
    $stmt = $pdo->prepare('SELECT id, user_id, total, created_at FROM orders WHERE id = ?');
    $stmt->execute([$orderId]);
    $order = $stmt->fetch();

    if (!$order) {
        return null;
    }

    $stmt = $pdo->prepare('SELECT product_id, qty, unit_price FROM order_items WHERE order_id = ? ORDER BY id');
    $stmt->execute([$orderId]);

    $items = [];
    foreach ($stmt->fetchAll() as $row) {
        $items[] = [
            'product_id' => (int) $row['product_id'],
            'qty'        => (int) $row['qty'],
            'unit_price' => (float) $row['unit_price'],
        ];
    }

    // casting because the db gives back strings, contract needs numbers
    return [
        'id'         => (int) $order['id'],
        'user_id'    => (int) $order['user_id'],
        'total'      => (float) $order['total'],
        'created_at' => $order['created_at'],
        'items'      => $items,
    ];
}


// .............ENDPOINTS.......................

// POST /api/orders
function orders_checkout(PDO $pdo): void
{
    $userId = orders_current_user_id();

    // get the cart with the current price and stock of each product
    $stmt = $pdo->prepare(
        'SELECT cart_items.product_id, cart_items.qty, products.price, products.stock
         FROM cart_items
         JOIN products ON products.id = cart_items.product_id
         WHERE cart_items.user_id = ?
         ORDER BY cart_items.id'
    );
    $stmt->execute([$userId]);
    $cart = $stmt->fetchAll();

    if (count($cart) === 0) {
        send_error(400, 'CART_EMPTY');
    }

    // check stock and calculate the total
    $total = 0.0;
    foreach ($cart as $line) {
        $qty = (int) $line['qty'];

        if ($qty > (int) $line['stock']) {
            send_error(409, 'INSUFFICIENT_STOCK', ['product_id' => (int) $line['product_id']]);
        }

        $total += (float) $line['price'] * $qty;
    }
    $total = round($total, 2);

    // using a transaction so if anything fails nothing gets saved halfway
    $pdo->beginTransaction();
    try {
        $orderId = db_insert_and_get_id($pdo, 'orders', [
            'user_id'    => $userId,
            'total'      => $total,
            'created_at' => gmdate('Y-m-d\TH:i:s\Z'),
        ]);

        $addItem     = $pdo->prepare('INSERT INTO order_items (order_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?)');
        $reduceStock = $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

        foreach ($cart as $line) {
            // save the price at time of purchase in case it changes later
            $addItem->execute([$orderId, (int) $line['product_id'], (int) $line['qty'], (float) $line['price']]);
            $reduceStock->execute([(int) $line['qty'], (int) $line['product_id']]);
        }

        // empty the cart after ordering
        $clearCart = $pdo->prepare('DELETE FROM cart_items WHERE user_id = ?');
        $clearCart->execute([$userId]);

        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        send_error(500, 'SERVER_ERROR');
    }

    send_json(201, orders_load($pdo, $orderId));
}

// GET /api/orders (list only, no items)
function orders_list(PDO $pdo): void
{
    $userId = orders_current_user_id();

    $stmt = $pdo->prepare('SELECT id, total, created_at FROM orders WHERE user_id = ? ORDER BY id');
    $stmt->execute([$userId]);

    $orders = [];
    foreach ($stmt->fetchAll() as $row) {
        $orders[] = [
            'id'         => (int) $row['id'],
            'total'      => (float) $row['total'],
            'created_at' => $row['created_at'],
        ];
    }

    send_json(200, ['data' => $orders]);
}

// GET /api/orders/{id}
function orders_show(PDO $pdo, int $orderId): void
{
    $userId = orders_current_user_id();

    $order = orders_load($pdo, $orderId);
    if ($order === null) {
        send_error(404, 'NOT_FOUND');
    }

    // only the owner or an admin can view it
    if ($order['user_id'] !== $userId && !orders_is_admin($pdo, $userId)) {
        send_error(403, 'FORBIDDEN');
    }

    send_json(200, $order);
}


// ..........ROUTING....................

if ($method === 'POST' && $rest === '') {
    orders_checkout($pdo);
} elseif ($method === 'GET' && $rest === '') {
    orders_list($pdo);
} elseif ($method === 'GET' && preg_match('#^/(\d+)$#', $rest, $match)) {
    orders_show($pdo, (int) $match[1]);
} else {
    send_error(404, 'NOT_FOUND');
}
