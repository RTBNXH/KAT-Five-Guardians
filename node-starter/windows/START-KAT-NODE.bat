@echo off
rem KAT one-click node starter - Windows (separate from the wallet).
rem
rem Beginner mode (default): double-click this file. It checks your
rem device, writes a safe config, and starts a REGTEST node.
rem   START-KAT-NODE.bat                 check + configure + start
rem   START-KAT-NODE.bat --check         preflight only, start nothing
rem   START-KAT-NODE.bat --dry-run       print the plan, write/start nothing
rem Advanced mode (manual overrides, allowlisted flags only):
rem   START-KAT-NODE.bat --advanced -- -printtoconsole -rpcport=19443
rem   START-KAT-NODE.bat --advanced --foreground
rem Beginner mode refuses extra katd flags. Advanced mode still refuses
rem mainnet/testnet/signet and every non-loopback bind.
rem
rem ============================================================
rem  REGTEST ONLY - coins are disposable and have NO VALUE.
rem  MAINNET IS NO-GO (premine lock + D13 + external audit).
rem  No katd.exe binary is included in this package. The proven
rem  binary is AuxPoW-era; under the 2026-12-13 RandomX standalone
rem  lock it runs labelled regtest/testnet only, never publicly
rem  as "the KAT node". If no binary is found this script exits 2
rem  BLOCKED - it never fakes a running node.
rem ============================================================
setlocal EnableDelayedExpansion
cd /d "%~dp0"
set "PKG_DIR=%~dp0"
if not defined KAT_REGTEST_DATADIR set "KAT_REGTEST_DATADIR=%USERPROFILE%\.kat-regtest"
set "DATADIR=%KAT_REGTEST_DATADIR%"
set "RPC_PORT=19443"
set "MODE=beginner"
set "DRY_RUN=0"
set "CHECK_ONLY=0"
set "FOREGROUND=0"
set "EXTRA="
for %%A in (%*) do (
  if /i "%%~A"=="--advanced" set "MODE=advanced"
  if /i "%%~A"=="--manual" set "MODE=advanced"
  if /i "%%~A"=="--mode=advanced" set "MODE=advanced"
)
:parse
if "%~1"=="" goto parsed
if /i "%~1"=="--dry-run" (set "DRY_RUN=1" & shift & goto parse)
if /i "%~1"=="--check" (set "CHECK_ONLY=1" & shift & goto parse)
if /i "%~1"=="--foreground" (
  if /i not "%MODE%"=="advanced" (echo REFUSED: --foreground is an advanced option - re-run with --advanced. & exit /b 3)
  set "FOREGROUND=1" & shift & goto parse)
if /i "%~1"=="--beginner" (shift & goto parse)
if /i "%~1"=="--advanced" (shift & goto parse)
if /i "%~1"=="--manual" (shift & goto parse)
if /i "%~1"=="--mode=beginner" (shift & goto parse)
if /i "%~1"=="--mode=advanced" (shift & goto parse)
if /i "%~1"=="--" (shift & goto parse)
if /i "%~1"=="--help" (type "%~f0" | more & exit /b 0)
rem allowlisted advanced katd flags
for %%F in (-regtest -daemon -server -server=1 -printtoconsole -listen=0 -listen=1) do (
  if /i "%~1"=="%%F" (
    if /i not "%MODE%"=="advanced" (echo REFUSED: %~1 is a manual override - re-run with --advanced. & exit /b 3)
    set "EXTRA=!EXTRA! %~1" & shift & goto parse))
echo %~1 | findstr /r /i /c:"^-debug=[a-z][a-z]*$" /c:"^-rpcport=[0-9][0-9]*$" /c:"^-port=[0-9][0-9]*$" >nul
if not errorlevel 1 (
  if /i not "%MODE%"=="advanced" (echo REFUSED: %~1 is a manual override - re-run with --advanced. & exit /b 3)
  set "EXTRA=!EXTRA! %~1"
  echo %~1 | findstr /r /i /c:"^-rpcport=" >nul && for /f "tokens=2 delims==" %%P in ("%~1") do set "RPC_PORT=%%P"
  shift & goto parse)
echo REFUSED: %~1 - this starter is regtest + loopback (127.0.0.1) only, allowlisted flags only.
exit /b 3
:parsed

echo ============================================================
echo  KAT NODE STARTER - REGTEST ONLY (no value, mainnet NO-GO)
echo ============================================================
echo   device  : Windows
echo   mode    : %MODE%
echo   datadir : %DATADIR%
echo   network : regtest, listen=0, RPC/ZMQ on 127.0.0.1 only
echo Preflight:
echo   arch    : %PROCESSOR_ARCHITECTURE%
if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" echo   binary  : you need a 64-bit Intel/AMD (x86_64) katd.exe build
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" echo   binary  : you need a 64-bit ARM (arm64) katd.exe build
if /i "%PROCESSOR_ARCHITECTURE%"=="x86" echo   WARNING : 32-bit Windows - no supported katd build is known; use a 64-bit device

