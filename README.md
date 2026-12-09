# Portaria — acesso por reconhecimento facial

Sistema de reconhecimento facial com tema de portaria: o morador cadastrado olha para a câmera e a porta abre; um rosto não reconhecido mantém a porta fechada e oferece o cadastro.

Baseado no projeto [letambani/reconhecimentofacial](https://github.com/letambani/reconhecimentofacial), reescrito para cumprir as exigências do trabalho e publicar no Vercel.

## Objetivo

- **Cadastrar** uma pessoa informando apenas o **nome** e capturando as amostras do rosto necessárias ao reconhecimento.
- **Reconhecer** o rosto em tempo real e mostrar o nome correspondente (a porta abre).
- **Informar quando o rosto não é reconhecido** (a porta fecha) e oferecer a opção de fazer um novo cadastro.

## Tecnologias

| Parte | Tecnologia |
| --- | --- |
| Interface | React 18 + TypeScript, CSS próprio |
| Build | Vite 5 |
| Reconhecimento | [@vladmandic/face-api](https://github.com/vladmandic/face-api) (fork mantido do face-api.js, sobre TensorFlow.js): SSD MobileNet v1 para detectar, 68 pontos faciais e descritor de 128 dimensões |
| Armazenamento | IndexedDB do navegador (`idb-keyval`) |
| Testes | Vitest |
| Hospedagem | Vercel (site estático) |

## Como funciona

1. Os modelos (`public/models`, ~12 MB) são baixados uma vez e ficam em cache.
2. No cadastro, o sistema captura 5 amostras guiadas (de frente, levemente para os lados, queixo para cima). Recusa amostras com mais de um rosto, rosto pequeno, pouca luz, amostras repetidas ou de outra pessoa.
3. Cada amostra vira um vetor de 128 números. **Só o nome e esses vetores são salvos**, no próprio navegador. Nenhuma foto é guardada nem enviada para servidor.
4. Na portaria, o rosto é comparado com as amostras de cada morador pela distância euclidiana. A porta abre só se:
   - a distância até o morador mais próximo estiver abaixo do limiar (padrão 0,50), **e**
   - o segundo morador mais próximo estiver pelo menos 0,06 mais longe (evita confundir pessoas parecidas).
5. A decisão precisa se repetir em 3 leituras seguidas (~0,75 s) para a porta não ficar piscando. Sem ninguém em frente, a porta fecha sozinha após 4 s.

### Melhorias em relação ao projeto base

- Removidas as fotos de pessoas versionadas no repositório e no build.
- Removidos os campos de observações, tatuagens e cicatrizes: o cadastro pede só o nome.
- Cadastros persistem entre visitas (antes eram perdidos ao recarregar).
- Várias amostras por pessoa e regra de margem: menos falsos positivos.
- Confiança exibida com a distância real, sem porcentagem inflada.
- Reconhecimento ao vivo, aviso de possível cadastro duplicado, exclusão de cadastros, exportação/importação sem fotos e ajuste do limiar.
- Configuração para Vercel (o original era fixo para GitHub Pages) e dependências reduzidas de ~70 para 4.

## Instalação e uso local

Requisitos: Node.js 18+ e um navegador com câmera.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes da regra de reconhecimento
npm run build      # gera dist/
```

A câmera só funciona em `localhost` ou HTTPS.

## Publicar no Vercel

Opção 1: importe o repositório em vercel.com → *Add New Project*. O `vercel.json` já define o build (`npm run build`, saída `dist`).

Opção 2, pela CLI:

```bash
npx vercel          # preview
npx vercel --prod   # produção
```

## Uso

1. **Cadastrar morador**: digite o nome, clique em *Iniciar captura* e siga as instruções embaixo da câmera (ou envie fotos). Marque a autorização e salve.
2. **Portaria**: fique em frente à câmera. Reconhecido: *Acesso liberado* com o nome, porta aberta. Não reconhecido: *Acesso negado*, porta fechada, e o botão *Cadastrar esta pessoa*, que já aproveita o rosto capturado como primeira amostra.
3. **Moradores**: lista, exclusão, exportar/importar e ajustes do reconhecimento.

## Privacidade

- Teste apenas com participantes que autorizaram o uso da própria imagem.
- Não publique fotos nem arquivos exportados (`moradores-*.json`) no repositório. O `.gitignore` já bloqueia imagens e exportações.
- Os dados ficam no navegador de quem cadastrou; *Moradores → Apagar tudo* remove tudo.
