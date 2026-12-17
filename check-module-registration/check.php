<?php
declare(strict_types=1);

namespace Magento\Framework\Component {
    class ComponentRegistrar
    {
        public const MODULE = 'module';
        public const LIBRARY = 'library';
        public const THEME = 'theme';
        public const LANGUAGE = 'language';
        public const SETUP = 'setup';

        public static array $registered = [];

        public static function register(string $type, string $componentName, string $path): void
        {
            self::$registered[] = [$type, $componentName, $path];
        }
    }
}

namespace {
    use Magento\Framework\Component\ComponentRegistrar as Registrar;

    ini_set('display_errors', '0');
    ini_set('log_errors', '0');
    libxml_use_internal_errors(true);
    $report = static function (string $message): void {
        echo 'Error: ' . addcslashes($message, "\0..\37\177") . "\n";
    };
    $path = $argv[1] ?? '.';
    $activeFile = null;
    $completed = false;
    $bufferLevel = ob_get_level();
    register_shutdown_function(static function () use (&$completed, &$activeFile, $path, $report, $bufferLevel): void {
        if (!$completed) {
            while (ob_get_level() > $bufferLevel) {
                ob_end_clean();
            }
            $error = error_get_last();
            $report(($activeFile ?? $path) . ': check did not complete' . ($error ? ': ' . $error['message'] : ''));
            exit(1);
        }
    });

    $failed = false;
    try {
        $files = new \RecursiveIteratorIterator(new \RecursiveCallbackFilterIterator(
            new \RecursiveDirectoryIterator($path, \FilesystemIterator::SKIP_DOTS),
            static function (\SplFileInfo $file): bool {
                return !$file->isDir() || (!$file->isLink()
                    && $file->getFilename()[0] !== '.'
                    && !in_array($file->getFilename(), ['vendor', 'node_modules', '_ghamagento'], true));
            }
        ));
        $registrations = $moduleFiles = [];
        foreach ($files as $file) {
            if ($file->isFile() && $file->getFilename() === 'registration.php') {
                $registrations[] = $file->getPathname();
            } elseif ($file->isFile() && $file->getFilename() === 'module.xml' && basename($file->getPath()) === 'etc') {
                $moduleFiles[] = $file->getPathname();
            }
        }
        sort($registrations);
        sort($moduleFiles);
        $registeredDirs = $failedDirs = [];
        $skipped = 0;
        foreach ($registrations as $file) {
            $activeFile = $file;
            Registrar::$registered = [];
            $error = null;
            ob_start();
            error_clear_last();
            try {
                (static function (string $registrationFile): void {
                    require $registrationFile;
                })($file);
            } catch (\Throwable $caught) {
                $error = $caught->getMessage();
            }
            while (ob_get_level() > $bufferLevel) {
                ob_end_clean();
            }
            if ($error !== null || Registrar::$registered === []) {
                $report("$file: could not run registration.php: "
                    . ($error ?? 'does not register a module with ComponentRegistrar (no registrations recorded)'));
                $failedDirs[realpath(dirname($file))] = true;
                $failed = true;
                continue;
            }
            $hasModule = false;
            foreach (Registrar::$registered as [$type, $name, $modulePath]) {
                if ($type !== Registrar::MODULE) {
                    continue;
                }
                $hasModule = true;
                $registeredDirs[realpath($modulePath) ?: $modulePath] = true;
                $xmlFile = "$modulePath/etc/module.xml";
                $xml = is_file($xmlFile) ? simplexml_load_file($xmlFile, 'SimpleXMLElement', LIBXML_NONET) : false;
                libxml_clear_errors();
                if ($xml === false || count($xml->module) !== 1 || (string) $xml->module['name'] === '') {
                    $report("$file: expected a module name in $xmlFile");
                    $failed = true;
                } elseif ($name !== (string) $xml->module['name']) {
                    $report("$file registers '$name', but $xmlFile declares '{$xml->module['name']}'");
                    $failed = true;
                }
            }
            $skipped += $hasModule ? 0 : 1;
        }
        $activeFile = null;
        foreach ($moduleFiles as $xmlFile) {
            $dir = realpath(dirname($xmlFile, 2));
            if (!isset($registeredDirs[$dir]) && !isset($failedDirs[$dir])) {
                $report("$xmlFile: module directory was not registered with ComponentRegistrar::MODULE");
                $failed = true;
            }
        }
        if (!$failed) {
            echo 'Checked ' . count($registrations) . ' registration.php file(s)'
                . ($skipped ? " (skipped $skipped non-module file(s))" : '') . "\n";
        }
    } catch (\Throwable $error) {
        $report(($activeFile ?? $path) . ': could not check module registrations: ' . $error->getMessage());
        $failed = true;
    }
    $completed = true;
    exit($failed ? 1 : 0);
}
