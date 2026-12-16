<?php

declare(strict_types=1);

// Quoting also escapes PHPStan's %parameter% expansion.
function neonPath(string $path): string
{
    return "'" . str_replace(["'", '%'], ["''", '%%'], $path) . "'";
}

function baselinePath(string $root, string $baseline): string
{
    $path = strpos($baseline, '/') === 0 ? $baseline : $root . '/' . $baseline;
    if (!is_file($path)) {
        fwrite(STDERR, "::error::Baseline does not exist: " . $path . "\n");
        exit(1);
    }
    return $path;
}

if (realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    echo "includes:\n    - ", neonPath($argv[3]), "\n    - ", neonPath(baselinePath($argv[1], $argv[2])), "\n";
}
