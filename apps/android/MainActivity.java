package studio.dschkn.teacher;
import android.app.*;
import android.webkit.*;
import android.widget.*;
import android.os.Bundle;
import java.net.URI;
public final class MainActivity extends Activity {
 WebView page;
 String base;
 public void onCreate(Bundle b){
  super.onCreate(b);
  page=new WebView(this);
  setContentView(page);
  if(android.os.Build.VERSION.SDK_INT>=30)page.setOnApplyWindowInsetsListener((v,i)->{
    android.graphics.Insets a=i.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.ime());
    v.setPadding(a.left,a.top,a.right,a.bottom);return i;
  });
  WebSettings w=page.getSettings();
  w.setJavaScriptEnabled(true);w.setAllowFileAccess(false);w.setAllowContentAccess(false);w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  CookieManager.getInstance().setAcceptThirdPartyCookies(page,false);
  page.setWebViewClient(new WebViewClient(){
    public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !r.getUrl().toString().startsWith(base+"/teacher");}
    public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())choose();}
  });
  page.setWebChromeClient(new WebChromeClient());
  choose();
 }
 void choose(){
  EditText field=new EditText(this);
  field.setSingleLine();field.setText(getPreferences(0).getString("base","http://10.0.2.2:3300"));
  new AlertDialog.Builder(this).setTitle("Jenga · Сервер школы").setMessage("HTTPS или адрес в локальной сети для демо").setView(field).setPositiveButton("Открыть",(d,k)->{
   try{
    URI u=new URI(field.getText().toString().trim());
    String h=u.getHost();
    if(h==null||u.getUserInfo()!=null||u.getQuery()!=null||u.getFragment()!=null||!u.getPath().matches("/?")||
      !("https".equals(u.getScheme())||("http".equals(u.getScheme())&&h.matches("(10|192\\.168|172\\.(1[6-9]|2[0-9]|3[01]))(\\.[0-9]{1,3}){2,3}")&&h.split("\\.").length==4&&android.util.Patterns.IP_ADDRESS.matcher(h).matches())))throw new Exception();
    base=u.getScheme()+"://"+u.getAuthority();getPreferences(0).edit().putString("base",base).apply();page.loadUrl(base+"/teacher");
   }catch(Exception e){Toast.makeText(this,"Проверьте адрес",Toast.LENGTH_LONG).show();choose();}
  }).setNegativeButton("Закрыть",(d,k)->finish()).setCancelable(false).show();
 }
 public void onBackPressed(){choose();}
 public void onResume(){super.onResume();if(page!=null)page.onResume();}
 public void onPause(){page.onPause();super.onPause();}
}
