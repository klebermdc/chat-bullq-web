# Especificação — Módulo Grupos VIP no Sendtur (Evolution API)

> **Contexto para o Claude Code:** este documento especifica um novo módulo do Sendtur para criar, encher e operar **grupos de ofertas no WhatsApp** (estilo "Grupo VIP"/SendFlow), usando a **Evolution API** (conexão por QR Code, engine Baileys) como transporte. O Sendtur é composto por `klebermdc/chat-bullq-api` (backend) e `klebermdc/chat-bullq-web` (Next.js 16 + React 19 + Tailwind 4 + TanStack Query + Zustand + socket.io). **Antes de escrever código, leia o backend e siga os padrões existentes** (ORM, módulos, filas, webhooks, multi-tenant por `organizationId`, resposta `{ data }`). Onde houver `[PENDENTE]`, o valor será fornecido depois — estruture o código para receber esses dados sem bloquear o desenvolvimento.

**Data:** 27/11/2026
**Primeiro cliente:** Orlando Fast Pass (OFP). Depois, recurso vendável do Sendtur para agências.

---

## 0. Decisões já tomadas

| Tema | Decisão |
|---|---|
| Transporte dos grupos | Evolution API self-hosted na VPS, modo **QR Code (Baileys)**. Não usar o modo "WhatsApp Business/Cloud API" da Evolution para grupos (limite oficial de 8 participantes por grupo). |
| Onde fica | **Módulo dentro do Sendtur**, não produto separado. Evolution entra como novo tipo de canal `WHATSAPP_EVOLUTION`, no mesmo padrão do `WHATSAPP_ZAPPFY` que já existe. |
| Número | **Número dedicado só para grupos.** O número oficial de atendimento (Cloud API) nunca é conectado à Evolution. |
| Onde a venda acontece | Nos grupos só se publica oferta. O link de cada oferta leva o cliente para o **número oficial de atendimento** (wa.me com texto pré-preenchido), onde o fluxo normal do CRM assume (`spec-fluxo-atendimento-completo.md`). |
| Lead no CRM | Via **formulário de aceite na landing page** antes do redirecionamento para o grupo (nome, WhatsApp, aceite). Configurável por link; padrão **ligado**. |

---

## 0.1 Ajustes após a Fase 0 (diagnóstico de 27/11/2026)

Valem sobre o texto das fases abaixo quando houver conflito.

