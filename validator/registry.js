// validator/registry.js
module.exports = {
  titleLength: require('../checks/titleLength'),
  prohibitedTerms: require('../checks/prohibitedTerms'),
  requiresImage: require('../checks/requiresImage'),
  assetAttribution: require('../checks/assetAttribution')
};
