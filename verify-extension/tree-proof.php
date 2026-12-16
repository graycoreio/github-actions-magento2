<?php
declare(strict_types=1);

try {
    require __DIR__ . '/common.php';
    $source = directory($argv[1]);
    $installed = directory($argv[2]);
    manifest($source);
    $excluded = array_slice($argv, 3);
    require __DIR__ . '/composer-runtime.php';
    $git = new Composer\Package\Archiver\GitExcludeFilter($source);
    $left = fileTree($source, $excluded);
    foreach ($left as $path => $file) {
        $target = realpath($file);
        $drop = $target === false || (is_link($file) && str_starts_with(readlink($file), '/'));
        if (is_link($file) && !$drop) {
            if (is_dir($file)) {
                $entries = new FilesystemIterator($file, FilesystemIterator::SKIP_DOTS);
                $drop = $entries->valid();
            }
            $drop = $drop || !str_starts_with($target . '/', $source . '/');
            $relative = substr($target, strlen($source) + 1);
            foreach (explode('/', $relative) as $part) {
                $drop = $drop || in_array($part, VCS_DIRECTORIES, true);
            }
            foreach ($excluded as $excludedPath) {
                $drop = $drop || $relative === $excludedPath || str_starts_with($relative, $excludedPath . '/');
            }
        }
        if (!$drop) {
            $relative = substr($target, strlen($source));
            $drop = $git->filter($relative, false);
        }
        if ($drop) {
            unset($left[$path]);
        }
    }
    $right = fileTree($installed, $excluded);
    $paths = array_unique(array_merge(array_keys($left), array_keys($right)));
    sort($paths);
    $differences = [];
    foreach ($paths as $path) {
        if (!isset($left[$path]) || !isset($right[$path])) {
            $differences[] = $path . ': only in the ' . (isset($left[$path]) ? 'checkout' : 'installed copy');
        } elseif (is_link($left[$path]) || is_link($right[$path])) {
            if (!is_link($left[$path]) || !is_link($right[$path]) || readlink($left[$path]) !== readlink($right[$path])) {
                $differences[] = $path . ': differs (symlink)';
            }
        } elseif (filesize($left[$path]) !== filesize($right[$path]) || hash_file('sha256', $left[$path]) !== hash_file('sha256', $right[$path])) {
            $differences[] = $path . ': differs';
        }
    }
    if ($differences) {
        throw new RuntimeException("Installed package differs from the checkout:\n" . implode("\n", $differences));
    }
    echo "File trees match (VCS/export-ignore exclusions applied).\n";
} catch (Throwable $exception) {
    fwrite(STDERR, '::error::' . $exception->getMessage() . "\n");
    exit(1);
}
