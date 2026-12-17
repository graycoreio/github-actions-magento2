import { spawnSync } from 'child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const tempDirs: string[] = [];

function createTempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'module-registration-'));
    tempDirs.push(dir);
    return dir;
}

function registration(name: string): string {
    return `<?php
use Magento\\Framework\\Component\\ComponentRegistrar;
ComponentRegistrar::register(ComponentRegistrar::MODULE, '${name}', __DIR__);`;
}

function createModule({ declared, registration: source, dir = createTempDir() }: {
    declared: string;
    registration: string;
    dir?: string;
}): string {
    mkdirSync(join(dir, 'etc'), { recursive: true });
    writeFileSync(join(dir, 'etc', 'module.xml'), `<?xml version="1.0"?><config><module name="${declared}"/></config>`);
    writeFileSync(join(dir, 'registration.php'), source);
    return dir;
}

function runCheck(dir: string) {
    return spawnSync('php', [join(__dirname, 'check.php'), dir], { encoding: 'utf8' });
}

function expectSuccess(dir: string, count: number, skipped = 0): void {
    const result = runCheck(dir);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toBe(`Checked ${count} registration.php file(s)${skipped ? ` (skipped ${skipped} non-module file(s))` : ''}\n`);
}

afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
        rmSync(dir, { recursive: true, force: true });
    }
});

describe('check module registration', () => {
    it('passes when the module names match', () => {
        const dir = createModule({
            declared: 'Acme_Foo',
            registration: registration('Acme_Foo') + `
echo '::error::printed by registration';
function report() {}
function checkModule() {}`,
        });
        expectSuccess(dir, 1);
    });

    it('fails when the module names differ', () => {
        const dir = createModule({ declared: 'Acme_Foo', registration: registration('Acme_Bar') });
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(join(dir, 'registration.php'));
        expect(result.stdout).toContain("registers 'Acme_Bar'");
        expect(result.stdout).toContain("declares 'Acme_Foo'");
    });

    it('fails cleanly when the ComponentRegistrar import is missing', () => {
        const dir = createModule({
            declared: 'Acme_Foo',
            registration: `<?php echo 'discard this'; ComponentRegistrar::register(ComponentRegistrar::MODULE, 'Acme_Foo', __DIR__);`,
        });
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(join(dir, 'registration.php'));
        expect(result.stdout).toContain('could not run registration.php');
        expect(result.stdout).toContain('Class "ComponentRegistrar" not found');
        expect(result.stdout.trim().split('\n')).toHaveLength(1);
        expect(result.stdout).not.toContain('Stack trace');
        expect(result.stderr).toBe('');
    });

    it('passes with multiple modules in one package', () => {
        const dir = createTempDir();
        for (const name of ['Acme_Foo', 'Acme_Bar']) {
            createModule({ declared: name, registration: registration(name), dir: join(dir, name) });
        }

        expectSuccess(dir, 2);
    });

    it('fails when one of multiple modules has a mismatched name', () => {
        const dir = createTempDir();
        createModule({ declared: 'Acme_Foo', registration: registration('Acme_Foo'), dir: join(dir, 'Foo') });
        createModule({ declared: 'Acme_Bar', registration: registration('Acme_Foo'), dir: join(dir, 'Bar') });
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(join(dir, 'Bar', 'registration.php'));
        expect(result.stdout).toContain("registers 'Acme_Foo'");
        expect(result.stdout).toContain("declares 'Acme_Bar'");
    });

    it('passes with a message when there are no registration files', () => {
        expectSuccess(createTempDir(), 0);
    });

    it('does not reuse calls from a previous registration file', () => {
        const dir = createTempDir();
        createModule({ declared: 'Acme_Foo', registration: registration('Acme_Foo'), dir: join(dir, 'A') });
        createModule({ declared: 'Acme_Foo', registration: '<?php', dir: join(dir, 'B') });
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(join(dir, 'B', 'registration.php'));
        expect(result.stdout).toContain('does not register a module');
        expect(result.stdout.trim().split('\n')).toHaveLength(1);
    });

    it('fails when an additional registered module name differs', () => {
        const dir = createModule({
            declared: 'Acme_Foo',
            registration: registration('Acme_Foo') + `
ComponentRegistrar::register(ComponentRegistrar::MODULE, 'Acme_Bar', __DIR__);`,
        });

        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(join(dir, 'registration.php'));
        expect(result.stdout).toContain("registers 'Acme_Bar'");
        expect(result.stdout).toContain("declares 'Acme_Foo'");
    });

    it('fails cleanly with missing module.xml', () => {
        const dir = createModule({ declared: 'Acme_Foo', registration: registration('Acme_Foo') });
        const xml = join(dir, 'etc', 'module.xml');
        rmSync(xml);
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(xml);
        expect(result.stdout).toContain('expected a module name');
        expect(result.stderr).toBe('');
    });
});

