#!/usr/bin/env node

const { runPublishRelease } = require('./publish-release');

class ReleaseCreator {
  async run() {
    return runPublishRelease();
  }
}

if (require.main === module) {
  const creator = new ReleaseCreator();
  creator.run().catch((error) => {
    console.error('Error no capturado:', error);
    process.exit(1);
  });
}

module.exports = ReleaseCreator;
