import { validateProject } from "../project/validate-projects";
import { PackageMatrixVersion } from "../matrix/matrix-type";
import mageOsIndividual from './mage-os/individual.json';
import mageOsMinimalIndividual from './mage-os-minimal/individual.json';
import magentoOpenSourceIndividual from './magento-open-source/individual.json';

export type NextPackageMatrixVersion = Omit<PackageMatrixVersion, 'release' | 'eol'>;

const versions = <Record<string, Record<string, PackageMatrixVersion>>><unknown>{
    'mage-os': mageOsIndividual,
    'mage-os-minimal': mageOsMinimalIndividual,
    'magento-open-source': magentoOpenSourceIndividual,
    'ecosystem': { ...mageOsIndividual, ...mageOsMinimalIndividual, ...magentoOpenSourceIndividual }
}

const isNext = (name: string): boolean => name.endsWith(':next');

const getVersionsForProject = (project: string, kind: string): Record<string, PackageMatrixVersion> => {
    validateProject(<any>project)
    if (versions[project] === undefined) {
        throw new Error(
            `Project "${project}" has no ${kind} version specifications`
        )
    }

    return versions[project]
}

/**
 * The released versions of a project. The `:next` entries are not releases, so they are left out.
 */
export const getIndividualVersionsForProject = (project: string): Record<string, PackageMatrixVersion> =>
    Object.fromEntries(
        Object.entries(getVersionsForProject(project, 'individual')).filter(([name]) => !isNext(name))
    )

/**
 * The `:next` entry of each package in a project: the stack of the version under development.
 */
export const getNextVersionsForProject = (project: string): Record<string, NextPackageMatrixVersion> =>
    Object.fromEntries(
        Object.entries(getVersionsForProject(project, 'next')).filter(([name]) => isNext(name))
    )
