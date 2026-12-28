# MultiDelivery

Sistema de delivery para vários estabelecimentos: o dono da plataforma
cadastra as lojas e planos, cada loja gerencia o próprio cardápio e
pedidos, e o cliente pede pelo cardápio online da loja.

## Telas

| Arquivo | Quem usa | O que faz |
|---|---|---|
| `index.html` | Super Admin (dono da plataforma) | Estabelecimentos, planos, bloqueio e links de cada loja |
| `admin.html?est=<id>` | Proprietário da loja | Pedidos em tempo real, cardápio, categorias, cupons, promoções, entregadores e configurações |
| `cliente.html?est=<id>` | Cliente | Cardápio, carrinho, cupom, checkout com localização/frete, montador de pizza/hambúrguer e acompanhamento do pedido |

## Estrutura

```
index.html          Super Admin
admin.html          Painel da loja
cliente.html        Cardápio do cliente
css/                super-admin.css · admin.css · cliente.css
js/                 super-admin.js · admin.js · cliente.js · firebase-config.js
firestore.rules     Regras do banco
storage.rules       Regras do Storage (se ativar o plano Blaze)
```

## Como funciona

- HTML + Tailwind (CDN), sem etapa de build: é só publicar os arquivos
  (GitHub Pages, Netlify ou Firebase Hosting — ver `firebase.json`).
- Backend no Firebase: Authentication (login) e Firestore (dados e
  fotos dos produtos, comprimidas no aparelho).
- Configuração única do Firebase em `js/firebase-config.js`.
- Dados por loja em coleções `produtos_<id>`, `categorias_<id>`,
  `pedidos_<id>`, `cupons_<id>`, `promocoes_<id>` e `entregadores_<id>`.

## Segurança

Ver [SEGURANCA.md](SEGURANCA.md): como definir o Super Admin e publicar
as regras do Firestore/Storage (`firestore.rules`, `storage.rules`).

Desenvolvido por Dan Amorim.
