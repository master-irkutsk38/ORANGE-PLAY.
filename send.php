<?php
header('Content-Type: application/json; charset=utf-8');

/*
 * SMTP-настройки SprintHost.
 * Сервер: smtp.master-irkutsk.ru
 * Порт: 465 (SSL)
 * По ответу поддержки: авторизация не обязательна.
 * Используется отправка без AUTH LOGIN.
 */

$smtp_host = 'smtp.master-irkutsk.ru';
$smtp_port = 465;
$smtp_username = 'info@master-irkutsk.ru';
$to = 'info@master-irkutsk.ru'; // Далее сработает настроенная пересылка на Яндекс.

function json_response($status, $message, $http_code)
{
    http_response_code($http_code);
    echo json_encode(array('status' => $status, 'message' => $message), JSON_UNESCAPED_UNICODE);
    exit;
}

function smtp_read_response($socket)
{
    $response = '';
    while (($line = fgets($socket, 515)) !== false) {
        $response .= $line;
        // SMTP: пробел после трёхзначного кода означает конец ответа.
        if (isset($line[3]) && $line[3] === ' ') {
            break;
        }
    }

    if ($response === '') {
        throw new Exception('SMTP-сервер не вернул ответ.');
    }

    return $response;
}

function smtp_expect($socket, $expected_codes)
{
    $response = smtp_read_response($socket);
    $code = (int) substr($response, 0, 3);

    if (!in_array($code, $expected_codes, true)) {
        throw new Exception('SMTP отклонил команду: ' . trim($response));
    }

    return $response;
}

function smtp_command($socket, $command, $expected_codes)
{
    if (fwrite($socket, $command . "\r\n") === false) {
        throw new Exception('Не удалось отправить SMTP-команду.');
    }

    return smtp_expect($socket, $expected_codes);
}

function clean_header_value($value)
{
    return trim(str_replace(array("\r", "\n"), '', (string) $value));
}

// Только POST-запросы.
if (!isset($_SERVER['REQUEST_METHOD']) || $_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response('error', 'Доступ запрещён.', 405);
}

// 1. Honeypot — скрытое поле для блокировки ботов.
$honeypot = isset($_POST['website']) ? trim((string) $_POST['website']) : '';
if ($honeypot !== '') {
    json_response('error', 'Спам заблокирован.', 400);
}

// 2. Согласие и телефон.
if (empty($_POST['consent'])) {
    json_response('error', 'Необходимо согласие на обработку персональных данных.', 400);
}

$phone = isset($_POST['phone']) ? strip_tags(trim((string) $_POST['phone'])) : '';
$digits = preg_replace('/\D+/', '', $phone);

if (strlen($digits) < 10) {
    json_response('error', 'Пожалуйста, укажите корректный номер телефона.', 400);
}

// 3. Данные формы.
$type = isset($_POST['type']) ? trim((string) $_POST['type']) : 'client';

if ($type === 'vacancy') {
    $subject_raw = 'Отклик на вакансию с сайта master-irkutsk.ru';
    $type_label = 'Отклик на вакансию';
} elseif ($type === 'review') {
    $subject_raw = 'Новый отзыв с сайта master-irkutsk.ru';
    $type_label = 'Отзыв клиента';
} else {
    $subject_raw = 'Новая заявка с сайта master-irkutsk.ru';
    $type_label = 'Заявка клиента';
}

$name = isset($_POST['name']) ? strip_tags(trim((string) $_POST['name'])) : '';
if ($name === '') {
    $name = 'Не указано';
}

$message = isset($_POST['message']) ? strip_tags(trim((string) $_POST['message'])) : '';
if ($message === '') {
    $message = 'Без сообщения';
}

$rating = isset($_POST['rating']) ? strip_tags(trim((string) $_POST['rating'])) : '';
$page_url = isset($_POST['page_url']) ? strip_tags(trim((string) $_POST['page_url'])) : 'Адрес не передан';

// Ограничиваем длину полей и убираем управляющие символы из заголовочных значений.
$name = substr($name, 0, 500);
$phone = substr($phone, 0, 100);
$page_url = substr($page_url, 0, 1000);
$rating = substr($rating, 0, 20);
$message = substr($message, 0, 10000);

// 4. Фильтр ссылок и распространённых спам-слов.
$check_text = $name . ' ' . $message;
$lower_text = function_exists('mb_strtolower') ? mb_strtolower($check_text, 'UTF-8') : strtolower($check_text);

$has_link = preg_match('/(?:https?:\/\/|www\.)\S+/iu', $lower_text) === 1;
$spam_words = array('seo', 'продвижение', 'раскрутка', 'трафик', 'лидогенерация', 'рассылка', 'рассылки', 'криптовалюта', 'казино', 'займ', 'займы');
$has_spam_word = false;

