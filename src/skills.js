// Tudo o que o Ricardo sabe fazer: aparece no ecrã da direita da secretária (clica em cada uma para saber mais) e no
// ficheiro Competências.txt do computador. Para juntar uma: nome, o que é para ti, três coisas que fazes com ela e, se for
// uma tecnologia, um pedaço de código.
const skill = (name, about, does, code) => ({ name, about, does, code });

export const SKILLS = [
  {
    group: 'Interfaces',
    items: [
      skill('JavaScript', 'A linguagem da web, no browser e no servidor.', ['Interfaces que reagem a cada gesto', 'Servidores e APIs com Node.js', 'Animação e gráficos em tempo real'],
        "const soma = pedidos\n  .filter(p => p.pago)\n  .reduce((t, p) => t + p.valor, 0);"),
      skill('TypeScript', 'JavaScript com tipos: muitos erros aparecem antes de o programa correr.', ['Projetos que vão crescer', 'Contratos entre servidor e interface', 'Código que se lê meses depois'],
        "type Pedido = {\n  id: string;\n  valor: number;\n  estado: 'novo' | 'pago';\n};"),
      skill('React', 'Para interfaces feitas de peças que se juntam. Este escritório corre dentro de uma aplicação React.', ['Aplicações web completas', 'Painéis com dados ao vivo', 'Componentes que se reutilizam'],
        "function Contador() {\n  const [n, setN] = useState(0);\n  return (\n    <button onClick={() => setN(n + 1)}>\n      {n} cliques\n    </button>\n  );\n}"),
      skill('Next.js', 'React com servidor incluído: páginas que abrem depressa e que os motores de busca leem.', ['Sites e lojas online', 'Plataformas com contas', 'Interface e API no mesmo projeto'],
        "export default async function Page() {\n  const artigos = await lista();\n  return <Loja artigos={artigos} />;\n}"),
      skill('HTML', 'A estrutura de tudo o que se vê numa página. Bem feita, serve todos, incluindo leitores de ecrã.', ['Páginas acessíveis', 'Conteúdo que se encontra na pesquisa', 'Formulários claros'],
        "<nav aria-label=\"Principal\">\n  <a href=\"/projetos\">Projetos</a>\n  <a href=\"/contacto\">Contacto</a>\n</nav>"),
      skill('CSS', 'O desenho da página: espaço, cor, letra e movimento.', ['Páginas para qualquer ecrã', 'Animações leves', 'Sistemas de estilos'],
        ".grelha {\n  display: grid;\n  gap: 24px;\n  grid-template-columns:\n    repeat(auto-fit, minmax(240px, 1fr));\n}"),
      skill('Tailwind', 'CSS escrito junto da peça a que pertence. Rápido de fazer e fácil de manter igual.', ['Protótipos rápidos', 'Interfaces coerentes', 'Temas claro e escuro'],
        "<button className=\"rounded-lg px-4 py-2\n  bg-sky-600 text-white\n  hover:bg-sky-500\">\n  Guardar\n</button>"),
      skill('Figma', 'Onde os ecrãs se desenham e se discutem antes de haver código.', ['Esboços e protótipos', 'Componentes e estilos', 'Medidas prontas a programar'])
    ]
  },
  {
    group: '3D',
    items: [
      skill('Three.js', '3D no browser. A sala, a cidade e os braços robóticos deste escritório são feitos com ele.', ['Cenas para passear', 'Produtos que se veem de todos os lados', 'Modelos feitos por código'],
        "const sala = new THREE.Scene();\nsala.add(new THREE.Mesh(\n  new THREE.BoxGeometry(1, 1, 1),\n  metal\n));"),
      skill('WebGL', 'Falar diretamente com a placa gráfica. Os scans com que esta sala se forma são shaders escritos à mão.', ['Shaders próprios', 'Milhares de objetos sem engasgar', 'Efeitos de luz e água'],
        "void main() {\n  float luz = max(dot(n, sol), 0.0);\n  cor = vec4(base * luz, 1.0);\n}")
    ]
  },
  {
    group: 'Servidor',
    items: [
      skill('Node.js', 'JavaScript do lado do servidor, bom para muitas ligações ao mesmo tempo.', ['APIs e serviços', 'Tarefas agendadas', 'Dados em tempo real'],
        "app.get('/pedidos/:id', async (q, r) => {\n  const p = await bd.pedido(q.params.id);\n  p ? r.json(p) : r.sendStatus(404);\n});"),
      skill('Python', 'Direta e com biblioteca para quase tudo, do tratamento de dados à IA.', ['Automação de tarefas', 'Tratamento de dados', 'Ligação a modelos de IA'],
        "vendas = [l for l in linhas if l.pago]\ntotal = sum(v.valor for v in vendas)\nprint(f'{total:.2f} €')"),
      skill('Java', 'Programação orientada a objetos com regras claras, para sistemas que têm de durar.', ['Aplicações de gestão', 'Serviços de servidor', 'Estruturas de dados'],
        "public record Cliente(\n    long id, String nome) {}\n\nclientes.stream()\n    .map(Cliente::nome).toList();"),
      skill('C', 'O mais perto da máquina: memória, ponteiros e o porquê de as coisas serem rápidas.', ['Algoritmos ao pormenor', 'Programação de sistemas', 'Perceber o que se passa por baixo'],
        "int procura(const int *v, int n, int x) {\n  int a = 0, b = n - 1;\n  while (a <= b) {\n    int m = a + (b - a) / 2;\n    if (v[m] == x) return m;\n    if (v[m] < x) a = m + 1;\n    else b = m - 1;\n  }\n  return -1;\n}"),
      skill('C#', 'Tipos fortes e boas ferramentas, para aplicações de empresa.', ['Aplicações de computador', 'Serviços e APIs', 'Lógica de negócio'],
        "var porPagar = faturas\n  .Where(f => !f.Paga)\n  .OrderBy(f => f.Prazo)\n  .ToList();"),
      skill('REST APIs', 'A forma como os programas falam uns com os outros. Desenho-as para serem óbvias de usar.', ['Ligar sistemas que já existem', 'Servir a web e o telemóvel', 'Acessos com permissões'],
        "POST /encomendas\n{ \"cliente\": 42, \"artigos\": [7, 9] }\n\n201 Created\n{ \"id\": 1036, \"estado\": \"nova\" }")
    ]
  },
  {
    group: 'Dados',
    items: [
      skill('SQL', 'Perguntar aos dados a coisa certa, e obter a resposta depressa.', ['Consultas e relatórios', 'Índices onde fazem falta', 'Modelos sem dados repetidos'],
        "SELECT c.nome, SUM(e.total) AS total\nFROM clientes c\nJOIN encomendas e ON e.cliente = c.id\nGROUP BY c.nome\nORDER BY total DESC;"),
      skill('PostgreSQL', 'Uma base de dados sólida, aberta e completa, que cresce com o projeto.', ['Desenhar o modelo de dados', 'Transações que não falham a meio', 'Cópias e reposição'],
        "CREATE TABLE faturas (\n  id      bigserial PRIMARY KEY,\n  cliente bigint REFERENCES clientes,\n  total   numeric(10, 2) NOT NULL\n);"),
      skill('MongoDB', 'Documentos em vez de tabelas, para dados que mudam de forma.', ['Catálogos e conteúdos', 'Registos e eventos', 'Protótipos que evoluem'],
        "db.artigos.find({\n  preco: { $lt: 50 },\n  etiquetas: 'novo'\n}).sort({ data: -1 })")
    ]
  },
  {
    group: 'Sistemas',
    items: [
      skill('Docker', 'O programa e tudo aquilo de que precisa na mesma caixa: corre igual em todo o lado.', ['Ambientes iguais para todos', 'Publicação sem surpresas', 'Vários serviços juntos'],
        "FROM node:22-alpine\nWORKDIR /app\nCOPY . .\nRUN npm ci --omit=dev\nCMD [\"node\", \"servidor.js\"]"),
      skill('Linux', 'O sistema onde quase tudo isto acaba por correr.', ['Servidores do zero', 'Scripts que poupam trabalho', 'Diagnosticar o que está lento'],
        "journalctl -u site --since today |\n  grep -i erro |\n  sort | uniq -c | sort -rn"),
      skill('Git', 'A história do projeto: quem mudou o quê, e como voltar atrás.', ['Trabalho em equipa', 'Revisão de código', 'Versões que se podem repor'],
        "git switch -c pagamentos\ngit commit -m \"Aceita cartao\"\ngit push -u origin pagamentos"),
      skill('GitHub', 'Onde o código vive, é revisto e se publica sozinho quando os testes passam.', ['Revisões antes de juntar código', 'Testes a cada alteração', 'Publicação automática'],
        "on: push\njobs:\n  testes:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci && npm test")
    ]
  },
  {
    group: 'Ferramentas de IA',
    items: [
      skill('Claude', 'Para textos longos, código e problemas com muitas partes: dou-lhe o contexto e discuto as opções.', ['Planear antes de programar', 'Rever código e textos', 'Ligar o modelo a programas meus']),
      skill('Claude Code', 'O Claude dentro do projeto: lê os ficheiros, muda o código e corre os testes. Eu decido e confirmo.', ['Funcionalidades de ponta a ponta', 'Procurar a causa de um erro', 'Mudanças em muitos ficheiros'],
        "cd loja\nclaude \"descobre porque falha\n  o teste do pagamento\""),
      skill('ChatGPT', 'Respostas rápidas, ideias, imagens e um segundo ponto de vista.', ['Explorar uma ideia em minutos', 'Resumir e traduzir', 'Assistentes para uma tarefa']),
      skill('Gemini', 'Útil com documentos grandes, imagens e o que já vive no Google.', ['Ler documentos extensos', 'Perguntas sobre imagens e vídeo', 'Trabalho com Docs e Sheets']),
      skill('GitHub Copilot', 'Sugestões no editor enquanto escrevo, para gastar menos tempo no que é repetitivo.', ['Completar código', 'Escrever testes', 'Explicar código de outros']),
      skill('Prompts e agentes', 'Pedir bem é metade do trabalho: contexto, exemplos, limites e forma de verificar.', ['Instruções que dão o mesmo resultado', 'Agentes que usam ferramentas', 'Medir as respostas antes de confiar'])
    ]
  },
  {
    group: 'IA e automação',
    items: [
      skill('Automação de processos', 'Pego nas tarefas que se repetem todos os dias e ponho-as a correr sozinhas.', ['Mapear os passos como são hoje', 'Ligar os programas uns aos outros', 'Avisar alguém só quando é preciso decidir']),
      skill('Assistentes com IA', 'Assistentes que respondem com a informação da própria empresa, e que dizem quando não sabem.', ['Escolher o que o assistente pode ver', 'Testar com perguntas reais', 'Passar a conversa a uma pessoa']),
      skill('Leitura de documentos', 'Faturas, contratos e formulários lidos e resumidos sem os copiar à mão.', ['Tirar os campos que interessam', 'Confirmar o que ficou em dúvida', 'Guardar tudo pesquisável']),
      skill('Relatórios automáticos', 'Os números certos, à hora certa, na caixa de correio de quem precisa deles.', ['Juntar dados de vários sítios', 'Gráficos que se leem num minuto', 'Avisos quando algo sai do normal'])
    ]
  },
  {
    group: 'Segurança',
    items: [
      skill('Testes de segurança', 'Procurar as falhas antes que outra pessoa as encontre.', ['Rever acessos, formulários e APIs', 'Explicar cada falha e o risco que traz', 'Voltar a testar depois de corrigir']),
      skill('Proteção de sistemas', 'Segurança pensada desde o início, e não colada no fim.', ['Contas, permissões e segundo fator', 'Dados cifrados e segredos fora do código', 'Atualizações em dia']),
      skill('Cópias de segurança', 'Uma cópia só conta depois de se ter conseguido repor.', ['Cópias automáticas noutro local', 'Ensaios de reposição', 'Um plano para o dia mau'])
    ]
  },
  {
    group: 'Produto',
    items: [
      skill('Software à medida', 'Programas feitos para a forma como cada organização trabalha.', ['Perceber o processo antes de programar', 'Entregar por partes que já se usam', 'Manter e melhorar depois']),
      skill('Sites e lojas online', 'Páginas rápidas, fáceis de encontrar e simples de atualizar.', ['Catálogo, carrinho e pagamentos', 'Pesquisa e velocidade', 'Conteúdo que o dono edita']),
      skill('Apps mobile', 'A mesma ideia no bolso, pensada para o polegar.', ['Ecrãs pequenos e uma mão', 'Funcionar com pouca rede', 'Ligação à mesma API da web']),
      skill('Painéis e dashboards', 'O estado de um negócio num ecrã.', ['Escolher os números que contam', 'Gráficos honestos', 'Filtros que respondem logo']),
      skill('Design de interfaces', 'Decidir o que mostrar, o que esconder e o que fazer a seguir.', ['Esboços para experimentar cedo', 'Textos curtos e claros', 'Testar com quem vai usar']),
      skill('Desempenho e acessibilidade', 'Rápido em qualquer computador e utilizável por toda a gente.', ['Medir antes de mexer', 'Carregar só o que faz falta', 'Teclado, contraste e leitores de ecrã'])
    ]
  }
];

