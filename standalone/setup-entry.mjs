// Estante-Instalador.exe — instalador único (Node SEA, janela de console).
//
// Dê dois cliques: ele fecha o app (se aberto), grava os arquivos em
// %LOCALAPPDATA%\Programs\Estante, cria os atalhos (área de trabalho,
// inicialização e Menu Iniciar), pede permissão de admin pra liberar o
// firewall (UAC) e abre o app no navegador.
//
// Rodar de novo = atualizar: os arquivos são substituídos e a pasta
// estante-data (livros, capas, perfil) é preservada.
//
// O app em si viaja embutido (gzip+base64 gerado por gen-setup-payload.mjs)
// — nenhum outro arquivo é necessário.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { PAYLOAD, ICO_B64 } from './generated/setup-payload.mjs';

const INSTALL_DIR = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'Programs',
  'Estante'
);
const RULE_NAME = 'Estante (diario de leitura)';
const AUTOEXIT = !!process.env.ESTANTE_SETUP_AUTOEXIT; // pousa o "Enter" final (automação)

// ---------------------------------------------------------------- textos

const INICIAR_VBS = `' Executa o Estante oculto (sem janela de console).
' Quem abre o navegador é o próprio exe:
' - primeira instância: sobe API+app e abre o navegador ao pronto;
' - instâncias seguintes: detectam a que já está no ar, abrem o navegador
'   nela e saem (nunca duplicam porta nem processo servidor).
' A URL nunca passa por script: a política de TI da empresa bloqueia o
' WScript.Shell abrindo http://, e o exe faz isso por conta própria.
Dim shell, exeDir
Set shell = CreateObject("WScript.Shell")
exeDir = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\\"))
shell.CurrentDirectory = exeDir
shell.Run """" & exeDir & "Estante.exe""", 0, False
`;

const PARAR_VBS = `' Encerra o Estante (processo em segundo plano, sem janela).
Dim shell
Set shell = CreateObject("WScript.Shell")
shell.Run "taskkill /IM Estante.exe /F", 0, False
`;

// O .bat é ASCII puro (codepage do cmd) e se auto-eleva via UAC.
function liberarRedeBat() {
  return `@echo off
rem ==========================================================
rem  Libera o Estante no Firewall do Windows.
rem  Permite que celular/PC da MESMA REDE abram o app.
rem  Clique duplo - o Windows vai pedir permissao de admin (UAC).
rem ==========================================================
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo >>> Pedindo permissao de administrador (UAC)...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
netsh advfirewall firewall show rule name="${RULE_NAME}" | find /i "${RULE_NAME}" >nul 2>&1
if %errorlevel% equ 0 (
  echo A regra do firewall ja existe. Nada a fazer.
) else (
  netsh advfirewall firewall add rule name="${RULE_NAME}" dir=in action=allow program="%~dp0Estante.exe" enable=yes profile=any
  echo.
  echo Pronto! Rede local liberada para o Estante.
)
echo.
echo Nos outros aparelhos da mesma rede, abra:
echo   http://IP-DESTE-PC:4321   (o IP aparece no "ipconfig")
echo.
pause
`;
}

function desinstalarBat() {
  // depois que este script termina, um powershell atrasado apaga a pasta
  // (o cmd que executa o .bat não consegue apagar a si mesmo em tempo)
  const delPs = Buffer.from(
    `Start-Sleep -Seconds 2; Remove-Item -LiteralPath '${INSTALL_DIR.replace(/'/g, "''")}' -Recurse -Force -ErrorAction SilentlyContinue`,
    'utf16le'
  ).toString('base64');
  return `@echo off
rem ==========================================================
rem  Desinstala o Estante. Pede permissao de admin (UAC).
rem ==========================================================
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo >>> Pedindo permissao de administrador (UAC)...
  powershell -NoProfile -Command "Start-Process '%~f0' -Verb RunAs"
  exit /b
)
taskkill /IM Estante.exe /F >nul 2>&1
set "KEEP=S"
set /p KEEP="Manter seus dados (livros, capas, perfil)? [S/N] "
if /i not "%KEEP%"=="S" rd /s /q "%~dp0estante-data"
del /q "%USERPROFILE%\\Desktop\\Estante.lnk" >nul 2>&1
del /q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\Estante.lnk" >nul 2>&1
rd /s /q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Estante" >nul 2>&1
netsh advfirewall firewall delete rule name="${RULE_NAME}" >nul 2>&1
del /q "%~dp0Estante.exe" "%~dp0Estante.ico" "%~dp0LEIA-ME.txt" >nul 2>&1
del /q "%~dp0Estante - iniciar.vbs" "%~dp0Estante - parar.vbs" "%~dp0Liberar-rede.bat" "%~dp0Desinstalar Estante.bat" >nul 2>&1
powershell -NoProfile -EncodedCommand ${delPs}
exit /b
`;
}