| # | Achado | Ajuste |
|---|---|---|
| 1 | A rota de webhooks só trata mensagens, status e templates. | Fase 2 cria tratamento e **fila própria** para eventos de QR, conexão e grupos. |
| 2 | No Zappfy, canal sem secret aceita qualquer aviso. | No `WHATSAPP_EVOLUTION` o secret é **obrigatório**. Evolution v2 aceita `headers` em `POST /webhook/set/:instance` (inclusive `jwt_key`, que gera `Authorization: Bearer <JWT>`). Usar header; só cair para secret na URL se a versão instalada não aceitar. |
| 3 | Mensagens de grupo do Zappfy já entram no Inbox. | Fora do escopo — não mexer no Zappfy. No canal Evolution: descartar mensagens de grupo no webhook. Avaliar também `groupsIgnore: true` em `/settings/set`, **testando** que `GROUP_PARTICIPANTS_UPDATE` continua chegando. |
| 4 | docker-compose da VPS fora do git (`/opt/chat-ofp`, com override). | Fase 1 usa o override, com backup antes; **limite de memória** no container; preferir database novo no Postgres existente a um container novo (economia de RAM); imagem com **tag fixa**, não `latest`. |
| 5 | `spec-fluxo-atendimento-completo.md` não está no repositório (está no projeto do Claude). | A "Etapa 1" = o que o código já faz (origem pela frase do link do WhatsApp + card na entrada do funil). O `#code` da oferta entra nesse mesmo ponto. |
| 6 | Gerador de ofertas não precisa de agentes de IA. | Uma chamada única ao modelo, no formato do rascunho de reengajamento (revisão humana + limpeza do `<think>`). **Entrada e parcelas calculadas em código**, não pelo modelo; o modelo só escreve o texto. Checagem automática: todo valor monetário do texto final tem que estar no orçamento colado ou ter sido calculado pelo código; senão, bloqueia a aprovação. |
| 7 | Em grupo comum, todo membro vê o número dos outros (LGPD). Decisão do Kleber em 04/12/2026. | Usar **Comunidade do WhatsApp**, publicando só no **grupo de avisos** (número dos membros escondido; só admins veem). Evolution 2.3.8 não tem rota REST de comunidade (o Baileys interno tem `communityCreate` etc.): a comunidade é **criada à mão no celular do número de grupos**; o sistema acha o grupo de avisos via `fetchAllGroups` (`isCommunityAnnounce`/`linkedParent`), publica nele e usa o link de convite da comunidade. Fase 2 começa testando com o chip de teste: número escondido para quem entra pelo link, link de convite da comunidade pela API e aviso de entrada/saída no webhook. |
| 8 | Testes de 07/12/2026 no número dos grupos (final 1724, que também tem ~70 grupos de clientes e a comunidade "Sala de Dono"). | (a) O Sendtur **só lista e só trata comunidades** (`isCommunity`/`isCommunityAnnounce`); grupos comuns nunca aparecem na tela nem são gravados. (b) Todo aviso de participante de grupo que não seja o grupo de avisos escolhido é **descartado no webhook, sem gravar nada**. (c) `groupsIgnore` fica **false** (com true os avisos de participantes param de chegar); em vez disso o webhook assina só `GROUP_PARTICIPANTS_UPDATE`, `GROUP_UPDATE`, `GROUPS_UPSERT`, `CONNECTION_UPDATE`, `QRCODE_UPDATED` — **nunca** `MESSAGES_*`. (d) `rejectCall` sempre **false** (número de emergência). (e) Chamadas ao WhatsApp **uma por vez**, com intervalo (pedir convite em lote deu `rate-overlimit`). (f) `jwt_key` nos headers do webhook confirmado na 2.3.8 (chega `Authorization: Bearer`); o corpo traz a `apikey` da instância — **não logar o corpo**. |

Os pontos 1, 2, 3, 7 e 8 são os que pesam na Fase 2. O 4 já foi cumprido na Fase 1.

---

## 1. Regras inegociáveis (guardrails)

1. **Sem troca automática de número.** Se o número dos grupos for desconectado ou banido, o sistema alerta e para os disparos. Nunca reconectar outro chip automaticamente para continuar a operação.
2. **Ninguém é adicionado a grupo sem pedir.** Entrada só pelo link de convite. O endpoint de adicionar participantes só é usado para colocar **membros da equipe** como admins.
3. **O número de grupos não manda mensagem privada** para participantes. Nenhuma automação de DM a partir dele.
4. **Membros do grupo não viram contato no CRM** só por terem entrado. Só vira contato quem preencheu o formulário de aceite (ou falou com o número oficial).
5. **Ritmo de envio controlado:** intervalo aleatório entre grupos, limite diário por número e janela de horário (seção 7). Qualquer erro de bloqueio/restrição **interrompe a campanha**, sem novas tentativas.
6. **Aviso de uso da Evolution API:** a licença (Apache 2.0 + condições) exige aviso visível aos administradores. Exibir em **Configurações → Canais/Integrações**: "Este canal usa a Evolution API (evolution-foundation/evolution-api)". `[PENDENTE: confirmar com suporte@evofoundation.com.br o uso no Sendtur como SaaS]`.
7. **LGPD:** texto do aceite versionado e registrado com data/hora; opção de descadastro; nenhum telefone de participante armazenado fora dos casos acima.

---

## 2. Visão geral do fluxo