foreach ($spam_words as $word) {
    $pattern = '/(?<![[:alnum:]_])' . preg_quote($word, '/') . '(?![[:alnum:]_])/iu';
    if (preg_match($pattern, $lower_text)) {
        $has_spam_word = true;
        break;
    }
}

if ($has_link || $has_spam_word) {
    json_response('error', 'Запрещено отправлять ссылки и спам-рассылки.', 400);
}

// 5. Защита от повторной отправки — не чаще одного раза в 30 секунд на сессию.
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$session_key = 'last_order_time';
$last_send = isset($_SESSION[$session_key]) ? (int) $_SESSION[$session_key] : 0;

if ($last_send > 0 && (time() - $last_send) < 30) {
    json_response('error', 'Заявка уже отправлена. Подождите 30 секунд перед повторной отправкой.', 429);
}

// 6. Формируем письмо.
$body = "Тип обращения: " . $type_label . "\r\n";
$body .= "Имя: " . $name . "\r\n";
$body .= "Телефон: " . $phone . "\r\n";
$body .= "Страница отправки: " . $page_url . "\r\n";

if ($rating !== '') {
    $body .= "Оценка: " . $rating . " из 5\r\n";
}

$body .= "Сообщение:\r\n" . $message . "\r\n";

$from_email = $smtp_username;
$from_name = 'Заявка с сайта';
$encoded_subject = '=?UTF-8?B?' . base64_encode($subject_raw) . '?=';
$encoded_from_name = '=?UTF-8?B?' . base64_encode($from_name) . '?=';

$socket = null;

try {
    $ssl_context = stream_context_create(array(
        'ssl' => array(
            'verify_peer' => true,
            'verify_peer_name' => true,
            'allow_self_signed' => false
        )
    ));

    $socket = @stream_socket_client(
        'ssl://' . $smtp_host . ':' . $smtp_port,
        $errno,
        $errstr,
        20,
        STREAM_CLIENT_CONNECT,
        $ssl_context
    );

    if (!$socket) {
        throw new Exception('Не удалось подключиться к ' . $smtp_host . ':' . $smtp_port . '. ' . $errstr . ' (' . $errno . ').');
    }

    stream_set_timeout($socket, 20);

    smtp_expect($socket, array(220));
    smtp_command($socket, 'EHLO master-irkutsk.ru', array(250));
    smtp_command($socket, 'MAIL FROM:<' . $from_email . '>', array(250));
    smtp_command($socket, 'RCPT TO:<' . $to . '>', array(250, 251));
    smtp_command($socket, 'DATA', array(354));

    $headers = array();
    $headers[] = 'Date: ' . date('r');
    $headers[] = 'From: ' . $encoded_from_name . ' <' . $from_email . '>';
    $headers[] = 'To: <' . $to . '>';
    $headers[] = 'Reply-To: <' . $from_email . '>';
    $headers[] = 'Subject: ' . $encoded_subject;
    $headers[] = 'MIME-Version: 1.0';
    $headers[] = 'Content-Type: text/plain; charset=UTF-8';
    $headers[] = 'Content-Transfer-Encoding: 8bit';

    // Нормализуем переводы строк и экранируем строки, состоящие из точки.
    $safe_body = str_replace(array("\r\n", "\r"), "\n", $body);
    $safe_body = str_replace("\n", "\r\n", $safe_body);
    $safe_body = preg_replace('/(^|\r\n)\./', '$1..', $safe_body);

    $data = implode("\r\n", $headers) . "\r\n\r\n" . $safe_body . "\r\n.\r\n";

    if (fwrite($socket, $data) === false) {
        throw new Exception('Не удалось передать письмо SMTP-серверу.');
    }

    smtp_expect($socket, array(250));
    smtp_command($socket, 'QUIT', array(221));
    fclose($socket);
    $socket = null;

    $_SESSION[$session_key] = time();
    echo json_encode(array('status' => 'success'), JSON_UNESCAPED_UNICODE);

} catch (Exception $e) {
    if (is_resource($socket)) {
        @fwrite($socket, "QUIT\r\n");
        @fclose($socket);
    }

    // Подробная причина записывается в PHP error_log, посетителю показывается нейтральное сообщение.
    error_log('SMTP send.php error: ' . $e->getMessage());

    http_response_code(500);
    echo json_encode(array(
        'status' => 'error',
        'message' => 'Не удалось отправить заявку. Попробуйте позвонить по телефону.'
    ), JSON_UNESCAPED_UNICODE);
}