const LEIA_ME = `ESTANTE — diário de leitura
============================

 instalacao
- Pasta: ${INSTALL_DIR}
- Atalhos criados: area de trabalho, inicializacao (liga sozinho no
  logon) e Menu Iniciar.
- Para desinstalar: Menu Iniciar -> Estante -> Desinstalar Estante.

 USO
- Atalho "Estante" (area de trabalho): abre o navegador em
  http://localhost:4321. O app roda em segundo plano, sem janela.
- Pode fechar a aba do navegador: o app continua no ar.
- Celular/tablet na MESMA rede: abra http://IP-DESTE-PC:4321
  (na primeira vez, "Liberar Estante na rede" da area de trabalho).

 DADOS
- Pasta estante-data ao lado deste executavel (aqui nesta pasta).
- Atualizar: rode o Estante-Instalador.exe de novo — os dados
  continuam no lugar.
`;

// ------------------------------------------------------------- utilidades

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { stdio: 'ignore', ...opts });
}

// PowerShell sem dor de aspas: o script viaja em base64 (UTF-16LE).
function ps(script, opts = {}) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return run('powershell.exe', ['-NoProfile', '-EncodedCommand', encoded], opts);
}

function shortcutsScript() {
  const dir = INSTALL_DIR.replace(/'/g, "''");
  return `
$ErrorActionPreference = 'Stop'
$ws = New-Object -ComObject WScript.Shell
$dir = '${dir}'
$desktop = [Environment]::GetFolderPath('Desktop')
$startup = [Environment]::GetFolderPath('Startup')
$prog = Join-Path ([Environment]::GetFolderPath('Programs')) 'Estante'
New-Item -ItemType Directory -Force -Path $prog | Out-Null
$iniciar = Join-Path $dir 'Estante - iniciar.vbs'
$items = @(
  @{ P = (Join-Path $desktop 'Estante.lnk'); T = $iniciar; D = 'Abre o Estante no navegador' },
  @{ P = (Join-Path $startup 'Estante.lnk'); T = $iniciar; D = 'Abre o Estante no logon' },
  @{ P = (Join-Path $prog 'Estante.lnk'); T = $iniciar; D = 'Abre o Estante no navegador' },
  @{ P = (Join-Path $prog 'Desinstalar Estante.lnk'); T = (Join-Path $dir 'Desinstalar Estante.bat'); D = 'Desinstala o Estante' },
  @{ P = (Join-Path $desktop 'Liberar Estante na rede.lnk'); T = (Join-Path $dir 'Liberar-rede.bat'); D = 'Libera o Estante no firewall' }
)
foreach ($i in $items) {
  $lnk = $ws.CreateShortcut($i.P)
  $lnk.TargetPath = $i.T
  $lnk.WorkingDirectory = $dir
  $lnk.IconLocation = (Join-Path $dir 'Estante.ico') + ',0'
  $lnk.Description = $i.D
  $lnk.Save()
}
`;
}

// Regra de firewall via netsh dentro de um powershell elevado (UAC).
function firewallScript() {
  const inner = Buffer.from(
    `netsh advfirewall firewall add rule name="${RULE_NAME}" dir=in action=allow program="${path.join(INSTALL_DIR, 'Estante.exe')}" enable=yes profile=any`,
    'utf16le'
  ).toString('base64');
  return `Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','${inner}'`;
}

function pauseAndExit(code) {
  if (AUTOEXIT) process.exit(code);
  readline.question('Pressione Enter para fechar…\n', () => process.exit(code));
}

// ------------------------------------------------------------------ fluxo

function main() {
  console.log('');
  console.log('  📚 Estante — instalador');
  console.log('');

  const updating = fs.existsSync(path.join(INSTALL_DIR, 'Estante.exe'));
  console.log(
    updating ? `  Atualização detectada — a pasta já existe:\n    ${INSTALL_DIR}\n` : `  Instalando em:\n    ${INSTALL_DIR}\n`
  );

  // 1) fecha qualquer cópia do app em execução (libera os arquivos)
  run('taskkill', ['/IM', 'Estante.exe', '/F']);
  console.log('  ✓ app fechado (se estava aberto)');

  // 2) grava o app e os arquivos de apoio
  fs.mkdirSync(INSTALL_DIR, { recursive: true });
  const exe = zlib.gunzipSync(Buffer.from(PAYLOAD, 'base64'));
  fs.writeFileSync(path.join(INSTALL_DIR, 'Estante.exe'), exe);
  console.log(`  ✓ Estante.exe gravado (${(exe.length / 1048576).toFixed(1)} MB)`);
  if (ICO_B64) {
    fs.writeFileSync(path.join(INSTALL_DIR, 'Estante.ico'), Buffer.from(ICO_B64, 'base64'));
  }
  fs.writeFileSync(path.join(INSTALL_DIR, 'Estante - iniciar.vbs'), INICIAR_VBS);
  fs.writeFileSync(path.join(INSTALL_DIR, 'Estante - parar.vbs'), PARAR_VBS);
  fs.writeFileSync(path.join(INSTALL_DIR, 'Liberar-rede.bat'), liberarRedeBat());
  fs.writeFileSync(path.join(INSTALL_DIR, 'Desinstalar Estante.bat'), desinstalarBat());
  fs.writeFileSync(path.join(INSTALL_DIR, 'LEIA-ME.txt'), LEIA_ME);
  console.log('  ✓ scripts, ícone e LEIA-ME gravados');

  // 3) migra dados de uma instalação/portavel anterior, se houver
  const target = path.join(INSTALL_DIR, 'estante-data');
  if (!fs.existsSync(target)) {
    const candidates = [
      path.join(path.dirname(process.execPath), 'estante-data'),
      path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Estante'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(path.join(c, 'estante.db'))) {
        fs.cpSync(c, target, { recursive: true });
        console.log(`  ✓ seus dados migrados de ${c}`);
        break;
      }
    }
  }

  // 4) atalhos: área de trabalho, inicialização e Menu Iniciar
  const sh = ps(shortcutsScript());
  if (sh.status === 0) {
    console.log('  ✓ atalhos criados (área de trabalho, inicialização, Menu Iniciar)');
  } else {
    console.log('  ! não deu para criar os atalhos — o app funciona sem eles');
  }

  // 5) firewall (UAC): sem isso, celular da rede não alcança o app.
  //    Regra já existente ⇒ pula a elevação (atualização não pede UAC de novo).
  console.log('');
  const ruleExists =
    run(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `if (Get-NetFirewallRule -DisplayName '${RULE_NAME}' -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }`,
      ]
    ).status === 0;
  if (ruleExists) {
    console.log('  ✓ firewall já liberado para a rede local');
  } else {
    console.log('  Liberando o firewall para a rede local…');
    console.log('  (se aparecer uma janela de permissão do Windows, clique em Sim)');
    const fw = ps(firewallScript(), { timeout: 180000 });
    if (fw.status === 0) {
      console.log('  ✓ firewall liberado para a rede local');
    } else {
      console.log('  ! firewall não liberado — depois clique em "Liberar Estante na rede"');
    }
  }

  // 6) abre o app instalado (em segundo plano; o exe abre o navegador)
  spawn('wscript.exe', [path.join(INSTALL_DIR, 'Estante - iniciar.vbs')], {
    detached: true,
    stdio: 'ignore',
  }).unref();

  console.log('');
  console.log('  Pronto! 🎉 O Estante está instalado e aberto no navegador.');
  console.log(`  Pasta da instalação: ${INSTALL_DIR}`);
  console.log('  Desinstalar: Menu Iniciar → Estante → Desinstalar Estante.');
  console.log('');
  pauseAndExit(0);
}

try {
  main();
} catch (err) {
  console.error(`\n✗ deu errado: ${err?.message ?? err}\n`);
  pauseAndExit(1);
}