```
Anúncio Meta / Instagram / site
  → Landing page  (sendtur.../g/:slug  ou domínio da agência)
      → [formulário de aceite → cria/atualiza Contato com origem]
  → Link inteligente escolhe o grupo com vaga
  → Pessoa entra no grupo pelo convite
  → Webhook da Evolution: participante entrou → contagem do grupo
      → se casar com um aceite recente: tag "Entrou no Grupo VIP"

Equipe cola orçamento → IA gera texto da oferta → campanha agendada
  → fila dispara nos grupos da coleção (com intervalo)
  → oferta tem link curto /o/:code  → conta clique por grupo
      → wa.me do número OFICIAL com texto "Quero a oferta #code"
          → CRM: card criado com origem = grupo + oferta
```

---

## Fase 0 — Diagnóstico do backend (sem código novo)

Ler `chat-bullq-api` e produzir `docs/grupos-vip/diagnostico.md` com:
- ORM e onde ficam os modelos/migrações; padrão de módulos/controllers/services.
- Como o canal `WHATSAPP_ZAPPFY` está implementado: adaptador, envio, recebimento em `/webhooks/WHATSAPP_ZAPPFY`, validação de `webhookSecret`, sync de canal.
- Lib de filas e agendamento em uso (BullMQ? cron?) e como os workers rodam.
- Como o socket.io emite eventos para o front.
- Como contatos, tags, metadata e cards de pipeline são criados a partir de uma mensagem (para reaproveitar no clique de oferta).
- Como os agentes de IA (`/ai-agents`, `/ai-catalog`) são chamados internamente (para o gerador de ofertas).
- docker-compose atual da VPS (rede, Postgres, Redis).

**Aceite:** documento com caminhos de arquivos reais e a lista de padrões a seguir nas próximas fases.

---

## Fase 1 — Infra: Evolution API na VPS

- Novo serviço no docker-compose da VPS: Evolution API v2 (imagem oficial — `[conferir nome/tag atual da imagem no repositório evolution-foundation/evolution-api]`).
- Banco **próprio** da Evolution (database separado no Postgres existente ou container dedicado) e Redis/cache conforme a doc da versão.
- Variáveis mínimas: chave global de API (`AUTHENTICATION_API_KEY`), provedor de banco, URL do servidor, webhook global apontando para o Sendtur.
- **Não expor a Evolution na internet.** Acesso só pela rede interna do Docker (o Sendtur chama `http://evolution:8080`). Se precisar do manager web, só atrás de autenticação/IP restrito.
- Healthcheck e restart policy.
- Variáveis no `.env.example` do Sendtur: `EVOLUTION_BASE_URL`, `EVOLUTION_API_KEY`, `EVOLUTION_WEBHOOK_SECRET`.

**Aceite:** `curl` de dentro do container do Sendtur na Evolution responde; nenhuma porta da Evolution acessível de fora.

---

## Fase 2 — Canal `WHATSAPP_EVOLUTION` (conexão por QR Code)

### Backend
- Novo `ChannelType`: `WHATSAPP_EVOLUTION`. `config`: `{ instanceName, purpose: 'GROUPS' }`.
- Adaptador `EvolutionTransport` com a mesma interface usada pelo Zappfy (envio de texto/mídia, status). Endpoints de referência da Evolution v2 (**conferir na doc da versão instalada**):
  - `POST /instance/create` → `{ instanceName, qrcode: true, integration: 'WHATSAPP-BAILEYS' }`
  - `GET /instance/connect/:instance` → QR Code
  - `GET /instance/connectionState/:instance`
  - `DELETE /instance/logout/:instance`
  - `POST /webhook/set/:instance` → eventos abaixo
- Webhook de entrada: `POST /webhooks/WHATSAPP_EVOLUTION` (validar secret). Eventos tratados:
  - `QRCODE_UPDATED` → emitir via socket para a tela de conexão
  - `CONNECTION_UPDATE` → atualizar status do canal; se cair: **alerta + pausar todas as campanhas do canal**
  - `GROUP_PARTICIPANTS_UPDATE`, `GROUPS_UPSERT`, `GROUP_UPDATE` → Fase 3
  - `SEND_MESSAGE` / `MESSAGES_UPDATE` → status de publicação (Fase 5)
