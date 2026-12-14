@echo off
rem Reset KAT regtest node data: moves the datadir to a timestamped
rem backup (nothing is deleted). Refuses while the node is running.
rem   RESET-KAT-NODE.bat          asks you to type RESET
rem   RESET-KAT-NODE.bat --yes    advanced: no prompt
setlocal EnableDelayedExpansion
if not defined KAT_REGTEST_DATADIR set "KAT_REGTEST_DATADIR=%USERPROFILE%\.kat-regtest"
set "DATADIR=%KAT_REGTEST_DATADIR%"
rem Disaster guard: never move a drive root or the profile root.
if /i "%DATADIR%"=="%USERPROFILE%" (echo REFUSED: unsafe datadir. & exit /b 2)
if "%DATADIR:~1,2%"==":\" if "%DATADIR:~3%"=="" (echo REFUSED: unsafe datadir. & exit /b 2)
if exist "%DATADIR%\katd.pid" (
  set /p PID=<"%DATADIR%\katd.pid"
  tasklist /FI "PID eq !PID!" 2>nul | findstr /c:"!PID!" >nul
  if not errorlevel 1 (
    echo REFUSED: node pid !PID! is running. Run STOP-KAT-NODE.bat first.
    pause
    exit /b 2))
if not exist "%DATADIR%" (echo Nothing to reset: %DATADIR% does not exist. & pause & exit /b 0)
if /i not "%~1"=="--yes" (
  echo This moves %DATADIR% aside to a backup folder ^(regtest data only, no value^).
  set /p ANSWER=Type RESET to continue:
  if /i not "!ANSWER!"=="RESET" (echo Cancelled - nothing moved. & pause & exit /b 0))
for /f %%T in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%T"
set "BACKUP=%DATADIR%.backup-%STAMP%"
if exist "%BACKUP%" set "BACKUP=%BACKUP%-%RANDOM%"
move "%DATADIR%" "%BACKUP%" >nul
if errorlevel 1 (echo FAILED to move datadir. & pause & exit /b 1)
echo Reset done. Old data kept at: %BACKUP%
echo Run START-KAT-NODE.bat for a fresh regtest node.
pause
exit /b 0
