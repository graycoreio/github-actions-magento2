<?php
declare(strict_types=1);

// Reuse the export-ignore filter used by Composer's path downloader.
foreach (explode(PATH_SEPARATOR, getenv('PATH') ?: '') as $directory) {
    $executable = realpath($directory . '/composer');
    if ($executable === false || !is_file($executable)) {
        continue;
    }
    try {
        Phar::loadPhar($executable);
        return require 'phar://composer.phar/vendor/autoload.php';
    } catch (PharException $exception) {
        foreach ([dirname($executable) . '/../share/php/Composer/autoload.php', '/usr/share/php/Composer/autoload.php'] as $autoload) {
            if (is_file($autoload)) {
                require $autoload;
                return null;
            }
        }
    }
}
throw new RuntimeException('Cannot load Composer runtime. Put a Composer 2 PHAR on PATH.');
