<?php
/**
 * Nafter AI Technologies — Unified Form Mailer for cPanel
 * Receives submissions from all site forms (AI Audit / Contact, Careers + Resume,
 * and Newsletter Dispatch) and delivers formatted email to hi@nafter.in.
 */

declare(strict_types=1);

// ============================================================================
// Configuration
// ============================================================================
const NAFTER_RECIPIENT_EMAIL = 'hi@nafter.in';
const NAFTER_FROM_EMAIL      = 'noreply@nafter.in';
const NAFTER_FROM_NAME       = 'Nafter AI Technologies Website';
const NAFTER_MAX_FILE_BYTES  = 5 * 1024 * 1024; // 5 MB max resume upload
const NAFTER_ALLOWED_EXTS    = ['pdf', 'doc', 'docx'];
const NAFTER_CAREER_REDIRECT_URL = 'https://forms.gle/PrzRmQu9iQnZEvVP6';

// Google reCAPTCHA v3 (Site Key: 6LcYUUMuAAAAAEdM0avBaxaTFwTjK99rWp1e2_Jb)
// Secret Key is loaded from mail-config.local.php (gitignored) or NAFTER_RECAPTCHA_SECRET env var:
$nafterLocalConfig = is_file(__DIR__ . '/mail-config.local.php')
    ? require __DIR__ . '/mail-config.local.php'
    : [];
define(
    'NAFTER_RECAPTCHA_SECRET',
    (string) ($nafterLocalConfig['recaptcha_secret'] ?? getenv('NAFTER_RECAPTCHA_SECRET') ?: '')
);
const NAFTER_RECAPTCHA_MIN_SCORE = 0.5;

// ============================================================================
// Helpers
// ============================================================================
function wantsJson(): bool
{
    $accept = $_SERVER['HTTP_ACCEPT'] ?? '';
    $xhr    = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
    return stripos($accept, 'application/json') !== false || strcasecmp($xhr, 'XMLHttpRequest') === 0;
}

function respond(bool $ok, int $statusCode, string $message, string $redirectBack = 'index.html', string $redirectUrl = ''): void
{
    http_response_code($statusCode);
    if (wantsJson()) {
        header('Content-Type: application/json; charset=UTF-8');
        $payload = ['ok' => $ok, 'message' => $message];
        if ($ok && $redirectUrl !== '') {
            $payload['redirect_url'] = $redirectUrl;
        }
        echo json_encode($payload, JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($ok && $redirectUrl !== '') {
        header('Location: ' . $redirectUrl);
        exit;
    }

    $sep = strpos($redirectBack, '?') === false ? '?' : '&';
    $param = $ok ? 'submitted=1' : 'error=' . rawurlencode($message);
    header('Location: ' . $redirectBack . $sep . $param);
    exit;
}

function cleanHeader(string $value): string
{
    return trim(str_replace(["\r", "\n", "\0"], '', $value));
}

function cleanField(string $value): string
{
    return trim(str_replace("\0", '', $value));
}

function escapeHtml(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function verifyRecaptcha(string $token, string $expectedAction, string $remoteIp): bool
{
    if (NAFTER_RECAPTCHA_SECRET === '' || NAFTER_RECAPTCHA_SECRET === 'PASTE_YOUR_RECAPTCHA_SECRET_KEY_HERE') {
        return true; // Secret key not configured yet
    }
    if ($token === '') {
        return false;
    }

    $postFields = http_build_query([
        'secret'   => NAFTER_RECAPTCHA_SECRET,
        'response' => $token,
        'remoteip' => $remoteIp,
    ]);

    $raw = false;
    if (function_exists('curl_init')) {
        $ch = curl_init('https://www.google.com/recaptcha/api/siteverify');
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => $postFields,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 8,
        ]);
        $raw = curl_exec($ch);
        curl_close($ch);
    } else {
        $ctx = stream_context_create([
            'http' => [
                'method'  => 'POST',
                'header'  => "Content-Type: application/x-www-form-urlencoded\r\n",
                'content' => $postFields,
                'timeout' => 8,
            ],
        ]);
        $raw = @file_get_contents('https://www.google.com/recaptcha/api/siteverify', false, $ctx);
    }

    if (!is_string($raw) || $raw === '') {
        return false;
    }

    $data = json_decode($raw, true);
    if (!is_array($data) || empty($data['success'])) {
        return false;
    }

    $score = (float) ($data['score'] ?? 0.0);
    if ($score < NAFTER_RECAPTCHA_MIN_SCORE) {
        return false;
    }

    if (!empty($data['action']) && $expectedAction !== '' && $data['action'] !== $expectedAction) {
        return false;
    }

    return true;
}

// ============================================================================
// Method & Bot Check
// ============================================================================
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    respond(false, 405, 'Method not allowed. Please submit the form via POST.');
}

