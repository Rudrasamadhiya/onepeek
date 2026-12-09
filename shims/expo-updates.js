module.exports = {
  isEnabled: false, isEmbeddedLaunch: true, updateId: null, channel: null, runtimeVersion: null,
  checkForUpdateAsync: async () => ({ isAvailable: false }),
  fetchUpdateAsync: async () => ({ isNew: false }),
  reloadAsync: async () => { location.reload(); },
  useUpdates: () => ({ isUpdateAvailable: false, isUpdatePending: false, isChecking: false, isDownloading: false }),
  addListener: () => ({ remove() {} }),
};
