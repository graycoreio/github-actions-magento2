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

function stagingPath(string $name, string $source): string
{
    $runnerTemp = directory(getenv('RUNNER_TEMP') ?: '');
    $sanitised = str_replace('/', '-', $name) . '-' . substr(hash('sha256', $name . "\0" . $source), 0, 12);
    return $runnerTemp . '/' . $sanitised;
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