- **Mensagens recebidas de grupos não entram no Inbox** (grupos são só de avisos). Mensagens privadas que chegarem nesse número: registrar e mostrar alerta "responda pelo número oficial" (não criar conversa de atendimento).

### Front (`chat-bullq-web`)
- `create-channel-dialog.tsx`: opção "WhatsApp Grupos (QR Code)". Ao criar, abre modal com QR Code atualizado via socket e status "Aguardando leitura → Conectado".
- `channel-card.tsx`: status de conexão, botão reconectar (gera novo QR **manualmente**, nunca automático com outro número), botão desconectar.
- Aviso da Evolution API (guardrail 6) visível na página de canais.

**Aceite:** ler o QR no celular conecta; derrubar a conexão no celular muda o status no Sendtur em segundos e pausa campanhas; mensagem de grupo não aparece no Inbox.

---

## Fase 3 — Grupos e coleções

### Modelo de dados (adaptar ao ORM)

```
GroupCollection   id, organizationId, channelId, name, category, slug,
                  capacityPerGroup (default [PENDENTE: ex. 900]),
                  namePattern (ex. "OFP Ofertas Orlando #{n}"),
                  description, pictureUrl, adminPhones[],
                  autoCreate (bool), spareGroups (int, default 1),
                  status (ACTIVE|PAUSED|ARCHIVED), createdAt, updatedAt

WaGroup           id, organizationId, collectionId, channelId,
                  groupJid (unique por channel), subject, sequence (n),
                  inviteCode, inviteUrl, participantsCount,
                  countSyncedAt, status (OPEN|FULL|PAUSED|INVALID_LINK|ARCHIVED),
                  announcementOnly (bool), createdAt, updatedAt

GroupMemberEvent  id, groupId, action (ADD|REMOVE|PROMOTE|DEMOTE),
                  participantRef (hash), contactId (nullable), occurredAt
```

> `participantRef` guarda **hash** do identificador, não o telefone. Só preenche `contactId` se casar com um aceite (Fase 4).

### Ações (via Evolution)
- **Criar grupo da coleção:** `POST /group/create/:instance` (`subject`, `description`, `participants` = `adminPhones` — o WhatsApp exige ao menos 1 participante na criação, por isso usamos telefones da equipe). Em seguida:
  - `POST /group/updateSetting` → `announcement` (só admins enviam) e `locked` (só admins editam)
  - `POST /group/updateParticipant` → `promote` dos `adminPhones`
  - `POST /group/updateGroupPicture` e `updateGroupDescription`
  - `GET /group/inviteCode` → salvar `inviteCode`/`inviteUrl`
- **Importar grupos existentes:** `GET /group/fetchAllGroups/:instance?getParticipants=false` → tela para escolher quais vincular a uma coleção.
- **Revogar link:** `revokeInviteCode` → salva o novo link.
- **Contagem:** atualizar `participantsCount` pelo webhook `GROUP_PARTICIPANTS_UPDATE` e reconciliar a cada `[PENDENTE: ex. 30 min]` via `findGroupInfos`. Quando `participantsCount >= capacityPerGroup` → `FULL`.
- **Grupo reserva:** se `autoCreate` ligado e a coleção tiver menos de `spareGroups` grupos `OPEN`, enfileirar a criação do próximo (`sequence + 1`). Respeitar limite de criações por dia `[PENDENTE: ex. 3]`.

### Front
- Página **Grupos VIP** no menu do dashboard: lista de coleções → grupos com barra de ocupação, status, link, botões (copiar link, revogar, pausar, arquivar, abrir no WhatsApp).

**Aceite:** criar coleção e grupo pelo Sendtur entrega um grupo só-admins, com foto, descrição e link salvo; entrar/sair no grupo pelo celular altera a contagem; ao atingir a capacidade o grupo vira `FULL` e o reserva é criado.

