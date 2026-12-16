<?php
declare(strict_types=1);

const VCS_DIRECTORIES = ['.git', '.hg', '.svn', '_svn', 'CVS', '_darcs', '.arch-params', '.monotone', '.bzr'];

function readJson(string $file)
{
    $contents = is_file($file) && is_readable($file) ? @file_get_contents($file) : false;
    if ($contents === false) {
        throw new RuntimeException('Cannot read ' . $file);
    }
    try {
        return json_decode($contents, false, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $exception) {
        throw new RuntimeException('Invalid JSON in ' . $file . ': ' . $exception->getMessage());
    }
}

function manifest(string $directory): stdClass
{
    $file = $directory . '/composer.json';
    $manifest = readJson($file);
    if (!$manifest instanceof stdClass) {
        throw new RuntimeException('Expected a JSON object in ' . $file);
    }
    return $manifest;
}

function packageName(stdClass $manifest): string
{
    $name = $manifest->name ?? null;
    if (!is_string($name) || !preg_match('{^[a-z0-9][a-z0-9_.-]*/[a-z0-9][a-z0-9_.-]*$}D', $name)) {
        throw new RuntimeException('Checkout composer.json must contain a valid package name.');
    }
    return $name;
}

function directory(string $path): string
{
    $resolved = realpath($path);
    if ($resolved === false || !is_dir($resolved)) {
        throw new RuntimeException('Directory does not exist: ' . $path);
    }
    return $resolved;
}

function vendorPath(string $root): string
{
    $project = manifest($root);
    $vendor = getenv('COMPOSER_VENDOR_DIR') ?: ($project->config->{'vendor-dir'} ?? 'vendor');
    if (!is_string($vendor) || $vendor === '') {
        throw new RuntimeException('Invalid Composer vendor directory.');
    }
    $path = strpos($vendor, '/') === 0 ? $vendor : $root . '/' . $vendor;
    $parts = [];
    foreach (explode('/', $path) as $part) {
        if ($part === '..') {
            array_pop($parts);
        } elseif ($part !== '' && $part !== '.') {
            $parts[] = $part;
        }
    }
    $path = '/' . implode('/', $parts);
    return realpath($path) ?: $path;
}

function exclusions(string $source, string $root, string $vendor): array
{
    $excluded = ['vendor'];
    foreach ([$root, $vendor, vendorPath($source)] as $path) {
        if (strpos($path, $source . '/') === 0) {
            $excluded[] = substr($path, strlen($source) + 1);
        }
    }
    return array_unique($excluded);
}

function fileTree(string $root, array $excluded = [], string $relative = ''): array
{
    $files = [];
    foreach (new FilesystemIterator($root . '/' . $relative, FilesystemIterator::SKIP_DOTS) as $entry) {
        $path = $relative . $entry->getFilename();
        if (in_array($entry->getFilename(), VCS_DIRECTORIES, true)
            || $path === 'vendor' || in_array($path, $excluded, true)) {
            continue;
        }
        if ($entry->isDir() && !$entry->isLink()) {
            $files += fileTree($root, $excluded, $path . '/');
        } else {
            $files[$path] = $entry->getPathname();
        }
    }
    return $files;
}

function runPhp(string $script, array $arguments): int
{
    // Inherited regular-file streams can overwrite each other's offsets; relay in the parent.
    $descriptors = [STDIN, ['pipe', 'w'], ['pipe', 'w']];
    $process = proc_open(array_merge([PHP_BINARY, __DIR__ . '/' . $script], $arguments), $descriptors, $pipes);
    if (!is_resource($process)) {
        throw new RuntimeException('Cannot start ' . $script);
    }
    foreach ($pipes as $pipe) {
        stream_set_blocking($pipe, false);
    }
    try {
        while ($pipes) {
            $read = $pipes;
            $write = $except = null;
            if (stream_select($read, $write, $except, null) === false) {
                throw new RuntimeException('Cannot read output from ' . $script);
            }
            foreach ($read as $descriptor => $pipe) {
                $chunk = fread($pipe, 8192);
                if ($chunk === false) {
                    throw new RuntimeException('Cannot read output from ' . $script);
                }
                if ($chunk !== '') {
                    fwrite($descriptor === 1 ? STDOUT : STDERR, $chunk);
                }
                if (feof($pipe)) {
                    fclose($pipe);
                    unset($pipes[$descriptor]);
                }
            }
        }
    } finally {
        foreach ($pipes as $pipe) {
            fclose($pipe);
        }
        $status = proc_close($process);
    }
    return $status;
}
