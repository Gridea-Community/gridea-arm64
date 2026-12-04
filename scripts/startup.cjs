const { app } = require('electron')
const fs = require('fs')
const path = require('path')
app.setName('Gridea for ARM64')
if (!process.env.GRIDEA_TEST_HOME) {
  const appData = app.getPath('appData')
  const home = path.join(appData, 'Gridea')
  const configDir = path.join(home, '.gridea')
  fs.mkdirSync(configDir, { recursive: true })
  const config = path.join(configDir, 'config.json')
  if (!fs.existsSync(config)) {
    const previous = path.join(appData, 'Gridea ARM Preview', '.gridea', 'config.json')
    try {
      fs.copyFileSync(previous, config, fs.constants.COPYFILE_EXCL)
    } catch (error) {
      if (error.code !== 'EEXIST') {
        if (error.code !== 'ENOENT') throw error
        const blog = path.join(home, 'Gridea')
        if (!fs.existsSync(blog)) fs.cpSync(path.join(__dirname, 'default-files'), blog, { recursive: true })
        try {
          fs.writeFileSync(config, JSON.stringify({ sourceFolder: blog }), { flag: 'wx' })
        } catch (writeError) {
          if (writeError.code !== 'EEXIST') throw writeError
        }
      }
    }
  }
  process.env.GRIDEA_TEST_HOME = home
}
process.on('uncaughtException', error => {
  console.error(error)
  app.exit(1)
})
require('./background.js')
