@echo off
REM Removes the Keyframe Kit panel from After Effects (Windows).
REM Set KFK_TEST=1 to skip the final pause (used by the automated test).
setlocal
set "EXT=%APPDATA%\Adobe\CEP\extensions"
if exist "%EXT%\com.keyframekit.ae" rmdir /s /q "%EXT%\com.keyframekit.ae"
if exist "%EXT%\com.cachekit.ae" rmdir /s /q "%EXT%\com.cachekit.ae"
echo Keyframe Kit removed. Restart After Effects.
if not "%KFK_TEST%"=="1" pause
exit /b 0
