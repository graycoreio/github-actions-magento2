<?php

declare(strict_types=1);

require_once __DIR__ . '/baseline.php';

$repositoryConfig = is_file($argv[2]) ? file_get_contents($argv[2]) : false;
if ($repositoryConfig !== false && strpos($repositoryConfig, 'bitexpert/phpstan-magento/extension.neon') !== false) {
    fwrite(STDERR, "::warning::Remove the repository config's bitexpert/phpstan-magento/extension.neon include in extension mode; the action includes its isolated copy.\n");
}

echo "includes:\n    - ", neonPath($argv[1] . '/vendor/bitexpert/phpstan-magento/extension.neon'),
    "\n    - ", neonPath($argv[2]), "\n";
