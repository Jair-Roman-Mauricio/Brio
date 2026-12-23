const { contextBridge, ipcRenderer, webUtils } = require("electron");
contextBridge.exposeInMainWorld("brio", {
  ...Object.fromEntries(
    [
      "transcribeVoice",
      "cancelVoice",
      "resourceStatus",
      "resourceInstall",
      "resourceCancel",
      "load",
      "save",
      "status",
      "configure",
      "models",
      "remove",
      "ask",
      "cancel",
      "captures",
      "storeCaptures",
    ].map((name) => [name, (...args) => ipcRenderer.invoke(name, ...args)]),
  ),
  scan: (data) => ipcRenderer.invoke("extract", data),
  extract: (file) =>
    ipcRenderer.invoke("extract", webUtils.getPathForFile(file)),
  onResourceProgress: (fn) => {
    const handler = (_e, progress) => fn(progress);
    ipcRenderer.on("resource-progress", handler);
    return () => ipcRenderer.removeListener("resource-progress", handler);
  },
  onStage: (fn) => {
    const handler = (_e, message) => fn(message);
    ipcRenderer.on("import-stage", handler);
    return () => ipcRenderer.removeListener("import-stage", handler);
  },
});