rem Disk free on the datadir drive (PowerShell, built into Windows 10+)
for /f %%D in ('powershell -NoProfile -Command "[math]::Floor((Get-PSDrive -Name '%DATADIR:~0,1%').Free/1MB)" 2^>nul') do set "FREE_MB=%%D"
if defined FREE_MB (
  echo   disk    : !FREE_MB! MB free
  if !FREE_MB! LSS 500 (echo BLOCKED: under 500 MB free - free space or set KAT_REGTEST_DATADIR to a bigger drive. & exit /b 2)
) else (echo   disk    : could not read free space ^(continuing^))

rem Already running? pidfile first.
if exist "%DATADIR%\katd.pid" (
  set /p OLD_PID=<"%DATADIR%\katd.pid"
  tasklist /FI "PID eq !OLD_PID!" 2>nul | findstr /c:"!OLD_PID!" >nul
  if not errorlevel 1 (
    echo ALREADY RUNNING: katd pid !OLD_PID! ^(datadir %DATADIR%^).
    echo Use STOP-KAT-NODE.bat first if you want to restart it.
    exit /b 0)
  echo   note    : stale pidfile removed
  del "%DATADIR%\katd.pid" >nul 2>nul
)
rem RPC port already in use on loopback?
powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient; try{$c.Connect('127.0.0.1',%RPC_PORT%); exit 0}catch{exit 1}" >nul 2>nul
if not errorlevel 1 (
  echo BLOCKED: port %RPC_PORT% is already in use on 127.0.0.1.
  echo A node may already be running, or another app owns that port.
  echo Stop it, or advanced mode: --advanced -- -rpcport=^<free port^>
  exit /b 2)
echo   ports   : RPC %RPC_PORT% free on 127.0.0.1

set "BIN=%KAT_DAEMON_BIN%"
if defined BIN if not exist "%BIN%" (echo BLOCKED: KAT_DAEMON_BIN=%BIN% does not exist. & exit /b 2)
if not defined BIN if exist "%PKG_DIR%katd.exe" set "BIN=%PKG_DIR%katd.exe"
if not defined BIN if exist "%PKG_DIR%..\katd.exe" set "BIN=%PKG_DIR%..\katd.exe"
if not defined BIN for /f "delims=" %%I in ('where katd.exe 2^>nul') do if not defined BIN set "BIN=%%I"
if defined BIN (echo   katd    : %BIN%) else (echo   katd    : NOT FOUND ^(no binary is included in this package^))
rem Checksum gate before execution: KAT_DAEMON_SHA256 or katd.exe.sha256
rem sidecar. Mismatch/malformed HALTS. No published hash yet, so absence
rem is a loud UNVERIFIED warning, never a silent pass.
if defined BIN (
  set "EXPECTED=%KAT_DAEMON_SHA256%"
  if not defined EXPECTED if exist "%BIN%.sha256" set /p EXPECTED=<"%BIN%.sha256"
  if defined EXPECTED (
    for /f %%H in ('powershell -NoProfile -Command "(Get-FileHash -Algorithm SHA256 '%BIN%').Hash.ToLower()"') do set "GOT=%%H"
    for /f "tokens=1" %%E in ("!EXPECTED!") do set "EXPECTED=%%E"
    powershell -NoProfile -Command "if('!EXPECTED!' -notmatch '^[0-9a-fA-F]{64}$'){exit 2}; if('!GOT!' -ne '!EXPECTED!'.ToLower()){exit 2}" >nul 2>nul
    if errorlevel 1 (echo BLOCKED: katd.exe SHA-256 mismatch or malformed - not executing it. & exit /b 2)
    echo   checksum: SHA-256 verified before execution
  ) else (echo   WARNING : katd.exe checksum UNVERIFIED ^(set KAT_DAEMON_SHA256 or ship katd.exe.sha256^))
)

if "%CHECK_ONLY%"=="1" (
  if not defined BIN (echo Check result: device OK, katd.exe MISSING ^(BLOCKED to start^). & exit /b 2)
  echo Check result: ready to start.
  exit /b 0)
if "%DRY_RUN%"=="1" (
  echo Plan: write %DATADIR%\kat.conf, then launch:
  echo   %BIN% -regtest -server=1 -listen=0 -datadir=%DATADIR%%EXTRA%
  echo Dry run: nothing written, nothing launched.
  exit /b 0)

