import UIKit
import WebKit
@main
class Teacher: UIResponder, UIApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
 var window: UIWindow?
 let screen = UIViewController()
 let web = WKWebView(frame: .zero)
 var endpoint: URL?
 func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey:Any]?) -> Bool {
  let win = UIWindow(frame: UIScreen.main.bounds)
  window = win
  win.rootViewController = screen
  screen.view.backgroundColor = .systemBackground
  web.translatesAutoresizingMaskIntoConstraints = false
  web.navigationDelegate = self
  web.uiDelegate = self
  screen.view.addSubview(web)
  let box = screen.view.safeAreaLayoutGuide
  NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo:box.topAnchor), web.bottomAnchor.constraint(equalTo:box.bottomAnchor), web.leadingAnchor.constraint(equalTo:box.leadingAnchor), web.trailingAnchor.constraint(equalTo:box.trailingAnchor)])
  win.makeKeyAndVisible()
  DispatchQueue.main.async { self.connect() }
  return true
 }
 func connect() {
  let alert = UIAlertController(title:"Jenga Teacher", message:"Введите HTTPS-адрес школы или локальное имя Mac (.local) для демо", preferredStyle:.alert)
  alert.addTextField { field in
   field.text = UserDefaults.standard.string(forKey:"server") ?? "http://localhost:3300"
   field.keyboardType = .URL
   field.autocapitalizationType = .none
  }
  alert.addAction(UIAlertAction(title:"Открыть",style:.default){ _ in
   guard let text = alert.textFields?.first?.text, let url = URL(string:text), let host = url.host, url.user == nil, url.password == nil, url.query == nil, url.fragment == nil, ["","/"].contains(url.path), url.scheme == "https" || (url.scheme == "http" && (host == "localhost" || host.hasSuffix(".local"))) else { self.connect(); return }
   self.endpoint = url
   UserDefaults.standard.set(text,forKey:"server")
   self.web.load(URLRequest(url:url.appendingPathComponent("teacher")))
  })
  screen.present(alert,animated:true)
 }
 func webView(_ view:WKWebView, decidePolicyFor action:WKNavigationAction, decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
  guard let u = action.request.url, u.host == endpoint?.host, u.scheme == endpoint?.scheme, u.port == endpoint?.port, u.path == "/teacher" else { decisionHandler(.cancel);return }
  decisionHandler(.allow)
 }
 func webView(_ view:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){ connect() }
 func webView(_ view:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){
  let a = UIAlertController(title:"Jenga",message:message,preferredStyle:.alert)
  a.addAction(UIAlertAction(title:"Да",style:.default){_ in completionHandler(true)})
  a.addAction(UIAlertAction(title:"Нет",style:.cancel){_ in completionHandler(false)})
  screen.present(a,animated:true)
 }
}
