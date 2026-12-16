<?php

declare(strict_types=1);

if ($argc !== 3) {
    fwrite(STDERR, "Usage: php version.php <source> <constraint>\n");
    exit(1);
}

$constraint = $argv[2];
if ($constraint === 'auto') {
    $file = $argv[1] . '/composer.json';
    try {
        $config = is_file($file)
            ? json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR)
            : [];
    } catch (JsonException $exception) {
        fwrite(STDERR, "::error::Invalid JSON in the extension's composer.json: " . $exception->getMessage() . "\n");
        exit(1);
    }
    $version = $config['require-dev']['phpstan/phpstan'] ?? $config['require']['phpstan/phpstan'] ?? '^2.0';
    $constraint = is_string($version) && $version !== '' ? $version : '^2.0';
}

if (preg_match('/[\x00-\x1F\x7F]/', $constraint)) {
    fwrite(STDERR, "::error::PHPStan constraint must not contain control characters.\n");
    exit(1);
}
echo $constraint;
