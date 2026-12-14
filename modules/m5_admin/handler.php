<?php
declare(strict_types=1);

/**
 * ITCS333 Project starter — m5_admin handler (module under construction).
 * Implement the endpoints in contracts/ for your module.
 * The routing context is in $GLOBALS['__route'] ('area', 'rest', 'uri').
 * Use db() from src/db.php and the helpers in src/http.php.
 */

$rest = $GLOBALS['__route']['rest'] ?? '';

// TODO: implement your module's endpoints here (see contracts/).

$method = http_method();
$pdo = db();

function check_admin($pdo)
{
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    $userId = (int) $_SESSION['user_id'];
    $stmt = $pdo->prepare('SELECT is_admin FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    $user = $stmt->fetch();
    if (!$user || (int) $user['is_admin'] != 1) {
        send_error(403, 'FORBIDDEN');
    }
    return $userId;
}

function check_product($data)
{
    $errors = [];
    if (!isset($data['name']) || trim($data['name']) == '') {
        $errors['name'] = 'required';
    }
    if (!isset($data['price']) || !is_numeric($data['price']) || $data['price'] < 0) {
        $errors['price'] = 'must be >= 0';
    }
    if (isset($data['stock']) && (!is_numeric($data['stock']) || $data['stock'] < 0)) {
        $errors['stock'] = 'must be >= 0';
    }
    if (!isset($data['category_id']) || !is_numeric($data['category_id'])) {
        $errors['category_id'] = 'required';
    }
    return $errors;
}

function find_product($pdo, $id)
{
    $stmt = $pdo->prepare('SELECT * FROM products WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->fetch();
}

function save_log($pdo, $adminId, $action)
{
    $stmt = $pdo->prepare('INSERT INTO admin_log (admin_id, action, created_at) VALUES (?, ?, ?)');
    $stmt->execute([$adminId, $action, gmdate('Y-m-d\TH:i:s\Z')]);
}

if ($method == 'POST' && $rest == '/products') {
    $adminId = check_admin($pdo);
    $data = json_body();
    $errors = check_product($data);
    if (count($errors) > 0) {
        send_error(422, 'VALIDATION', ['fields' => $errors]);
    }
    $stock = isset($data['stock']) ? (int) $data['stock'] : 0;
    $id = db_insert_and_get_id($pdo, 'products', [
        'category_id' => (int) $data['category_id'],
        'name' => trim($data['name']),
        'price' => (float) $data['price'],
        'stock' => $stock,
    ]);
    save_log($pdo, $adminId, 'create product ' . $id);
    send_json(201, [
        'id' => $id,
        'category_id' => (int) $data['category_id'],
        'name' => trim($data['name']),
        'price' => (float) $data['price'],
        'stock' => $stock,
    ]);
}

if ($method == 'PUT' && preg_match('#^/products/(\d+)$#', $rest, $match)) {
    $adminId = check_admin($pdo);
    $id = (int) $match[1];
    if (!find_product($pdo, $id)) {
        send_error(404, 'NOT_FOUND');
    }
    $data = json_body();
    $errors = check_product($data);
    if (count($errors) > 0) {
        send_error(422, 'VALIDATION', ['fields' => $errors]);
    }
    $stock = isset($data['stock']) ? (int) $data['stock'] : 0;
    $stmt = $pdo->prepare('UPDATE products SET category_id = ?, name = ?, price = ?, stock = ? WHERE id = ?');
    $stmt->execute([(int) $data['category_id'], trim($data['name']), (float) $data['price'], $stock, $id]);
    save_log($pdo, $adminId, 'update product ' . $id);
    $product = find_product($pdo, $id);
    send_json(200, [
        'id' => (int) $product['id'],
        'category_id' => (int) $product['category_id'],
        'name' => $product['name'],
        'price' => (float) $product['price'],
        'stock' => (int) $product['stock'],
    ]);
}

if ($method == 'DELETE' && preg_match('#^/products/(\d+)$#', $rest, $match)) {
    $adminId = check_admin($pdo);
    $id = (int) $match[1];
    if (!find_product($pdo, $id)) {
        send_error(404, 'NOT_FOUND');
    }
    try {
        $stmt = $pdo->prepare('DELETE FROM products WHERE id = ?');
        $stmt->execute([$id]);
    } catch (PDOException $e) {
        send_error(409, 'PRODUCT_IN_USE');
    }
    save_log($pdo, $adminId, 'delete product ' . $id);
    send_json(200, ['deleted' => true]);
}

if ($method == 'GET' && $rest == '/reports/sales') {
    check_admin($pdo);
    $stmt = $pdo->query('SELECT order_id, user_id, total, created_at FROM v_sales ORDER BY order_id');
    $rows = $stmt->fetchAll();
    $data = [];
    $revenue = 0;
    foreach ($rows as $row) {
        $data[] = [
            'order_id' => (int) $row['order_id'],
            'user_id' => (int) $row['user_id'],
            'total' => (float) $row['total'],
            'created_at' => $row['created_at'],
        ];
        $revenue = $revenue + (float) $row['total'];
    }
    send_json(200, ['data' => $data, 'revenue' => round($revenue, 2)]);
}

send_error(404, 'NOT_FOUND');