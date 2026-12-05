<?php
declare(strict_types=1);

// Get request information
$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$pdo = db();

// Find user by username
function auth_get_user(PDO $pdo, string $username): ?array
{
    $query = $pdo->prepare(
        'SELECT id, username, password_hash, is_admin
         FROM users
         WHERE username = ?'
    );

    $query->execute([$username]);

    $user = $query->fetch();

    return $user ?: null;
}

// Return public user information
function auth_user_data(array $user): array
{
    return [
        'id' => (int) $user['id'],
        'username' => $user['username'],
        'is_admin' => (int) $user['is_admin']
    ];
}

// Handle authentication requests
switch ($method . ' ' . $rest) {

    // REGISTER
    case 'POST /register':

        $data = json_body();

        $username = trim((string) ($data['username'] ?? ''));
        $password = (string) ($data['password'] ?? '');
        $isAdmin = !empty($data['is_admin']) ? 1 : 0;

        $errors = [];

        if ($username === '') {
            $errors['username'] = 'required';
        }

        if ($password === '') {
            $errors['password'] = 'required';
        }

        if (!empty($errors)) {
            send_error(422, 'VALIDATION', [
                'fields' => $errors
            ]);
        }

        if (auth_get_user($pdo, $username) !== null) {
            send_error(409, 'USERNAME_TAKEN');
        }

        $passwordHash = password_hash($password, PASSWORD_DEFAULT);

        $userId = db_insert_and_get_id($pdo, 'users', [
            'username' => $username,
            'password_hash' => $passwordHash,
            'is_admin' => $isAdmin
        ]);

        send_json(201, [
            'id' => $userId,
            'username' => $username,
            'is_admin' => $isAdmin
        ]);

        break;

    // LOGIN
    case 'POST /login':

        $data = json_body();

        $username = (string) ($data['username'] ?? '');
        $password = (string) ($data['password'] ?? '');

        $user = auth_get_user($pdo, $username);

        if (
            $user === null ||
            !password_verify($password, $user['password_hash'])
        ) {
            send_error(401, 'INVALID_CREDENTIALS');
        }

        session_regenerate_id(true);

        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['username'] = $user['username'];

        send_json(200, auth_user_data($user) + [
            'token' => session_id()
        ]);

        break;

    // LOGOUT
    case 'POST /logout':

        $_SESSION = [];

        session_destroy();

        send_json(200, [
            'ok' => true
        ]);

        break;

    // CURRENT USER
    case 'GET /me':

        if (empty($_SESSION['user_id'])) {
            send_error(401, 'AUTH_REQUIRED');
        }

        $query = $pdo->prepare(
            'SELECT id, username, is_admin
             FROM users
             WHERE id = ?'
        );

        $query->execute([
            (int) $_SESSION['user_id']
        ]);

        $user = $query->fetch();

        if (!$user) {
            send_error(401, 'AUTH_REQUIRED');
        }

        send_json(200, auth_user_data($user));

        break;

    // UNKNOWN REQUEST
    default:

        send_error(404, 'NOT_FOUND');
}