describe('module discovery and registration execution', () => {
    function createTheme(dir = createTempDir()): string {
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'registration.php'), `<?php
use Magento\\Framework\\Component\\ComponentRegistrar;
ComponentRegistrar::register(ComponentRegistrar::THEME, 'frontend/Acme/theme', __DIR__);`);
        return dir;
    }

    it('skips a theme-only registration without requiring module.xml', () => {
        expectSuccess(createTheme(), 1, 1);
    });

    it('passes with a theme next to a module', () => {
        const dir = createTempDir();
        createTheme(join(dir, 'theme'));
        createModule({ declared: 'Acme_Foo', registration: registration('Acme_Foo'), dir: join(dir, 'module') });

        expectSuccess(dir, 2, 1);
    });

    it('checks module.xml at the registered path', () => {
        const dir = createTempDir();
        const moduleDir = createModule({
            declared: 'Acme_Foo',
            registration: registration('Acme_Foo'),
            dir: join(dir, 'module'),
        });
        rmSync(join(moduleDir, 'registration.php'));
        writeFileSync(join(dir, 'registration.php'), `<?php
\\Magento\\Framework\\Component\\ComponentRegistrar::register('module', 'Acme_Foo', __DIR__ . '/module');`);

        expectSuccess(dir, 1);
    });

    it.each(['vendor', 'node_modules', '_ghamagento', '.hidden'])('ignores the %s directory at any depth', (excluded) => {
        const dir = createModule({ declared: 'Acme_Foo', registration: registration('Acme_Foo') });
        createModule({
            declared: 'Acme_Ignored',
            registration: '<?php exit();',
            dir: join(dir, 'nested', excluded, 'module'),
        });
        const orphan = join(dir, excluded, 'orphan', 'etc');
        mkdirSync(orphan, { recursive: true });
        writeFileSync(join(orphan, 'module.xml'), '<config><module name="Acme_Orphan"/></config>');

        expectSuccess(dir, 1);
    });

    it('does not follow symlinked directories', () => {
        const dir = createModule({ declared: 'Acme_Foo', registration: registration('Acme_Foo') });
        const outside = createModule({ declared: 'Acme_Ignored', registration: '<?php exit();' });
        symlinkSync(outside, join(dir, 'linked-module'), 'dir');

        expectSuccess(dir, 1);
    });

    it('fails when module.xml has no registration', () => {
        const dir = createModule({ declared: 'Acme_Foo', registration: registration('Acme_Foo') });
        rmSync(join(dir, 'registration.php'));
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(join(dir, 'etc', 'module.xml'));
        expect(result.stdout).toContain('module directory was not registered');
        expect(result.stdout).not.toContain('Checked ');
    });

    it('fails cleanly when registration calls exit', () => {
        const dir = createModule({ declared: 'Acme_Foo', registration: `<?php echo "discard before exit"; exit();` });
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(join(dir, 'registration.php'));
        expect(result.stdout).toContain('check did not complete');
        expect(result.stdout.trim().split('\n')).toHaveLength(1);
        expect(result.stderr).toBe('');
    });

    it('fails cleanly on a redeclared function fatal in the second registration', () => {
        const dir = createTempDir();
        for (const name of ['A', 'B']) {
            createModule({
                declared: `Acme_${name}`,
                registration: registration(`Acme_${name}`) + '\necho "discard before fatal";\nfunction duplicateRegistrationFunction() {}',
                dir: join(dir, name),
            });
        }
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(join(dir, 'B', 'registration.php'));
        expect(result.stdout).toContain('Cannot redeclare');
        expect(result.stdout).toContain('check did not complete');
        expect(result.stdout).not.toContain('Stack trace');
        expect(result.stdout.trim().split('\n')).toHaveLength(1);
        expect(result.stderr).toBe('');
    });

    it('escapes newlines in registered module names', () => {
        const dir = createModule({ declared: 'Acme_Foo', registration: registration('Acme_Foo\n::error::injected') });
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain("registers 'Acme_Foo\\n::error::injected'");
        expect(result.stdout).not.toMatch(/^::/m);
        expect(result.stderr).toBe('');
    });

    it('fails cleanly for a non-string registered name', () => {
        const dir = createModule({
            declared: 'Acme_Foo',
            registration: `<?php
\\Magento\\Framework\\Component\\ComponentRegistrar::register('module', [], __DIR__);`,
        });
        const result = runCheck(dir);

        expect(result.status).toBe(1);
        expect(result.stdout).toContain('must be of type string');
        expect(result.stdout).not.toContain('Array to string conversion');
        expect(result.stderr).toBe('');
    });
});
