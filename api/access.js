const { handler, services } = require('../moderation/service.cjs');
module.exports = handler(services);
