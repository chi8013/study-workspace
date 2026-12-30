using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Diagnostics;
using J=System.Text.Json.JsonSerializer;

partial class StudyWindow : Form {
    [STAThread] static void Main(string[] args){
        ApplicationConfiguration.Initialize();
        if(args.Length!=2 || !Regex.IsMatch(args[0],@"^http://127\.0\.0\.1:\d+$")) return;
        Application.Run(new StudyWindow(args[0],args[1]));
    }
    readonly WebView2 home=new(), video=new(), account=new(), search=new();
    readonly Panel top=new(){Dock=DockStyle.Top,Height=52,BackColor=Color.White,Visible=false};
    readonly Label info=new(){AutoSize=true,Left=315,Top=15};
    readonly System.Windows.Forms.Timer clock=new(){Interval=850};
    readonly string root;
    readonly HashSet<string> covers=new();
    string details="";
    string session="",bv="",query="",pending="";
    int part,start;
    bool polling,ready,preview;
    Button addPreview;
    DateTime timeout;
    static bool Bili(string s)=>Uri.TryCreate(s,UriKind.Absolute,out var u)&&u.Scheme=="https"&&(u.Host=="bilibili.com"||u.Host.EndsWith(".bilibili.com"));
    Button ActionButton(string title,int left,EventHandler handler){
        var b=new Button{Text=title,Left=left,Width=139,Top=7,Height=38,FlatStyle=FlatStyle.Flat,BackColor=Color.AliceBlue,ForeColor=Color.RoyalBlue};
        b.FlatAppearance.BorderSize=0;b.Click+=handler;top.Controls.Add(b);return b;
    }
    public StudyWindow(string url,string profile){
        root=url;Text=string.Empty;ShowIcon=false;Size=new Size(1440,900);MinimumSize=new Size(900,620);
        StartPosition=FormStartPosition.CenterScreen;Font=new Font("Microsoft YaHei UI",10);
        foreach(var w in new[]{home,video,account,search}){Controls.Add(w);w.Dock=DockStyle.Fill;w.Visible=false;}
        Controls.Add(coach);Controls.Add(top);top.Controls.Add(info);
        ActionButton("←  返回课程",10,async (_,_)=>await Back());
        ActionButton("B 站账号",159,(_,_)=>Login());
        assist=ActionButton("随堂问答",310,(_,_)=>ToggleCoach());
        addPreview=ActionButton("＋ 加入课程",310,async (_,_)=>{
            if(!preview || !video.Visible)return;
            await Back();
            await home.ExecuteScriptAsync("window.addPreview?.()");
        });
        addPreview.Visible=false;
        Shown+=async (_,_)=>{
          try{
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            foreach(var w in new[]{home,video,account,search}){
                await w.EnsureCoreWebView2Async(env);
                var core=w.CoreWebView2;
                core.Settings.IsWebMessageEnabled=w==home||w==video;
                core.NavigationStarting+=(_,e)=>{
                    if(w==home?!e.Uri.StartsWith(root+"/"):e.Uri!="about:blank"&&!Bili(e.Uri))e.Cancel=true;
                };
                core.NewWindowRequested+=(_,e)=>{
                    e.Handled=true;
                    if(!e.IsUserInitiated)return;
                    if(Bili(e.Uri)){
                        if(e.Uri.StartsWith("https://passport.bilibili.com/"))Login();
                        else if(w!=home) w.Source=new Uri(e.Uri);
                        else External(e.Uri);
                    }else if(w==home&&Uri.TryCreate(e.Uri,UriKind.Absolute,out var u)&&u.Scheme is "http" or "https")External(e.Uri);
                };
            }
            await home.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync("if(window===top){window.nativeStudy=true;window.previewBridge=true;window.studyDesktop=true;window.fullBridge=true}");
            home.CoreWebView2.WebMessageReceived+=Receive;
            FormWindowState previous=WindowState;
            Rectangle oldBounds=Bounds;
            home.CoreWebView2.ContainsFullScreenElementChanged+=(_,_)=>{
                if(home.CoreWebView2.ContainsFullScreenElement){
                    previous=WindowState;
                    oldBounds=previous==FormWindowState.Normal?Bounds:RestoreBounds;
                    var screen=Screen.FromControl(this).Bounds;
                    WindowState=FormWindowState.Normal;
                    FormBorderStyle=FormBorderStyle.None;
                    Bounds=screen;
                }else{
                    FormBorderStyle=FormBorderStyle.Sizable;
                    Bounds=oldBounds;
                    WindowState=previous;
                }
            };
            video.CoreWebView2.WebMessageReceived+=async (_,e)=>{
                if(!video.Visible||ready||session==""||!e.Source.StartsWith("https://www.bilibili.com/video/"))return;
                try{
                    if(e.TryGetWebMessageAsString()!=session)return;
                    ready=true;
                    await home.ExecuteScriptAsync($"window.watchTick?.({J.Serialize(session)},0,true,true)");
                    info.Text="本集已完成，返回课程查看练习";
                }catch(Exception){ready=false;}
            };
            await InitCoach(env);
            home.Visible=true;home.Source=new Uri(root);
            clock.Tick+=async (_,_)=>await Poll();clock.Start();
          }catch(Exception e){MessageBox.Show(e.Message,"启动失败");Close();}
        };
    }
    void External(string url)=>Process.Start(new ProcessStartInfo(url){UseShellExecute=true});
    void ShowView(WebView2 w){
        top.Visible=w!=home;
        addPreview.Visible=preview && w==video;
        coach.Visible=false;assist.Visible=w==video&&!preview;info.Left=w==video?465:315;
        foreach(var v in new[]{home,account,video})v.Visible=v==w;
        w.Focus();
    }
    void Login(){
        if(video.Visible) _=video.ExecuteScriptAsync("document.querySelector('video')?.pause()");
        ShowView(account);info.Text="哔哩哔哩官方账号页面";
        account.Source=new Uri("https://passport.bilibili.com/login");
    }
    async Task Back(){
        if(account.Visible){
            account.CoreWebView2.Navigate("https://www.bilibili.com/");
            if(session!=""||preview){ShowView(video);info.Text="返回课程视频";video.Reload();return;}
        }
        if(video.Visible){
            await video.ExecuteScriptAsync("document.querySelector('video')?.pause()");
            await Sync();
            session="";
            video.CoreWebView2.Navigate("about:blank");
            if(!preview)await home.ExecuteScriptAsync("window.nativeBack?.()");
            preview=false;
        }
        ShowView(home);
    }
    void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e){
        if(!e.Source.StartsWith(root+"/"))return;
        try{
            var args=J.Deserialize<string[]>(e.WebMessageAsJson);
            switch(args[0]){
              case "coach":ToggleCoach();break;
              case "login":Login();break;
              case "account":ShowView(account);info.Text="B 站账号管理";account.Source=new Uri("https://www.bilibili.com/");break;
              case "cover":
                if(Regex.IsMatch(args[1],"^BV[a-zA-Z0-9]{10}$")){
                    covers.Add(args[1]);
                    if(search.Source==null||search.Source.Scheme=="about")search.Source=new Uri("https://search.bilibili.com/");
                }
                break;
              case "search":
                details="";query=args[1];pending=Uri.EscapeDataString(args[2]);timeout=DateTime.Now.AddSeconds(18);
                search.Source=new Uri("https://search.bilibili.com/all?keyword="+pending);break;
              case "preview":
                if(!Regex.IsMatch(args[1],"^BV[a-zA-Z0-9]{10}$"))return;
                session="";preview=true;
                info.Text="试看中 · 未加入课程";
                ShowView(video);
                video.Source=new Uri("https://www.bilibili.com/video/"+args[1]);
                break;
              case "play":
                if(!Regex.IsMatch(args[2],"^BV[A-Za-z0-9]{10}$"))return;
                if(!Guid.TryParseExact(args[1],"D",out _))return;session=args[1];bv=args[2];part=int.Parse(args[3]);start=int.Parse(args[4]);
                lecture=args.Length>5?J.Serialize(J.Deserialize<JsonElement>(args[5])):"{}";
                info.Text="正在打开课程视频…";ready=false;
                ShowView(video);
                video.Source=new Uri($"https://www.bilibili.com/video/{bv}?p={part}&t={start}");
                break;
            }
        }catch(Exception){info.Text="操作失败，请返回重试";}
    }
    async Task Sync(){
        if(!video.Visible||session==""||video.Source==null)return;
        if(ready){
            await video.ExecuteScriptAsync("document.querySelector('video')?.pause()");
            return;
        }
        var u=video.Source;
        if(u.Host!="www.bilibili.com"||u.AbsolutePath.TrimEnd('/')!="/video/"+bv||
            (System.Web.HttpUtility.ParseQueryString(u.Query)["p"]??"1")!=part.ToString()){
            info.Text="当前页面与所选分集不同，暂停同步";return;
        }
        var token=session;
        var state=await video.ExecuteScriptAsync(@"(()=>{
          let v=document.querySelector('#bilibili-player video, .bpx-player-video-wrap video');
          if(!v||v.readyState<1||!Number.isFinite(v.duration))return null;
          if(!v.dataset.studyBound){
            v.dataset.studyBound='1';v.addEventListener('ended',()=>{v.dataset.studyFinished='1';window.chrome.webview.postMessage('"+token+@"')},{once:true});
            if("+start+@">0 && "+start+@"<v.duration-1)v.currentTime="+start+@";
            return null
          }
          if(v.seeking)return null;
          return [Math.floor(v.currentTime),v.ended||v.dataset.studyFinished==='1',v.paused];
        })()");
        if(state=="null"||token!=session)return;
        var vals=J.Deserialize<JsonElement[]>(state);
        int sec=vals[0].GetInt32();start=sec;
        await home.ExecuteScriptAsync($"window.watchTick?.({J.Serialize(token)},...{state})");
        var status=await home.ExecuteScriptAsync("document.querySelector('#watchStatus')?.textContent");
        if(token!=session)return;
        info.Text=$"第 {part} 集     "+J.Deserialize<string>(status);
        if(vals[1].GetBoolean()&&!ready){
            ready=true; info.Text+="    返回课程查看练习";
        }
    }
    async Task Poll(){
        if(polling)return;polling=true;
        try{
            await Sync();
            if(covers.Count>0 && search.Source?.Host=="search.bilibili.com" && query==""){
                var key=covers.First();
                var pic=await search.ExecuteScriptAsync(@"(()=>{
                   const k='"+key+@"';
                   const cache=window.studyImages??={};
                   if(!(k in cache)){
                      cache[k]=null;
                      fetch('https://api.bilibili.com/x/web-interface/view?bvid='+k,{credentials:'omit',signal:AbortSignal.timeout(7000)})
                      .then(r=>r.json()).then(j=>cache[k]=j.data?.pic||'').catch(()=>cache[k]='');
                   }
                   return cache[k]
                })()");
                if(pic!="null"){
                    covers.Remove(key);
                    await home.ExecuteScriptAsync($"window.showCourseCover?.('{key}',{pic})");
                }
            }
            if(query!=""){
                string id=query;
                var hits=await search.ExecuteScriptAsync(@"(()=>{
                  const a=new Map();
                  for(const h of document.querySelectorAll('h3')){
                    const link=h.closest('a')||h.querySelector('a');
                    const m=link?.href.match(/\/video\/(BV[a-zA-Z0-9]{10})/);
                    const title=(h.title||h.innerText).trim();
                    const card=h.closest('.bili-video-card')
                    if(m&&title&&card)a.set(m[1],{title,bvid:m[1],author:card.querySelector('.bili-video-card__info--author')?.innerText||'',duration:card.querySelector('.bili-video-card__stats__duration')?.innerText||'',pic:card.querySelector('img')?.src||''})
                  } return [...a.values()].slice(0,20)
                })()");
                if(query==id&&((hits.StartsWith("[{"))||DateTime.Now>timeout)){
                    query="";
                    if(hits.StartsWith("[{")){
                        details=id;
                        await search.ExecuteScriptAsync(@"(()=>{
                            const queue="+hits+@";
                            const seen=window.studyParts={};
                            async function worker(){
                              while(queue.length&&window.studyParts===seen){
                                const {bvid}=queue.shift()
                                try{
                                  const r=await fetch('https://api.bilibili.com/x/web-interface/view?bvid='+bvid,{credentials:'omit',signal:AbortSignal.timeout(5500)})
                                  if(r.status===412||r.status===429){queue.length=0;break}
                                  const j=await r.json()
                                  seen[bvid]=j.data?.pages?.length||j.data?.videos||0
                                }catch{seen[bvid]=0}
                              }
                            }
                            Promise.all([worker(),worker()]).then(()=>seen.done=true)
                        })()"); 
                    }
                    await home.ExecuteScriptAsync($"window.bvReturn?.({J.Serialize(id)},{(hits.StartsWith("[")?hits:"[]")})");
                }
            }
            if(details!=""){
                var key=details;
                var counts=await search.ExecuteScriptAsync("window.studyParts||{}");
                if(key==details && counts.StartsWith("{")){
                    await home.ExecuteScriptAsync($"window.bvParts?.({J.Serialize(key)},{counts})");
                    if(counts.Contains("\"done\":true"))details="";
                }
            }
        }catch(Exception){if(video.Visible)info.Text="等待播放器连接…";}
        finally{polling=false;}
    }
}
