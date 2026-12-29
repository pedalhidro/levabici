# levabici — instruções para assistentes

Leia o `README.md` primeiro; o `../CLAUDE.md` (mapa do workspace) também
vale aqui. Este arquivo guarda só os invariantes deste repo.

## Invariantes

- **PWA estática sem build + backend Flask** (receita do amora). Um
  `app.js` só; Leaflet e N3 vendorados em `lib/` — não trocar por CDN.
  `backend/main.py` serve o app e mantém o grafo; `backend/storage.py`
  é cópia de `amora/backend/storage.py` (bug corrigido num, corrige no
  outro).
- **`sw.js` `VERSION`**: subir a cada mudança em arquivo servido
  (`levabici-vN`, monotônica). `/api/` e `/health` NUNCA passam pelo
  cache do service worker.
- **O grafo é a fonte de verdade.** Interface toda derivada do
  `N3.Store` (vocab + grafo publicado + localStorage). Rótulos e opções
  do formulário vêm de `data/vocab.ttl` — não duplicar strings de
  domínio no JS.
- **Severidade SHACL**: `Violation` = obrigatório, `Warning` = ideal,
  `Info` = bom ter. Vale no formulário (`validateForm()`) E no backend
  (mutação que introduz Violation → 422). Mudou shape, muda o espelho
  do formulário — o backend valida as shapes de verdade.
- **Moderação estilo wiki, sem auth (por desenho).** Qualquer pessoa
  cria/edita/apaga; as proteções são o portão SHACL, o escopo de
  sujeitos do payload e o VERSIONAMENTO do bucket (histórico
  recuperável — comandos em `backend/README.md`). Não reintroduzir
  tokens/login.
- **O que vem de fora é hostil** (auditoria de 12/2026): no payload só entram
  IRIs http(s) (`javascript:` passa pelas shapes e virava link); todo `href`
  com dado do grafo passa por `_safe_url` / `safeUrl`; escrita com `Origin` de
  outro site é recusada (`_same_site_writes` — não é login: sem `Origin`
  continua aberto); `static_files` confere o caminho NORMALIZADO.
- **IRIs**: vocab `https://id.pedalhidrografi.co/levabici/terms#`,
  instâncias `…/levabici/empresa/<slug>` e `…/levabici/avaliacao/<slug>`.
  Nós aninhados = IRIs determinísticos `<pai>_rating` / `_trip` /
  `_trip_from` / `_trip_to` / `_paid` / `_author` — nunca blank nodes
  (é o que faz editar/apagar ser troca de subárvore). Os IRIs
  dereferenciam: `id.pedalhidrografi.co/levabici/<path>` → 303
  (Cloudflare) → amora → 303 → este serviço, que responde por content
  negotiation (`/empresa/<slug>`, `/avaliacao/<slug>`, `/terms`). Na edição o IRI da avaliação é
  PRESERVADO, e `prov:generatedAtTime`/`prov:wasDerivedFrom` sobrevivem;
  o backend carimba `dcterms:modified`.
- **`data/reviews.ttl` = SNAPSHOT do grafo vivo** (arquivado do bucket
  com `gcloud storage cp`; já contém avaliações da comunidade — NÃO
  regenerar por cima, senão elas somem). `tools/import_wikivoyage.py`
  gerou só a semente original derivada do WikiVoyage (CC BY-SA 4.0;
  atribuição via `prov:wasDerivedFrom` + selo "fonte" na interface; a
  nota 1–5 deriva da coluna "soma" 0–7 do artigo). Pra atualizar dados
  do wiki hoje: editar/apagar avaliações `av:wikivoyage-*` no grafo
  vivo (API ou bucket), não regenerar o arquivo.
- **Escala de cor da nota** (1→5 `#90272d #a35303 #a37d1e #9fa531
  #6bc87b`): vermelho (pior) → verde (melhor) — DECISÃO do Danilo
  (2026-08, sobrepondo o "nunca vermelho↔verde" do método de dataviz).
  A salvaguarda é a interpolação em OKLCH com LUMINOSIDADE MONOTÔNICA
  (L 0.44→0.755): a ordem fica legível pra daltonismo pelo claro/escuro
  mesmo sem distinguir as matizes. Extremos com ≥2:1 de contraste nos
  DOIS temas e ΔL adjacente ≥0.06 (checado com o `validate_palette.js`;
  o check "single hue" falha de propósito — rampa multi-matiz). Não
  trocar sem revalidar. A cor NUNCA aparece sem o número junto (é o
  que segura os pares adjacentes na banda 6–8 de CVD). As barrinhas de
  atrito usam AZUIS pra não disputar com a rampa da nota.
- **Fotos NÃO entram no grafo como `data:`.** Elas sobem via
  `POST /api/photos` pra `uploads/<sha256>.<ext>` no store (endereçado
  por conteúdo → imutável, dedupe e cache eterno; servido por
  `GET /uploads/<nome>` com `Cache-Control: immutable`), e o grafo
  guarda a URL ABSOLUTA (`LEVABICI_PUBLIC_BASE`, em produção
  `https://levabici.pedalhidrografi.co`). Exceção deliberada: rascunho
  offline fica `data:` no localStorage até a pessoa tocar em
  “publicar”. O `backend/storage.py` diverge do amora só no
  `read_bytes` (adição comentada — bucket privado servido via Flask).
