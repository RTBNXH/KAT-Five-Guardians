@echo off
rem Show KAT regtest node logs. With --follow, keeps watching
rem (Ctrl-C stops watching, it does not stop the node).
setlocal
if not defined KAT_REGTEST_DATADIR set "KAT_REGTEST_DATADIR=%USERPROFILE%\.kat-regtest"
set "DATADIR=%KAT_REGTEST_DATADIR%"
echo Datadir: %DATADIR%
set "FOUND=0"
if exist "%DATADIR%\regtest\debug.log" (
  echo == %DATADIR%\regtest\debug.log ==
  powershell -NoProfile -Command "Get-Content -Tail 30 '%DATADIR%\regtest\debug.log' | ForEach-Object { $_ -replace '((rpcauth|rpcpassword|password|secret|privatekey|seed|mnemonic|cookie|authorization)[=: ]+)[^ ]+','$1<redacted>' }"
  set "FOUND=1")
if exist "%DATADIR%\starter.log" (
  echo == %DATADIR%\starter.log ==
  powershell -NoProfile -Command "Get-Content -Tail 30 '%DATADIR%\starter.log' | ForEach-Object { $_ -replace '((rpcauth|rpcpassword|password|secret|privatekey|seed|mnemonic|cookie|authorization)[=: ]+)[^ ]+','$1<redacted>' }"
  set "FOUND=1")
if "%FOUND%"=="0" (echo No logs yet - the node has not been started from this datadir. & pause & exit /b 0)
if /i "%~1"=="--follow" (
  echo Following ^(Ctrl-C to stop watching^)...
  powershell -NoProfile -Command "Get-Content -Wait -Tail 10 '%DATADIR%\regtest\debug.log' | ForEach-Object { $_ -replace '((rpcauth|rpcpassword|password|secret|privatekey|seed|mnemonic|cookie|authorization)[=: ]+)[^ ]+','$1<redacted>' }")
pause
exit /b 0