---

## Fase 4 — Link inteligente + landing page + aceite

### Modelo

```
GroupLink         id, organizationId, collectionId, slug (único por org),
                  strategy (SEQUENTIAL|BALANCED), requireOptIn (bool, default true),
                  consentTextVersionId, landingConfig (json: título, benefícios,
                  imagem, cor, frequência de postagem, rodapé), pixelIds (json),
                  status (ACTIVE|PAUSED), createdAt

ConsentTextVersion id, organizationId, text, createdAt

GroupLinkEvent    id, linkId, groupId (nullable), type (VIEW|OPTIN|REDIRECT|NO_CAPACITY),
                  utm (json), contactId (nullable), ipHash, userAgentHash, createdAt
```

### Rotas
- Front público (fora do grupo `(dashboard)`, sem auth): `app/(public)/g/[slug]/page.tsx` → landing.
- API pública:
  - `GET  /public/group-links/:slug` → config da landing (sem dados internos)
  - `POST /public/group-links/:slug/optin` → `{ name, phone, consent: true, utm }` → cria/atualiza **Contato** (`metadata.groupOptIn = { linkId, collectionId, consentVersionId, utm, at }`, tag `Lead Grupo VIP`) → retorna URL de convite
  - `GET  /public/group-links/:slug/go?utm_*` (quando `requireOptIn = false`) → 302 para o convite
- **Escolha do grupo:** `SEQUENTIAL` = primeiro `OPEN` com vaga por `sequence`; `BALANCED` = o `OPEN` com menor ocupação. Considerar uma margem `[PENDENTE: ex. 20 vagas]` para cliques simultâneos.
- **Sem vaga:** página de espera com botão para o número oficial de atendimento + evento `NO_CAPACITY` + alerta para a equipe.
- **Segurança:** o redirect só vai para `inviteUrl` salvo no banco (nunca URL vinda de parâmetro); rate limit por IP no `optin`; validação do telefone (E.164 BR).
- **Landing:** mobile-first, mostra frequência de postagem, aviso "você pode sair quando quiser" e "outros participantes podem ver seu número". Disparar Pixel Meta `Lead` no aceite `[PENDENTE: IDs do pixel por org]`.

### Casamento aceite ↔ entrada no grupo
- No `GROUP_PARTICIPANTS_UPDATE` (ADD), tentar casar o participante com contatos que fizeram aceite nas últimas `[PENDENTE: 48h]` naquela coleção → tag `Entrou no Grupo VIP` + preencher `contactId` no evento.
- **Atenção:** o WhatsApp pode entregar o participante como **LID** (identificador de privacidade) em vez do telefone. O casamento é "melhor esforço"; métricas de entrada usam a contagem do grupo, não o casamento.

**Aceite:** com 50 acessos simultâneos nenhum grupo passa da capacidade + margem; grupo `FULL`/`PAUSED` nunca recebe redirect; contato criado com UTM e versão do aceite; sem vaga → página de espera.

---

## Fase 5 — Ofertas, gerador com IA e campanhas

### Modelo

```
Offer             id, organizationId, code (curto, único), title, body (texto final),
                  mediaUrl, destinationPhone (número oficial), prefillText,
                  validUntil, status (DRAFT|APPROVED|EXPIRED), createdBy, createdAt

OfferClick        id, offerId, groupId (nullable), campaignId, ipHash, createdAt

GroupCampaign     id, organizationId, offerId, collectionIds[], scheduledAt,
                  status (DRAFT|SCHEDULED|RUNNING|DONE|PAUSED|CANCELLED|FAILED),
                  createdBy, approvedBy, createdAt

GroupPublication  id, campaignId, groupId, idempotencyKey (campaignId+groupId),
                  status (PENDING|SENT|FAILED|SKIPPED), externalMessageId,
                  attemptedAt, error
```

