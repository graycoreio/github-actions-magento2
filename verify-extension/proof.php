<?php
declare(strict_types=1);

try {
    require __DIR__ . '/common.php';
    if (count($argv) !== 4) {
        throw new RuntimeException('Usage: php proof.php MAGENTO SOURCE STAGING');
    }
    if (trim($argv[3]) === '') {
        throw new RuntimeException("staging_path is empty; run require-extension with stage: 'true'");
    }
    $root = directory($argv[1]);
    $source = directory($argv[2]);
    $manifest = manifest($source);
    $name = packageName($manifest);
    $staging = directory($argv[3]);
    $vendor = directory(vendorPath($root));
    foreach ([$root, $source, $vendor] as $path) {
        if ($staging === $path || str_starts_with($staging, $path . '/') || str_starts_with($path, $staging . '/')) {
            throw new RuntimeException('staging_path must be outside the checkout, Magento project, and vendor directory.');
        }
    }
    $runnerTemp = getenv('RUNNER_TEMP');
    if ($runnerTemp !== false) {
        if ($runnerTemp === '') {
            throw new RuntimeException('RUNNER_TEMP is empty.');
        }
        $runnerTemp = directory($runnerTemp);
        if (!str_starts_with($staging, rtrim($runnerTemp, '/') . '/')) {
            throw new RuntimeException('staging_path must be under RUNNER_TEMP.');
        }
    }
    $metadataDirectory = $vendor . '/composer';
    $metadata = readJson($metadataDirectory . '/installed.json');
    $package = null;
    foreach ($metadata->packages ?? $metadata as $candidate) {
        if ($candidate->name === $name) {
            $package = $candidate;
            break;
        }
    }
    if ($package === null || !isset($package->{'install-path'})) {
        throw new RuntimeException('No installed path for package: ' . $name);
    }
    $installedPath = $metadataDirectory . '/' . $package->{'install-path'};
    $installed = directory($installedPath);
    $dist = $package->dist ?? new stdClass();
    $distSource = $dist->url ?? '';
    $distPath = str_starts_with($distSource, '/') ? $distSource : $root . '/' . $distSource;
    if (($dist->type ?? '') !== 'path' || realpath($distPath) !== $staging) {
        throw new RuntimeException('installed.json path-dist URL ' . ($distSource ?: '(missing)') . ' does not resolve to staging ' . $staging . '.');
    }
    if (is_link($installedPath) || !str_starts_with($installed, $vendor . '/') || $installed === $source) {
        throw new RuntimeException('Expected an installed copy under vendor: ' . $installed);
    }
    $status = runPhp('tree-proof.php', array_merge([$source, $installed], exclusions($source, $root, $vendor)));
    if ($status !== 0) {
        exit($status);
    }
    $resultFile = tempnam(sys_get_temp_dir(), 'verify-extension-registration-');
    if ($resultFile === false) {
        throw new RuntimeException('Cannot create registration result file.');
    }
    try {
        $status = runPhp('registration-proof.php', [$installed, $vendor, $manifest->type ?? '', $resultFile]);
        if ($status === 0) {
            $registration = readJson($resultFile);
        }
    } finally {
        unlink($resultFile);
    }
    if ($status !== 0) {
        exit($status);
    }
    foreach ($registration->messages as $message) {
        echo $message . "\n";
    }
    if (getenv('GITHUB_OUTPUT')) {
        file_put_contents(getenv('GITHUB_OUTPUT'), 'package_path=' . $installed . "\nmodule_name=" . implode(',', $registration->modules) . "\n", FILE_APPEND);
    }
    echo 'Verified ' . $name . ' at ' . $installed . "\n";
} catch (Throwable $exception) {
    fwrite(STDERR, '::error::' . $exception->getMessage() . "\n");
    exit(1);
}
