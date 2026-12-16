const {
  app,
  BrowserWindow,
  dialog,
  Menu,
  session,
  net,
  protocol,
} = require("electron");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "jenga",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);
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
  // Keep the storage origin stable across random loopback ports. No file: access.
  const crm = remote ? endpoint.origin : "jenga://crm";
  const storage = session.fromPartition(remote ? "jenga" : "persist:jenga-web");
  const isWeb = (url) => !remote && url.startsWith("jenga://crm/");
  const allowed = (url) =>
    isWeb(url) || new URL(url).origin === endpoint.origin;
  if (!remote)
    storage.protocol.handle("jenga", async (request) => {
      if (!isWeb(request.url) || request.method !== "GET")
        return new Response(null, { status: 403 });
      const u = new URL(request.url);
      const response = await net.fetch(
        endpoint.origin + u.pathname + u.search,
        { redirect: "error", credentials: "omit" },
      );
      return new Response(response.body, {
        status: response.status,
        headers: response.headers,
      });
    });
  storage.setPermissionRequestHandler((wc, p, cb) => cb(false));
  storage.setPermissionCheckHandler(() => false);
  storage.webRequest.onBeforeRequest((d, cb) =>
    cb({
      cancel: !allowed(d.url) && !/^(data:|blob:|about:blank$)/.test(d.url),
    }),
  );
  const prefs = {
    nodeIntegration: false,
    contextIsolation: true,
    sandbox: true,
    webSecurity: true,
    devTools: false,
    partition: remote ? "jenga" : "persist:jenga-web",
  };
  function secure(c) {
    c.setWindowOpenHandler(({ url }) => {
      if (url === "about:blank" || allowed(url))
        return {
          action: "allow",
          overrideBrowserWindowOptions: { webPreferences: prefs },
        };
      return { action: "deny" };
    });
    for (const event of ["will-navigate", "will-redirect"])
      c.on(event, (e, url) => {
        if (!remote && url === crm + "/teacher") {
          e.preventDefault();
          load(windowFor("/teacher"), "/teacher").catch(fail);
        } else if (!allowed(url)) e.preventDefault();
      });
    c.on("did-create-window", (child) => secure(child.webContents));
  }
  function windowFor(route) {
    const w = new BrowserWindow({
      title: "Jenga",
      width: route === "/teacher" ? 460 : 1440,
      height: 900,
      minWidth: route === "/teacher" ? 340 : 960,
      minHeight: 560,
      backgroundColor: "#30323A",
      webPreferences: prefs,
    });
    secure(w.webContents);
    return w;
  }
  async function load(w, route) {
    try {
      await w.loadURL(
        (route === "/teacher" || route === "/server" ? endpoint.origin : crm) +
          route,
      );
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
              if (!win.isDestroyed()) {
                win.show();
                win.focus();
              } else {
                win = windowFor("/");
                load(win, "/").catch(fail);
              }
            },
          },
          {
            label: "Кабинет преподавателя",
            accelerator: "CmdOrCtrl+Shift+T",
            click: () => load(windowFor("/teacher"), "/teacher").catch(fail),
          },
          ...(!remote
            ? [
                {
                  label: "База RC1 · отдельное окно",
                  click: () =>
                    load(windowFor("/server"), "/server").catch(fail),
                },
              ]
            : []),
          { role: "quit" },
        ],
      },
      { role: "editMenu" },
      { role: "viewMenu" },
    ]),
  );
  await load(win, "/");
  if (test) {
    const probe = async (expr) =>
      win.webContents.executeJavaScript(`(async()=>{
      for(let i=0;i<120;i++){if(${expr})return true; await new Promise(r=>setTimeout(r,100))}
      throw Error("Web screen failed: "+location.pathname+" "+document.body.innerText.slice(0,100))
    })()`);
    await probe('document.querySelector("button[type=submit]")');
    await win.webContents.executeJavaScript(
      'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes("Открыть локальное демо")).click()',
    );
    for (const [route, title] of [
      ["groups", "Редактирование группы"],
      ["teacher-schedule", "Создать занятие"],
      ["tasks", "Новая задача"],
    ]) {
      await probe('document.querySelector("nav a[href=\\"/' + route + '\\"]")');
      await win.webContents.executeJavaScript(
        'document.querySelector("nav a[href=\\"/' + route + '\\"]").click()',
      );
      await probe(
        'document.querySelector("main")?.innerText.includes(' +
          JSON.stringify(title) +
          ")",
      );
      await win.webContents.executeJavaScript("document.fonts.ready.then(() => true)");
      await new Promise((r) => setTimeout(r, 1400));
      require("node:fs").writeFileSync(
        "mac-" + route + ".png",
        (await win.webContents.capturePage()).toPNG(),
      );
      console.log("WEB PASS " + route);
    }
    await load(win, "/tasks");
    await probe(
      'document.querySelector("main")?.innerText.includes("Новая задача")',
    );
    for (const [route, user] of [
      ["/server", "owner"],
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
