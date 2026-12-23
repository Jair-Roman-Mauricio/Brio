const {
  app,
  BrowserWindow,
  ipcMain,

  session,
  Menu,
} = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const page = path.join(__dirname, "dist/index.html");
let win;
const tasks = { active: null };
let resources;
function openWindow() {
  win = new BrowserWindow({
    width: 1340,
    height: 890,
    minWidth: 360,
    minHeight: 580,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    backgroundColor: "#edf4ff",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.on("closed", () => {
    tasks.active?.abort();
    resources?.cancel();
    win = null;
  });
  win.loadFile(page);
}
// If test isolation fails, stop before opening any library or credentials.
if (
  process.env.BRIO_QA_DIR &&
  app.getPath("userData") !== process.env.BRIO_QA_DIR
) {
  throw Error("El perfil de pruebas no está aislado.");
}
app.setName("Brío");
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    win?.show();
    win?.focus();
  });
  app.whenReady().then(() => {
    const dir = app.getPath("userData");
    // Only the local main frame may request microphone input. Never grant video.
    const isApp = (wc, permission, details) =>
      permission === "media" &&
      !!win &&
      wc === win.webContents &&
      wc.getURL() === pathToFileURL(page).href &&
      details.isMainFrame !== false &&
      (!details.requestingUrl || details.requestingUrl === wc.getURL());
    session.defaultSession.setPermissionCheckHandler(
      (wc, permission, _origin, details) =>
        isApp(wc, permission, details) && details.mediaType === "audio",
    );
    session.defaultSession.setPermissionRequestHandler(
      (wc, permission, cb, details) =>
        cb(
          isApp(wc, permission, details) &&
            details.isMainFrame &&
            details.mediaTypes?.length === 1 &&
            details.mediaTypes[0] === "audio",
        ),
    );
    const { atomic, library } = require("./desktop/storage.cjs").createStorage(
      dir,
    );
    const providers = require("./desktop/providers.cjs").createProviders({
      dir,
      atomic,
      tasks,
    });
    resources = require("./desktop/resources.cjs").createResources({
      dir,
      bundle: app.isPackaged
        ? process.resourcesPath
        : path.join(__dirname, "resources"),
      notify: (progress) =>
        win?.webContents.send("resource-progress", progress),
    });
    let voiceTask;
    const actions = {
      transcribeVoice: async (samples, model, language) => {
        if (tasks.active) throw Error("Ya hay una tarea en curso.");
        const job = new AbortController();
        voiceTask = tasks.active = job;
        try {
          return await require("./desktop/voice.cjs").transcribe(
            resources,
            samples,
            model,
            language,
            job.signal,
          );
        } finally {
          voiceTask = tasks.active = null;
        }
      },
      cancelVoice: () => voiceTask?.abort(),
      extract: async (file) => {
        if (tasks.active) throw Error("Ya hay una tarea en curso.");
        tasks.active = new AbortController();
        try {
          return await require("./desktop/media.cjs").extract(
            resources,
            file,
            tasks.active.signal,
            (step) => win?.webContents.send("import-stage", step),
          );
        } finally {
          tasks.active = null;
        }
      },
      ...library,
      ...providers,
      resourceStatus: resources.status,
      resourceInstall: resources.install,
      resourceCancel: resources.cancel,
      cancel: () => tasks.active?.abort(),
    };
    for (const [name, fn] of Object.entries(actions))
      ipcMain.handle(name, async (e, ...args) => {
        if (
          e.sender !== win?.webContents ||
          e.senderFrame.url !== pathToFileURL(page).href
        )
          throw Error("Origen no permitido.");
        return fn(...args);
      });
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        {
          label: "Brío",
          submenu: [{ role: "about" }, { role: "hide" }, { role: "quit" }],
        },
        {
          label: "Edición",
          submenu: ["undo", "redo", "cut", "copy", "paste", "selectAll"].map(
            (role) => ({ role }),
          ),
        },
        {
          label: "Ventana",
          submenu: [
            "minimize",
            "togglefullscreen",
            "zoomIn",
            "zoomOut",
            "resetZoom",
          ].map((role) => ({ role })),
        },
      ]),
    );
    openWindow();
    app.on("activate", () => {
      if (!win) openWindow();
    });
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