### Gerador de ofertas (IA)
- Tela "Nova oferta": colar o orçamento do fornecedor (texto livre) → agente de IA do Sendtur devolve o texto no padrão de grupo: título com emoji, destino, datas, o que inclui, **preço em entrada + parcelas por pessoa**, validade e CTA.
- Prompt/modelo de oferta: `[PENDENTE: modelo de postagem que a OFP usa hoje]`.
- **Sempre com revisão humana**: a IA nunca aprova nem publica sozinha; nunca inventar preço ou condição que não esteja no orçamento colado.

### Link da oferta
- `GET /o/:code?g=:groupId` → registra `OfferClick` → 302 para `https://wa.me/<destinationPhone>?text=<prefillText com #code>`.
- No número oficial, quando chegar mensagem contendo `#code`: o card do CRM é criado com `origem = Grupo VIP`, `offerCode`, `groupId` (reaproveitar a identificação automática da Etapa 1 do fluxo de atendimento).

### Disparo
- Campanha → uma `GroupPublication` por grupo `OPEN`/`FULL` das coleções selecionadas (grupos cheios também recebem oferta).
- Fila (mesma lib do backend) com:
  - intervalo **aleatório** entre grupos `[PENDENTE: ex. 20–60 s]`
  - limite diário de publicações por número `[PENDENTE: ex. 200]`
  - janela de horário `[PENDENTE: ex. 08:00–21:00 America/Sao_Paulo]`
  - **idempotência** por `idempotencyKey` (reinício do worker não duplica)
  - não publicar oferta vencida (`validUntil`)
- Envio: `POST /message/sendText/:instance` ou `sendMedia` com `number = groupJid`, substituindo `{link}` pelo link `/o/:code?g=`.
- Erro de rede: até 2 novas tentativas. Erro de restrição/bloqueio/desconexão: **pausar campanha e todas do canal**, alerta, sem novas tentativas.
- Botões: pausar, retomar, cancelar campanha; **"parar tudo"** por canal.

### Front
- Abas no módulo: **Ofertas** (biblioteca + gerador), **Campanhas** (lista + calendário semanal), prévia no formato celular, aprovação.

**Aceite:** uma campanha para 5 grupos publica 5 vezes, com intervalo, sem duplicar após reiniciar o worker; oferta vencida não sai; desconectar o celular durante o disparo pausa tudo; clique no link registra o grupo e abre o WhatsApp oficial com o código; o card no CRM nasce com a origem.

---

## Fase 6 — Painel e métricas

- Por coleção/grupo: participantes, entradas e saídas por dia, ocupação.
- Por link: visitas → aceites → redirects → sem vaga (funil), por UTM/campanha.
- Por oferta: publicações, cliques por grupo, conversas abertas no oficial, cards ganhos (via correlação com o HUB que já existe).
- Custo por pessoa no grupo: `[PENDENTE: importar investimento Meta por campanha — manual na v1]`.

**Aceite:** números do painel batem com os eventos no banco; dá para responder "quanto custou cada pessoa que entrou" e "quais ofertas geraram venda".

---

## Fase 7 — SaaS (depois do uso interno na OFP)

- Cada organização conecta o próprio número de grupos (uma instância Evolution por org; `instanceName = org-<id>-groups`).
- Limites por plano (nº de coleções, grupos, publicações/dia).
- Domínio próprio da agência para a landing.
- Testes de isolamento entre organizações.
- Termos de uso do Sendtur deixando claro que a conexão por QR Code não é oficial do WhatsApp e pode ser bloqueada.

---

## Testes obrigatórios

- Unitários: escolha de grupo (sequencial/balanceado, margem), transição `OPEN→FULL`, idempotência de publicação, janela de horário, validade de oferta.
- Integração: webhook Evolution com secret inválido é rejeitado; evento duplicado não duplica `GroupMemberEvent`; queda de conexão pausa campanhas.
- Concorrência: 50 requisições simultâneas no link sem estourar capacidade + margem.
- Segurança: redirect aberto, isolamento por `organizationId`, rate limit do `optin`.
- **Testar só com número e grupos de teste da equipe** antes de usar o número real da OFP.

