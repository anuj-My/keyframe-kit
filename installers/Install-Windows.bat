@echo off
REM Keyframe Kit installer for After Effects (Windows).
REM Set KFK_TEST=1 to skip the registry and the final pause (used by the automated test).
setlocal
cd /d "%~dp0"

if not exist "ae-cep\CSXS\manifest.xml" (
  echo Could not find the ae-cep folder. Unzip everything first and keep this file next to it.
  if not "%KFK_TEST%"=="1" pause
  exit /b 1
)

echo Installing Keyframe Kit...

REM Allow unsigned panels (PlayerDebugMode) for current and upcoming After Effects versions.
if not "%KFK_TEST%"=="1" (
  for %%v in (9 10 11 12 13 14 15 16) do reg add HKCU\Software\Adobe\CSXS.%%v /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
)

set "EXT=%APPDATA%\Adobe\CEP\extensions"
set "DEST=%EXT%\com.keyframekit.ae"

REM Remove the old CacheKit panel (Keyframe Kit replaces it) and any previous copy.
if exist "%EXT%\com.cachekit.ae" rmdir /s /q "%EXT%\com.cachekit.ae"
if exist "%DEST%" rmdir /s /q "%DEST%"

xcopy "ae-cep" "%DEST%\" /E /I /Y /Q >nul
if errorlevel 1 (
  echo Copy failed. Close After Effects and run this again.
  if not "%KFK_TEST%"=="1" pause
  exit /b 1
)

echo.
echo Done!
echo Restart After Effects, then open Window ^> Extensions ^> Keyframe Kit
echo.
if not "%KFK_TEST%"=="1" pause
exit /b 0
