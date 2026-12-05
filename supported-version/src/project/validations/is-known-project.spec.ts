import {isKnownProject} from "./is-known-project";
import {Project} from "../projects";

describe('isKnownProject', () => {
  it('returns `true` for known projects', () => {
      expect(isKnownProject("mage-os")).toBe(true)
      expect(isKnownProject("mage-os-minimal")).toBe(true)
      expect(isKnownProject("magento-open-source")).toBe(true)
      expect(isKnownProject("ecosystem")).toBe(true)
  });

  it('throws a message if for unknown projects', () => {
      expect(() => isKnownProject(<Project>"bingo")).toThrow()
  });
})