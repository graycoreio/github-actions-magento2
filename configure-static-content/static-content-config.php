<?php

declare(strict_types=1);

/**
 * Static content deployment normally reads store views and themes from the database. Magento also
 * accepts them from app/etc/config.php (the "build without a database" mode used by Adobe Commerce
 * Cloud), so the default single-store scopes and every registered theme are added there when missing.
 */

use Magento\Framework\Component\ComponentRegistrar;

if ($argc !== 2 || $argv[1] === '' || !is_dir($argv[1])) {
    fwrite(STDERR, "Usage: php static-content-config.php <existing-magento-directory>\n");
    exit(1);
}

$magentoRoot = rtrim($argv[1], '/');
$envFile = $magentoRoot . '/app/etc/env.php';
try {
    $env = is_file($envFile) ? require $envFile : [];
} catch (\Throwable $exception) {
    fwrite(STDERR, 'Could not load app/etc/env.php: ' . $exception->getMessage() . "\n");
    exit(1);
}
if (!is_array($env)) {
    fwrite(STDERR, "Magento env.php must return an array.\n");
    exit(1);
}
if (array_key_exists('db', $env) || array_key_exists('install', $env)) {
    echo "configure-static-content: using existing database/install configuration; leaving config.php unchanged.\n";
    exit(0);
}

$configFile = realpath($magentoRoot . '/app/etc/config.php');
if ($configFile === false || !is_file($configFile)) {
    fwrite(STDERR, "Missing Magento config.php: run module:enable --all first.\n");
    exit(1);
}

$config = require $configFile;
if (!is_array($config)) {
    fwrite(STDERR, "Magento config.php must return an array.\n");
    exit(1);
}

$missing = array_values(array_filter(
    ['scopes', 'themes'],
    fn ($key) => !isset($config[$key]) || !is_array($config[$key]) || $config[$key] === []
));
if ($missing === []) {
    echo "configure-static-content: scopes and themes already configured; leaving config.php unchanged.\n";
    exit(0);
}
if (in_array('themes', $missing, true)) {
    $autoload = $magentoRoot . '/vendor/autoload.php';
    if (!is_file($autoload)) {
        fwrite(STDERR, "vendor/autoload.php not found: run composer install first\n");
        exit(1);
    }
    require $autoload;
    $registrar = new ComponentRegistrar();
    $themePaths = $registrar->getPaths(ComponentRegistrar::THEME);
    if ($themePaths === []) {
        fwrite(STDERR, "No registered themes found\n");
        exit(1);
    }
}

echo "configure-static-content: build without a database; adding missing config.php section(s): ",
    implode(', ', $missing), ". Existing sections are preserved.\n";

if (in_array('scopes', $missing, true)) {
    $config['scopes'] = [
        'websites' => [
            'admin' => [
                'website_id' => '0',
                'code' => 'admin',
                'name' => 'Admin',
                'sort_order' => '0',
                'default_group_id' => '0',
                'is_default' => '0',
            ],
            'base' => [
                'website_id' => '1',
                'code' => 'base',
                'name' => 'Main Website',
                'sort_order' => '0',
                'default_group_id' => '1',
                'is_default' => '1',
            ],
        ],
        'groups' => [
            0 => [
                'group_id' => '0',
                'website_id' => '0',
                'name' => 'Default',
                'root_category_id' => '0',
                'default_store_id' => '0',
                'code' => 'default',
            ],
            1 => [
                'group_id' => '1',
                'website_id' => '1',
                'name' => 'Main Website Store',
                'root_category_id' => '2',
                'default_store_id' => '1',
                'code' => 'main_website_store',
            ],
        ],
        'stores' => [
            'admin' => [
                'store_id' => '0',
                'code' => 'admin',
                'website_id' => '0',
                'group_id' => '0',
                'name' => 'Admin',
                'sort_order' => '0',
                'is_active' => '1',
            ],
            'default' => [
                'store_id' => '1',
                'code' => 'default',
                'website_id' => '1',
                'group_id' => '1',
                'name' => 'Default Store View',
                'sort_order' => '0',
                'is_active' => '1',
            ],
        ],
    ];
}

if (in_array('themes', $missing, true)) {
    $config['themes'] = [];
    foreach ($themePaths as $fullPath => $directory) {
        [$area, $vendor, $name] = array_pad(explode('/', $fullPath, 3), 3, '');
        $xml = @simplexml_load_file($directory . '/theme.xml');
        $code = $vendor . '/' . $name;
        $config['themes'][$fullPath] = [
            'parent_id' => $xml && (string) $xml->parent !== '' ? (string) $xml->parent : null,
            'theme_path' => $code,
            'theme_title' => $xml && (string) $xml->title !== '' ? (string) $xml->title : $code,
            'is_featured' => '0',
            'area' => $area,
            'type' => '0',
            'code' => $code,
        ];
    }
    echo count($config['themes']), " theme(s): ", implode(', ', array_keys($config['themes'])), "\n";
}

$tempFile = @tempnam(dirname($configFile), '.static-content-');
if ($tempFile === false) {
    fwrite(STDERR, "Could not create temporary file beside config.php.\n");
    exit(1);
}

try {
    if (realpath(dirname($tempFile)) !== realpath(dirname($configFile))) {
        throw new RuntimeException('Could not create temporary file beside config.php.');
    }
    $contents = "<?php\nreturn " . var_export($config, true) . ";\n";
    if (file_put_contents($tempFile, $contents) !== strlen($contents)
        || !chmod($tempFile, fileperms($configFile) & 0777)
        || !rename($tempFile, $configFile)
    ) {
        throw new RuntimeException('Could not atomically write Magento config.php.');
    }
} catch (RuntimeException $exception) {
    if (is_file($tempFile)) {
        unlink($tempFile);
    }
    fwrite(STDERR, $exception->getMessage() . "\n");
    exit(1);
}
