const { app, BrowserWindow, session, dialog, Menu } = require("electron");
app.setName("Jenga");
app.whenReady().then(() => {
  const endpoint = new URL(process.env.JENGA_ORIGIN || "http://127.0.0.1:3300");
  if (
    endpoint.username ||
    endpoint.password ||
    !(
      endpoint.protocol === "https:" ||
      endpoint.origin === "http://127.0.0.1:3300"
    )
  )
    return app.quit();
  const w = new BrowserWindow({
    title: "Jenga",
    width: 1360,
    height: 890,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: "#30323A",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      devTools: false,
      partition: "jenga",
    },
  });
  const contents = w.webContents;
  contents.session.setPermissionRequestHandler((wc, p, cb) => cb(false));
  contents.session.setPermissionCheckHandler(() => false);
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  for (let event of ["will-navigate", "will-redirect"])
    contents.on(event, (e, url) => {
      if (new URL(url).origin !== endpoint.origin) e.preventDefault();
    });
  contents.session.webRequest.onBeforeRequest((d, cb) =>
    cb({ cancel: new URL(d.url).origin !== endpoint.origin }),
  );
  async function load() {
    try {
      await w.loadURL(endpoint.origin);
    } catch {
      if (w.isDestroyed()) return;
      const r = await dialog.showMessageBox(w, {
        message: "Сервер Jenga недоступен",
        detail: "Запустите сервер и проверьте адрес " + endpoint.origin,
        buttons: ["Повторить", "Закрыть"],
      });
      if (!r.response) load();
      else app.quit();
    }
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: "Jenga", submenu: [{ role: "quit" }] },
      { role: "editMenu" },
      { role: "viewMenu" },
    ]),
  );
  load();
});
app.on("window-all-closed", () => app.quit());
