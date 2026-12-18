import { getMatrixForVersions } from "./get-matrix-for-versions";
import { getIndividualVersionsForProject } from "../versions/get-versions-for-project";
import latestJson from '../kind/special-versions/latest.json';
import nightlyJson from '../kind/special-versions/nightly.json';
import { getDayBefore } from '../nightly/get-day-before';
import { getCurrentlySupportedVersions } from "../kind/get-currently-supported";
import { getUsableVersions } from "../kind/get-usable";
import { onlyReleased } from "../kind/get-released";
import { amendMatrixForNext } from "../nightly/amend-matrix-for-next";
import { getRecentVersions } from "../kind/recent";
import { addRepositories, NIGHTLY_PACKAGE_REPOSITORIES } from "./add-repositories";
import { GithubActionsMatrix } from "./matrix-type";

const NIGHTLY_REPOSITORY = 'https://upstream-nightly.mage-os.org';

export const getMatrixForKind = (kind: string, project: string, versions = "", recent_time_frame = '2y'): GithubActionsMatrix => {
    const matrix = getMatrixForKindWithoutRepositories(kind, project, versions, recent_time_frame);

    // An ecosystem matrix mixes packages that are served by different Composer repositories.
    if (project === 'ecosystem') {
        return kind === 'nightly' ? addRepositories(matrix, NIGHTLY_PACKAGE_REPOSITORIES) : addRepositories(matrix);
    }

    return matrix;
}

const getMatrixForKindWithoutRepositories = (kind: string, project: string, versions: string, recent_time_frame: string): GithubActionsMatrix => {
    switch(kind){
        case 'latest': 
          return getMatrixForVersions(project, latestJson[project as keyof typeof latestJson]);
        case 'currently-supported':
          return getMatrixForVersions(project, getCurrentlySupportedVersions(project, new Date()));
        case 'usable':
          return getMatrixForVersions(project, onlyReleased(project, getUsableVersions(project), new Date()));
        case 'preview':
          return getMatrixForVersions(project, getUsableVersions(project));
        case 'nightly': {
          const nightly = nightlyJson[project as keyof typeof nightlyJson];
          if (nightly === undefined) {
            throw new Error(`Project "${project}" has no nightly version`);
          }
          return amendMatrixForNext(getMatrixForVersions(project, nightly), NIGHTLY_REPOSITORY, getDayBefore());
        }
        case 'all':
          return getMatrixForVersions(project, onlyReleased(project, Object.keys(getIndividualVersionsForProject(project)), new Date()));
        case 'custom':
          return getMatrixForVersions(project, versions.split(","))
        case 'recent':
          return getMatrixForVersions(project, getRecentVersions(project, new Date(), recent_time_frame));
        default:
          throw new Error(`Unreachable kind: ${kind} discovered, please report to the maintainers.`);
      }
}