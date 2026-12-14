@echo off
rem KAT regtest node status: running or not, where, which port.
setlocal EnableDelayedExpansion
if not defined KAT_REGTEST_DATADIR set "KAT_REGTEST_DATADIR=%USERPROFILE%\.kat-regtest"
set "DATADIR=%KAT_REGTEST_DATADIR%"
echo KAT node starter status - REGTEST ONLY ^(mainnet NO-GO^)
echo   datadir : %DATADIR%
if exist "%DATADIR%\kat.conf" (echo   config  : %DATADIR%\kat.conf) else (echo   config  : not created yet ^(run START-KAT-NODE.bat^))
set "RUNNING=0"
if exist "%DATADIR%\katd.pid" (
  set /p PID=<"%DATADIR%\katd.pid"
  tasklist /FI "PID eq !PID!" 2>nul | findstr /c:"!PID!" >nul
  if not errorlevel 1 set "RUNNING=1")
if "%RUNNING%"=="1" (echo   node    : RUNNING pid %PID%, RPC 127.0.0.1:19443 ^(this machine only^)) else (echo   node    : not running)
pause
exit /b 0