if not exist "%DATADIR%\regtest" mkdir "%DATADIR%\regtest"
set "CONF=%DATADIR%\kat.conf"
if exist "%CONF%" (
  findstr /b /c:"regtest=1" "%CONF%" >nul && findstr /c:"rpcbind=127.0.0.1" "%CONF%" >nul
  if errorlevel 1 set "CONF_BAD=1"
  findstr /r /b /c:"mainnet=1" /c:"testnet=1" /c:"signet=1" /c:"listen=1" /c:"upnp=1" /c:"externalip=" "%CONF%" >nul && set "CONF_BAD=1"
  if defined CONF_BAD (
    echo BLOCKED: existing %CONF% is not a safe loopback regtest config.
    echo This starter will not overwrite it. Move it aside, or run RESET-KAT-NODE.bat.
    exit /b 2)
  echo Config kept ^(existing safe regtest config^): %CONF%
) else (
  > "%CONF%" echo # KAT regtest - generated by the KAT node starter. Loopback only.
  >>"%CONF%" echo # REGTEST coins have no value. Mainnet is NO-GO.
  >>"%CONF%" echo regtest=1
  >>"%CONF%" echo server=1
  >>"%CONF%" echo daemon=0
  >>"%CONF%" echo listen=0
  >>"%CONF%" echo discover=0
  >>"%CONF%" echo dnsseed=0
  >>"%CONF%" echo upnp=0
  >>"%CONF%" echo natpmp=0
  >>"%CONF%" echo maxconnections=8
  >>"%CONF%" echo maxmempool=50
  >>"%CONF%" echo maxorphantx=20
  >>"%CONF%" echo maxsendbuffer=1000
  >>"%CONF%" echo maxreceivebuffer=2000
  >>"%CONF%" echo mempoolexpiry=24
  >>"%CONF%" echo rpcworkqueue=8
  >>"%CONF%" echo rpcthreads=2
  >>"%CONF%" echo maxuploadtarget=100
  if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" (>>"%CONF%" echo dbcache=100& >>"%CONF%" echo par=2)
  >>"%CONF%" echo [regtest]
  >>"%CONF%" echo rpcbind=127.0.0.1
  >>"%CONF%" echo rpcallowip=127.0.0.1
  >>"%CONF%" echo rpcport=%RPC_PORT%
  >>"%CONF%" echo bind=127.0.0.1:19444
  >>"%CONF%" echo port=19444
  >>"%CONF%" echo zmqpubhashblock=tcp://127.0.0.1:28332
  >>"%CONF%" echo zmqpubhashtx=tcp://127.0.0.1:28333
  >>"%CONF%" echo zmqpubsequence=tcp://127.0.0.1:28334
  echo Config written: %CONF% ^(cookie auth; no password in the file^)
)
if not defined BIN (
  echo BLOCKED: no katd.exe found - config is ready, node is NOT running.
  echo Put the katd.exe build for your Windows arch next to this script,
  echo on PATH, or set KAT_DAEMON_BIN, then run this again.
  pause
  exit /b 2)
if "%FOREGROUND%"=="1" (
  echo Launching katd in foreground ^(Ctrl-C to stop^)...
  "%BIN%" -regtest -server=1 -listen=0 "-datadir=%DATADIR%" %EXTRA%
  exit /b %ERRORLEVEL%)
echo Launching katd ^(background, log: %DATADIR%\starter.log^)...
for /f %%P in ('powershell -NoProfile -Command "$a=@('-regtest','-server=1','-listen=0','-datadir=%DATADIR%'); if('%EXTRA%'.Trim()){$a+='%EXTRA%'.Trim().Split(' ')}; (Start-Process -FilePath '%BIN%' -ArgumentList $a -WindowStyle Hidden -RedirectStandardOutput '%DATADIR%\starter.log' -RedirectStandardError '%DATADIR%\starter.err.log' -PassThru).Id"') do set "NEW_PID=%%P"
if not defined NEW_PID (echo FAILED: could not launch katd. Check %DATADIR%\starter.err.log & exit /b 1)
> "%DATADIR%\katd.pid" echo %NEW_PID%
timeout /t 3 /nobreak >nul
tasklist /FI "PID eq %NEW_PID%" 2>nul | findstr /c:"%NEW_PID%" >nul
if errorlevel 1 (
  echo FAILED: katd exited during startup. Check LOGS-KAT-NODE.bat
  del "%DATADIR%\katd.pid" >nul 2>nul
  pause
  exit /b 1)
echo RUNNING: KAT regtest node pid %NEW_PID%, RPC 127.0.0.1:%RPC_PORT% ^(this machine only^).
echo Stop it with STOP-KAT-NODE.bat. Coins here have no value.
pause
exit /b 0
