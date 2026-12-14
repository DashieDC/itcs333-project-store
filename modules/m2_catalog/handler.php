<?php
declare(strict_types=1);

// m2_catalog - products and categories (read only, admin module does the writing)
// GET /api/catalog/products            -> all products (optional ?category_id= and ?q=)
// GET /api/catalog/products/{id}       -> one product
// GET /api/catalog/categories          -> all categories

// rest is whatever comes after /api/catalog (e.g. "/products" or "/products/3")
$rest   = rtrim($GLOBALS['__route']['rest'] ?? '', '/');
$method = http_method();
$pdo    = db();


// ---------- helpers ----------

// turns a db row into the product shape from the contract
// (casting because the db gives back strings)
function catalog_format_product(array $row): array
{
    return [
        'id'          => (int) $row['id'],
        'category_id' => (int) $row['category_id'],
        'name'        => $row['name'],
        'price'       => (float) $row['price'],
        'stock'       => (int) $row['stock'],
    ];
}


// ---------- endpoints ----------

// GET /api/catalog/products
function catalog_list_products(PDO $pdo): void
{
    $sql    = 'SELECT id, category_id, name, price, stock FROM products';
    $where  = [];
    $params = [];

    // filter by category if one was given
    $categoryId = param_id($_GET['category_id'] ?? null);
    if ($categoryId !== null) {
        $where[]  = 'category_id = ?';
        $params[] = $categoryId;
    }

    // search by name
    $search = trim($_GET['q'] ?? '');
    if ($search !== '') {
        $where[]  = 'LOWER(name) LIKE ?';
        $params[] = '%' . strtolower($search) . '%';
    }

    if (count($where) > 0) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY id';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    $products = [];
    foreach ($stmt->fetchAll() as $row) {
        $products[] = catalog_format_product($row);
    }

    send_json(200, ['data' => $products]);
}

// GET /api/catalog/products/{id}
function catalog_show_product(PDO $pdo, int $productId): void
{
    $stmt = $pdo->prepare('SELECT id, category_id, name, price, stock FROM products WHERE id = ?');
    $stmt->execute([$productId]);
    $product = $stmt->fetch();

    if (!$product) {
        send_error(404, 'NOT_FOUND');
    }

    send_json(200, catalog_format_product($product));
}

// GET /api/catalog/categories
function catalog_list_categories(PDO $pdo): void
{
    $stmt = $pdo->prepare('SELECT id, name FROM categories ORDER BY id');
    $stmt->execute();

    $categories = [];
    foreach ($stmt->fetchAll() as $row) {
        $categories[] = [
            'id'   => (int) $row['id'],
            'name' => $row['name'],
        ];
    }

    send_json(200, ['data' => $categories]);
}


// ---------- routing ----------

if ($method === 'GET' && $rest === '/products') {
    catalog_list_products($pdo);
} elseif ($method === 'GET' && preg_match('#^/products/(\d+)$#', $rest, $match)) {
    catalog_show_product($pdo, (int) $match[1]);
} elseif ($method === 'GET' && $rest === '/categories') {
    catalog_list_categories($pdo);
} else {
    send_error(404, 'NOT_FOUND');
}
