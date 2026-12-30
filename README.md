# 个人学习工作台

在 Windows 上管理课程、视频、任务和英语学习。支持按知识点练习，自动记录错题与复习时间，结合课程安排规划学习路线。

## 快速启动

Windows 11、Python 3.14、Edge。下载或克隆项目后在项目根目录打开 PowerShell。

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8765
```

打开 http://127.0.0.1:8765/ 。新建“计算机网络”课程，选择“网络层 / IPv4 子网划分”开始本地练习。无需配置模型密钥。完整桌面视频功能需要 WebView2 和 .NET 9 SDK，首次运行以下命令构建窗口。

```powershell
dotnet build native/StudyWindow.csproj -o native/bin/Untitled
.\.venv\Scripts\python.exe app.py
```

## 功能检查

```powershell
.\.venv\Scripts\python.exe -X utf8 verify_study.py
.\.venv\Scripts\python.exe -m unittest test_backend
.\.venv\Scripts\python.exe -m unittest test_chat
.\.venv\Scripts\python.exe check_today.py
```

[产品需求](spec/PRD.md) · 英语词典数据取自 ECDICT，参见 [授权说明](ui/ECDICT-LICENSE.txt)。运行时直接使用内置词库，build_words.py 仅用于从另备的 data/lex-source.csv 重建词库。个人数据、浏览器配置与密钥请勿提交。

## 保存截图

按需启动 capture.cmd，与服务共用本机数据库，也可单独运行。按 Ctrl+Alt+S 调出系统截图，冲突时看窗口提示，自动改用 Ctrl+Alt+F8。框选后等待显示已保存。默认在“截图收件箱”生成错题，题干取自 Windows OCR，后续可改写。窗口关闭即停止。调用系统选区后的 30 秒内会读取剪贴板中新出现的图片，这段时间不要复制其他图片。按 Esc 取消。请开启系统截图自动复制。中文识别依赖本机语言包，公式和代码需人工核准。

- capture.cmd --course 课程ID --topic "流水线冒险" 将新题归入指定课程。
- capture.cmd --target 运行ID 将图片追加为运行附件，也可传已有错题、实验或资料 ID。

## 在 PowerShell 体验一次复习

以下操作会创建真实记录。先启动服务。
```powershell
$base = 'http://127.0.0.1:8765'
function Send-StudyRecord($path,$value) {
    $bytes = [Text.Encoding]::UTF8.GetBytes(($value | ConvertTo-Json -Depth 8))
    Invoke-RestMethod -Uri "$base/$path" -Method Post -ContentType 'application/json; charset=utf-8' -Body $bytes
}
$c = Send-StudyRecord 'items' @{kind='course';title='计算机组成原理';semester='大二上'}
$q = Send-StudyRecord "items?parent=$($c.id)" @{kind='mistake';title='流水线例题';topic='数据冒险';question='后一条指令需要前一条的运算结果怎么办？';cause='忽略了写回时机';solution='先画时序图，再判断转发或暂停'}
Invoke-RestMethod "$base/plan?course=$($c.id)"
$v = [uri]::EscapeDataString($q.updated)
Send-StudyRecord "items/$($q.id)/reviews?version=$v" @{grade=2;seconds=45;notes='已能独立画出时序图'}
Invoke-RestMethod "$base/calendar?days=7"
```

## 课程与实验

```powershell
$m = Send-StudyRecord "items?parent=$($c.id)" @{kind='material';title='课堂笔记';chapter='第五章';tags=@('流水线')}
# 将下行文件名换成本地文件名后使用
# curl.exe -F "file=@笔记.pdf" "$base/items/$($m.id)/files"
$l = Send-StudyRecord "items?parent=$($c.id)" @{kind='lab';title='流水线性能';procedure='固定指令序列，比较转发开关'}
$a = Send-StudyRecord "items?parent=$($l.id)" @{kind='run';title='关闭转发';parameters=@{forward=$false};metrics=@{cycles=20}}
$b = Send-StudyRecord "items?parent=$($l.id)" @{kind='run';title='开启转发';parameters=@{forward=$true};metrics=@{cycles=17}}
Invoke-RestMethod "$base/compare/$($a.id)/$($b.id)" | ConvertTo-Json -Depth 6
```

示例周期数用于演示。每次运行单独保存，指标差值按后一次减前一次计算。command、code、log、issue、solution 记录命令、代码、日志、问题与处理过程。服务不执行上传的代码。

## 接口约定

- GET /items 可组合 course、semester、chapter、parent、kind、q、tag、include_archived、offset、limit。q 对正文、文件名及附件提取内容做子串搜索。GET /items/{id} 返回子项、附件及复习历史。
- POST /items 使用 kind 和 title，课程以外需要查询参数 parent。course 下可建 material、mistake、card、lab。run 归入 lab。课程可设 exam，实验可设 deadline 和 status（planned、active、done）。日期用 YYYY-MM-DD。
- PUT /items/{id} 完整替换业务字段，类型保持不变。可用 parent 移动条目，version 传 URL 编码后的 updated 防止覆盖。GET /items/{id}/versions 可查看修改前的内容，将其中的 item 作为 PUT 正文可恢复该版。附件独立管理。归档设置 archived 为 true。DELETE /items/{id}?confirm=true 将永久删除下级数据。
- POST /items/{id}/files 的 file 字段接受任意附件，单个最多 64 MiB。文本、代码、文字版 PDF、DOCX、PPTX、常见截图提取前 50 万字符。扫描 PDF 不自动识别。indexed=false 时仍保留原件。GET /files/{id} 下载，PUT /files/{id}/text 以 JSON 字符串校正文稿，DELETE /files/{id}?confirm=true 永久删除。
- GET /plan 支持 course 和 limit。到期题中七天内考试的课程优先，再优先低掌握度和更早到期的题。新题立即到期，未评分不参与平均。POST /items/{id}/reviews 必传 version。0 答错，10 分钟后重试。1 猜对或看过答案，1 小时后重试。2 独立答对，间隔翻倍且至少一天。3 熟练，间隔三倍且至少三天。最长一年。首评分按等级除以 3 换为百分制，以后旧成绩占 60%，本次占 40%。这是自评参考值。GET /calendar 展示未来 1～90 天已安排的复习、实验和考试，逾期复习归入今天。
- 单用户本地模式，仅绑定回环地址，无账号鉴权。请勿向局域网转发，只导入可信文件。数据在 data/study.db，包含附件。GET /backup 下载一致性快照，保存在私有目录。恢复时关闭两个进程，保留原库副本后将快照复制为 data/study.db 再启动。
- 测试命令为 .venv\Scripts\python -X utf8 test_backend.py，使用隔离的临时目录。

