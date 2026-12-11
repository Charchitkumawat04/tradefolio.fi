// Release signing from the founder's own keystore, never from the repo.
// Reads four Gradle properties, normally set in ~/.gradle/gradle.properties (outside the repo):
//   TRADEFOLIO_UPLOAD_STORE_FILE      absolute path to the .keystore
//   TRADEFOLIO_UPLOAD_STORE_PASSWORD
//   TRADEFOLIO_UPLOAD_KEY_ALIAS
//   TRADEFOLIO_UPLOAD_KEY_PASSWORD
// If any is missing, release builds keep the debug key (sideload/test builds still work).
const { withAppBuildGradle } = require('expo/config-plugins')

const MARK = '// tradefolio: release signing'

const RELEASE_CONFIG = `
        ${MARK}
        release {
            if (project.hasProperty('TRADEFOLIO_UPLOAD_STORE_FILE')) {
                storeFile file(TRADEFOLIO_UPLOAD_STORE_FILE)
                storePassword TRADEFOLIO_UPLOAD_STORE_PASSWORD
                keyAlias TRADEFOLIO_UPLOAD_KEY_ALIAS
                keyPassword TRADEFOLIO_UPLOAD_KEY_PASSWORD
            }
        }`

const USE_RELEASE = `signingConfig (project.hasProperty('TRADEFOLIO_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug)`

function apply(gradle) {
  if (gradle.includes(MARK)) return gradle
  const withConfig = gradle.replace(/signingConfigs \{\n(\s+debug \{[\s\S]*?\n\s+\})/, (m) => `${m}${RELEASE_CONFIG}`)
  const releaseBlock = /(release \{\n(?:\s*\/\/.*\n)*\s*)signingConfig signingConfigs\.debug/
  const out = withConfig.replace(releaseBlock, `$1${USE_RELEASE}`)
  if (!out.includes(MARK) || !out.includes(USE_RELEASE)) {
    throw new Error('with-release-signing: build.gradle layout not recognised; signing not applied')
  }
  return out
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    c.modResults.contents = apply(c.modResults.contents)
    return c
  })
}
module.exports.apply = apply
