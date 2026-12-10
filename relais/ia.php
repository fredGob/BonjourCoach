<?php
// Relais IA de Bonjour Coach : reçoit la consigne écrite par le jeu, interroge Claude avec la clé gardée sur le serveur,
// renvoie la réponse JSON au jeu. Réponse : { "resultat": {...} } ou { "erreur": "..." } (le jeu passe alors aux répliques écrites).
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

function repondre(int $code, array $corps): never { http_response_code($code); echo json_encode($corps, JSON_UNESCAPED_UNICODE); exit; }

$config = @include __DIR__ . '/config.php';
$fournisseur = is_array($config) ? ($config['fournisseur'] ?? 'anthropic') : '';
if (!is_array($config) || ($fournisseur === 'anthropic' && empty($config['cle'])) || ($fournisseur === 'compatible' && empty($config['url']))) repondre(500, ['erreur' => 'config.php absent ou incomplet']);

// 1. Qui appelle ? Seulement le jeu (adresse autorisée), en POST.
$origine = $_SERVER['HTTP_ORIGIN'] ?? '';
$autorisees = $config['origines'] ?? [];
if ($autorisees && $origine !== '' && !in_array($origine, $autorisees, true)) repondre(403, ['erreur' => 'origine refusée']);
if ($origine !== '') { header('Access-Control-Allow-Origin: ' . $origine); header('Vary: Origin'); }
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { header('Access-Control-Allow-Methods: POST'); header('Access-Control-Allow-Headers: Content-Type'); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') repondre(405, ['erreur' => 'POST seulement']);

// 2. La consigne doit venir du jeu : elle commence par le cadre de Bonjour Coach et reste courte.
$entree = json_decode(file_get_contents('php://input') ?: '', true);
$prompt = is_array($entree) ? ($entree['prompt'] ?? '') : '';
if (!is_string($prompt) || !str_starts_with($prompt, 'Tu écris les dialogues de « Bonjour Coach »') || mb_strlen($prompt) > 8000) repondre(400, ['erreur' => 'consigne refusée']);

// 3. Garde-fous : nombre d'appels par heure et par adresse IP, et par jour au total (compteurs dans des fichiers).
function compter(string $cle, int $max, int $duree): bool {
    $f = sys_get_temp_dir() . '/bonjour-coach-' . md5($cle);
    $n = 0; $debut = time();
    if (is_file($f)) { [$n, $debut] = array_map('intval', explode(' ', (string) file_get_contents($f)) + [0, time()]); }
    if (time() - $debut > $duree) { $n = 0; $debut = time(); }
    if ($n >= $max) return false;
    file_put_contents($f, ($n + 1) . ' ' . $debut, LOCK_EX);
    return true;
}
$ip = $_SERVER['REMOTE_ADDR'] ?? '?';
if (!compter('ip' . $ip, (int) ($config['max_par_heure_par_ip'] ?? 60), 3600)) repondre(429, ['erreur' => 'trop d\'appels, réessaie plus tard']);
if (!compter('jour', (int) ($config['max_par_jour'] ?? 2000), 86400)) repondre(429, ['erreur' => 'quota du jour atteint']);

// 4. Appel au modèle.
$consigne = $prompt . "\n\nRéponds uniquement par l'objet JSON demandé, sans texte autour.";
$texte = '';
if ($fournisseur === 'compatible') {
    // API compatible OpenAI (POST <url>/chat/completions), avec cURL : rien à installer.
    $ch = curl_init(rtrim($config['url'], '/') . '/chat/completions');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 40,
        CURLOPT_HTTPHEADER => array_merge(['Content-Type: application/json'], empty($config['cle']) ? [] : ['Authorization: Bearer ' . $config['cle']]),
        CURLOPT_POSTFIELDS => json_encode(['model' => $config['modele'] ?? '', 'temperature' => 0.8, 'messages' => [['role' => 'user', 'content' => $consigne]]], JSON_UNESCAPED_UNICODE)]);
    $brut = curl_exec($ch); $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $d = is_string($brut) ? json_decode($brut, true) : null;
    if ($code !== 200 || !is_array($d)) { error_log('Bonjour Coach, relais IA : HTTP ' . $code . ' ' . substr((string) $brut, 0, 300)); repondre(502, ['erreur' => 'le modèle ne répond pas (' . $code . ')']); }
    // le contenu peut être une liste de morceaux (Mistral Magistral : thinking + text) : on ne garde que le texte
    $contenu = $d['choices'][0]['message']['content'] ?? '';
    $texte = is_array($contenu) ? implode('', array_map(fn($c) => is_array($c) && ($c['type'] ?? '') === 'text' ? (string) ($c['text'] ?? '') : '', $contenu)) : (string) $contenu;
    $texte = preg_replace('/<think>.*?<\/think>/s', '', $texte);
} else {
    // Claude, avec le SDK officiel (installé par « composer install » dans ce dossier).
    if (!is_file(__DIR__ . '/vendor/autoload.php')) repondre(500, ['erreur' => 'dossier vendor absent : lancer « composer install » dans relais/']);
    require __DIR__ . '/vendor/autoload.php';
    putenv('ANTHROPIC_API_KEY=' . $config['cle']); $_ENV['ANTHROPIC_API_KEY'] = $_SERVER['ANTHROPIC_API_KEY'] = $config['cle'];
    try {
        $client = new Anthropic\Client(requestOptions: ['transporter' => new GuzzleHttp\Client(['timeout' => 12.0]), 'maxRetries' => 1]);
        $message = $client->messages->create(
            model: $config['modele'] ?? 'claude-haiku-5-5',
            maxTokens: 1000,
            messages: [['role' => 'user', 'content' => $consigne]],
        );
        foreach ($message->content as $bloc) if ($bloc->type === 'text') $texte .= $bloc->text;
    } catch (Throwable $e) {
        error_log('Bonjour Coach, relais IA : ' . $e->getMessage());
        repondre(502, ['erreur' => 'le modèle ne répond pas']);
    }
}

// 5. Le jeu attend un objet JSON : on enlève d'éventuelles balises ```json autour.
$a = strpos($texte, '{'); $b = strrpos($texte, '}');
$resultat = ($a !== false && $b > $a) ? json_decode(substr($texte, $a, $b - $a + 1), true) : null;
if (!is_array($resultat)) repondre(502, ['erreur' => 'réponse illisible']);
repondre(200, ['resultat' => $resultat]);
