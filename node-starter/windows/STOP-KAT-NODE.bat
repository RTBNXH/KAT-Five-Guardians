@echo off
rem Stop the KAT regtest node started by START-KAT-NODE.bat.
rem Only ever stops the pid recorded in the datadir pidfile.
setlocal EnableDelayedExpansion
if not defined KAT_REGTEST_DATADIR set "KAT_REGTEST_DATADIR=%USERPROFILE%\.kat-regtest"
set "DATADIR=%KAT_REGTEST_DATADIR%"
if not exist "%DATADIR%\katd.pid" (
  echo No pidfile at %DATADIR%\katd.pid - node is not running ^(or was started another way^).
  pause
  exit /b 0)
set /p PID=<"%DATADIR%\katd.pid"
tasklist /FI "PID eq %PID%" 2>nul | findstr /c:"%PID%" >nul
if errorlevel 1 (
  echo Node pid %PID% is not running; removing stale pidfile.
  del "%DATADIR%\katd.pid" >nul 2>nul
  pause
  exit /b 0)
echo Stopping KAT regtest node pid %PID%...
taskkill /PID %PID% >nul 2>nul
set /a TRIES=0
:waitloop
tasklist /FI "PID eq %PID%" 2>nul | findstr /c:"%PID%" >nul
if errorlevel 1 goto stopped
set /a TRIES+=1
if %TRIES% GEQ 20 (
  echo Still running after 20s. Not force-killing - check LOGS-KAT-NODE.bat first.
  pause
  exit /b 1)
timeout /t 1 /nobreak >nul
goto waitloop
:stopped
del "%DATADIR%\katd.pid" >nul 2>nul
echo Stopped.
pause
exit /b 0
