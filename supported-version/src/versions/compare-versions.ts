const VERSION = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-p(\d+))?$/;

const parse = (version: string): number[] => {
    const match = version.match(VERSION);
    if (!match) {
        throw new Error(`Unable to compare version "${version}"`);
    }

    return match.slice(1).map((part) => parseInt(part ?? '0', 10));
}

/**
 * Orders versions the way Composer does: `-pN` is a patch release that comes after the
 * version it patches (2.4.6 < 2.4.6-p1 < 2.4.7), where semver would call it a prerelease.
 */
export const compareVersions = (a: string, b: string): number => {
    const left = parse(a);
    const right = parse(b);
    const index = left.findIndex((part, i) => part !== right[i]);

    return index === -1 ? 0 : left[index] - right[index];
}

const COMPARISON = /^(>=|<=|>|<)(.+)$/;

const comparators: Record<string, (order: number) => boolean> = {
    '>=': (order) => order >= 0,
    '<=': (order) => order <= 0,
    '>': (order) => order > 0,
    '<': (order) => order < 0,
};

/**
 * Whether `value` is a range like `>=2.4.6 <2.4.7`: space-separated comparisons that must all hold.
 */
export const isRange = (value: string): boolean =>
    value.trim().split(/\s+/).every((comparison) => COMPARISON.test(comparison));

export const satisfiesRange = (version: string, range: string): boolean =>
    range.trim().split(/\s+/).every((comparison) => {
        const match = comparison.match(COMPARISON);
        if (!match) {
            throw new Error(`Unsupported comparison "${comparison}" in range "${range}"`);
        }

        return comparators[match[1]](compareVersions(version, match[2]));
    });
