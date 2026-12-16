<?php

declare(strict_types=1);

require_once __DIR__ . '/baseline.php';

if ($argc !== 6) {
    fwrite(STDERR, "Usage: php default-config.php <source> <magento> <tools> <level> <baseline>\n");
    exit(1);
}

[, $source, $magento, $tools, $level, $baseline] = $argv;
$source = realpath($source);
$magento = realpath($magento);
if ($source === false || $magento === false || !preg_match('/^(?:[0-9]|10|max)$/D', $level)) {
    fwrite(STDERR, "::error::Invalid source, Magento root or generated config level.\n");
    exit(1);
}
$paths = [];
foreach (scandir($source) as $entry) {
    if ($entry[0] === '.' || in_array($entry, ['vendor', 'generated', 'var', 'dev', 'setup'], true)) {
        continue;
    }
    $path = $source . '/' . $entry;
    $resolved = realpath($path);
    if ($resolved === false || $resolved === $magento
        || strpos($magento, $resolved . '/') === 0) {
        continue;
    }
    if (is_dir($path) || pathinfo($path, PATHINFO_EXTENSION) === 'php') {
        $paths[] = $path;
    }
}
if ($paths === []) {
    fwrite(STDERR, "::error::No files or directories to analyse beside the Magento root in the source folder.\n");
    exit(1);
}
echo "includes:\n    - ", neonPath($tools . '/vendor/bitexpert/phpstan-magento/extension.neon'), "\n";
if ($baseline !== '') {
    echo '    - ', neonPath(baselinePath($source, $baseline)), "\n";
}
echo "parameters:\n    level: ", $level, "\n    tmpDir: ", neonPath($tools . '/phpstan-tmp'), "\n    paths:\n";
foreach ($paths as $path) {
    echo '        - ', neonPath($path), "\n";
}
echo "    excludePaths:\n        analyseAndScan:\n            - ", neonPath($source . '/vendor/*'), " (?)\n";
