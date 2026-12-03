import pkg from '../../package.json'

const version = pkg.version.replace('-Beta.', ' Beta ')

export const versionDisplay = `${version}（Build ${pkg.arm64Build}，Baseline ${pkg.upstreamBaseline}）`