$sourcePage = cleanHeader((string) ($_POST['source_page'] ?? 'index.html'));
if (!preg_match('/^[a-zA-Z0-9._-]+\.html$/', $sourcePage)) {
    $sourcePage = 'index.html';
}

// Honeypot anti-spam trap (bots fill hidden "website" field)
$honeypot = trim((string) ($_POST['website'] ?? ''));
if ($honeypot !== '') {
    respond(true, 200, 'Submission received.', $sourcePage);
}

// ============================================================================
// Normalize & Validate Fields
// ============================================================================
$formType = cleanHeader((string) ($_POST['form_type'] ?? 'contact_audit'));
$recaptchaToken = cleanHeader((string) ($_POST['g-recaptcha-response'] ?? ''));
$visitorIp = cleanHeader((string) ($_SERVER['REMOTE_ADDR'] ?? ''));

if (!verifyRecaptcha($recaptchaToken, $formType, $visitorIp)) {
    respond(false, 403, 'reCAPTCHA verification failed. Please refresh and try again.', $sourcePage);
}

$email    = cleanHeader((string) ($_POST['email'] ?? ''));

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(false, 422, 'Please provide a valid email address.', $sourcePage);
}

$name    = cleanHeader((string) ($_POST['name'] ?? ''));
$company = cleanField((string) ($_POST['company'] ?? ''));
$phone   = cleanField((string) ($_POST['phone'] ?? ''));
$service = cleanField((string) ($_POST['service'] ?? ''));
$hub     = cleanField((string) ($_POST['hub'] ?? ''));
$brief   = cleanField((string) ($_POST['brief'] ?? ''));
$role    = cleanField((string) ($_POST['role'] ?? ''));
$links   = cleanField((string) ($_POST['links'] ?? ''));
$note    = cleanField((string) ($_POST['note'] ?? ''));
$consent = !empty($_POST['consent']) ? 'Yes' : 'Not specified';

// Per-form required field checks
if ($formType === 'contact_audit' && ($name === '' || $brief === '')) {
    respond(false, 422, 'Please fill in your name and project brief.', $sourcePage);
}

if ($formType === 'career_application' && ($name === '' || $role === '')) {
    respond(false, 422, 'Please enter your name and select a role.', $sourcePage);
}

