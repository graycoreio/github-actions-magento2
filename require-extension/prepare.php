<?php
declare(strict_types=1);

try {
    require __DIR__ . '/common.php';
    $root = directory(getenv('MAGENTO_DIRECTORY') ?: '');
    $source = directory(getenv('SOURCE_FOLDER') ?: '');
    if ($root === $source) {
        throw new RuntimeException('Magento and source must be distinct directories.');
    }
    $manifest = manifest($source);
    $name = packageName($manifest);
    $vendor = vendorPath($root);
    $staging = stagingPath($name, $source);
    $staging = realpath($staging) ?: $staging;
    foreach ([$root, $source, $vendor] as $path) {
        if ($staging === $path || strpos($staging, $path . '/') === 0 || strpos($path, $staging . '/') === 0) {
            throw new RuntimeException('RUNNER_TEMP staging must be outside the checkout, Magento project, and vendor directory.');
        }
    }
    $rsync = null;
    foreach (explode(PATH_SEPARATOR, getenv('PATH') ?: '') as $bin) {
        if (is_file($bin . '/rsync') && is_executable($bin . '/rsync')) {
            $rsync = $bin . '/rsync';
            break;
        }
    }
    if ($rsync === null) {
        throw new RuntimeException('require-extension staging requires rsync on PATH.');
    }
    if (!is_dir($staging) && !mkdir($staging, 0777, true) && !is_dir($staging)) {
        throw new RuntimeException('Cannot create staging directory.');
    }
    if (is_dir($source . '/vendor')) {
        fwrite(STDERR, "::notice::Excluding the checkout's top-level vendor/ directory from staging.\n");
    }
    $command = [$rsync, '-a', '--delete', '--delete-excluded'];
    foreach (VCS_DIRECTORIES as $vcs) {
        $command[] = '--exclude=' . $vcs;
    }
    foreach (exclusions($source, $root, $vendor) as $relative) {
        $escaped = str_replace(['\\', '*', '?', '[', ']'], ['\\\\', '\\*', '\\?', '\\[', '\\]'], $relative);
        $command[] = '--exclude=/' . $escaped . '/';
    }
    array_push($command, '--', $source . '/', $staging . '/');
    $process = proc_open($command, [STDIN, STDERR, STDERR], $pipes);
    if (!is_resource($process) || proc_close($process) !== 0) {
        throw new RuntimeException('Cannot stage the checkout with rsync.');
    }
    $locked = getenv('LOCKED_VERSION') ?: '';
    $head = '';
    $gitAvailable = false;
    $clean = false;
    $process = @proc_open(['git', '-C', $source, 'rev-parse', '--is-inside-work-tree'],
        [STDIN, ['pipe', 'w'], ['file', '/dev/null', 'w']], $pipes);
    if (is_resource($process)) {
        $gitAvailable = trim(stream_get_contents($pipes[1])) === 'true';
        fclose($pipes[1]);
        $gitAvailable = proc_close($process) === 0 && $gitAvailable;
    }
    $version = $locked !== '' ? $locked : ($manifest->version ?? null);
    if ($gitAvailable) {
        $process = proc_open(['git', '-C', $source, 'rev-parse', 'HEAD'],
            [STDIN, ['pipe', 'w'], ['file', '/dev/null', 'w']], $pipes);
        if (is_resource($process)) {
            $head = trim(stream_get_contents($pipes[1]));
            fclose($pipes[1]);
            if (proc_close($process) !== 0) {
                $head = '';
            }
        }
        if ($head !== '') {
            $process = proc_open(['git', '-C', $source, 'status', '--porcelain', '--untracked-files=all', '--ignored=matching'],
                [STDIN, ['pipe', 'w'], ['file', '/dev/null', 'w']], $pipes);
            if (is_resource($process)) {
                $status = stream_get_contents($pipes[1]);
                fclose($pipes[1]);
                $clean = proc_close($process) === 0 && $status === '';
            }
        }
        if ($version === null) {
            require __DIR__ . '/composer-runtime.php';
            $config = new Composer\Config();
            $io = new Composer\IO\NullIO();
            $loop = new Composer\Util\Loop(
                new Composer\Util\HttpDownloader($io, $config),
                new Composer\Util\ProcessExecutor($io)
            );
            $guesser = new Composer\Package\Version\VersionGuesser(
                $config,
                $loop->getProcessExecutor(),
                new Composer\Package\Version\VersionParser()
            );
            $packageData = json_decode(json_encode($manifest, JSON_THROW_ON_ERROR), true, 512, JSON_THROW_ON_ERROR);
            $data = $guesser->guessVersion($packageData, $source);
            $version = $data['pretty_version'] ?? $data['feature_pretty_version'] ?? null;
            if (!is_string($version) || $version === '') {
                throw new RuntimeException('Composer could not determine the checkout version.');
            }
        }
    }
    $version = $version ?? 'dev-checkout';
    $files = fileTree($staging);
    ksort($files);
    $identity = hash_init('sha256');
    foreach ($files as $relative => $file) {
        $content = is_link($file) ? 'link:' . readlink($file) : 'file:' . hash_file('sha256', $file);
        hash_update($identity, $relative . "\0" . $content . "\0");
    }
    $contentHash = $clean ? $head : hash_final($identity);
    if ($locked !== '') {
        fwrite(STDERR, '::notice::The Magento project requires ' . $name . ', installing the checkout labelled as ' . $version . "\n");
    }
    $repository = [
        'type' => 'path',
        'url' => $staging,
        'canonical' => true,
        'only' => [$name],
        'options' => ['symlink' => false, 'reference' => 'config', 'checkout-identity' => $contentHash, 'versions' => [$name => $version]],
    ];
    // Composer config prepends repositories unless --append is requested.
    $process = proc_open([
        'composer', '--working-dir=' . $root, 'config', '--no-interaction',
        'repositories.local', '--json',
        json_encode($repository, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR),
    ], [STDIN, STDERR, STDERR], $pipes);
    if (!is_resource($process) || proc_close($process) !== 0) {
        throw new RuntimeException('Cannot configure the checkout path repository.');
    }
    if (getenv('GITHUB_OUTPUT')) {
        file_put_contents(getenv('GITHUB_OUTPUT'), 'staging_path=' . $staging . "\n", FILE_APPEND);
    }
} catch (Throwable $exception) {
    fwrite(STDERR, '::error::' . $exception->getMessage() . "\n");
    exit(1);
}
