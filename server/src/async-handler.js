// Express 4 não encaminha promessas rejeitadas de handlers async para o
// middleware de erro — sem este invólucro, um `throw` dentro de uma rota
// async viraria unhandled rejection (e derrubaria o processo no Render).
export const ah =
  (fn) =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };