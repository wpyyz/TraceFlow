@echo off
cd /d "%~dp0"
chcp 65001 >nul
if not exist node_modules\prismjs\prism.js call npm.cmd ci --ignore-scripts
node server.js --open %*
pause