---

## Checklist para o Kleber

Rode um prompt por vez no Claude Code, na ordem. Cole este arquivo em `docs/grupos-vip/spec.md` nos dois repositórios antes.

**Fase 0**
```
Leia docs/grupos-vip/spec.md. Execute só a Fase 0: analise o chat-bullq-api e escreva docs/grupos-vip/diagnostico.md com os padrões reais (ORM, módulos, canal WHATSAPP_ZAPPFY, webhooks, filas, socket, contatos/tags/cards, agentes de IA, docker-compose). Não altere código.
```

**Fase 1**
```
Com base em docs/grupos-vip/spec.md e diagnostico.md, execute a Fase 1: adicione a Evolution API v2 ao docker-compose (rede interna, banco próprio, sem porta pública), variáveis no .env.example e um healthcheck. Confira o nome atual da imagem no repositório evolution-foundation/evolution-api. Mostre como testar a conexão de dentro do container do Sendtur.
```

**Fase 2**
```
Execute a Fase 2 da spec: crie o ChannelType WHATSAPP_EVOLUTION seguindo exatamente o padrão do WHATSAPP_ZAPPFY (backend: adaptador EvolutionTransport, webhook /webhooks/WHATSAPP_EVOLUTION com secret, eventos de QR e conexão, pausa de campanhas na queda, mensagens de grupo fora do Inbox; front: opção no create-channel-dialog com QR via socket, status no channel-card e aviso da Evolution API). Confira os endpoints na doc da versão instalada.
```

**Fase 3**
```
Execute a Fase 3 da spec: modelos GroupCollection, WaGroup e GroupMemberEvent (migração), serviço de criação de grupo via Evolution (create + announcement + locked + promote admins + foto + descrição + inviteCode), importação de grupos existentes, contagem por webhook + reconciliação periódica, status FULL e criação de grupo reserva. Front: página Grupos VIP com coleções e grupos.
```

**Fase 4**
```
Execute a Fase 4 da spec: GroupLink, ConsentTextVersion e GroupLinkEvent; rotas públicas (landing em app/(public)/g/[slug], optin, go); escolha de grupo sequencial/balanceada com margem e transação; página sem vaga; criação de Contato com metadata.groupOptIn e tag; casamento aceite↔entrada (melhor esforço, considerar LID). Inclua os testes de concorrência e de redirect aberto.
```

**Fase 5**
```
Execute a Fase 5 da spec: Offer, OfferClick, GroupCampaign e GroupPublication; gerador de oferta usando os agentes de IA existentes (sempre com revisão humana); link /o/:code que registra clique e manda para wa.me do número oficial com #code; identificação do #code na entrada do número oficial criando card com origem Grupo VIP; fila de disparo com intervalo aleatório, limite diário, janela, idempotência e pausa em erro de restrição. Front: Ofertas, Campanhas com calendário e prévia.
```

**Fase 6**
```
Execute a Fase 6 da spec: painel do módulo Grupos VIP com ocupação, funil do link por UTM, desempenho por oferta e por grupo, e conversão em card ganho. Use recharts como o dashboard atual.
```

---

## Pendências

1. `[PENDENTE]` Capacidade operacional por grupo e margem de cliques.
2. `[PENDENTE]` Intervalo entre grupos, limite diário e janela de horário.
3. `[PENDENTE]` Modelo de postagem de oferta da OFP (base do gerador).
4. `[PENDENTE]` Texto do aceite (LGPD) e frequência de postagem anunciada na landing.
5. `[PENDENTE]` Telefones da equipe que serão admins dos grupos.
6. `[PENDENTE]` IDs do Pixel Meta da OFP.
7. `[PENDENTE]` Resposta da Evolution Foundation sobre uso no Sendtur como SaaS.