// ============================================================================
// Optional Resume Upload Handling (Careers Forms)
// ============================================================================
$attachment = null;
if (isset($_FILES['resume']) && ($_FILES['resume']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
    $fileErr = (int) ($_FILES['resume']['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($fileErr !== UPLOAD_ERR_OK) {
        respond(false, 400, 'Resume upload failed. Please try a smaller PDF/DOCX file.', $sourcePage);
    }

    $tmpPath  = (string) ($_FILES['resume']['tmp_name'] ?? '');
    $origName = basename((string) ($_FILES['resume']['name'] ?? 'resume.pdf'));
    $origName = preg_replace('/[^a-zA-Z0-9._-]/', '_', $origName) ?: 'resume.pdf';
    $fileSize = (int) ($_FILES['resume']['size'] ?? 0);
    $ext      = strtolower(pathinfo($origName, PATHINFO_EXTENSION));

    if ($fileSize <= 0 || $fileSize > NAFTER_MAX_FILE_BYTES) {
        respond(false, 422, 'Resume file must be under 5 MB.', $sourcePage);
    }

    if (!in_array($ext, NAFTER_ALLOWED_EXTS, true)) {
        respond(false, 422, 'Only PDF, DOC, or DOCX resume files are allowed.', $sourcePage);
    }

    $mimeMap = [
        'pdf'  => 'application/pdf',
        'doc'  => 'application/msword',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    $fileData = @file_get_contents($tmpPath);
    if ($fileData === false) {
        respond(false, 500, 'Could not read uploaded resume file.', $sourcePage);
    }

    $attachment = [
        'name' => $origName,
        'mime' => $mimeMap[$ext] ?? 'application/octet-stream',
        'data' => $fileData,
    ];
}

// ============================================================================
// Build Subject & Structured Payload
// ============================================================================
$subjectMap = [
    'contact_audit'      => '[Nafter AI Audit] ' . ($company !== '' ? $company : $name),
    'career_application' => '[Nafter Careers] ' . $role . ' — ' . $name,
    'newsletter'         => '[Nafter Dispatch] New Newsletter Subscriber',
];
$subject = cleanHeader($subjectMap[$formType] ?? ('[Nafter Website] Form Submission from ' . ($name !== '' ? $name : $email)));

$rows = [];
$addRow = static function (string $label, string $val) use (&$rows): void {
    if ($val !== '') {
        $rows[$label] = $val;
    }
};

$addRow('Form Type', ucwords(str_replace('_', ' ', $formType)));
$addRow('Source Page', $sourcePage);
$addRow('Name', $name);
$addRow('Email', $email);
$addRow('Phone', $phone);
$addRow('Company', $company);
$addRow('Primary AI Service', $service);
$addRow('Preferred Hub', $hub);
$addRow('Project Brief', $brief);
$addRow('Target Role', $role);
$addRow('LinkedIn / GitHub', $links);
$addRow('Project / Experience Note', $note);
if ($formType === 'career_application') {
    $addRow('Consent Given', $consent);
    if ($attachment !== null) {
        $addRow('Resume Attached', $attachment['name']);
    }
}
$addRow('Submitted At (UTC)', gmdate('Y-m-d H:i:s') . ' UTC');
$addRow('Visitor IP', cleanHeader((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown')));

$textBody = "New submission from Nafter AI Technologies website\n"
          . str_repeat('=', 54) . "\n\n";
foreach ($rows as $label => $val) {
    $textBody .= $label . ': ' . $val . "\n";
}

$htmlRows = '';
foreach ($rows as $label => $val) {
    $htmlRows .= '<tr>'
        . '<td style="padding:10px 14px;border:1px solid #C5C5D3;background:#F2F4F6;font-weight:600;color:#191C1E;width:200px;vertical-align:top;">'
        . escapeHtml($label)
        . '</td>'
        . '<td style="padding:10px 14px;border:1px solid #C5C5D3;background:#FFFFFF;color:#191C1E;white-space:pre-wrap;">'
        . escapeHtml($val)
        . '</td>'
        . '</tr>';
}

$htmlBody = '<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#F8F9FB;font-family:Arial,Helvetica,sans-serif;color:#191C1E;">'
    . '<div style="max-width:680px;margin:0 auto;background:#FFFFFF;border:1px solid #C5C5D3;border-radius:8px;overflow:hidden;">'
    . '<div style="background:#00236F;color:#FFFFFF;padding:18px 24px;">'
    . '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;opacity:0.85;">NAFTER AI TECHNOLOGIES · FORM SUBMISSION</div>'
    . '<h2 style="margin:6px 0 0;font-size:20px;">' . escapeHtml($subject) . '</h2>'
    . '</div>'
    . '<div style="padding:20px 24px;">'
    . '<table style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.5;">' . $htmlRows . '</table>'
    . '</div>'
    . '</div></body></html>';

// ============================================================================
// Assemble MIME Email & Send via cPanel PHP mail()
// ============================================================================
$replyName = $name !== '' ? $name : $email;
$headers = [
    'MIME-Version: 1.0',
    'From: ' . NAFTER_FROM_NAME . ' <' . NAFTER_FROM_EMAIL . '>',
    'Reply-To: ' . $replyName . ' <' . $email . '>',
    'X-Mailer: Nafter-Form-Mailer/1.0',
];

$altBoundary = '==Nafter_Alt_' . bin2hex(random_bytes(8));

if ($attachment !== null) {
    $mixBoundary = '==Nafter_Mix_' . bin2hex(random_bytes(8));
    $headers[] = 'Content-Type: multipart/mixed; boundary="' . $mixBoundary . '"';

    $mimeBody  = "--{$mixBoundary}\r\n";
    $mimeBody .= "Content-Type: multipart/alternative; boundary=\"{$altBoundary}\"\r\n\r\n";
    $mimeBody .= "--{$altBoundary}\r\n";
    $mimeBody .= "Content-Type: text/plain; charset=UTF-8\r\n";
    $mimeBody .= "Content-Transfer-Encoding: base64\r\n\r\n";
    $mimeBody .= chunk_split(base64_encode($textBody)) . "\r\n";
    $mimeBody .= "--{$altBoundary}\r\n";
    $mimeBody .= "Content-Type: text/html; charset=UTF-8\r\n";
    $mimeBody .= "Content-Transfer-Encoding: base64\r\n\r\n";
    $mimeBody .= chunk_split(base64_encode($htmlBody)) . "\r\n";
    $mimeBody .= "--{$altBoundary}--\r\n\r\n";

    $mimeBody .= "--{$mixBoundary}\r\n";
    $mimeBody .= 'Content-Type: ' . $attachment['mime'] . '; name="' . $attachment['name'] . "\"\r\n";
    $mimeBody .= "Content-Transfer-Encoding: base64\r\n";
    $mimeBody .= 'Content-Disposition: attachment; filename="' . $attachment['name'] . "\"\r\n\r\n";
    $mimeBody .= chunk_split(base64_encode($attachment['data'])) . "\r\n";
    $mimeBody .= "--{$mixBoundary}--\r\n";
} else {
    $headers[] = 'Content-Type: multipart/alternative; boundary="' . $altBoundary . '"';

    $mimeBody  = "--{$altBoundary}\r\n";
    $mimeBody .= "Content-Type: text/plain; charset=UTF-8\r\n";
    $mimeBody .= "Content-Transfer-Encoding: base64\r\n\r\n";
    $mimeBody .= chunk_split(base64_encode($textBody)) . "\r\n";
    $mimeBody .= "--{$altBoundary}\r\n";
    $mimeBody .= "Content-Type: text/html; charset=UTF-8\r\n";
    $mimeBody .= "Content-Transfer-Encoding: base64\r\n\r\n";
    $mimeBody .= chunk_split(base64_encode($htmlBody)) . "\r\n";
    $mimeBody .= "--{$altBoundary}--\r\n";
}

$encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
$sent = @mail(NAFTER_RECIPIENT_EMAIL, $encodedSubject, $mimeBody, implode("\r\n", $headers), '-f' . NAFTER_FROM_EMAIL);
if (!$sent) {
    // Fallback without -f flag if host restricts sendmail -f
    $sent = @mail(NAFTER_RECIPIENT_EMAIL, $encodedSubject, $mimeBody, implode("\r\n", $headers));
}

if (!$sent) {
    respond(false, 500, 'Unable to send email right now. Please email hi@nafter.in directly.', $sourcePage);
}

$successMessages = [
    'contact_audit'      => 'Audit request sent to hi@nafter.in! Our architect team will email you within 24h.',
    'career_application' => 'Application sent to hi@nafter.in! Our Chennai HR & Engineering team will reach out.',
    'newsletter'         => 'Subscribed! Dispatches sent to your inbox.',
];
$redirectUrl = $formType === 'career_application' ? NAFTER_CAREER_REDIRECT_URL : '';
respond(true, 200, $successMessages[$formType] ?? 'Message sent to hi@nafter.in!', $sourcePage, $redirectUrl);
