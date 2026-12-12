import { GithubActionsMatrix } from "./matrix-type";
import { resolveVersion } from "../versions/resolve-version";

/**
 * Computes the GitHub Actions Matrix for given versions of Magento
 */
export const getMatrixForVersions = (project: string, versions: string[], date: Date = new Date()): GithubActionsMatrix => {
    return versions.reduce((acc, current): GithubActionsMatrix => {
        const version = resolveVersion(project, current, date);
        if (version === undefined){
            throw new Error(`Unknown "${current}" version while computing matrix`);
        }

        return {
            magento: [...acc.magento, current],
            include: [...acc.include, { ...version, version: current.split(':')[1] ?? '' }]
        }
    }, {magento: [], include: []});
}