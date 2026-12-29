# Portfolio de Ricardo Aleluia

**[ricardoaleluia.com](https://ricardoaleluia.com)** · Português e inglês · [English below](#in-english)

O meu portfolio é um escritório em 3D, no browser. Anda-se por ele à vontade, e cada objeto mostra uma parte do meu trabalho.

À entrada, o ecrã divide-se em dois:

- **My info** (`/#info`): a versão simples, uma página com quem sou, o que faço e os contactos. Abre logo, sem carregar nada do 3D.
- **Aleluia Labs** (`/#labs`): o escritório em 3D. Só começa a carregar quando se escolhe.

![O escritório: bancada com braços robóticos, robô-guia, núcleo e secretária](docs/sala.webp)

## O que há na sala

| Objeto | Para que serve |
| --- | --- |
| Computador | Um ambiente de trabalho que funciona, com os meus projetos, o que estudei e o que sei fazer |
| Mesa de projetos | A sala inteira em miniatura e um quadro que explica cada projeto |
| Braços robóticos | Montam peças sem parar e desmontam-se para mostrar o interior |
| Televisão | Dois filmes: quem sou e o que é a [Lusora](https://lusora.pt) |
| Estante | As três áreas em que trabalho |
| Núcleo e servidores | Como nasce um projeto, passo a passo, e o que corre por trás |
| Robô-guia | Dá a volta à sala e explica cada parte |
| Varanda e telescópio | Manhattan à noite, com trânsito, semáforos, pessoas e a Lua |
| Espada | Corta e parte quase tudo. A tecla C arranja |

![A mesa de projetos, com a sala em miniatura e Manhattan ao fundo](docs/mesa-de-projetos.webp)

## Controlos

| Tecla | O que faz |
| --- | --- |
| `W` `A` `S` `D` ou setas | Andar |
| `Shift` | Agachar |
| Rato e clique | Olhar e usar o que está na mira |
| `E` ou `Espaço` | Levantar da cadeira ou do sofá |
| `Esc` | Soltar o rato |
| `M` | Ligar e desligar o som |
| Com a espada | Botão esquerdo corta, direito espeta, `G` guarda, `C` arranja tudo |
| No telescópio | `1` a `9` ou `Tab` mudam de lente |

No telemóvel, a sala vê-se com ele deitado e há dois joysticks: o polegar esquerdo anda, o direito olha à volta e um toque usa as coisas. Dois dedos aproximam os ecrãs e os planos.

## Como é feito

- **Modelação em código.** A sala, a mobília e os robôs são construídos peça a peça em JavaScript, com texturas de materiais reais.
- **Cidade a partir de dados reais.** Os edifícios e as ruas vêm do OpenStreetMap.
- **Cortes a sério.** A malha 3D divide-se onde a espada passa. O interior tem a textura do material e os pedaços caem com física.
- **Sem soluços.** Shaders, texturas, sons e ecrãs são preparados durante o carregamento, para nada parar depois de entrar.
- **Cada máquina com o que aguenta.** O site vê que placa gráfica e quanta memória tem e escolhe um de quatro níveis. Num PC bom não se tira nada; nos portáteis e nos telemóveis há menos reflexos, nos telemóveis texturas mais pequenas, e nos mais fracos metade disso. Se a sala não abrir, tenta o nível abaixo. `?qualidade=alta`, `media`, `baixa` ou `minima` no endereço escolhe à mão, e `?qualidade=auto` volta ao automático.
- **Duas línguas.** O texto está em português no código, e o inglês num só dicionário.

| Tecnologia | Uso |
| --- | --- |
| React 19 | Interface e estado da página |
| three.js e GLSL | A sala, a cidade, os vidros, a água e os hologramas |
| Rapier | Física do que cai |
| Web Audio | Som que vem de cada objeto |
| Vite | Desenvolvimento e compilação |
| Cloudflare Workers | Alojamento |

## Correr no teu computador

Precisas do [Node.js](https://nodejs.org) e de um browser com WebGL 2.

```bash
git clone https://github.com/RicardoAleluia/Portfolio.git
cd Portfolio
npm install
npm run dev      # desenvolvimento
npm run build    # gera a versão final em dist/
npm run preview  # mostra a versão final
```

`npm run deploy` publica na minha conta da Cloudflare. Para usares a tua, muda o nome e os domínios em `wrangler.jsonc`.

## Onde está cada coisa

| Caminho | Conteúdo |
| --- | --- |
| `src/content.js` | Perfil, projetos e contactos |
| `src/skills.js`, `src/areas.js` | Competências, disciplinas e áreas de trabalho |
| `src/i18n/en.js` | O inglês de todos os textos |
| `src/Home.jsx`, `Info.jsx` | A entrada dividida em dois e a página My info |
| `src/holo/office.js` | Monta a sala; cada objeto tem o seu ficheiro em `src/holo/` |
| `src/holo/city.js` | A cidade |
| `src/lib/tier.js` | Decide o nível de qualidade |
| `src/holo/wreck.js`, `slice.js`, `physics.js` | Cortes, pedaços e física |
| `src/pc/` | As aplicações do computador |
| `tools/` | Preparação dos dados da cidade, do modelo da mão e das texturas dos telemóveis; desenho da rede neuronal do My info |
| `worker/` | O que corre na Cloudflare |

Um projeto que ainda tenha `[preencher]` não aparece na versão final. Um texto mudado em português precisa do seu inglês em `src/i18n/en.js`; sem ele, aparece em português nas duas línguas. Uma textura nova ou mudada precisa da sua versão pequena: `python tools/build-small.py` (com o Pillow).

## Créditos

- Mapa da cidade: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL)
- Lua: NASA's Scientific Visualization Studio
- Texturas: [Poly Haven](https://polyhaven.com) e [ambientCG](https://ambientcg.com) (CC0)
- Modelo da mão: Dan Ulrich, Blender Studio Human Base Meshes (CC0)
- Música: FreePD (CC0). Sons: archive.org (CC0)
- Excertos de vídeo: [Mixkit](https://mixkit.co)
- Física: [Rapier](https://rapier.rs) (Apache-2.0)

## In English

My portfolio is a 3D office that runs in the browser. You walk around it freely, and each object shows a part of my work: a working computer, a project table with the whole room in miniature, robotic arms that come apart, a guide robot, and a balcony over Manhattan built from OpenStreetMap data. There is also a sword that really cuts things; `C` puts them back together.

The site opens on a screen split in two. **My info** (`/#info`) is a plain page with who I am, what I do and how to reach me, and loads nothing of the 3D. **Aleluia Labs** (`/#labs`) is the office, which only starts loading once it is chosen.

The room, the furniture and the robots are modelled in code with three.js, with React for the interface and Rapier for the physics. The site is in Portuguese and English; the first screen has the switch.

To run it, use `npm install` and `npm run dev`. Move with `W` `A` `S` `D`, look with the mouse and click to use things. On a phone, held sideways, there are two sticks: the left thumb walks, the right one looks around and a tap uses things.

The site picks one of four quality levels from the graphics card and the memory, and tries the one below if the room doesn't open. A good PC loses nothing; `?qualidade=alta`, `media`, `baixa` or `minima` in the address chooses by hand, and `auto` goes back.

## Contacto

Ricardo Aleluia · [ricardo.aleluia@lusora.pt](mailto:ricardo.aleluia@lusora.pt) · [LinkedIn](https://www.linkedin.com/in/ricardo-aleluia-156ab72a1/)
