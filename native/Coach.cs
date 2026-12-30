using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Diagnostics;
using System.Drawing.Imaging;
using System.Text;
using System.Text.Json;
using J=System.Text.Json.JsonSerializer;

partial class StudyWindow {
    readonly WebView2 coach=new(){Dock=DockStyle.Right,Width=375,Visible=false};
    Button assist;
    string lecture="{}", coachToken="";
    bool reading;
    async Task InitCoach(CoreWebView2Environment env){
        await coach.EnsureCoreWebView2Async(env);
        var core=coach.CoreWebView2;
        core.NavigationStarting+=(_,e)=>{if(e.Uri!=root+"/coach.html")e.Cancel=true;};
        core.NewWindowRequested+=(_,e)=>e.Handled=true;
        core.WebMessageReceived+=async (_,e)=>{
            if(e.Source!=root+"/coach.html"||!coach.Visible||!video.Visible||coachToken!=session)return;
            try{
                var msg=J.Deserialize<string[]>(e.WebMessageAsJson);
                if(msg[0]=="hide"){coach.Visible=false;return;}
                if(!CurrentPage())throw new Exception();
                if(msg[0]=="seek"){
                    int at=Math.Max(0,int.Parse(msg[1]));
                    await video.ExecuteScriptAsync($"(()=>{{const v=document.querySelector('video');if(v){{v.currentTime={at};v.pause()}}}})()");
                }
                if(msg[0]=="capture"&&!reading)await ReadLesson(session);
            }catch{await coach.ExecuteScriptAsync("captureError('请等待课程视频加载，或切回原分集后重试。')");}
        };
        core.NavigationCompleted+=async (_,e)=>{if(e.IsSuccess)await coach.ExecuteScriptAsync("initLesson("+lecture+")");};
    }
    bool CurrentPage(){
        var u=video.Source;
        return session!=""&&u!=null&&u.Host=="www.bilibili.com"&&u.AbsolutePath.TrimEnd('/')=="/video/"+bv&&
        (System.Web.HttpUtility.ParseQueryString(u.Query)["p"]??"1")==part.ToString();
    }
    void ToggleCoach(){
        if(!video.Visible||session=="")return;
        coach.Visible=!coach.Visible;
        if(coach.Visible&&coachToken!=session){
            coachToken=session;
            coach.CoreWebView2.Navigate(root+"/coach.html");
        }
    }
    async Task ReadLesson(string token){
        reading=true;
        try{
            var result=await video.ExecuteScriptAsync(@"(()=>{
                const v=document.querySelector('#bilibili-player video,.bpx-player-video-wrap video');
                if(!v||v.readyState<2||!v.videoWidth)return null;
                v.pause();
                const r=v.getBoundingClientRect(),s=Math.min(r.width/v.videoWidth,r.height/v.videoHeight);
                const w=s*v.videoWidth,h=s*v.videoHeight,x=r.x+(r.width-w)/2,y=r.y+(r.height-h)/2;
                const sub=[...document.querySelectorAll('.bpx-player-subtitle-panel-text,.bpx-player-subtitle-text')].map(a=>a.innerText).join(' ').slice(0,600);
                if(w<60||h<40||x<-1||y<-1||x+w>innerWidth+1||y+h>innerHeight+1)return {at:Math.floor(v.currentTime),sub};
                return {at:Math.floor(v.currentTime),sub,rect:[x/innerWidth,y/innerHeight,w/innerWidth,h/innerHeight]};
            })()");
            if(result=="null"||token!=session)throw new Exception();
            var data=J.Deserialize<JsonElement>(result);
            string image="",text="";
            if(data.TryGetProperty("rect",out var rect)){
                var r=rect.EnumerateArray().Select(a=>a.GetDouble()).ToArray();
                using var ms=new MemoryStream();
                await video.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,ms);
                if(!CurrentPage()||token!=session)return;
                ms.Position=0;
                using var bmp=new Bitmap(ms);
                var box=Rectangle.Intersect(new Rectangle(0,0,bmp.Width,bmp.Height),
                  new Rectangle((int)(r[0]*bmp.Width),(int)(r[1]*bmp.Height),(int)(r[2]*bmp.Width),(int)(r[3]*bmp.Height)));
                using var crop=bmp.Clone(box,PixelFormat.Format32bppArgb);
                using var bytes=new MemoryStream();
                crop.Save(bytes,ImageFormat.Png);
                image=Convert.ToBase64String(bytes.ToArray());
                try{text=await Recognize(image);}catch{text="";}
            }
            if(token!=session||!CurrentPage())throw new Exception();
            await coach.ExecuteScriptAsync("receiveLesson("+J.Serialize(new{at=data.GetProperty("at").GetInt32(),sub=data.GetProperty("sub").GetString(),image,text})+")");
        }finally{reading=false;}
    }
    static async Task<string> Recognize(string png){
        const string code=@"
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Foundation,ContentType=WindowsRuntime]
$method=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation'+[char]96+'1')} | Select-Object -First 1
function AwaitImage($operation,$type){$task=$method.MakeGenericMethod($type).Invoke($null,@($operation));$task.GetAwaiter().GetResult()}
$stream=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
$out=[IO.WindowsRuntimeStreamExtensions]::AsStreamForWrite($stream)
$bytes=[Convert]::FromBase64String([Console]::ReadLine())
$out.Write($bytes,0,$bytes.Length)
$out.Flush()
$stream.Seek(0)
$decoder=AwaitImage ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap=AwaitImage ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$result=AwaitImage ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$result.Lines | ForEach-Object {$_.Text}
";
        var psi=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe")){
            UseShellExecute=false,RedirectStandardInput=true,RedirectStandardOutput=true,
            StandardOutputEncoding=Encoding.UTF8,CreateNoWindow=true};
        foreach(var arg in new[]{"-NoProfile","-NonInteractive","-Command",code})psi.ArgumentList.Add(arg);
        using var proc=Process.Start(psi);
        using var timeout=new CancellationTokenSource(15000);
        using var kill=timeout.Token.Register(()=>{try{proc.Kill();}catch{}});
        var output=proc.StandardOutput.ReadToEndAsync();
        await proc.StandardInput.WriteLineAsync(png);
        proc.StandardInput.Close();
        await proc.WaitForExitAsync();
        return (await output).Trim();
    }
}
