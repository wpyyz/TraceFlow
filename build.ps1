$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$dest="..\TraceFlow-1.0.0-win-x64"
if(Test-Path $dest){throw "Output folder already exists: $dest"}
npm.cmd ci --ignore-scripts
if($LASTEXITCODE){throw 'npm ci failed'}
New-Item -ItemType Directory "$dest\app\node_modules" | Out-Null
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe "/out:$dest\TraceFlow.exe" Launcher.cs
if($LASTEXITCODE){throw 'Launcher build failed'}
Copy-Item -LiteralPath (Get-Command node.exe).Source -Destination "$dest\app"
Copy-Item node_modules/prismjs,node_modules/mingw64-win -Destination "$dest\app\node_modules" -Recurse
Get-ChildItem -File *.js,*.py,*.css,*.html,Probe.java,package.json | Where-Object Name -NotMatch 'test.js$|pack-release.py' | Copy-Item -Destination "$dest\app"
Copy-Item README.md,LICENSE,GUIDE.md -Destination $dest
python vscode/package_vsix.py
if($LASTEXITCODE){throw 'VSIX build failed'}
