import { GithubActionsMatrix } from "./matrix-type";

const PACKAGE_REPOSITORIES: Record<string, string> = {
    'mage-os/project-community-edition': 'https://repo.mage-os.org/',
    'mage-os/project-minimal-edition': 'https://repo.mage-os.org/',
    'magento/project-community-edition': 'https://mirror.mage-os.org/',
};

/**
 * Sets each entry's `repository` to the Composer repository that serves its package,
 * or to `repository` for every entry when given.
 */
export const addRepositories = (matrix: GithubActionsMatrix, repository?: string): GithubActionsMatrix => ({
    ...matrix,
    include: matrix.include.map((entry) => {
        const packageName = entry.magento.split(':')[0];
        const entryRepository = repository ?? PACKAGE_REPOSITORIES[packageName];
        if (entryRepository === undefined) {
            throw new Error(`No known repository for "${packageName}"`);
        }
        return { ...entry, repository: entryRepository };
    }),
});