- **Páginas rastreáveis (SEO / AI Mode do Google).** O app é SPA de
  hash; o backend serve o conteúdo em HTML de verdade: `/empresa/<slug>`
  (resumo EM TEXTO dos relatos + JSON-LD), `/onibus` `/aviao` `/trem`
  `/barca` (ranking por modal; vazio = `noindex`), sitemap, robots,
  llms.txt. Os links de empresa no app têm `href="empresa/<slug>"` real
  (crawlers seguem) + `data-company` (clique simples fica no app) —
  não voltar pra `href="#/…"`.
- **JSON-LD segue as regras de review snippet do Google**: avaliação
  com `prov:wasDerivedFrom` (WikiVoyage) aparece na página mas fica
  FORA do JSON-LD ("don't aggregate reviews from other websites"); a
  `aggregateRating` é só da comunidade e esse número também aparece na
  página. `author` é obrigatório no Google: assinatura opcional
  (`schema:author` → `<av>_author` schema:Person, Info na shape) e, sem
  ela, "anônimo" — na interface E no JSON-LD (decisão do Danilo,
  2026-09).
- **Mapa de ônibus (`danlessa/onibus`, o do abiru.to/onibus)
  HOSPEDADO AQUI em `/mapa-onibus/`** (decisão do Danilo, 2026-11): o
  `site/` dele é trazido pelo `tools/fetch_onibus_map.sh` (o `deploy.sh`
  roda antes de subir) pra pasta `mapa-onibus/` — FORA do git, mas
  dentro do container (por isso existe o `.gcloudignore`; sem ele o
  gcloud usaria o `.gitignore` e a pasta não subiria). Não editar os
  arquivos de lá: mudança no mapa é no repo dele + novo deploy daqui.
  O linkset `data/levabici-links.ttl` (owl:sameAs op:<slug> →
  emp:<slug>) NÃO vem do arquivo pré-gerado: o backend calcula a cada
  request, do grafo vivo, com a regra do pipeline do mapa (alias de
  `levabici_aliases.json` → slug igual → nome igual). É o que faz
  empresa recém-criada entrar no mapa na hora — não voltar a ler o
  linkset do abiru.to (ficava velho até alguém rodar o build de lá).
  A lista de empresas do mapa (`operators.json`) é extraída no BUILD do
  container (`backend/map_operators.py`; rdflib sobre 92 mil triplas
  não cabe em cold start). A aba mapa tem uma pílula extra "ônibus
  (inferido)" — é a camada PADRÃO da aba (decisão do Danilo, 2026-11)
  — que EMBUTE `mapa-onibus/#modo=bici` num iframe (malha inteira
  colorida pela nossa nota) e o recarrega depois de
  publicar/editar/apagar; ônibus/avião/trem/barca/outro/
  todos seguem no Leaflet com os trajetos avaliados. O embed é pra ter
  ESPAÇO (pedido do Danilo, 2026-11): largura toda da janela (fora da
  coluna de 720px), pílulas numa linha só que rola de lado, o painel do
  mapa começa recolhido em tela estreita (≤640px), a atribuição do
  MapLibre começa recolhida no ⓘ e NÃO tem linha de
  crédito/explicação embaixo — não recolocar. O service worker
  NÃO cacheia `/mapa-onibus/`. Melhor esforço: sem backend (Pages,
  http.server) o app cai no abiru.to/onibus de sempre; offline ou sem
  mapa nenhum = a pílula some e cai em "ônibus", link some, página
  nunca cai. Dado de terceiro fica FORA do N3.Store (não entra no
  export).
- **Cloud Run com `--max-instances 1` e gunicorn `--workers 1`**: todo o
  locking de mutação é por processo. Não subir nenhum dos dois sem
  repensar a concorrência.
- **UI em português, identificadores em inglês.**

## Verificar antes de terminar

1. `node --check app.js && node --check sw.js` ;
   `python3 -m py_compile backend/main.py backend/storage.py`
2. TTLs: `python3 -m pyshacl -s data/shapes.ttl -e data/vocab.ttl
   data/reviews.ttl` → zero Violations (Warnings/Infos são esperados).
3. Backend local (`tools/fetch_onibus_map.sh` uma vez, pra ter o mapa;
   depois `cd backend && LEVABICI_STATE=../local-state
   PORT=8613 python3 main.py`) e passar pelas telas num navegador de
   verdade — inclusive criar/editar/apagar. Headless no macOS: janela
   mínima do Chrome é ~500px; screenshot de 390 sai cortado — não é
   overflow (confira com `document.documentElement.scrollWidth`).
4. Mudou arquivo servido → `sw.js` `VERSION` +1.

## Commits & deploy

Neste repo, **commit + push + deploy (`./deploy.sh`) por padrão** ao
concluir um trabalho (pedido do Danilo, 2026-08). Mensagens em inglês,
autoria padrão do usuário. Lembrete: mudou arquivo servido → a VERSION
do sw.js já deve ter subido antes do commit.
