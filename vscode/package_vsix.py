import zipfile,pathlib,json
p=pathlib.Path(__file__).resolve().parent
version=json.loads((p/'package.json').read_text('utf-8-sig'))['version']
dest=p.parent.parent/('TraceFlow-'+version+'-win-x64')
with zipfile.ZipFile(dest/('TraceFlow-'+version+'.vsix'),'w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('[Content_Types].xml','''<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="json" ContentType="application/json"/><Default Extension="js" ContentType="application/javascript"/><Default Extension="vsixmanifest" ContentType="text/xml"/></Types>''')
 z.writestr('extension.vsixmanifest',f'''<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011"><Metadata><Identity Language="zh-CN" Id="traceflow-debug" Version="{version}" Publisher="traceflow-local"/><DisplayName>TraceFlow</DisplayName><Description>Send code to TraceFlow</Description><Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.90.0"/></Properties></Metadata><Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation><Dependencies/><Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/></Assets></PackageManifest>''')
 for file in ('extension.js','package.json'):z.write(p/file,'extension/'+file)
