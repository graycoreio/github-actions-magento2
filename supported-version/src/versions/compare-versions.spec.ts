import { compareVersions, isRange, satisfiesRange } from "./compare-versions";

describe('compareVersions', () => {
    it.each([
        ['2.4.6', '2.4.7', -1],
        ['2.4.10', '2.4.9', 1],
        ['2.4.6', '2.4.6', 0],
        ['2.4.6-p1', '2.4.6', 1],
        ['2.4.6-p10', '2.4.6-p9', 1],
        ['2.4.6-p15', '2.4.7', -1],
        ['4.1', '4.1.0', 0],
        ['4.2', '4.1.0', 1],
    ])('orders %s against %s', (a, b, expected) => {
        expect(Math.sign(compareVersions(a, b))).toBe(expected);
    });

    it('throws a helpful exception for a version it cannot order', () => {
        expect(() => compareVersions('taco', '2.4.6')).toThrow(/taco/);
    });
});

describe('isRange', () => {
    it.each(['>=2.4.6 <2.4.7', '>=4.1 <4.2', '<3', '>2.4.6-p1 <=2.4.8'])('accepts %s', (range) => {
        expect(isRange(range)).toBe(true);
    });

    it.each(['2.4.6', 'next', '^2.4', '~2.4.6', '@alpha'])('rejects %s', (range) => {
        expect(isRange(range)).toBe(false);
    });
});

describe('satisfiesRange', () => {
    it.each([
        ['2.4.6', '>=2.4.6 <2.4.7', true],
        ['2.4.6-p15', '>=2.4.6 <2.4.7', true],
        ['2.4.7', '>=2.4.6 <2.4.7', false],
        ['2.4.5-p14', '>=2.4.6 <2.4.7', false],
        ['4.1.0', '>=4.1 <4.2', true],
        ['4.2.0', '>=4.1 <4.2', false],
        ['2.4.6-p1', '>2.4.6', true],
        ['2.4.6', '<=2.4.6', true],
    ])('%s in %s is %s', (version, range, expected) => {
        expect(satisfiesRange(version, range)).toBe(expected);
    });
});
