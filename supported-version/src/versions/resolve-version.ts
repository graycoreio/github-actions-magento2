import { PackageMatrixVersion } from "../matrix/matrix-type";
import { compareVersions, isRange, satisfiesRange } from "./compare-versions";
import { getIndividualVersionsForProject, getNextVersionsForProject } from "./get-versions-for-project";
import { isReleased } from "./is-released";

const getReleasedVersionsOfPackage = (project: string, packageName: string, date: Date): [string, PackageMatrixVersion][] =>
    Object.entries(getIndividualVersionsForProject(project))
        .filter(([name, entry]) => name.startsWith(`${packageName}:`) && isReleased(entry, date))
        .map(([name, entry]): [string, PackageMatrixVersion] => [name.slice(packageName.length + 1), entry]);

const getNewest = (versions: [string, PackageMatrixVersion][]): PackageMatrixVersion | undefined =>
    versions.reduce<[string, PackageMatrixVersion] | undefined>(
        (newest, current) => newest === undefined || compareVersions(current[0], newest[0]) > 0 ? current : newest,
        undefined
    )?.[1];

// `upstream` describes one release, so it is not carried onto an entry that stands for several.
const withoutUpstream = (entry: PackageMatrixVersion): PackageMatrixVersion => {
    const { upstream: _upstream, ...rest } = <PackageMatrixVersion & { upstream?: string }>entry;
    return rest;
}

/**
 * Resolves a version name to the stack it runs on. Besides a specified version, a name can be:
 *
 * - `<package>`: the newest release of the package
 * - `<package>:<range>`: the newest release inside a range, e.g. `>=2.4.6 <2.4.7`
 * - `<package>:next`: the version under development
 *
 * A version specified ahead of its release only resolves by its own name until `date` reaches its release.
 */
export const resolveVersion = (project: string, name: string, date: Date = new Date()): PackageMatrixVersion | undefined => {
    const individual = getIndividualVersionsForProject(project);
    if (individual[name] !== undefined) {
        return individual[name];
    }

    const separator = name.indexOf(':');
    const packageName = separator === -1 ? name : name.slice(0, separator);
    const constraint = separator === -1 ? '' : name.slice(separator + 1);
    const released = getReleasedVersionsOfPackage(project, packageName, date);

    if (constraint === 'next') {
        const next = getNextVersionsForProject(project)[name];
        const newest = getNewest(released);
        return next && newest && { ...next, release: newest.release, eol: newest.eol };
    }

    if (constraint !== '' && !isRange(constraint)) {
        return undefined;
    }

    const newest = getNewest(constraint === '' ? released : released.filter(([version]) => satisfiesRange(version, constraint)));
    return newest && { ...withoutUpstream(newest), magento: name };
}
