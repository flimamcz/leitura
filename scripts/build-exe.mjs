// ==========================================================================
// Builds release/Estante.exe — executável único (Node SEA) com API + frontend
// embutidos. A máquina destino NÃO precisa de Node.
//
// Pré-requisitos (nesta máquina): Node 24+ e dependências do client instaladas.
// Uso: npm run build:exe
// ==========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'standalone', 'dist');
const RELEASE = path.join(ROOT, 'release');
const EXE = path.join(RELEASE, 'Estante.exe');
const SENTINEL_FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

function fail(msg, status = 1) {
  console.error(`\n✗ ${msg}`);
  process.exit(status);
}

// npm.cmd precisa de shell no Windows; o resto roda sem shell (paths com
// espaço não são um problema quando o comando é executado diretamente).
function run(cmd, args, { shell = false, cwd = ROOT } = {}) {
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell });
  if (r.status !== 0) fail(`comando falhou: ${cmd} ${args.join(' ')}`, r.status ?? 1);
}

// 1/5 — frontend compilado
console.log('\n[1/5] Build do frontend (vite)…');
run('npm.cmd', ['run', 'build'], { shell: true, cwd: path.join(ROOT, 'client') });

// 2/5 — embute client/dist no bundle
console.log('\n[2/5] Empacotando o frontend (base64)…');
run(process.execPath, [path.join(ROOT, 'standalone', 'pack-assets.mjs')]);

// 3/5 — bundle do servidor + standalone (CJS: requisito do SEA)
console.log('\n[3/5] Bundling do servidor (esbuild)…');
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
const requireClient = createRequire(path.join(ROOT, 'client', 'package.json'));
const esbuild = requireClient('esbuild');
const bundleOut = path.join(DIST, 'entry.cjs');
try {
  esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'standalone', 'entry.mjs')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: bundleOut,
    legalComments: 'none',
    logLevel: 'warning',
  });
} catch (err) {
  fail(`esbuild: ${err.message}`);
}
console.log(`  ✓ bundle: ${path.relative(ROOT, bundleOut)} (${(fs.statSync(bundleOut).size / 1024).toFixed(0)} kB)`);

// 4/5 — blob SEA
console.log('\n[4/5] Gerando o blob SEA…');
const seaConfigPath = path.join(DIST, 'sea-config.json');
const blobPath = path.join(DIST, 'sea-prep.blob');
fs.writeFileSync(
  seaConfigPath,
  JSON.stringify(
    { main: bundleOut, output: blobPath, disableExperimentalSEAWarning: true },
    null,
    2
  )
);
run(process.execPath, ['--experimental-sea-config', seaConfigPath]);
console.log(`  ✓ blob: ${(fs.statSync(blobPath).size / 1024).toFixed(0)} kB`);

// 5/5 — copia o node.exe e injeta o blob
console.log('\n[5/5] Injetando no executável (postject)…');
fs.mkdirSync(RELEASE, { recursive: true });
fs.copyFileSync(process.execPath, EXE);
run(process.execPath, [
  path.join(ROOT, 'node_modules', 'postject', 'dist', 'cli.js'),
  EXE,
  'NODE_SEA_BLOB',
  blobPath,
  '--sentinel-fuse',
  SENTINEL_FUSE,
]);
fs.rmSync(seaConfigPath, { force: true });