export const allSkills = SKILLS.flatMap(({ group, items }) => items.map(s => ({ ...s, group })));

// O que o Ricardo estudou: o ecrã da esquerda, com as matérias do plano de estudos da UAlg. (demo: a animação que explica
// cada uma, em holo/studies.js; with: com que se faz; gap: começa aqui outro grupo.)
export const STUDIES = [
  { name: 'Análise Matemática', demo: 'taylor', about: 'Limites, derivadas, integrais e séries. Aqui, um seno construído só com potências de x: cada parcela acerta mais um pouco da curva.', with: 'Séries de Taylor' },
  { name: 'Álgebra Linear', demo: 'linear', about: 'Matrizes, espaços e transformações. É a conta por trás do 3D e da inteligência artificial.', with: 'Vetores próprios' },
  { name: 'Análise Numérica', demo: 'newton', about: 'Quando não há fórmula, aproxima-se. O método de Newton segue a tangente e quase duplica os algarismos certos a cada passo.', with: 'Método de Newton' },
  { name: 'Probabilidades e Estatística', demo: 'galton', about: 'Uma bola é imprevisível; cento e cinquenta desenham sempre a mesma curva, a normal.', with: 'Distribuição normal' },
  { name: 'Física', demo: 'chaos', about: 'Forças, energia e movimento em equações. Estes dois pêndulos seguem a mesma lei, e uma diferença mínima separa-os.', with: 'Equações diferenciais' },
  { name: 'Lógica e Computação', demo: 'automaton', about: 'O que pode uma máquina decidir? Esta só tem três estados e reconhece qualquer múltiplo de três escrito em binário.', with: 'Autómatos' },
  { name: 'Programação', demo: 'calls', gap: true, about: 'Imperativa e orientada por objetos, em laboratório e em projeto. Uma função que se chama a si própria resolve um problema mais pequeno.', with: 'C, Java, Python' },
  { name: 'Algoritmos e Estruturas de Dados', demo: 'tree', about: 'Escolher a estrutura certa antes de escrever a primeira linha. Nesta árvore, encontrar um número custa quatro passos em vez de quinze.', with: 'C, Java' },
  { name: 'Compiladores', demo: 'compiler', about: 'Como o código que escrevemos chega ao processador: separar as palavras, perceber a frase e traduzi-la em instruções.', with: 'Análise e geração de código' },
  { name: 'Computação Gráfica', demo: 'render', about: 'Tudo o que se vê nesta sala começa assim: pontos ligados em faces, rodados por matrizes e iluminados.', with: 'WebGL, Three.js' },
  { name: 'Inteligência Artificial', demo: 'learn', about: 'Esta rede está mesmo a aprender agora, no teu computador: erra, mede o erro e corrige cada ligação.', with: 'Redes neuronais' },
  { name: 'Arquitetura de Computadores', demo: 'adder', gap: true, about: 'Dos bits ao processador. Somar é uma fila de circuitos iguais que passam o transporte ao vizinho.', with: 'Sistemas digitais' },
  { name: 'Sistemas Operativos', demo: 'cpu', about: 'Um processador e muitos programas à espera de vez. O sistema operativo dá a cada um a sua fatia de tempo.', with: 'Linux, C' },
  { name: 'Redes de Computadores', demo: 'net', about: 'O que acontece entre um clique e uma página aberta: o endereço, a ligação, o pedido e a resposta.', with: 'TCP/IP, DNS, HTTP' },
  { name: 'Sistemas Paralelos e Distribuídos', demo: 'parallel', about: 'Dividir um trabalho por vários processadores e juntar o resultado sem perder o que se ganhou.', with: 'Concorrência' },
  { name: 'Bases de Dados', demo: 'tables', gap: true, about: 'Guardar cada coisa uma só vez e saber perguntar por ela. Uma chave liga as tabelas; a consulta junta-as.', with: 'SQL, PostgreSQL' },
  { name: 'Engenharia de Software', demo: 'board', about: 'Projetos em equipa do início ao fim: análise, arquitetura, código e entrega. O que não passa nos testes volta atrás.', with: 'Git, testes' }
];
