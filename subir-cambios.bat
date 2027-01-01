@echo off
chcp 65001 >nul
title Subir cambios de Optica 2020 a GitHub
cd /d "%~dp0"

where git >nul 2>nul
if errorlevel 1 (
  echo No se encontro Git en esta computadora.
  goto fin
)

echo Cambios que se van a subir:
git add -A -- . ":(exclude)subir-cambios.bat"
if errorlevel 1 goto error
git status --short
echo.

git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Rediseño de la tienda sin carrito"
  if errorlevel 1 goto error
)

echo.
echo Subiendo a GitHub...
git push origin main
if errorlevel 1 goto error

echo.
echo LISTO. Railway publicara el sitio en unos 2 minutos.
goto fin

:error
echo.
echo NO SE PUDO SUBIR. Copia el mensaje de arriba y enviaselo a Claude.

:fin
echo.
pause