// LEIA-ME alongside the exe
const readme = `ESTANTE — diário de leitura
============================

COMO USAR
1. Clique duas vezes no atalho "Estante" da área de trabalho
   (ou em "Estante - iniciar.vbs", nesta pasta).
2. O navegador abre em http://localhost:4321
   (se a porta estiver ocupada, ele tenta 4322, 4323… e assim por diante).
   O app roda EM SEGUNDO PLANO, sem janela nenhuma — é normal não ver
   nada além da aba do navegador abrindo.
3. Pode fechar a aba do navegador quando quiser — o app continua no ar.
   Clicar de novo no atalho te leva direto de volta pro navegador.
4. Sem duplicatas: cliques repetidos não abrem o app de novo — execuções
   extras só reabrem o navegador na porta em que o Estante já está.
5. Para desligar de vez: "Estante - parar.vbs" (ou Gerenciador de Tarefas
   → procure o processo "Estante.exe").

ACESSO EM OUTROS APARELHOS (MESMA REDE)
- O app escuta em todas as interfaces: celular ou outro PC na MESMA rede
  abre http://IP-DESTE-PC:4321 (o IP aparece no comando "ipconfig",
  linha "Endereço IPv4").
- Na primeira vez, libere o firewall do Windows: clique duplo em
  "Liberar-rede.bat", nesta pasta (o Windows pede permissão de admin).
- Redes corporativas às vezes isolam os aparelhos entre si (client
  isolation): se o celular não abrir, teste com outro PC na mesma rede.

SEMPRE ABERTO (inicialização automática)
- Um atalho "Estante" na pasta Inicializar liga o app sozinho (oculto)
  sempre que você faz logon no Windows.
- Para desativar: tecla Windows + R → digite shell:startup → apague o
  atalho "Estante".

ONDE FICAM SEUS DADOS
- Pasta "estante-data" ao lado deste executável:
    estante-data/estante.db   (seus livros, progresso, sessões)
    estante-data/covers/      (fotos de capa que você enviou)
- Para levar o Estante para outro computador, copie a pasta inteira
  (exe + os .vbs + estante-data) — tudo viaja com você.
- Se a pasta do executável não permitir gravação (ex.: Program Files),
  os dados vão para %APPDATA%\\Estante.

BACKUP
- Copie a pasta estante-data. É só isso.

REQUISITOS
- Nenhum. Este executável já contém o Node, o aplicativo inteiro e as fontes —
  funciona 100% offline.
`;
fs.writeFileSync(path.join(RELEASE, 'LEIA-ME.txt'), readme);

// Scripts de lançamento: rodam o exe SEM janela de console (segundo plano).
// wscript executa .vbs com dupla-clique; Shell.Run com estilo 0 oculta a janela.
const iniciarVbs = `' Executa o Estante oculto (sem janela de console).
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

const pararVbs = `' Encerra o Estante (processo em segundo plano, sem janela).
Dim shell
Set shell = CreateObject("WScript.Shell")
shell.Run "taskkill /IM Estante.exe /F", 0, False
`;

fs.writeFileSync(path.join(RELEASE, 'Estante - iniciar.vbs'), iniciarVbs);
fs.writeFileSync(path.join(RELEASE, 'Estante - parar.vbs'), pararVbs);

// Liberação do firewall para acesso pela rede local. O .bat é ASCII puro
// (codepage do cmd) e se auto-eleva: sem admin ele re-executa via UAC.
const liberarRedeBat = `@echo off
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
netsh advfirewall firewall show rule name="Estante (diario de leitura)" | find /i "Estante (diario de leitura)" >nul 2>&1
if %errorlevel% equ 0 (
  echo A regra do firewall ja existe. Nada a fazer.
) else (
  netsh advfirewall firewall add rule name="Estante (diario de leitura)" dir=in action=allow program="%~dp0Estante.exe" enable=yes profile=any
  echo.
  echo Pronto! Rede local liberada para o Estante.
)
echo.
echo Nos outros aparelhos da mesma rede, abra:
echo   http://IP-DESTE-PC:4321   (o IP aparece no "ipconfig")
echo.
pause
`;

fs.writeFileSync(path.join(RELEASE, 'Liberar-rede.bat'), liberarRedeBat);

const mb = (fs.statSync(EXE).size / (1024 * 1024)).toFixed(1);
console.log('');
console.log(`  ✓ release/Estante.exe pronto (${mb} MB)`);
console.log('');
console.log('  Obs.: a assinatura digital do node.exe original é invalidada pela');
console.log('  injeção — o Windows pode avisar na primeira execução (SmartScreen).');
console.log('');