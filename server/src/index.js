import { createApp } from './app.js';

const app = createApp();

const PORT = Number(process.env.PORT) || 3600;
app.listen(PORT, () => {
  console.log(`📚 Estante API rodando em http://localhost:${PORT}`);
});