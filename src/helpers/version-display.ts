import pkg from '../../package.json'

const version = pkg.version.replace(/-Beta(?:\.([1-9]))?$/, (_: string, ordinal?: string) => ordinal ? ` Beta ${ordinal}` : ' Beta')

export const versionDisplay = `${version}（Build ${pkg.arm64Build}，Baseline ${pkg.upstreamBaseline}）`
