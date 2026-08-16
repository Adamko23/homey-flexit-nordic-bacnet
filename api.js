'use strict';

module.exports = {
  async getDiagnostics({ homey }) {
    return homey.app.getDiagnosticSnapshot();
  },

  async clearDiagnostics({ homey }) {
    return homey.app.clearDiagnostics();
  },
};
