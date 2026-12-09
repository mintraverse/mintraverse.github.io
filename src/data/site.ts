/**
 * Site-wide facts. Change them here, everywhere follows.
 */
import pkg from '../../package.json';

export const site = {
  name: 'mintraverse_',
  /** the origin of this universe (not the launch date) */
  originYear: 1988,

  /** release label shown near the bottom: bump `version` in package.json */
  version: pkg.version,
  releaseName: 'origin',

  email: 'mintraverse@proton.me',
  instagram: 'https://www.instagram.com/mintraverse_/',
} as const;
