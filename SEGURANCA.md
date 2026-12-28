# Segurança do MultiDelivery

## O que foi corrigido

1. **Senha padrão do Super Admin removida.** Antes a tela inicial tinha um
   botão que criava o Super Admin com e-mail e senha escritos no código
   (repositório público = qualquer pessoa lia). O botão e a função saíram.
2. **Chave do imgbb removida.** As fotos dos produtos são comprimidas no
   aparelho (máx. 900px, JPEG) e salvas no próprio Firestore junto do
   produto, sem serviço externo, sem chave no código e sem plano pago
   (o Firebase Storage exige o plano Blaze; `storage.rules` fica pronta
   para se um dia ele for ativado).
3. **Regras do banco no repositório**: `firestore.rules` e `storage.rules`.
   Antes não havia como saber, pelo GitHub, se o banco estava protegido.
   O banco (projeto admin-5b03c) é **compartilhado com outro sistema**
   (coleções `lojas`, `mesas`, `areas_entrega`, `usuarios`...), então
   `firestore.rules` mantém as regras dos dois sistemas juntas —
   publicar só um lado quebra o outro.
4. **Configuração do Firebase centralizada** em `js/firebase-config.js`
   (estava repetida nas três telas). A `apiKey` ali só identifica o projeto;
   quem protege os dados são as regras + o login.

## Passos que só o dono faz (uma vez)

### 1. Trocar a senha antiga e revogar a chave exposta
- Se o Super Admin padrão chegou a ser criado, troque a senha dele no
  Firebase Console > Authentication (ou apague o usuário e crie outro).
- Apague/revogue a chave antiga do imgbb na conta do imgbb — ela ficou
  pública no histórico do GitHub.

### 2. Definir quem é Super Admin
No Firebase Console:
1. **Authentication > Users**: crie o usuário do dono (e-mail + senha forte).
2. **Firestore > Dados**: coleção `super_admin`, documento `config`,
   campo `admins` (array) com o e-mail do dono.
   Ex.: `admins: ["seu-email@exemplo.com"]`

É esse e-mail que entra na tela inicial (`index.html`).

### 3. Publicar as regras
- **Firestore > Regras**: cole o conteúdo de `firestore.rules` e publique.
- **Storage > Regras** (só se ativar o plano Blaze): cole `storage.rules` e publique.

Ou, com o Firebase CLI: `firebase deploy --only firestore:rules,storage`

## Como o acesso ficou

| Quem | Pode |
|---|---|
| Cliente (sem login) | Ver cardápio, categorias, promoções, cupons e configurações da loja; criar pedido; acompanhar o próprio pedido pelo ID; marcar o uso do cupom |
| Proprietário da loja | Tudo da própria loja: cardápio, pedidos, entregadores, cupons, promoções, configurações e fotos |
| Super Admin | Estabelecimentos, planos, bloqueio/desbloqueio e tudo das lojas |

Observações:
- A leitura pública de `estabelecimentos/{id}` expõe os campos da loja
  (nome, tipo, status, WhatsApp e e-mail do proprietário). Separar um
  documento público enxuto é uma melhoria futura.
- O acompanhamento do pedido é pelo ID: quem tiver o link/ID vê o pedido.
