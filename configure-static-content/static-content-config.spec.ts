import { spawnSync } from 'node:child_process';
import {
    chmodSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
    lstatSync, readlinkSync, renameSync, symlinkSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const helper = join(__dirname, 'static-content-config.php');
let root: string;

function run(...args: string[]) {
    return spawnSync('php', [helper, ...args], { encoding: 'utf8' });
}

function configAt() {
    const result = spawnSync('php', [
        '-r', 'echo json_encode(require $argv[1]);', join(root, 'app/etc/config.php')
    ], { encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    return JSON.parse(result.stdout);
}

function writeConfig(contents: string) {
    writeFileSync(join(root, 'app/etc/config.php'), `<?php return ${contents};\n`);
}

describe('static-content-config', () => {
    beforeEach(() => {
        root = mkdtempSync(join(tmpdir(), 'configure-static-content-'));
        mkdirSync(join(root, 'app/etc'), { recursive: true });
        mkdirSync(join(root, 'vendor/luma'), { recursive: true });
        writeConfig("['modules' => ['Graycore_DemoPackage' => 1], " +
            "'custom' => ['keep' => true], 'other' => ['keep' => true]]");
        writeFileSync(join(root, 'vendor/autoload.php'), `<?php
namespace Magento\\Framework\\Component;
class ComponentRegistrar {
    public const THEME = 'theme';
    public function getPaths($type) {
        return ['frontend/Magento/luma' => __DIR__ . '/luma'];
    }
}
`);
        writeFileSync(join(root, 'vendor/luma/theme.xml'),
            '<theme><title>Magento Luma</title><parent>Magento/blank</parent></theme>');
    });

    afterEach(() => rmSync(root, { recursive: true, force: true }));

    it.each([null, "['cache' => ['frontend' => []]]"])('seeds scopes and themes with env.php returning %s', env => {
        if (env !== null) writeFileSync(join(root, 'app/etc/env.php'), `<?php return ${env};`);
        const result = run(root);
        expect(result.status).toBe(0);
        expect(result.stderr).toBe('');
        expect(result.stdout).toContain(
            'configure-static-content: build without a database; adding missing config.php section(s): scopes, themes'
        );
        expect(result.stdout).toContain('1 theme(s): frontend/Magento/luma');
        const config = configAt();
        expect(config.modules).toEqual({ Graycore_DemoPackage: 1 });
        expect(config.custom).toEqual({ keep: true });
        expect(config.other).toEqual({ keep: true });
        expect(config.scopes).toEqual({
            websites: {
                admin: {
                    website_id: '0',
                    code: 'admin',
                    name: 'Admin',
                    sort_order: '0',
                    default_group_id: '0',
                    is_default: '0',
                },
                base: {
                    website_id: '1',
                    code: 'base',
                    name: 'Main Website',
                    sort_order: '0',
                    default_group_id: '1',
                    is_default: '1',
                },
            },
            groups: [
                {
                    group_id: '0',
                    website_id: '0',
                    name: 'Default',
                    root_category_id: '0',
                    default_store_id: '0',
                    code: 'default',
                },
                {
                    group_id: '1',
                    website_id: '1',
                    name: 'Main Website Store',
                    root_category_id: '2',
                    default_store_id: '1',
                    code: 'main_website_store',
                },
            ],
            stores: {
                admin: {
                    store_id: '0',
                    code: 'admin',
                    website_id: '0',
                    group_id: '0',
                    name: 'Admin',
                    sort_order: '0',
                    is_active: '1',
                },
                default: {
                    store_id: '1',
                    code: 'default',
                    website_id: '1',
                    group_id: '1',
                    name: 'Default Store View',
                    sort_order: '0',
                    is_active: '1',
                },
            },
        });
        expect(config.themes).toEqual({
            'frontend/Magento/luma': {
                parent_id: 'Magento/blank', theme_path: 'Magento/luma', theme_title: 'Magento Luma',
                is_featured: '0', area: 'frontend', type: '0', code: 'Magento/luma',
            },
        });
    });

    it.each([
        "['db' => ['connection' => []]]", "['install' => ['date' => '2026-01-01']]",
        "['db' => null]", "['install' => null]"
    ])(
        'preserves config.php bytes with installed-store env.php %s', env => {
            writeFileSync(join(root, 'app/etc/env.php'), `<?php return ${env};`);
            const before = readFileSync(join(root, 'app/etc/config.php'));
            rmSync(join(root, 'vendor'), { recursive: true });
            const result = run(root);
            expect(result.status).toBe(0);
            expect(result.stdout).toContain(
                'configure-static-content: using existing database/install configuration; leaving config.php unchanged'
            );
            expect(readFileSync(join(root, 'app/etc/config.php'))).toEqual(before);
        }
    );

    it('requires Composer dependencies before announcing or writing missing sections', () => {
        rmSync(join(root, 'vendor/autoload.php'));
        const before = readFileSync(join(root, 'app/etc/config.php'));
        const result = run(root);
        expect(result.status).toBe(1);
        expect(result.stderr).toBe('vendor/autoload.php not found: run composer install first\n');
        expect(result.stdout).toBe('');
        expect(readFileSync(join(root, 'app/etc/config.php'))).toEqual(before);
    });

    it('rejects an empty theme registry without changing config.php', () => {
        const autoload = join(root, 'vendor/autoload.php');
        writeFileSync(autoload, readFileSync(autoload, 'utf8').replace(
            "return ['frontend/Magento/luma' => __DIR__ . '/luma'];", 'return [];'
        ));
        const before = readFileSync(join(root, 'app/etc/config.php'));
        const result = run(root);
        expect(result.status).toBe(1);
        expect(result.stderr).toBe('No registered themes found\n');
        expect(result.stdout).toBe('');
        expect(readFileSync(join(root, 'app/etc/config.php'))).toEqual(before);
    });

    it.each([
        { contents: "throw new \\RuntimeException('fixture env failure');", message: 'fixture env failure' },
        { contents: 'return [;', message: 'syntax error' },
    ])('reports env.php load failure for $contents without changing config', ({ contents, message }) => {
        const before = readFileSync(join(root, 'app/etc/config.php'));
        writeFileSync(join(root, 'app/etc/env.php'), `<?php ${contents}`);
        const result = run(root);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(`Could not load app/etc/env.php: ${message}`);
        expect(result.stderr).not.toContain('Fatal error');
        expect(result.stdout).toBe('');
        expect(readFileSync(join(root, 'app/etc/config.php'))).toEqual(before);
    });

    it('atomically updates a symlink target while preserving the link', () => {
        const file = join(root, 'app/etc/config.php');
        const target = join(root, 'shared/config.php');
        mkdirSync(join(root, 'shared'));
        renameSync(file, target);
        chmodSync(target, 0o640);
        symlinkSync('../../shared/config.php', file);
        const previousInode = statSync(target).ino;
        const result = run(root);
        expect(result.status).toBe(0);
        expect(result.stderr).toBe('');
        expect(lstatSync(file).isSymbolicLink()).toBe(true);
        expect(readlinkSync(file)).toBe('../../shared/config.php');
        expect(statSync(target).ino).not.toBe(previousInode);
        expect(statSync(target).mode & 0o777).toBe(0o640);
        expect(configAt().scopes.stores.default.code).toBe('default');
        expect(configAt().themes['frontend/Magento/luma'].theme_title).toBe('Magento Luma');
        expect(readdirSync(join(root, 'shared'))).toEqual(['config.php']);
        expect(readdirSync(join(root, 'app/etc'))).toEqual(['config.php']);
    });

    it('requires enabled-module config before preparing an uninstalled build', () => {
        rmSync(join(root, 'app/etc/config.php'));
        const result = run(root);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Missing Magento config.php: run module:enable --all first');
    });

    it('preserves both existing sections byte-for-byte without loading Magento', () => {
        writeConfig("['scopes' => ['custom' => 1], 'themes' => ['frontend/Vendor/theme' => ['parent_id' => null]]]");
        rmSync(join(root, 'vendor'), { recursive: true });
        const before = readFileSync(join(root, 'app/etc/config.php'));
        const result = run(root);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain('scopes and themes already configured; leaving config.php unchanged');
        expect(readFileSync(join(root, 'app/etc/config.php'))).toEqual(before);
    });

    it.each(['scopes', 'themes'])('adds only the missing section while preserving existing %s', existing => {
        writeConfig(`['${existing}' => ['custom' => 1], 'custom' => true]`);
        if (existing === 'themes') rmSync(join(root, 'vendor'), { recursive: true });
        const result = run(root);
        expect(result.status).toBe(0);
        const missing = existing === 'scopes' ? 'themes' : 'scopes';
        expect(result.stdout).toContain(`adding missing config.php section(s): ${missing}.`);
        const config = configAt();
        expect(config[existing]).toEqual({ custom: 1 });
        expect(config.custom).toBe(true);
        if (existing === 'themes') expect(config.scopes.stores.default.code).toBe('default');
        else expect(config.themes['frontend/Magento/luma'].theme_title).toBe('Magento Luma');
    });

    it.each(['null', 'false', "'unexpected'", '42'])('rejects env.php returning %s without changing config', value => {
        const before = readFileSync(join(root, 'app/etc/config.php'));
        writeFileSync(join(root, 'app/etc/env.php'), `<?php return ${value};`);
        const result = run(root);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Magento env.php must return an array');
        expect(readFileSync(join(root, 'app/etc/config.php'))).toEqual(before);
    });

    it.each(['null', 'false', "'unexpected'", '42'])('rejects config.php returning %s without rewriting it', value => {
        writeConfig(value);
        const before = readFileSync(join(root, 'app/etc/config.php'));
        const result = run(root);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Magento config.php must return an array');
        expect(readFileSync(join(root, 'app/etc/config.php'))).toEqual(before);
    });

    it.each(['[]', 'null', 'false', "'unexpected'", '42'])('seeds empty or invalid sections containing %s', value => {
        writeConfig(`['modules' => ['Graycore_DemoPackage' => 1], 'scopes' => ${value}, 'themes' => ${value}]`);
        const result = run(root);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain('adding missing config.php section(s): scopes, themes');
        const config = configAt();
        expect(config.modules).toEqual({ Graycore_DemoPackage: 1 });
        expect(config.scopes.stores.default.code).toBe('default');
        expect(config.themes['frontend/Magento/luma'].theme_title).toBe('Magento Luma');
    });

    it('seeds every registered theme, including themes in another area', () => {
        const autoload = join(root, 'vendor/autoload.php');
        writeFileSync(autoload, readFileSync(autoload, 'utf8').replace(
            "return ['frontend/Magento/luma' => __DIR__ . '/luma'];",
            "return ['frontend/Magento/luma' => __DIR__ . '/luma', " +
                "'adminhtml/Magento/backend' => __DIR__ . '/backend'];"
        ));
        mkdirSync(join(root, 'vendor/backend'));
        writeFileSync(join(root, 'vendor/backend/theme.xml'), '<theme><title>Magento Backend</title></theme>');
        const result = run(root);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain('2 theme(s): frontend/Magento/luma, adminhtml/Magento/backend');
        expect(Object.keys(configAt().themes)).toEqual(['frontend/Magento/luma', 'adminhtml/Magento/backend']);
        expect(configAt().themes['adminhtml/Magento/backend']).toEqual({
            parent_id: null, theme_path: 'Magento/backend', theme_title: 'Magento Backend',
            is_featured: '0', area: 'adminhtml', type: '0', code: 'Magento/backend',
        });
    });

    it('uses the theme code and no parent when theme metadata is absent', () => {
        rmSync(join(root, 'vendor/luma/theme.xml'));
        const result = run(root);
        expect(result.status).toBe(0);
        expect(configAt().themes['frontend/Magento/luma']).toMatchObject({
            parent_id: null, theme_title: 'Magento/luma'
        });
    });

    it('leaves seeded configuration byte-identical on a second invocation', () => {
        expect(run(root).status).toBe(0);
        const before = readFileSync(join(root, 'app/etc/config.php'));
        const result = run(root);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain('scopes and themes already configured');
        expect(readFileSync(join(root, 'app/etc/config.php'))).toEqual(before);
    });

    it('atomically replaces config while retaining its permissions and leaving no temporary file', () => {
        const file = join(root, 'app/etc/config.php');
        chmodSync(file, 0o640);
        const previousInode = statSync(file).ino;
        const result = run(root);
        expect(result.status).toBe(0);
        expect(statSync(file).ino).not.toBe(previousInode);
        expect(statSync(file).mode & 0o777).toBe(0o640);
        expect(readdirSync(join(root, 'app/etc'))).toEqual(['config.php']);
        expect(configAt().scopes.stores.default.code).toBe('default');
    });

    it.each([[], [''], ['missing-magento-directory'], ['.', 'extra']].map(args => ({ args })))(
        'rejects invalid arguments $args', ({ args }) => {
            const result = run(...args);
            expect(result.status).toBe(1);
            expect(result.stderr).toContain('Usage: php static-content-config.php <existing-magento-directory>');
        }
    );
});
