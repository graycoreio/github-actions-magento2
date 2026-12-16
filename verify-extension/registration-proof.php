<?php
declare(strict_types=1);

function moduleDirectories(string $root, string $relative = ''): array
{
    $modules = [];
    foreach (new FilesystemIterator($root . '/' . $relative, FilesystemIterator::SKIP_DOTS) as $entry) {
        if ($entry->isDir() && !$entry->isLink()
            && !in_array($entry->getFilename(), ['vendor', 'Test'], true)
            && !in_array($entry->getFilename(), VCS_DIRECTORIES, true)) {
            foreach (moduleDirectories($root, $relative . $entry->getFilename() . '/') as $name => $path) {
                if (isset($modules[$name])) {
                    throw new RuntimeException('Duplicate module name: ' . $name);
                }
                $modules[$name] = $path;
            }
        } elseif ($entry->isFile() && $entry->getFilename() === 'module.xml' && basename(dirname($entry->getPathname())) === 'etc') {
            $xml = simplexml_load_file($entry->getPathname(), SimpleXMLElement::class, LIBXML_NONET);
            if ($xml === false || !isset($xml->module['name'])) {
                throw new RuntimeException('Cannot read module name from ' . $relative . 'module.xml');
            }
            $name = (string) $xml->module['name'];
            if (isset($modules[$name])) {
                throw new RuntimeException('Duplicate module name: ' . $name);
            }
            $modules[$name] = directory(dirname(dirname($entry->getPathname())));
        }
    }
    return $modules;
}

function declaredModules(string $installed): array
{
    $package = manifest($installed);
    if (!isset($package->autoload) || !property_exists($package->autoload, 'files')) {
        return moduleDirectories($installed);
    }
    if (!is_array($package->autoload->files)) {
        throw new RuntimeException('composer.json autoload.files must be an array.');
    }
    $modules = [];
    foreach ($package->autoload->files as $file) {
        if (!is_string($file) || basename($file) !== 'registration.php') {
            continue;
        }
        $registration = realpath($installed . '/' . $file);
        if ($registration === false || !str_starts_with($registration, $installed . '/')) {
            throw new RuntimeException('Invalid autoload.files registration path: ' . $file);
        }
        $root = dirname($registration);
        $xmlPath = $root . '/etc/module.xml';
        if (!is_file($xmlPath)) {
            continue;
        }
        $xml = simplexml_load_file($xmlPath, SimpleXMLElement::class, LIBXML_NONET);
        if ($xml === false || !isset($xml->module['name'])) {
            throw new RuntimeException('Cannot read module name from ' . $xmlPath);
        }
        $name = (string) $xml->module['name'];
        if (isset($modules[$name])) {
            throw new RuntimeException('Duplicate module name: ' . $name);
        }
        $modules[$name] = $root;
    }
    return $modules;
}

try {
    require __DIR__ . '/common.php';
    $installed = directory($argv[1]);
    $vendor = directory($argv[2]);
    $modules = declaredModules($installed);
    if (($argv[3] ?? '') === 'magento2-module' && !$modules) {
        throw new RuntimeException('Installed Magento module package has no discoverable etc/module.xml.');
    }
    $messages = [];
    if ($modules) {
        require $vendor . '/autoload.php';
        $registrar = new Magento\Framework\Component\ComponentRegistrar();
        foreach ($modules as $module => $expected) {
            $registered = $registrar->getPath(Magento\Framework\Component\ComponentRegistrar::MODULE, $module);
            if (!$registered || realpath($registered) !== $expected) {
                throw new RuntimeException($module . ' is not registered from the installed checkout (found: ' . ($registered ?: 'nowhere') . ', expected: ' . $expected . ').');
            }
            $messages[] = $module . ' registered at ' . $expected;
        }
    }
    $names = array_keys($modules);
    sort($names);
    if (file_put_contents($argv[4], json_encode(['modules' => $names, 'messages' => $messages], JSON_THROW_ON_ERROR)) === false) {
        throw new RuntimeException('Cannot write registration result file.');
    }
} catch (Throwable $exception) {
    fwrite(STDERR, '::error::' . $exception->getMessage() . "\n");
    exit(1);
}
