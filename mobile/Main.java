package org.results;
import android.app.*;
import android.os.Bundle;
import android.webkit.*;
import android.print.*;
import android.widget.*;
import android.content.*;
import android.net.Uri;
import java.io.*;
import java.util.concurrent.*;
import org.json.*;

public class Main extends Activity {
    WebView web;
    byte[] pending;
    ExecutorService io = Executors.newSingleThreadExecutor();
    static final String ORIGIN = "https://local.invalid/";
    public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        root.setBackgroundColor(0xff102858);
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        setContentView(root);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
        });
        web.addJavascriptInterface(new Bridge(),"Phone");
        try {
            String html=asset("index.html")
                .replace("<link rel=\"stylesheet\" href=\"style.css\" />","<style>"+asset("style.css")+"</style>")
                .replace("<script src=\"excel.js\"></script>","<script>"+asset("excel.js")+"</script>")
                .replace("<script src=\"studio.js\"></script>","<script>"+asset("studio.js")+"</script>")
                .replace("<script src=\"app.js\"></script>","<script>"+asset("app.js")+"</script>");
            web.loadDataWithBaseURL(ORIGIN,html,"text/html","UTF-8",null);
        } catch(IOException e){toast("Unable to load app assets");}
    }
    private String asset(String name) throws IOException {
        try(InputStream in=getAssets().open(name)){
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            byte[] buf=new byte[8192];
            int n;
            while((n=in.read(buf))!=-1)out.write(buf,0,n);
            return out.toString("UTF-8");
        }
    }
    void toast(String message){runOnUiThread(()->Toast.makeText(this,message,Toast.LENGTH_LONG).show());}
    public class Bridge {
        @JavascriptInterface public void save(String name,String data){
            runOnUiThread(()->{
                if(pending!=null)return;
                boolean excel=name.endsWith(".xlsx");
                pending=excel?android.util.Base64.decode(data,android.util.Base64.NO_WRAP):data.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                try{
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType(excel?"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":name.endsWith(".json")?"application/json":"text/csv")
                        .putExtra(Intent.EXTRA_TITLE,name),2);
                }catch(Exception e){pending=null;toast("No document provider available");}
            });
        }
        @JavascriptInterface public void open(){
            runOnUiThread(()->{
                try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),1);}
                catch(Exception e){toast("No file picker available");}
            });
        }
        @JavascriptInterface public void print(boolean wide){
            runOnUiThread(()->{
                try{
                    PrintAttributes.MediaSize a4=PrintAttributes.MediaSize.ISO_A4;
                    ((PrintManager)getSystemService(PRINT_SERVICE)).print("Result report",
                        web.createPrintDocumentAdapter("Result report"),
                        new PrintAttributes.Builder().setMediaSize(wide?a4.asLandscape():a4).build());
                }catch(Exception e){toast("Printing unavailable on this device");}
            });
        }
    }
    protected void onActivityResult(int code,int status,Intent result){
        super.onActivityResult(code,status,result);
        byte[] data=pending;
        pending=null;
        if(status!=RESULT_OK || result==null || result.getData()==null)return;
        Uri uri=result.getData();
        io.execute(()->{
            try{
                if(code==2){
                    if(data==null)throw new IOException();
                    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){out.write(data);}
                    toast("File saved");
                }else if(code==1){
                    try(InputStream in=getContentResolver().openInputStream(uri)){
                        ByteArrayOutputStream out=new ByteArrayOutputStream();
                        byte[] block=new byte[8192];
                        int n;
                        while((n=in.read(block))!=-1){
                            if(out.size()+n>3000000)throw new IOException();
                            out.write(block,0,n);
                        }
                        String js="fromAndroid("+JSONObject.quote(android.util.Base64.encodeToString(out.toByteArray(),android.util.Base64.NO_WRAP))+")";
                        runOnUiThread(()->web.evaluateJavascript(js,null));
                    }
                }
            }catch(Exception e){toast("File operation failed. Check access and the 3 MB import limit.");}
        });
    }
    public void onBackPressed(){
        web.evaluateJavascript("goBack()",v->{if(!"true".equals(v))moveTaskToBack(true);});
    }
    protected void onDestroy(){io.shutdown();web.destroy();super.onDestroy();}
}
