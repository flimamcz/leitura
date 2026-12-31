// ==========================================================================
// Citações — uma por dia, configurável por categoria.
//
// A citação do dia é escolhida de forma determinista a partir da data local e
// da categoria escolhida nas configurações: cada categoria tem sua própria
// rotação (uma frase por dia, sem repetir até fechar a volta).
// ==========================================================================

// Categorias oferecidas na tela de perfil. O id "all" mistura tudo.
export const QUOTE_CATEGORIES = [
  { id: 'all', label: 'Todas' },
  { id: 'leitura', label: 'Sobre leitura' },
  { id: 'motivacional', label: 'Motivacionais' },
  { id: 'emotivas', label: 'Emotivas' },
  { id: 'sabedoria', label: 'Sabedoria' },
];

export const QUOTES = [
  { text: 'Um leitor vive mil vidas antes de morrer. Quem nunca lê vive apenas uma.', author: 'George R. R. Martin', category: 'leitura' },
  { text: 'Sempre imaginei que o Paraíso seja uma espécie de biblioteca.', author: 'Jorge Luis Borges', category: 'leitura' },
  { text: 'Nós lêmos para saber que não estamos sós.', author: 'C. S. Lewis', category: 'leitura' },
  { text: 'Um país se faz com homens e livros.', author: 'Monteiro Lobato', category: 'leitura' },
  { text: 'Quanto mais você lê, mais coisas você sabe. Quanto mais você aprende, mais longe você chega.', author: 'Dr. Seuss', category: 'leitura' },
  { text: 'Livros são sonhos que você segura nas mãos.', author: 'Neil Gaiman', category: 'leitura' },
  { text: 'Livros são uma magia unicamente portátil.', author: 'Stephen King', category: 'leitura' },
  { text: 'Os livros são os amigos mais silenciosos e constantes; os conselheiros mais sábios e acessíveis; e os professores mais pacientes.', author: 'Charles W. Eliot', category: 'leitura' },
  { text: 'Alguns livros devem ser saboreados, outros engolidos, e uns poucos mastigados e digeridos.', author: 'Francis Bacon', category: 'leitura' },
  { text: 'O homem que não lê bons livros não tem vantagem sobre o que não sabe ler.', author: 'Mark Twain', category: 'leitura' },
  { text: 'Um livro é um jardim que se planta e se cultiva para dentro da gente.', author: 'Francisco Altimiras', category: 'leitura' },
  { text: 'É impossível viver sem livros.', author: 'Thomas Jefferson', category: 'leitura' },
  { text: 'Um livro, uma caneta, uma criança e um professor podem mudar o mundo.', author: 'Malala Yousafzai', category: 'leitura' },
  { text: 'A leitura é à mente o que o exercício é ao corpo.', author: 'Joseph Addison', category: 'leitura' },
  { text: 'Você não precisa queimar livros para destruir uma cultura. Basta fazer as pessoas pararem de lê-los.', author: 'Ray Bradbury', category: 'leitura' },
  { text: 'A educação é a arma mais poderosa que você pode usar para mudar o mundo.', author: 'Nelson Mandela', category: 'motivacional' },
  { text: 'Nunca, nunca, nunca desista.', author: 'Winston Churchill', category: 'motivacional' },
  { text: 'O único modo de fazer um trabalho magnífico é amar o que você faz.', author: 'Steve Jobs', category: 'motivacional' },
  { text: 'Não é a montanha que conquistamos, é a nós mesmos.', author: 'Edmund Hillary', category: 'motivacional' },
  { text: 'Nossa maior glória não é nunca cair, mas nos levantarmos sempre que caímos.', author: 'Confúcio', category: 'motivacional' },
  { text: 'A jornada de mil milhas começa com um único passo.', author: 'Lao Tsé', category: 'motivacional' },
  { text: 'Eu já perdi mais de 9 mil arremessos na minha carreira. Eu falhei repetidas vezes na minha vida. E foi por isso que eu venci.', author: 'Michael Jordan', category: 'motivacional' },
  { text: 'Todos os nossos sonhos podem se realizar se tivermos a coragem de persegui-los.', author: 'Walt Disney', category: 'motivacional' },
  { text: 'A imaginação é mais importante que o conhecimento.', author: 'Albert Einstein', category: 'sabedoria' },
  { text: 'Só sei que nada sei.', author: 'Sócrates', category: 'sabedoria' },
  { text: 'A simplicidade é a sofisticação máxima.', author: 'Leonardo da Vinci', category: 'sabedoria' },
  { text: 'Não há nada na vida que deva ser temido; apenas compreendido. É o momento de compreender mais, para temer menos.', author: 'Marie Curie', category: 'sabedoria' },
  { text: 'Inteligência mais caráter: esse é o objetivo da verdadeira educação.', author: 'Martin Luther King', category: 'sabedoria' },
  { text: 'O essencial é invisível aos olhos.', author: 'Antoine de Saint-Exupéry', category: 'emotivas' },
  { text: 'As pessoas esquecerão o que você disse, esquecerão o que você fez, mas nunca esquecerão como você as fez sentir.', author: 'Maya Angelou', category: 'emotivas' },
  { text: 'As coisas mais belas do mundo não podem ser vistas ou tocadas; precisam ser sentidas no coração.', author: 'Helen Keller', category: 'emotivas' },
  { text: 'É melhor ter amado e perdido do que nunca ter amado.', author: 'Alfred Tennyson', category: 'emotivas' },
  { text: 'Em três palavras resumo tudo o que aprendi sobre a vida: ela continua.', author: 'Robert Frost', category: 'emotivas' },
];

// Número do dia (UTC) a partir da data local — dias consecutivos dão índices
// consecutivos, então a rotação avança uma frase por dia.
function dayNumber(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

// Citação do dia para uma categoria ('all' mistura todas). Determinística:
// mesma data + mesma categoria sempre devolvem a mesma frase.
export function quoteOfDay(date = new Date(), category = 'all') {
  const pool =
    category && category !== 'all'
      ? QUOTES.filter((q) => q.category === category)
      : QUOTES;
  const list = pool.length > 0 ? pool : QUOTES;
  const n = dayNumber(date);
  return list[((n % list.length) + list.length) % list.length];
}
