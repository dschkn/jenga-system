const { app, BrowserWindow, dialog, Menu } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
app.setName("Jenga");
const remote = process.env.JENGA_ORIGIN;
let child,
  win,
  stopping = false;
const test = !remote && process.env.JENGA_MAC_SMOKE === "1";
if (test)
  app.setPath(
    "userData",
    require("node:fs").mkdtempSync(
      path.join(app.getPath("temp"), "jenga-check-"),
    ),
  );
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win && !win.isDestroyed()) {
      win.restore();
      win.focus();
    }
  });
  app.on("before-quit", (e) => {
    if (!child) return;
    e.preventDefault();
    if (stopping) return;
    stopping = true;
    child.kill("SIGTERM");
    setTimeout(() => child?.kill("SIGKILL"), 8000).unref();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(start).catch(fail);
}
function fail(err) {
  if (stopping) return;
  if (test) {
    console.error(err.message);
    app.exit(1);
    return;
  }
  dialog.showErrorBox("Jenga", err.message);
  app.quit();
}
function startLocal() {
  return new Promise((resolve, reject) => {
    const root = path.join(process.resourcesPath, "demo");
    const proc = spawn(
      process.execPath,
      [path.join(root, "apps/api/server.js")],
      {
        cwd: root,
        env: {
          HOME: app.getPath("home"),
          TMPDIR: app.getPath("temp"),
          ELECTRON_RUN_AS_NODE: "1",
          NODE_ENV: "demo",
          HOST: "127.0.0.1",
          PORT: "0",
          DATA: path.join(app.getPath("userData"), "school-v1"),
        },
        stdio: ["ignore", "ignore", "pipe", "ipc"],
      },
    );
    child = proc;
    let ready = false;
    const timer = setTimeout(
      () =>
        reject(
          Error(
            "Локальная база долго открывается. Закройте Jenga и повторите запуск.",
          ),
        ),
      60000,
    );
    proc.stderr.on("data", (d) => {
      if (test) console.error(String(d).slice(-500));
    });
    proc.once("message", (msg) => {
      if (!Number.isInteger(msg.ready) || msg.ready < 1 || msg.ready > 65535)
        return;
      clearTimeout(timer);
      ready = true;
      resolve(new URL("http://127.0.0.1:" + msg.ready));
    });
    proc.once("error", () => {
      clearTimeout(timer);
      child = null;
      reject(Error("Не удалось запустить встроенный процесс Jenga."));
    });
    proc.once("exit", () => {
      clearTimeout(timer);
      child = null;
      if (stopping) {
        app.quit();
        return;
      }
      const err = Error(
        "Встроенная база Jenga остановилась. Проверьте свободное место и доступ к папке приложения.",
      );
      if (ready) fail(err);
      else reject(err);
    });
  });
}
async function start() {
  const endpoint = remote ? new URL(remote) : await startLocal();
  if (
    endpoint.username ||
    endpoint.password ||
    (remote &&
      endpoint.protocol !== "https:" &&
      endpoint.origin !== "http://127.0.0.1:3300")
  )
    throw Error("Проверьте адрес сервера школы.");
  if (stopping) return;
  function windowFor(route) {
    const w = new BrowserWindow({
      title: "Jenga",
      width: route === "/" ? 1360 : 460,
      height: 860,
      minWidth: 340,
      minHeight: 500,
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
    const c = w.webContents;
    c.session.setPermissionRequestHandler((wc, p, cb) => cb(false));
    c.session.setPermissionCheckHandler(() => false);
    c.setWindowOpenHandler(() => ({ action: "deny" }));
    for (let event of ["will-navigate", "will-redirect"])
      c.on(event, (e, url) => {
        if (new URL(url).origin !== endpoint.origin) e.preventDefault();
      });
    c.session.webRequest.onBeforeRequest((d, cb) =>
      cb({ cancel: new URL(d.url).origin !== endpoint.origin }),
    );
    return w;
  }
  async function load(w, route) {
    try {
      await w.loadURL(endpoint.origin + route);
    } catch (e) {
      if (w.isDestroyed() || stopping) return;
      if (test) throw e;
      const r = await dialog.showMessageBox(w, {
        message: "Сервер Jenga недоступен",
        detail: remote
          ? "Проверьте адрес " + endpoint.origin
          : "Не удалось открыть встроенное демо.",
        buttons: ["Повторить", "Закрыть"],
      });
      if (!r.response) return load(w, route);
      w.close();
    }
  }
  win = windowFor("/");
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "Jenga",
        submenu: [
          {
            label: "Открыть CRM",
            click: () => {
              win = windowFor("/");
              load(win, "/").catch(fail);
            },
          },
          {
            label: "Кабинет преподавателя",
            accelerator: "CmdOrCtrl+Shift+T",
            click: () => load(windowFor("/teacher"), "/teacher").catch(fail),
          },
          { role: "quit" },
        ],
      },
      { role: "editMenu" },
      { role: "viewMenu" },
    ]),
  );
  await load(win, "/");
  if (test) {
    for (const [route, user] of [
      ["/", "owner"],
      ["/teacher", "anna"],
    ]) {
      const w = route === "/" ? win : windowFor(route);
      if (w !== win) await load(w, route);
      const result = await w.webContents.executeJavaScript(`(async()=>{
    for(let i=0;i<100&&!document.querySelector('[name=email]');i++)await new Promise(r=>setTimeout(r,100))
    const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set
    for(const [name,value] of [['email','${user}@example.test'],['password','Jenga-demo-10']]){
     const el=document.querySelector('[name='+name+']');set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}))
    }
    document.querySelector('form button').click()
    for(let i=0;i<100&&!document.querySelector('header');i++)await new Promise(r=>setTimeout(r,100))
    return document.querySelector('h1')?.innerText
   })()`);
      if (result !== (user === "owner" ? "Главное" : "Расписание"))
        throw Error("Login failed: " + result);
      console.log("LOGIN PASS " + user);
    }
    app.quit();
  }
}
