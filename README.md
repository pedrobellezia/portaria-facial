# Portaria Facial

A **Portaria Facial** é um sistema de reconhecimento facial com tema de portaria. A porta fica aberta e fecha quando aparece um rosto não reconhecido em frente à câmera, oferecendo a opção de cadastrar a pessoa.

Acesse em: https://portaria-facial.vercel.app

---

## Funcionalidades

- Cadastro de pessoas pedindo apenas o **nome** e 5 amostras do rosto.
- Reconhecimento em tempo real pela câmera, mostrando o nome de quem foi reconhecido.
- Aviso de rosto não reconhecido, com botão para fazer um novo cadastro.
- Área do moderador para ver e excluir moradores.

---

## Tecnologias Utilizadas

- **Linguagem:** TypeScript
- **Framework:** React + Vite
- **Reconhecimento facial:** [@vladmandic/face-api](https://github.com/vladmandic/face-api)
- **Armazenamento:** IndexedDB (no próprio navegador)
- **Testes:** Vitest
- **Deploy:** Vercel

---

## Instalação e Execução

1. **Instale as dependências**:

   ```bash
   npm install
   ```

2. **Inicie o servidor de desenvolvimento**:

   ```bash
   npm run dev
   ```

3. **Rode os testes**:

   ```bash
   npm test
   ```

4. **Gere o build de produção**:

   ```bash
   npm run build
   ```

> [!NOTE]
> A câmera só funciona em `localhost` ou em HTTPS.

---

## Como Usar

1. Na aba **Cadastrar morador**, digite o nome, clique em **Iniciar captura** e siga as poses pedidas na tela.
2. Na aba **Portaria**, fique em frente à câmera. Se o rosto for reconhecido, o nome aparece e a porta continua aberta. Se não for, a porta fecha e aparece o botão **Cadastrar esta pessoa**.
3. Na aba **Moradores**, o moderador entra com login e pode excluir cadastros e ajustar o rigor do reconhecimento.

> [!NOTE]
> Existe apenas um moderador e não é possível cadastrar outros.
>
> - **E-mail:** `admin@gmail.com`
> - **Senha:** `admin`

---

## Privacidade

Nenhuma foto é salva. O sistema guarda apenas o nome e os vetores numéricos do rosto, no navegador de quem fez o cadastro.

> [!NOTE]
> Use apenas imagens de pessoas que autorizaram o uso e não envie fotos para o repositório.
