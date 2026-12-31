import { createApp } from './app.js';
import { authEnabled, bootstrapAdmin } from './auth.js';

const app = createApp();

const PORT = Number(process.env.PORT) || 3600;

// Sem top-level await: o bundle do exe (SEA) é CJS e não aceita.
async function main() {
  // Conta super admin: credenciais pelo ambiente (ESTANTE_ADMIN_USER /
  // ESTANTE_ADMIN_PASSWORD / [ESTANTE_ADMIN_EMAIL]). Só na versão com login.
  await bootstrapAdmin();
  if (authEnabled && !process.env.ESTANTE_ADMIN_USER) {
    console.log(
      '🔐 Login ativo. Defina ESTANTE_ADMIN_USER e ESTANTE_ADMIN_PASSWORD (Render → Environment) para criar o super admin.'
    );
  }
  app.listen(PORT, () => {
    console.log(`📚 Estante API rodando em http://localhost:${PORT}`);
  });
}

main();